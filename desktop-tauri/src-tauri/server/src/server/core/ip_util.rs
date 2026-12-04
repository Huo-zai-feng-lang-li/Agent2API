//! IP 地址与 CIDR 工具集（参考 Antigravity-Manager `ip_util.rs`）。
//!
//! 责任边界：
//! - 解析 IPv4/IPv6 CIDR 网段与单个 IP 模式；
//! - 规范化 IPv4-mapped IPv6 地址（`::ffff:1.2.3.4` -> `1.2.3.4`）；
//! - 从代理请求头（`CF-Connecting-IP` / `X-Forwarded-For` / `X-Real-IP`）与 TCP 对端地址提取真实客户端 IP；
//! - 区分本地回环/私网 IP，防止误封本机管理端。

use axum::http::HeaderMap;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::str::FromStr;

#[derive(Debug, Clone, PartialEq)]
pub enum IpNetwork {
    V4 { network: u32, mask: u32 },
    V6 { network: u128, mask: u128 },
}

impl IpNetwork {
    pub fn parse(pattern: &str) -> Result<Self, String> {
        let pattern = pattern.trim();
        if pattern.is_empty() {
            return Err("Empty IP pattern".to_string());
        }

        if let Some((ip_part, prefix_part)) = pattern.split_once('/') {
            let ip = IpAddr::from_str(ip_part.trim())
                .map_err(|_| format!("Invalid IP address in CIDR: {}", ip_part))?;
            let prefix: u8 = prefix_part
                .trim()
                .parse()
                .map_err(|_| format!("Invalid CIDR prefix: {}", prefix_part))?;

            match normalize_ip_addr(ip) {
                IpAddr::V4(v4) => {
                    if prefix > 32 {
                        return Err(format!("IPv4 prefix must be 0-32, got {}", prefix));
                    }
                    let mask = if prefix == 0 {
                        0u32
                    } else {
                        !0u32 << (32 - prefix)
                    };
                    let ip_u32 = u32::from(v4);
                    Ok(IpNetwork::V4 {
                        network: ip_u32 & mask,
                        mask,
                    })
                }
                IpAddr::V6(v6) => {
                    if prefix > 128 {
                        return Err(format!("IPv6 prefix must be 0-128, got {}", prefix));
                    }
                    let mask = if prefix == 0 {
                        0u128
                    } else {
                        !0u128 << (128 - prefix)
                    };
                    let ip_u128 = u128::from(v6);
                    Ok(IpNetwork::V6 {
                        network: ip_u128 & mask,
                        mask,
                    })
                }
            }
        } else {
            let ip = IpAddr::from_str(pattern)
                .map_err(|_| format!("Invalid IP address: {}", pattern))?;
            match normalize_ip_addr(ip) {
                IpAddr::V4(v4) => Ok(IpNetwork::V4 {
                    network: u32::from(v4),
                    mask: !0u32,
                }),
                IpAddr::V6(v6) => Ok(IpNetwork::V6 {
                    network: u128::from(v6),
                    mask: !0u128,
                }),
            }
        }
    }

    pub fn contains(&self, ip_str: &str) -> bool {
        let Ok(ip) = IpAddr::from_str(ip_str.trim()) else {
            return false;
        };
        let ip = normalize_ip_addr(ip);
        match (self, ip) {
            (IpNetwork::V4 { network, mask }, IpAddr::V4(v4)) => (u32::from(v4) & mask) == *network,
            (IpNetwork::V6 { network, mask }, IpAddr::V6(v6)) => {
                (u128::from(v6) & mask) == *network
            }
            _ => false,
        }
    }
}

/// 将 `::ffff:1.2.3.4` 归一为 `1.2.3.4`
pub fn normalize_ip_addr(ip: IpAddr) -> IpAddr {
    match ip {
        IpAddr::V6(v6) => {
            if let Some(v4) = v6.to_ipv4_mapped() {
                IpAddr::V4(v4)
            } else {
                IpAddr::V6(v6)
            }
        }
        other => other,
    }
}

pub fn normalize_ip_string(ip_str: &str) -> String {
    let trimmed = ip_str.trim();
    if let Ok(ip) = IpAddr::from_str(trimmed) {
        normalize_ip_addr(ip).to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn normalize_ip_pattern(pattern: &str) -> Result<String, String> {
    let trimmed = pattern.trim();
    if trimmed.is_empty() {
        return Err("IP 或 CIDR 模式不能为空".to_string());
    }
    if let Some((ip_part, prefix_part)) = trimmed.split_once('/') {
        let ip = IpAddr::from_str(ip_part.trim())
            .map_err(|_| format!("无效的 IP 地址: {}", ip_part))?;
        let prefix: u8 = prefix_part
            .trim()
            .parse()
            .map_err(|_| format!("无效的 CIDR 前缀: {}", prefix_part))?;
        let network = IpNetwork::parse(trimmed)?;
        match (normalize_ip_addr(ip), network) {
            (IpAddr::V4(_), IpNetwork::V4 { network, .. }) => {
                let net_ip = Ipv4Addr::from(network);
                Ok(format!("{}/{}", net_ip, prefix))
            }
            (IpAddr::V6(_), IpNetwork::V6 { network, .. }) => {
                let net_ip = Ipv6Addr::from(network);
                Ok(format!("{}/{}", net_ip, prefix))
            }
            _ => unreachable!(),
        }
    } else {
        let ip = IpAddr::from_str(trimmed).map_err(|_| format!("无效的 IP 地址: {}", trimmed))?;
        Ok(normalize_ip_addr(ip).to_string())
    }
}

pub fn is_loopback_ip(ip_str: &str) -> bool {
    let Ok(ip) = IpAddr::from_str(ip_str.trim()) else {
        return false;
    };
    normalize_ip_addr(ip).is_loopback()
}

pub fn is_ip_matched(ip: &str, patterns: &[String]) -> bool {
    let normalized = normalize_ip_string(ip);
    for pattern in patterns {
        if let Ok(network) = IpNetwork::parse(pattern) {
            if network.contains(&normalized) {
                return true;
            }
        }
    }
    false
}

/// 从请求头 + TCP 对端地址解析真实客户端 IP。
///
/// 策略：
/// - 在 Cloudflare Tunnel / 反向代理场景中，真实客户端在 `CF-Connecting-IP`、`X-Forwarded-For` 或 `X-Real-IP` 中；
/// - 仅当 `trust_proxy == true` 时采信代理头（默认开启，因为用户使用 Cloudflare Tunnel `cloudflared` 时 TCP 对端恒为 `127.0.0.1`）；
/// - 任意头中解析出合法 IPv4/IPv6 即归一后返回，否则回退到 `peer_ip`。
pub fn extract_client_ip(headers: &HeaderMap, peer_ip: Option<IpAddr>, trust_proxy: bool) -> String {
    let from_trusted_proxy = peer_ip
        .map(|ip| normalize_ip_addr(ip).is_loopback())
        .unwrap_or(false);

    if trust_proxy && from_trusted_proxy {
        for name in ["cf-connecting-ip", "true-client-ip", "x-real-ip"] {
            if let Some(val) = headers.get(name).and_then(|v| v.to_str().ok()) {
                let candidate = val.trim();
                if let Ok(ip) = IpAddr::from_str(candidate) {
                    return normalize_ip_addr(ip).to_string();
                }
            }
        }
        if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
            for part in xff.split(',') {
                let candidate = part.trim();
                if let Ok(ip) = IpAddr::from_str(candidate) {
                    return normalize_ip_addr(ip).to_string();
                }
            }
        }
    }

    match peer_ip {
        Some(ip) => normalize_ip_addr(ip).to_string(),
        None => "127.0.0.1".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    #[test]
    fn test_cidr_matching_v4_and_v6() {
        let net4 = IpNetwork::parse("192.168.1.0/24").unwrap();
        assert!(net4.contains("192.168.1.42"));
        assert!(!net4.contains("192.168.2.1"));

        let net6 = IpNetwork::parse("2001:db8::/32").unwrap();
        assert!(net6.contains("2001:db8::1"));
        assert!(!net6.contains("2001:db9::1"));
    }

    #[test]
    fn test_ipv4_mapped_normalization() {
        assert_eq!(normalize_ip_string("::ffff:192.168.1.5"), "192.168.1.5");
        assert!(is_loopback_ip("::ffff:127.0.0.1"));
        assert!(is_loopback_ip("::1"));
    }

    #[test]
    fn test_extract_client_ip_with_cf_and_xff() {
        let mut headers = HeaderMap::new();
        headers.insert("cf-connecting-ip", HeaderValue::from_static("203.0.113.9"));
        headers.insert("x-forwarded-for", HeaderValue::from_static("198.51.100.1, 10.0.0.1"));
        let peer = Some(IpAddr::V4(Ipv4Addr::new(127, 0, 0, 1)));

        assert_eq!(extract_client_ip(&headers, peer, true), "203.0.113.9");
        assert_eq!(extract_client_ip(&headers, peer, false), "127.0.0.1");

        // Spoofed headers from non-loopback direct client must be ignored even when trust_proxy=true
        let direct_peer = Some(IpAddr::V4(Ipv4Addr::new(198, 51, 100, 77)));
        assert_eq!(extract_client_ip(&headers, direct_peer, true), "198.51.100.77");
        assert_eq!(extract_client_ip(&headers, None, true), "127.0.0.1");
    }

    #[test]
    fn test_normalize_ip_pattern_host_bits_masked() {
        assert_eq!(
            normalize_ip_pattern("192.168.1.55/24").unwrap(),
            "192.168.1.0/24"
        );
        assert_eq!(normalize_ip_pattern("::ffff:8.8.8.8").unwrap(), "8.8.8.8");
    }
}
