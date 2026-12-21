//! IP 安全监控存储与运行时过滤引擎（参考 Antigravity-Manager `security_db.rs`）。
//!
//! 设计约束：
//! - 绝不在持有 `Db` 互斥锁期间做任何网络请求（GeoIP 查询完全异步、锁外执行）；
//! - 热路径校验（`check_ip_access`）只读内存 `RwLock` 缓存，零 SQLite 阻塞；
//! - 访问日志写入通过后台异步任务落盘，不拖慢转发首字延迟（TTFT）。

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{OnceLock, RwLock};
use std::time::Duration;

use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};

use super::ip_util::{is_loopback_ip, normalize_ip_pattern, normalize_ip_string, IpNetwork};
use crate::server::db::Db;
use crate::server::logging;

const KV_SECURITY_CONFIG: &str = "securityConfig";

static DB_HANDLE: OnceLock<RwLock<Option<Db>>> = OnceLock::new();
static RUNTIME_CACHE: OnceLock<RwLock<SecurityRuntimeCache>> = OnceLock::new();
static GEO_IN_FLIGHT: OnceLock<RwLock<HashSet<String>>> = OnceLock::new();
static GEO_HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static RULE_SEQ: AtomicU64 = AtomicU64::new(1);
static LOG_WRITE_COUNT: AtomicU64 = AtomicU64::new(0);
static BLOCKED_LOG_THROTTLE: OnceLock<RwLock<HashMap<String, i64>>> = OnceLock::new();
const GEO_CACHE_MAX_ENTRIES: usize = 10_000;
const BLOCKED_LOG_COOLDOWN_SECS: i64 = 5;

fn should_throttle_blocked_log(ip: &str, now: i64) -> bool {
    let map = BLOCKED_LOG_THROTTLE.get_or_init(|| RwLock::new(HashMap::new()));
    let Ok(mut guard) = map.write() else {
        return false;
    };
    if let Some(&last_ts) = guard.get(ip) {
        if now - last_ts < BLOCKED_LOG_COOLDOWN_SECS {
            return true;
        }
    }
    if guard.len() >= 4096 {
        guard.retain(|_, ts| now - *ts < BLOCKED_LOG_COOLDOWN_SECS);
        if guard.len() >= 4096 {
            guard.clear();
        }
    }
    guard.insert(ip.to_string(), now);
    false
}

fn next_rule_id(prefix: &str) -> String {
    let ts = chrono::Utc::now().timestamp_millis();
    let seq = RULE_SEQ.fetch_add(1, Ordering::Relaxed);
    format!("{prefix}_{ts}_{seq}")
}

fn db_slot() -> &'static RwLock<Option<Db>> {
    DB_HANDLE.get_or_init(|| RwLock::new(None))
}

fn cache_slot() -> &'static RwLock<SecurityRuntimeCache> {
    RUNTIME_CACHE.get_or_init(|| RwLock::new(SecurityRuntimeCache::default()))
}

fn geo_inflight_slot() -> &'static RwLock<HashSet<String>> {
    GEO_IN_FLIGHT.get_or_init(|| RwLock::new(HashSet::new()))
}

fn current_db() -> Option<Db> {
    db_slot().read().ok().and_then(|g| g.clone())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SecurityConfig {
    pub ip_logging_enabled: bool,
    pub whitelist_mode: bool,
    pub block_message: String,
    pub trust_proxy_headers: bool,
    pub allow_loopback: bool,
    pub geo_lookup_enabled: bool,
    pub retention_days: u32,
}

impl Default for SecurityConfig {
    fn default() -> Self {
        Self {
            ip_logging_enabled: true,
            whitelist_mode: false,
            block_message: "Access denied by IP security policy".to_string(),
            trust_proxy_headers: true,
            allow_loopback: true,
            geo_lookup_enabled: true,
            retention_days: 30,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct IpGeoInfo {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub country: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub region: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub city: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub isp: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scene: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub risk_score: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub risk_detail: Option<String>,
}

fn format_geo_location(geo: &IpGeoInfo) -> Option<String> {
    let mut parts: Vec<&str> = Vec::new();
    for part in [&geo.country, &geo.region, &geo.city]
        .into_iter()
        .flatten()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
    {
        if !parts.contains(&part) {
            parts.push(part);
        }
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join(" · "))
    }
}

fn parse_geo_cache_value(raw: &str) -> IpGeoInfo {
    let trimmed = raw.trim();
    if trimmed.starts_with('{') {
        if let Ok(parsed) = serde_json::from_str::<IpGeoInfo>(trimmed) {
            return parsed;
        }
    }
    IpGeoInfo {
        country: if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        },
        ..Default::default()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IpAccessLog {
    pub id: i64,
    pub ip: String,
    pub timestamp: i64,
    pub method: String,
    pub path: String,
    pub status: i32,
    pub duration_ms: i64,
    pub user_agent: Option<String>,
    pub api_key_masked: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub api_key_name: Option<String>,
    pub country: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub geo: Option<IpGeoInfo>,
    pub is_blocked: bool,
    pub block_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewIpAccessLog {
    pub ip: String,
    pub timestamp: i64,
    pub method: String,
    pub path: String,
    pub status: i32,
    pub duration_ms: i64,
    pub user_agent: Option<String>,
    pub api_key_masked: Option<String>,
    pub is_blocked: bool,
    pub block_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IpBlacklistEntry {
    pub id: String,
    pub ip_pattern: String,
    pub reason: Option<String>,
    pub added_by: String,
    pub created_at: i64,
    pub expires_at: Option<i64>,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IpWhitelistEntry {
    pub id: String,
    pub ip_pattern: String,
    pub description: Option<String>,
    pub created_at: i64,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IpRankingEntry {
    pub ip: String,
    pub count: i64,
    pub blocked_count: i64,
    pub last_seen: i64,
    pub country: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub geo: Option<IpGeoInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IpSecurityStats {
    pub total_requests: i64,
    pub blocked_requests: i64,
    pub unique_ips: i64,
    pub blacklist_count: i64,
    pub whitelist_count: i64,
    pub top_ips: Vec<IpRankingEntry>,
}

#[derive(Debug, Clone)]
struct CachedRule {
    pattern: String,
    network: IpNetwork,
    reason: Option<String>,
    expires_at: Option<i64>,
}

#[derive(Debug, Default)]
struct SecurityRuntimeCache {
    config: SecurityConfig,
    blacklist: Vec<CachedRule>,
    whitelist: Vec<CachedRule>,
    geo_cache: HashMap<String, IpGeoInfo>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum IpAccessDecision {
    Allow,
    Block { reason: String, message: String },
}

pub fn install(db: Option<Db>) {
    if let Ok(mut slot) = db_slot().write() {
        *slot = db;
    }
    reload_runtime_cache();
}

pub fn reload_runtime_cache() {
    let config = load_config_from_db().unwrap_or_default();
    let blacklist = load_active_blacklist_from_db();
    let whitelist = load_active_whitelist_from_db();
    let geo_cache = load_geo_cache_from_db();

    if let Ok(mut cache) = cache_slot().write() {
        cache.config = config;
        cache.blacklist = blacklist;
        cache.whitelist = whitelist;
        cache.geo_cache = geo_cache;
    }
}

pub fn current_config() -> SecurityConfig {
    cache_slot()
        .read()
        .map(|c| c.config.clone())
        .unwrap_or_default()
}

pub fn save_config(config: SecurityConfig) -> Result<SecurityConfig, String> {
    if let Some(db) = current_db() {
        let encoded = serde_json::to_string(&config).map_err(|e| e.to_string())?;
        db.with_mut(|conn| -> rusqlite::Result<()> {
            conn.execute(
                "INSERT INTO kv (key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![KV_SECURITY_CONFIG, encoded],
            )?;
            Ok(())
        })
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    }
    if let Ok(mut cache) = cache_slot().write() {
        cache.config = config.clone();
    }
    Ok(config)
}

/// 热路径 IP 访问判定（纯内存读锁，零 DB / 网络阻塞）。
pub fn check_ip_access(ip: &str, is_management_panel: bool) -> IpAccessDecision {
    let normalized = normalize_ip_string(ip);
    let now = chrono::Utc::now().timestamp();

    let Ok(cache) = cache_slot().read() else {
        return IpAccessDecision::Allow;
    };

    // 本地回环豁免（防止本机桌面端 / 管理端误锁死自己）
    if cache.config.allow_loopback && is_loopback_ip(&normalized) {
        return IpAccessDecision::Allow;
    }

    // 管理面板如果来自回环地址也始终允许（即使 allow_loopback 关闭，除非显式非回环）
    if is_management_panel && is_loopback_ip(&normalized) {
        return IpAccessDecision::Allow;
    }

    // 1. 黑名单优先检查
    for rule in &cache.blacklist {
        if let Some(exp) = rule.expires_at {
            if exp > 0 && exp <= now {
                continue;
            }
        }
        if rule.network.contains(&normalized) {
            let reason = rule
                .reason
                .clone()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| format!("Matched blacklist rule {}", rule.pattern));
            return IpAccessDecision::Block {
                reason,
                message: cache.config.block_message.clone(),
            };
        }
    }

    // 2. 白名单模式检查
    if cache.config.whitelist_mode {
        let matched = cache
            .whitelist
            .iter()
            .any(|rule| rule.network.contains(&normalized));
        if !matched {
            return IpAccessDecision::Block {
                reason: "Not in IP whitelist".to_string(),
                message: cache.config.block_message.clone(),
            };
        }
    }

    IpAccessDecision::Allow
}

pub fn cached_geo(ip: &str) -> Option<IpGeoInfo> {
    let normalized = normalize_ip_string(ip);
    cache_slot()
        .read()
        .ok()
        .and_then(|c| c.geo_cache.get(&normalized).cloned())
}

pub fn cached_country(ip: &str) -> Option<String> {
    cached_geo(ip).and_then(|g| format_geo_location(&g))
}

/// 异步记录访问日志，并在需要时后台解析 GeoIP（绝不阻塞请求热路径）。
pub fn record_access_async(entry: NewIpAccessLog) {
    let cfg = current_config();
    if !cfg.ip_logging_enabled && !entry.is_blocked {
        return;
    }
    let ip = normalize_ip_string(&entry.ip);
    if entry.is_blocked && should_throttle_blocked_log(&ip, entry.timestamp) {
        return;
    }
    let known_geo = cached_geo(&ip);
    let known_country = known_geo.as_ref().and_then(format_geo_location);
    let needs_portrait_upgrade = known_geo
        .as_ref()
        .map(|g| g.isp.is_none() && g.risk_score.is_none())
        .unwrap_or(true);
    let should_lookup_geo =
        cfg.geo_lookup_enabled && needs_portrait_upgrade && !is_loopback_ip(&ip) && !is_private_ip(&ip);

    let Some(db) = current_db() else {
        return;
    };

    tokio::spawn(async move {
        let retention_days = current_config().retention_days;
        let write_seq = LOG_WRITE_COUNT.fetch_add(1, Ordering::Relaxed);
        let _ = tokio::task::spawn_blocking(move || {
            let _ = db.with_mut(|conn| -> rusqlite::Result<()> {
                conn.execute(
                    "INSERT INTO ip_access_logs
                     (ip, timestamp, method, path, status, duration_ms, user_agent, api_key_masked, country, is_blocked, block_reason)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                    params![
                        ip,
                        entry.timestamp,
                        entry.method,
                        entry.path,
                        entry.status,
                        entry.duration_ms,
                        entry.user_agent,
                        entry.api_key_masked,
                        known_country,
                        if entry.is_blocked { 1 } else { 0 },
                        entry.block_reason,
                    ],
                )?;
                if retention_days > 0 && write_seq % 200 == 0 {
                    let cutoff = chrono::Utc::now().timestamp() - (retention_days as i64) * 86_400;
                    let _ = conn.execute(
                        "DELETE FROM ip_access_logs WHERE timestamp < ?1",
                        params![cutoff],
                    );
                }
                Ok(())
            });
        })
        .await;

        if should_lookup_geo {
            maybe_lookup_geo_background(normalize_ip_string(&entry.ip)).await;
        }
    });
}

fn is_private_ip(ip_str: &str) -> bool {
    let Ok(ip) = ip_str.parse::<std::net::IpAddr>() else {
        return true;
    };
    match ip {
        std::net::IpAddr::V4(v4) => {
            v4.is_private() || v4.is_loopback() || v4.is_link_local() || v4.is_unspecified()
        }
        std::net::IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_unique_local()
                || v6.is_unicast_link_local()
        }
    }
}

async fn maybe_lookup_geo_background(ip: String) {
    {
        let Ok(mut inflight) = geo_inflight_slot().write() else {
            return;
        };
        if !inflight.insert(ip.clone()) {
            return;
        }
    }

    let geo_opt = fetch_geo_portrait_or_fallback(&ip).await;

    if let Ok(mut inflight) = geo_inflight_slot().write() {
        inflight.remove(&ip);
    }

    let Some(geo) = geo_opt else {
        return;
    };

    if let Ok(mut cache) = cache_slot().write() {
        if cache.geo_cache.len() >= GEO_CACHE_MAX_ENTRIES {
            cache.geo_cache.clear();
        }
        cache.geo_cache.insert(ip.clone(), geo.clone());
    }

    let location_label = format_geo_location(&geo);
    let geo_json = serde_json::to_string(&geo).unwrap_or_default();

    if let Some(db) = current_db() {
        let now = chrono::Utc::now().timestamp();
        let _ = tokio::task::spawn_blocking(move || {
            let _ = db.with_mut(|conn| -> rusqlite::Result<()> {
                conn.execute(
                    "INSERT INTO ip_geo (ip, geo_info_json, updated_at) VALUES (?1, ?2, ?3)
                     ON CONFLICT(ip) DO UPDATE SET geo_info_json = excluded.geo_info_json, updated_at = excluded.updated_at",
                    params![ip, geo_json, now],
                )?;
                if let Some(loc) = location_label {
                    conn.execute(
                        "UPDATE ip_access_logs SET country = ?1 WHERE ip = ?2",
                        params![loc, ip],
                    )?;
                }
                Ok(())
            });
        })
        .await;
    }
}

fn is_meaningful_scene(scene: &str) -> bool {
    let s = scene.trim();
    !s.is_empty() && s != "普通" && s != "未知" && s != "--" && s != "-"
}

/// 优先使用百度安全 IP 画像接口（`qifu.baidu.com`，与 Antigravity-Manager 同款），失败时回退到 ip-api.com。
async fn fetch_geo_portrait_or_fallback(ip: &str) -> Option<IpGeoInfo> {
    const BAIDU_QIFU_URL: &str = "https://qifu.baidu.com/api/v1/ip-portrait/brief-info";
    const BAIDU_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

    let client = GEO_HTTP_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    });

    // 1. 百度安全 IP 画像接口
    if let Ok(url) = reqwest::Url::parse_with_params(BAIDU_QIFU_URL, &[("ip", ip)]) {
        if let Ok(resp) = client
            .get(url)
            .header("Referer", "https://qifu.baidu.com/")
            .header("User-Agent", BAIDU_UA)
            .send()
            .await
        {
            if let Ok(json) = resp.json::<serde_json::Value>().await {
                if json.get("code").and_then(|c| c.as_i64()) == Some(200) {
                    if let Some(data) = json.get("data").filter(|d| d.is_object()) {
                        let get_str = |key: &str| -> Option<String> {
                            data.get(key)
                                .and_then(|v| v.as_str())
                                .map(str::trim)
                                .filter(|s| !s.is_empty())
                                .map(str::to_string)
                        };
                        let country = get_str("country");
                        let region = get_str("province");
                        let city = get_str("city");
                        let isp = get_str("isp");
                        let scene = get_str("scene").filter(|s| is_meaningful_scene(s));
                        let risk_score = get_str("risk_score");

                        let mut risk_labels: Vec<String> = Vec::new();
                        if let Some(cats) = data.get("security_risks").and_then(|v| v.as_object()) {
                            for items in cats.values().filter_map(|v| v.as_array()) {
                                for item in items {
                                    if let Some(subs) =
                                        item.get("subItems").and_then(|v| v.as_array())
                                    {
                                        for sub in subs.iter().filter_map(|v| v.as_str()) {
                                            let s = sub.trim();
                                            if !s.is_empty() && !risk_labels.iter().any(|l| l == s)
                                            {
                                                risk_labels.push(s.to_string());
                                            }
                                        }
                                    }
                                    if let Some(lbl) = item.get("label").and_then(|v| v.as_str()) {
                                        let s = lbl.trim();
                                        if !s.is_empty() && !risk_labels.iter().any(|l| l == s) {
                                            risk_labels.push(s.to_string());
                                        }
                                    }
                                }
                            }
                        }

                        if country.is_some() || region.is_some() || city.is_some() || isp.is_some()
                        {
                            return Some(IpGeoInfo {
                                country,
                                region,
                                city,
                                isp,
                                scene,
                                risk_score,
                                risk_detail: if risk_labels.is_empty() {
                                    None
                                } else {
                                    Some(risk_labels.join("、"))
                                },
                            });
                        }
                    }
                }
            }
        }
    }

    // 2. Fallback: ip-api.com
    let ipapi_url = format!(
        "http://ip-api.com/json/{}?lang=zh-CN&fields=status,country,regionName,city,isp",
        ip
    );
    if let Ok(resp) = client.get(&ipapi_url).send().await {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            if json.get("status").and_then(|s| s.as_str()) == Some("success") {
                let get_str = |key: &str| -> Option<String> {
                    json.get(key)
                        .and_then(|v| v.as_str())
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                };
                let geo = IpGeoInfo {
                    country: get_str("country"),
                    region: get_str("regionName"),
                    city: get_str("city"),
                    isp: get_str("isp"),
                    ..Default::default()
                };
                if geo.country.is_some() || geo.region.is_some() || geo.city.is_some() {
                    return Some(geo);
                }
            }
        }
    }

    None
}

/// 「仅看外网」SQL 条件：排除回环与内网地址（日志写入前 IP 已经 `normalize_ip_string` 规范化为小写标准形式）。
/// 与 [`is_private_ip`] + [`is_loopback_ip`] 保持同一口径：IPv4 回环/私网/链路本地/未指定、IPv6 回环/未指定/ULA/链路本地。
const EXTERNAL_IP_SQL: &str = "ip NOT IN ('127.0.0.1', '::1', 'localhost', '0.0.0.0', '::') \
    AND ip NOT GLOB '127.*' AND ip NOT GLOB '10.*' AND ip NOT GLOB '192.168.*' AND ip NOT GLOB '169.254.*' \
    AND NOT (ip GLOB '172.1[6-9].*' OR ip GLOB '172.2[0-9].*' OR ip GLOB '172.3[01].*') \
    AND ip NOT GLOB 'fc*' AND ip NOT GLOB 'fd*' AND ip NOT GLOB 'fe[89ab]*'";

pub fn get_ip_access_logs(
    limit: usize,
    offset: usize,
    search: Option<&str>,
    blocked_only: bool,
    external_only: bool,
) -> Result<(Vec<IpAccessLog>, i64), String> {
    let Some(db) = current_db() else {
        return Ok((Vec::new(), 0));
    };

    db.with(|conn| -> rusqlite::Result<(Vec<IpAccessLog>, i64)> {
        let mut conditions = Vec::new();
        let mut bind_values: Vec<rusqlite::types::Value> = Vec::new();

        if blocked_only {
            conditions.push("is_blocked = 1".to_string());
        }
        if external_only {
            conditions.push(EXTERNAL_IP_SQL.to_string());
        }
        if let Some(q) = search.map(str::trim).filter(|s| !s.is_empty()) {
            let pattern = format!("%{}%", q);
            conditions.push("(ip LIKE ? OR path LIKE ? OR block_reason LIKE ? OR country LIKE ?)".to_string());
            for _ in 0..4 {
                bind_values.push(rusqlite::types::Value::Text(pattern.clone()));
            }
        }

        let where_clause = if conditions.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conditions.join(" AND "))
        };

        let count_sql = format!("SELECT COUNT(*) FROM ip_access_logs {}", where_clause);
        let total: i64 = conn.query_row(
            &count_sql,
            rusqlite::params_from_iter(bind_values.iter()),
            |row| row.get(0),
        )?;

        let query_sql = format!(
            "SELECT id, ip, timestamp, method, path, status, duration_ms, user_agent, api_key_masked, country, is_blocked, block_reason
             FROM ip_access_logs {}
             ORDER BY timestamp DESC, id DESC
             LIMIT ? OFFSET ?",
            where_clause
        );
        bind_values.push(rusqlite::types::Value::Integer(limit as i64));
        bind_values.push(rusqlite::types::Value::Integer(offset as i64));

        let mut stmt = conn.prepare(&query_sql)?;
        let mut rows = stmt
            .query_map(rusqlite::params_from_iter(bind_values.iter()), |row| {
                Ok(IpAccessLog {
                    id: row.get(0)?,
                    ip: row.get(1)?,
                    timestamp: row.get(2)?,
                    method: row.get(3)?,
                    path: row.get(4)?,
                    status: row.get(5)?,
                    duration_ms: row.get(6)?,
                    user_agent: row.get(7)?,
                    api_key_masked: row.get(8)?,
                    api_key_name: None,
                    country: row.get(9)?,
                    geo: None,
                    is_blocked: row.get::<_, i32>(10)? != 0,
                    block_reason: row.get(11)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut upgrade_ips: Vec<String> = Vec::new();
        let geo_enabled = current_config().geo_lookup_enabled;
        if let Ok(cache) = cache_slot().read() {
            for row in &mut rows {
                let norm = normalize_ip_string(&row.ip);
                let mut needs_upgrade = true;
                if let Some(geo) = cache.geo_cache.get(&norm) {
                    row.geo = Some(geo.clone());
                    if row.country.as_deref().map(str::trim).unwrap_or("").is_empty() {
                        row.country = format_geo_location(geo);
                    }
                    needs_upgrade = geo.isp.is_none() && geo.risk_score.is_none();
                }
                if geo_enabled
                    && needs_upgrade
                    && upgrade_ips.len() < 10
                    && !is_loopback_ip(&norm)
                    && !is_private_ip(&norm)
                    && !upgrade_ips.contains(&norm)
                {
                    upgrade_ips.push(norm);
                }
            }
        }

        if !upgrade_ips.is_empty() {
            if let Ok(handle) = tokio::runtime::Handle::try_current() {
                for ip in upgrade_ips {
                    handle.spawn(maybe_lookup_geo_background(ip));
                }
            }
        }

        let key_names: Vec<(String, String, String)> = crate::server::core::api_keys::list()
            .into_iter()
            .filter(|k| !k.name.trim().is_empty())
            .map(|k| {
                let m6 = crate::server::core::api_keys::mask(&k.key);
                let chars: Vec<char> = k.key.chars().collect();
                let m4 = if chars.len() > 8 {
                    let p: String = chars[..4].iter().collect();
                    let s: String = chars[chars.len() - 4..].iter().collect();
                    format!("{p}...{s}")
                } else {
                    "****".to_string()
                };
                (m6, m4, k.name.trim().to_string())
            })
            .collect();
        if !key_names.is_empty() {
            for row in &mut rows {
                if let Some(masked) = row.api_key_masked.as_deref() {
                    if let Some((_, _, name)) = key_names
                        .iter()
                        .find(|(m6, m4, _)| m6 == masked || m4 == masked)
                    {
                        row.api_key_name = Some(name.clone());
                    }
                }
            }
        }

        Ok((rows, total))
    })
    .ok_or_else(|| "数据库不可用".to_string())?
    .map_err(|e| e.to_string())
}

pub fn clear_ip_access_logs() -> Result<usize, String> {
    let Some(db) = current_db() else {
        return Ok(0);
    };
    db.with_mut(|conn| conn.execute("DELETE FROM ip_access_logs", []))
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())
}

pub fn get_security_stats() -> Result<IpSecurityStats, String> {
    let Some(db) = current_db() else {
        return Ok(IpSecurityStats {
            total_requests: 0,
            blocked_requests: 0,
            unique_ips: 0,
            blacklist_count: 0,
            whitelist_count: 0,
            top_ips: Vec::new(),
        });
    };

    db.with(|conn| -> rusqlite::Result<IpSecurityStats> {
        let total_requests: i64 =
            conn.query_row("SELECT COUNT(*) FROM ip_access_logs", [], |r| r.get(0))?;
        let blocked_requests: i64 = conn.query_row(
            "SELECT COUNT(*) FROM ip_access_logs WHERE is_blocked = 1",
            [],
            |r| r.get(0),
        )?;
        let unique_ips: i64 = conn.query_row(
            "SELECT COUNT(DISTINCT ip) FROM ip_access_logs",
            [],
            |r| r.get(0),
        )?;
        let blacklist_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM ip_blacklist WHERE is_active = 1",
            [],
            |r| r.get(0),
        )?;
        let whitelist_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM ip_whitelist WHERE is_active = 1",
            [],
            |r| r.get(0),
        )?;

        // TOP IP 画像只面向公网来源：与「仅看外网」同口径，回环与内网地址不进榜。
        let top_ips_sql = format!(
            "SELECT ip,
                    COUNT(*) as cnt,
                    SUM(CASE WHEN is_blocked = 1 THEN 1 ELSE 0 END) as blocked_cnt,
                    MAX(timestamp) as last_seen,
                    MAX(country) as country
             FROM ip_access_logs
             WHERE {EXTERNAL_IP_SQL}
             GROUP BY ip
             ORDER BY cnt DESC
             LIMIT 10"
        );
        let mut stmt = conn.prepare(&top_ips_sql)?;
        let mut top_ips = stmt
            .query_map([], |row| {
                Ok(IpRankingEntry {
                    ip: row.get(0)?,
                    count: row.get(1)?,
                    blocked_count: row.get(2)?,
                    last_seen: row.get(3)?,
                    country: row.get(4)?,
                    geo: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        if let Ok(cache) = cache_slot().read() {
            for item in &mut top_ips {
                let norm = normalize_ip_string(&item.ip);
                if let Some(geo) = cache.geo_cache.get(&norm) {
                    item.geo = Some(geo.clone());
                    if item.country.as_deref().map(str::trim).unwrap_or("").is_empty() {
                        item.country = format_geo_location(geo);
                    }
                }
            }
        }

        Ok(IpSecurityStats {
            total_requests,
            blocked_requests,
            unique_ips,
            blacklist_count,
            whitelist_count,
            top_ips,
        })
    })
    .ok_or_else(|| "数据库不可用".to_string())?
    .map_err(|e| e.to_string())
}

pub fn get_blacklist() -> Result<Vec<IpBlacklistEntry>, String> {
    let Some(db) = current_db() else {
        return Ok(Vec::new());
    };
    db.with(|conn| -> rusqlite::Result<Vec<IpBlacklistEntry>> {
        let mut stmt = conn.prepare(
            "SELECT id, ip_pattern, reason, added_by, created_at, expires_at, is_active
             FROM ip_blacklist
             ORDER BY created_at DESC",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(IpBlacklistEntry {
                    id: row.get(0)?,
                    ip_pattern: row.get(1)?,
                    reason: row.get(2)?,
                    added_by: row.get(3)?,
                    created_at: row.get(4)?,
                    expires_at: row.get(5)?,
                    is_active: row.get::<_, i32>(6)? != 0,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
    .ok_or_else(|| "数据库不可用".to_string())?
    .map_err(|e| e.to_string())
}

pub fn add_to_blacklist(
    ip_pattern: &str,
    reason: Option<String>,
    expires_at: Option<i64>,
) -> Result<IpBlacklistEntry, String> {
    let normalized = normalize_ip_pattern(ip_pattern)?;
    let now = chrono::Utc::now().timestamp();
    let id = next_rule_id("bl");

    if let Some(db) = current_db() {
        db.with_mut(|conn| -> rusqlite::Result<()> {
            conn.execute(
                "INSERT INTO ip_blacklist (id, ip_pattern, reason, added_by, created_at, expires_at, is_active)
                 VALUES (?1, ?2, ?3, 'manual', ?4, ?5, 1)
                 ON CONFLICT(ip_pattern) DO UPDATE SET
                    id = excluded.id,
                    created_at = excluded.created_at,
                    reason = excluded.reason,
                    expires_at = excluded.expires_at,
                    is_active = 1",
                params![id, normalized, reason, now, expires_at],
            )?;
            Ok(())
        })
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    }

    reload_runtime_cache();
    logging::log(
        "[Security]",
        &format!(
            "已添加 IP 黑名单规则: {}{}",
            normalized,
            reason
                .as_deref()
                .map(|r| format!(" ({r})"))
                .unwrap_or_default()
        ),
    );

    Ok(IpBlacklistEntry {
        id,
        ip_pattern: normalized,
        reason,
        added_by: "manual".to_string(),
        created_at: now,
        expires_at,
        is_active: true,
    })
}

pub fn remove_from_blacklist(id: &str) -> Result<bool, String> {
    let Some(db) = current_db() else {
        return Ok(false);
    };
    let affected = db
        .with_mut(|conn| conn.execute("DELETE FROM ip_blacklist WHERE id = ?1", params![id]))
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    reload_runtime_cache();
    Ok(affected > 0)
}

pub fn clear_blacklist() -> Result<usize, String> {
    let Some(db) = current_db() else {
        return Ok(0);
    };
    let affected = db
        .with_mut(|conn| conn.execute("DELETE FROM ip_blacklist", []))
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    reload_runtime_cache();
    Ok(affected)
}

pub fn get_whitelist() -> Result<Vec<IpWhitelistEntry>, String> {
    let Some(db) = current_db() else {
        return Ok(Vec::new());
    };
    db.with(|conn| -> rusqlite::Result<Vec<IpWhitelistEntry>> {
        let mut stmt = conn.prepare(
            "SELECT id, ip_pattern, description, created_at, is_active
             FROM ip_whitelist
             ORDER BY created_at DESC",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(IpWhitelistEntry {
                    id: row.get(0)?,
                    ip_pattern: row.get(1)?,
                    description: row.get(2)?,
                    created_at: row.get(3)?,
                    is_active: row.get::<_, i32>(4)? != 0,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
    .ok_or_else(|| "数据库不可用".to_string())?
    .map_err(|e| e.to_string())
}

pub fn add_to_whitelist(
    ip_pattern: &str,
    description: Option<String>,
) -> Result<IpWhitelistEntry, String> {
    let normalized = normalize_ip_pattern(ip_pattern)?;
    let now = chrono::Utc::now().timestamp();
    let id = next_rule_id("wl");

    if let Some(db) = current_db() {
        db.with_mut(|conn| -> rusqlite::Result<()> {
            conn.execute(
                "INSERT INTO ip_whitelist (id, ip_pattern, description, created_at, is_active)
                 VALUES (?1, ?2, ?3, ?4, 1)
                 ON CONFLICT(ip_pattern) DO UPDATE SET
                    id = excluded.id,
                    created_at = excluded.created_at,
                    description = excluded.description,
                    is_active = 1",
                params![id, normalized, description, now],
            )?;
            Ok(())
        })
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    }

    reload_runtime_cache();
    logging::log("[Security]", &format!("已添加 IP 白名单规则: {}", normalized));

    Ok(IpWhitelistEntry {
        id,
        ip_pattern: normalized,
        description,
        created_at: now,
        is_active: true,
    })
}

pub fn remove_from_whitelist(id: &str) -> Result<bool, String> {
    let Some(db) = current_db() else {
        return Ok(false);
    };
    let affected = db
        .with_mut(|conn| conn.execute("DELETE FROM ip_whitelist WHERE id = ?1", params![id]))
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    reload_runtime_cache();
    Ok(affected > 0)
}

pub fn clear_whitelist() -> Result<usize, String> {
    let Some(db) = current_db() else {
        return Ok(0);
    };
    let affected = db
        .with_mut(|conn| conn.execute("DELETE FROM ip_whitelist", []))
        .ok_or_else(|| "数据库不可用".to_string())?
        .map_err(|e| e.to_string())?;
    reload_runtime_cache();
    Ok(affected)
}

fn load_config_from_db() -> Option<SecurityConfig> {
    let db = current_db()?;
    db.with(|conn| -> rusqlite::Result<Option<SecurityConfig>> {
        let raw: Option<String> = conn
            .query_row(
                "SELECT value FROM kv WHERE key = ?1",
                params![KV_SECURITY_CONFIG],
                |row| row.get(0),
            )
            .optional()?;
        Ok(raw.and_then(|s| serde_json::from_str::<SecurityConfig>(&s).ok()))
    })
    .and_then(|r| r.ok())
    .flatten()
}

fn load_active_blacklist_from_db() -> Vec<CachedRule> {
    let Some(db) = current_db() else {
        return Vec::new();
    };
    db.with(|conn| -> rusqlite::Result<Vec<CachedRule>> {
        let mut stmt = conn.prepare(
            "SELECT ip_pattern, reason, expires_at FROM ip_blacklist WHERE is_active = 1",
        )?;
        let rows = stmt
            .query_map([], |row| {
                let pattern: String = row.get(0)?;
                let reason: Option<String> = row.get(1)?;
                let expires_at: Option<i64> = row.get(2)?;
                Ok((pattern, reason, expires_at))
            })?
            .filter_map(|r| r.ok())
            .filter_map(|(pattern, reason, expires_at)| {
                IpNetwork::parse(&pattern).ok().map(|network| CachedRule {
                    pattern,
                    network,
                    reason,
                    expires_at,
                })
            })
            .collect();
        Ok(rows)
    })
    .and_then(|r| r.ok())
    .unwrap_or_default()
}

fn load_active_whitelist_from_db() -> Vec<CachedRule> {
    let Some(db) = current_db() else {
        return Vec::new();
    };
    db.with(|conn| -> rusqlite::Result<Vec<CachedRule>> {
        let mut stmt =
            conn.prepare("SELECT ip_pattern, description FROM ip_whitelist WHERE is_active = 1")?;
        let rows = stmt
            .query_map([], |row| {
                let pattern: String = row.get(0)?;
                let description: Option<String> = row.get(1)?;
                Ok((pattern, description))
            })?
            .filter_map(|r| r.ok())
            .filter_map(|(pattern, description)| {
                IpNetwork::parse(&pattern).ok().map(|network| CachedRule {
                    pattern,
                    network,
                    reason: description,
                    expires_at: None,
                })
            })
            .collect();
        Ok(rows)
    })
    .and_then(|r| r.ok())
    .unwrap_or_default()
}

fn load_geo_cache_from_db() -> HashMap<String, IpGeoInfo> {
    let Some(db) = current_db() else {
        return HashMap::new();
    };
    db.with(|conn| -> rusqlite::Result<HashMap<String, IpGeoInfo>> {
        let mut stmt = conn.prepare("SELECT ip, geo_info_json FROM ip_geo ORDER BY updated_at DESC LIMIT ?1")?;
        let map = stmt
            .query_map([GEO_CACHE_MAX_ENTRIES as i64], |row| {
                let ip: String = row.get(0)?;
                let raw: String = row.get(1)?;
                Ok((ip, parse_geo_cache_value(&raw)))
            })?
            .filter_map(|r| r.ok())
            .collect();
        Ok(map)
    })
    .and_then(|r| r.ok())
    .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::server::db::Db;
    use tempfile::tempdir;

    #[test]
    fn test_blacklist_whitelist_and_loopback_exemption() {
        let dir = tempdir().unwrap();
        let db = Db::open(&dir.path().join("test_security.db")).unwrap();
        install(Some(db));

        // Add IPv4 CIDR to blacklist
        let entry = add_to_blacklist("203.0.113.0/24", Some("abusive".into()), None).unwrap();
        assert_eq!(entry.ip_pattern, "203.0.113.0/24");

        // Matched IP is blocked
        let d = check_ip_access("203.0.113.42", false);
        assert!(matches!(d, IpAccessDecision::Block { .. }));

        // Loopback is exempt by default
        assert_eq!(check_ip_access("127.0.0.1", false), IpAccessDecision::Allow);

        // Unmatched IP is allowed when whitelist_mode is false
        assert_eq!(check_ip_access("198.51.100.7", false), IpAccessDecision::Allow);

        // Enable whitelist mode
        let mut cfg = current_config();
        cfg.whitelist_mode = true;
        save_config(cfg).unwrap();

        assert!(matches!(
            check_ip_access("198.51.100.7", false),
            IpAccessDecision::Block { .. }
        ));

        add_to_whitelist("198.51.100.0/24", Some("office".into())).unwrap();
        assert_eq!(check_ip_access("198.51.100.7", false), IpAccessDecision::Allow);

        remove_from_blacklist(&entry.id).unwrap();
        assert_eq!(get_blacklist().unwrap().len(), 0);
    }

    #[test]
    fn external_only_filter_hides_loopback_and_lan_ips() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE ip_access_logs (id INTEGER PRIMARY KEY, ip TEXT NOT NULL);")
            .unwrap();
        let samples = [
            ("127.0.0.1", false),
            ("127.0.0.2", false),
            ("::1", false),
            ("::", false),
            ("localhost", false),
            ("0.0.0.0", false),
            ("192.168.110.150", false),
            ("10.0.0.8", false),
            ("172.16.0.1", false),
            ("172.31.255.254", false),
            ("169.254.1.1", false),
            ("fd12:3456::1", false),
            ("fe80::1", false),
            ("172.15.0.1", true),
            ("172.32.0.1", true),
            ("8.8.8.8", true),
            ("203.0.113.42", true),
            ("2408:8207::1", true),
        ];
        for (index, (ip, _)) in samples.iter().enumerate() {
            conn.execute(
                "INSERT INTO ip_access_logs (id, ip) VALUES (?1, ?2)",
                params![index as i64 + 1, ip],
            )
            .unwrap();
        }
        let sql = format!("SELECT ip FROM ip_access_logs WHERE {EXTERNAL_IP_SQL} ORDER BY id");
        let mut stmt = conn.prepare(&sql).unwrap();
        let kept: Vec<String> = stmt
            .query_map([], |row| row.get(0))
            .unwrap()
            .map(|row| row.unwrap())
            .collect();
        let expected: Vec<String> = samples
            .iter()
            .filter(|(_, external)| *external)
            .map(|(ip, _)| ip.to_string())
            .collect();
        assert_eq!(kept, expected);
        for (ip, external) in samples {
            let rust_external = !is_private_ip(ip) && !is_loopback_ip(ip);
            assert_eq!(rust_external, external, "SQL 与 Rust 外网判定不一致: {ip}");
        }
    }
}
