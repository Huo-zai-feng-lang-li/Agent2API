//! ALTCHA 机器人校验（proof-of-work，协议见 https://altcha.org；用法照
//! OmniProxy：登录 / 注册前必须先解一道题，服务端验签 + 防重放）。
//!
//! ── 它防什么 ────────────────────────────────────────────────
//! `POST /api/panel/login` 与 `/api/panel/setup` 是公开的认证边界，脚本可以
//! 无限打：暴破密码、抢注管理员。失败锁定（access::ATTEMPTS）拦的是「同一
//! 来源高频失败」，换 IP 就绕开了。ALTCHA 补的是另一维：**每个请求必须先
//! 花一次算力**——登录页向网关领题、浏览器后台把答案算出来一起提交；脚本
//! 每试一个密码都要先领题再解一道哈希枚举，批量攻击从零成本变成逐请求
//! 成本。对真人完全无感：题目在页面加载时就算完了。
//!
//! ── 协议（SHA-256 模式）─────────────────────────────────────
//! 网关签发 challenge（JSON）：
//!   `algorithm = "SHA-256"`、`salt`（随机 hex）、
//!   `challenge = sha256(salt + number)` 的 hex（number 不下发，客户端枚举）、
//!   `maxnumber`（枚举上限）、
//!   `signature = HMAC-SHA256(secret, challenge字段)` —— 防伪造/篡改。
//! 客户端提交 payload（base64 的 JSON）：`{algorithm, challenge, number,
//! salt, signature}`。
//! 验证 = 签名一致 + `sha256(salt+number) == challenge` + **台账在案**
//! （这台服务器签发过的才有效，伪造的题直接拒）+ 未过期 + **用后即焚**
//! （同一个 payload 不能换第二个密码，防重放）。
//!
//! ── 密钥与状态 ──────────────────────────────────────────────
//! secret 首次使用时生成（32 字节 hex）落库（`kv` 的 `panelAltchaSecret`，
//! 见 `RESERVED_KV_KEYS`——**配置写入绝不能动它**），此后常驻；只经 HMAC
//! 使用，从不外发。台账（challenge → 过期时刻 + 签发来源）在内存：进程重启清空，
//! 重启窗口内已下发未用的 challenge 重放一次的风险由 10 分钟过期兜底 ——
//! 登录页拿到题到提交之间通常只有几秒。

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use hmac::{Hmac, Mac};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::server::access;
use crate::server::config;

const KV_SECRET_KEY: &str = "panelAltchaSecret";
/// challenge 有效期：登录页加载到提交的合理上限（OmniProxy 同款 10 分钟）
const CHALLENGE_TTL_MS: i64 = 10 * 60 * 1000;
/// 枚举上限量级：浏览器同步分批枚举 5–10 万次 SHA-256 在百毫秒到一秒级，
/// 对「每请求都要解一道」的脚本已是持续成本；再大只拖慢真人
const MAXNUMBER_MIN: u32 = 50_000;
const MAXNUMBER_MAX: u32 = 100_000;
/// 台账容量上限：忘清理也只占这点内存（每条 ~几十字节）
const STORE_CAP: usize = 4096;
/// 新题的**保护期**：签发未满这段时间的题不参与「腾位置」淘汰。
///
/// 登录页领题到提交通常只有几秒，两分钟足够覆盖慢手速与页面重试；保护期
/// 内一律不动，是因为这段时间里每一道题都可能是真人**正在解的那一道**。
const GRACE_MS: i64 = 2 * 60 * 1000;

/// 台账条目：过期时刻 + 签发来源。
///
/// 来源只用于「腾位置时先淘汰谁」，不参与验证 —— 验证只认 challenge 本身
/// （见 [`verify`]）。带上它是为了把刷题的代价限制在刷题者自己身上。
#[derive(Clone, Debug)]
struct Issued {
    /// 过期时刻（毫秒）
    expires_at: i64,
    /// 签发时的真实客户端 IP（见 `api::panel::client_ip`）
    source: IpAddr,
}

/// challenge → 台账条目。键就是 challenge 的 hex —— 台账只认
/// 「本服务器签发过的题」，客户端自造的题不在案，直接拒。
static STORE: OnceLock<Mutex<HashMap<String, Issued>>> = OnceLock::new();

fn store() -> &'static Mutex<HashMap<String, Issued>> {
    STORE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn sha256_hex(value: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(value.as_bytes());
    format!("{:x}", hasher.finalize())
}

fn hmac_hex(secret: &str, message: &str) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes())
        .expect("HMAC 接受任意长度的密钥");
    mac.update(message.as_bytes());
    format!("{:x}", mac.finalize().into_bytes())
}

/// 随机一个 `[min, max]` 区间的 u32（getrandom 的字节流取模）
fn random_range(min: u32, max: u32) -> u32 {
    let span = max - min + 1;
    let mut buf = [0u8; 4];
    getrandom::getrandom(&mut buf).expect("系统随机源不可用");
    min + (u32::from_le_bytes(buf) % span)
}

/// HMAC 签名密钥：库里没有就现场生成并落库（幂等：库不可用时退化为
/// 进程内随机 —— 桌面形态没有登录页，无所谓；headless 必有库）。
fn secret() -> String {
    let existing = access::kv_get(KV_SECRET_KEY);
    if let Some(value) = existing {
        return value;
    }
    let mut buf = [0u8; 32];
    getrandom::getrandom(&mut buf).expect("系统随机源不可用");
    let generated: String = buf.iter().map(|b| format!("{b:02x}")).collect();
    access::kv_put(KV_SECRET_KEY, &generated);
    generated
}

/// 机器人校验是否启用（设置页开关，默认开）。`local_panel` 决定读哪一端
/// 的开关（桌面壳恒 true、headless 恒 false，见 `config::captcha_enabled`）。
pub fn enabled(local_panel: bool) -> bool {
    config::current().captcha_enabled(local_panel)
}

/// 签发被拒的原因（端点据此选 400 / 429）。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum IssueError {
    /// 设置里关掉了人机验证。
    Disabled,
    /// 台账被保护期内的新题占满：判为刷题，**拒绝签发**，而不是牺牲别人
    /// 手里正在解的题。
    Busy,
}

/// 签发一道 challenge（登录页的 `GET /api/panel/captcha` 用）。
///
/// `source` 是调用方的真实客户端 IP，只用来决定「腾位置时先淘汰谁的题」。
pub fn challenge(local_panel: bool, source: IpAddr) -> Result<Value, IssueError> {
    if !enabled(local_panel) {
        return Err(IssueError::Disabled);
    }
    let salt = access::random_hex(12);
    let maxnumber = random_range(MAXNUMBER_MIN, MAXNUMBER_MAX);
    let number = random_range(0, maxnumber);
    let challenge_hex = sha256_hex(&format!("{salt}{number}"));
    let signature = hmac_hex(&secret(), &challenge_hex);

    {
        let mut table = match store().lock() {
            Ok(table) => table,
            Err(poisoned) => poisoned.into_inner(),
        };
        let now = now_ms();
        // 顺手清过期的
        table.retain(|_, issued| issued.expires_at > now);
        if !make_room(&mut table, source, now) {
            return Err(IssueError::Busy);
        }
        table.insert(
            challenge_hex.clone(),
            Issued { expires_at: now + CHALLENGE_TTL_MS, source },
        );
    }

    Ok(json!({
        "algorithm": "SHA-256",
        "challenge": challenge_hex,
        "maxnumber": maxnumber,
        "salt": salt,
        "signature": signature,
    }))
}

/// 验证登录 / 注册请求携带的 ALTCHA payload。
/// 失败返回给用户看的原因（端点原样转 400）。
pub fn verify(token: &str) -> Result<(), String> {
    let decoded = base64::Engine::decode(
        &base64::engine::general_purpose::STANDARD,
        token.trim(),
    )
    .or_else(|_| {
        base64::Engine::decode(&base64::engine::general_purpose::URL_SAFE, token.trim())
    })
    .map_err(|_| "机器人校验无效，请刷新页面重试".to_string())?;
    let parsed: Value = serde_json::from_slice(&decoded)
        .map_err(|_| "机器人校验无效，请刷新页面重试".to_string())?;

    let get = |field: &str| parsed.get(field).and_then(Value::as_str).unwrap_or("");
    let algorithm = get("algorithm");
    let challenge_field = get("challenge");
    let salt = get("salt");
    let signature = get("signature");
    let number = parsed.get("number").and_then(Value::as_u64);
    if algorithm != "SHA-256"
        || challenge_field.is_empty()
        || salt.is_empty()
        || number.is_none()
    {
        return Err("机器人校验无效，请刷新页面重试".to_string());
    }
    let number = number.unwrap();

    // 签名先验（防伪造 challenge），再验答案本身
    if !constant_time_eq(
        signature.as_bytes(),
        hmac_hex(&secret(), challenge_field).as_bytes(),
    ) {
        return Err("机器人校验无效，请刷新页面重试".to_string());
    }
    if !constant_time_eq(
        challenge_field.as_bytes(),
        sha256_hex(&format!("{salt}{number}")).as_bytes(),
    ) {
        return Err("机器人校验无效，请刷新页面重试".to_string());
    }

    // 台账：在案（本服务器签发）+ 未过期 + 用后即焚（防重放）
    let mut table = match store().lock() {
        Ok(table) => table,
        Err(poisoned) => poisoned.into_inner(),
    };
    match table.remove(challenge_field) {
        Some(issued) if issued.expires_at > now_ms() => Ok(()),
        _ => Err("机器人校验已过期，请刷新页面重试".to_string()),
    }
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// 台账满额时腾出位置，返回「能否签发」。
///
/// ── 为什么按来源先淘汰 ────────────────────────────────────────
/// 领题端点免鉴权，刷题零成本。旧实现满额时 `retain(|_, _| false)` 全清，
/// 任何匿名脚本刷满 4096 道就能让正在登录的真人提交时报「校验已过期」；
/// 只改成「淘汰最快到期的那几条」同样不行 —— 到期时刻随签发递增，真人的题
/// 一定比攻击者随后刷的旧，反而**第一个**被淘汰（实测该回归点必挂）。
///
/// 正确的取舍是让淘汰**跟着来源走**：台账满时先丢发起者自己签发的题，刷题
/// 者只会踩自己的题，别人手里正在解的题一道都不动；只有多方同时涌入、且
/// 全部还在保护期内（[`GRACE_MS`]）时才拒绝签发 —— 宁可让新来的稍后重试，
/// 也不销毁已经在解的那一道。
fn make_room(table: &mut HashMap<String, Issued>, source: IpAddr, now: i64) -> bool {
    // 保护期内最早签发的时刻：早于它（含）的题已经过了「正在解」的窗口
    let idle_before = now + CHALLENGE_TTL_MS - GRACE_MS;
    while table.len() >= STORE_CAP {
        let victim = oldest_key(table, |issued| issued.source == source)
            .or_else(|| oldest_key(table, |issued| issued.expires_at <= idle_before));
        match victim {
            Some(key) => {
                table.remove(&key);
            }
            // 满额且全是别人的新题：刷题特征，拒绝签发
            None => return false,
        }
    }
    true
}

/// 满足条件的最早到期条目（= 最早签发）。只做一次线性扫描，不克隆整表。
fn oldest_key(table: &HashMap<String, Issued>, pick: impl Fn(&Issued) -> bool) -> Option<String> {
    table
        .iter()
        .filter(|(_, issued)| pick(issued))
        .min_by_key(|(_, issued)| issued.expires_at)
        .map(|(key, _)| key.clone())
}

#[cfg(test)]
mod store_tests {
    use super::*;

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    fn put(table: &mut HashMap<String, Issued>, key: &str, expires_at: i64, source: &str) {
        table.insert(key.to_string(), Issued { expires_at, source: ip(source) });
    }

    /// 核心回归：单个来源把台账刷爆，**不能挤掉别的来源手里正在解的题**。
    ///
    /// 旧实现（满额清空 / 按到期淘汰）在这条上必挂：前者一道不剩，后者把
    /// 最早签发的受害者题先扔掉。
    #[test]
    fn flood_from_one_source_cannot_evict_others() {
        let now = now_ms();
        let mut table: HashMap<String, Issued> = HashMap::new();
        put(&mut table, "victim", now + CHALLENGE_TTL_MS, "203.0.113.9");

        let attacker = ip("198.51.100.7");
        for i in 0..(STORE_CAP * 2) {
            assert!(make_room(&mut table, attacker, now), "刷题者应当只消耗自己的配额");
            put(&mut table, &format!("flood-{i}"), now + CHALLENGE_TTL_MS, "198.51.100.7");
        }
        assert!(table.contains_key("victim"), "别人手里正在解的题不能被刷题挤掉");
        assert!(table.len() <= STORE_CAP, "在案条数必须被 STORE_CAP 限住");
    }

    /// 多方同时涌入、且全部在保护期内：拒绝签发，而不是删掉任何一道。
    #[test]
    fn all_fresh_pool_refuses_instead_of_dropping_tickets() {
        let now = now_ms();
        let mut table: HashMap<String, Issued> = HashMap::new();
        for i in 0..STORE_CAP {
            put(&mut table, &format!("fresh-{i}"), now + CHALLENGE_TTL_MS, &format!("10.0.{}.{}", i / 250, i % 250));
        }
        assert!(!make_room(&mut table, ip("203.0.113.9"), now));
        assert_eq!(table.len(), STORE_CAP, "拒绝签发时不得删改在案条目");
    }

    /// 过了保护期的闲置题可以回收，为新人腾位置。
    #[test]
    fn entries_beyond_grace_are_reclaimed() {
        let now = now_ms();
        let mut table: HashMap<String, Issued> = HashMap::new();
        // 5 分钟前签发：已过 2 分钟保护期
        for i in 0..STORE_CAP {
            put(&mut table, &format!("idle-{i}"), now + CHALLENGE_TTL_MS / 2, &format!("10.1.{}.{}", i / 250, i % 250));
        }
        assert!(make_room(&mut table, ip("203.0.113.9"), now));
        assert_eq!(table.len(), STORE_CAP - 1);
    }

    /// 淘汰后容量不超过上限（不会无界增长）。
    #[test]
    fn capacity_is_bounded() {
        let mut table: HashMap<String, Issued> = HashMap::new();
        let attacker = ip("198.51.100.7");
        for i in 0..(STORE_CAP + 5_000) {
            assert!(make_room(&mut table, attacker, 0));
            put(&mut table, &format!("c-{i}"), i as i64, "198.51.100.7");
        }
        assert!(table.len() <= STORE_CAP, "在案条数必须被 STORE_CAP 限住，实际 {}", table.len());
    }

    /// 未满时不淘汰任何条目。
    #[test]
    fn under_capacity_keeps_everything() {
        let mut table: HashMap<String, Issued> = HashMap::new();
        for i in 0..10 {
            put(&mut table, &format!("k-{i}"), i as i64, "203.0.113.9");
        }
        assert!(make_room(&mut table, ip("198.51.100.7"), now_ms()));
        assert_eq!(table.len(), 10);
    }
}

