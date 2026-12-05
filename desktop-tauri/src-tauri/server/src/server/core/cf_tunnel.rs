//! Cloudflare Tunnel (`cloudflared`) 生命周期管理。
//!
//! 解决场景：
//! - 搭配用户自有域名（如 `agent2api.ai95.indevs.in`）或临时 Quick Tunnel，替代直连暴露；
//! - 支持「随程序自启」开关；
//! - 程序/网关退出时必定清理并终止由本进程拉起的 `cloudflared` 子进程，防止 Windows 残留孤儿进程。

use std::collections::VecDeque;
use std::process::Stdio;
use std::sync::{Arc, OnceLock, RwLock};

use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

use crate::server::db::Db;
use crate::server::logging;

const KV_CF_TUNNEL_CONFIG: &str = "cfTunnelConfig";
const MAX_LOG_LINES: usize = 80;

static DB_HANDLE: OnceLock<RwLock<Option<Db>>> = OnceLock::new();
static MANAGER: OnceLock<Arc<CfTunnelManager>> = OnceLock::new();

fn db_slot() -> &'static RwLock<Option<Db>> {
    DB_HANDLE.get_or_init(|| RwLock::new(None))
}

fn current_db() -> Option<Db> {
    db_slot().read().ok().and_then(|g| g.clone())
}

pub fn manager() -> Arc<CfTunnelManager> {
    MANAGER
        .get_or_init(|| Arc::new(CfTunnelManager::new()))
        .clone()
}

pub fn install(db: Option<Db>, local_port: u16) {
    if let Ok(mut slot) = db_slot().write() {
        *slot = db;
    }
    let mgr = manager();
    mgr.set_local_port(local_port);
    if let Some(cfg) = load_config_from_db() {
        mgr.set_config_in_memory(cfg);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CfTunnelConfig {
    pub auto_start: bool,
    /// `"token"` | `"quick"`
    pub mode: String,
    pub tunnel_token: String,
    pub binary_path: String,
    pub local_url: String,
    pub custom_domain: String,
    pub extra_args: String,
}

impl Default for CfTunnelConfig {
    fn default() -> Self {
        Self {
            auto_start: false,
            mode: "token".to_string(),
            tunnel_token: String::new(),
            binary_path: "cloudflared".to_string(),
            local_url: String::new(),
            custom_domain: String::new(),
            extra_args: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CfTunnelStatus {
    pub state: String,
    pub pid: Option<u32>,
    pub public_url: Option<String>,
    pub binary_available: bool,
    pub last_error: Option<String>,
    pub started_at: Option<i64>,
    pub logs: Vec<String>,
    pub config: CfTunnelConfig,
}

struct RuntimeState {
    config: CfTunnelConfig,
    local_port: u16,
    state: String,
    pid: Option<u32>,
    public_url: Option<String>,
    last_error: Option<String>,
    started_at: Option<i64>,
    logs: VecDeque<String>,
    child: Option<Child>,
    generation: u64,
}

pub struct CfTunnelManager {
    inner: Mutex<RuntimeState>,
    config_cache: RwLock<CfTunnelConfig>,
}

impl CfTunnelManager {
    fn new() -> Self {
        Self {
            inner: Mutex::new(RuntimeState {
                config: CfTunnelConfig::default(),
                local_port: 3065,
                state: "stopped".to_string(),
                pid: None,
                public_url: None,
                last_error: None,
                started_at: None,
                logs: VecDeque::with_capacity(MAX_LOG_LINES),
                child: None,
                generation: 0,
            }),
            config_cache: RwLock::new(CfTunnelConfig::default()),
        }
    }

    fn set_local_port(&self, port: u16) {
        if let Ok(mut guard) = self.inner.try_lock() {
            guard.local_port = port;
        }
    }

    fn set_config_in_memory(&self, cfg: CfTunnelConfig) {
        if let Ok(mut c) = self.config_cache.write() {
            *c = cfg.clone();
        }
        if let Ok(mut guard) = self.inner.try_lock() {
            guard.config = cfg;
        }
    }

    pub fn current_config(&self) -> CfTunnelConfig {
        self.config_cache
            .read()
            .map(|c| c.clone())
            .unwrap_or_default()
    }

    pub async fn save_config(&self, mut cfg: CfTunnelConfig) -> Result<CfTunnelConfig, String> {
        cfg.mode = if cfg.mode.trim().eq_ignore_ascii_case("quick") {
            "quick".to_string()
        } else {
            "token".to_string()
        };
        cfg.binary_path = if cfg.binary_path.trim().is_empty() {
            "cloudflared".to_string()
        } else {
            cfg.binary_path.trim().to_string()
        };
        cfg.tunnel_token = cfg.tunnel_token.trim().to_string();
        cfg.local_url = cfg.local_url.trim().to_string();
        cfg.custom_domain = cfg.custom_domain.trim().to_string();
        cfg.extra_args = cfg.extra_args.trim().to_string();

        if let Some(db) = current_db() {
            let encoded = serde_json::to_string(&cfg).map_err(|e| e.to_string())?;
            db.with_mut(|conn| -> rusqlite::Result<()> {
                conn.execute(
                    "INSERT INTO kv (key, value) VALUES (?1, ?2)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    params![KV_CF_TUNNEL_CONFIG, encoded],
                )?;
                Ok(())
            })
            .ok_or_else(|| "数据库不可用".to_string())?
            .map_err(|e| e.to_string())?;
        }

        if let Ok(mut c) = self.config_cache.write() {
            *c = cfg.clone();
        }
        let mut guard = self.inner.lock().await;
        guard.config = cfg.clone();
        Ok(cfg)
    }

    pub async fn status(&self) -> CfTunnelStatus {
        let snap = {
            let mut guard = self.inner.lock().await;
            let _ = refresh_child_exit(&mut guard);
            let public_url = guard.public_url.clone().or_else(|| {
                let domain = guard.config.custom_domain.trim();
                if domain.is_empty() {
                    None
                } else if domain.starts_with("http://") || domain.starts_with("https://") {
                    Some(domain.to_string())
                } else {
                    Some(format!("https://{}", domain))
                }
            });
            (
                guard.state.clone(),
                guard.pid,
                public_url,
                guard.last_error.clone(),
                guard.started_at,
                guard.logs.iter().cloned().collect::<Vec<String>>(),
                guard.config.clone(),
            )
        };
        let bin_path = snap.6.binary_path.clone();
        let binary_available = tokio::task::spawn_blocking(move || check_binary_available(&bin_path))
            .await
            .unwrap_or(false);
        CfTunnelStatus {
            state: snap.0,
            pid: snap.1,
            public_url: snap.2,
            binary_available,
            last_error: snap.3,
            started_at: snap.4,
            logs: snap.5,
            config: snap.6,
        }
    }

    pub async fn maybe_autostart(self: &Arc<Self>, port: u16) {
        {
            let mut guard = self.inner.lock().await;
            guard.local_port = port;
            if !guard.config.auto_start {
                return;
            }
        }
        if let Err(err) = self.start().await {
            logging::log("[Tunnel]", &format!("⚠️ Cloudflare 隧道自启失败: {err}"));
        }
    }

    pub async fn start(self: &Arc<Self>) -> Result<CfTunnelStatus, String> {
        let (cfg, local_port, generation) = {
            let mut guard = self.inner.lock().await;
            let _ = refresh_child_exit(&mut guard);
            if guard.child.is_some() && guard.state == "running" {
                return Err("Cloudflare 隧道已在运行中".to_string());
            }
            if guard.config.mode == "token" && guard.config.tunnel_token.trim().is_empty() {
                return Err("请先配置 Cloudflare Tunnel Token，或切换为 Quick Tunnel 模式".to_string());
            }
            kill_child_if_any(&mut guard).await;
            guard.generation += 1;
            guard.logs.clear();
            guard.last_error = None;
            guard.public_url = None;
            guard.state = "starting".to_string();
            (guard.config.clone(), guard.local_port, guard.generation)
        };

        let bin = if cfg.binary_path.trim().is_empty() {
            "cloudflared"
        } else {
            cfg.binary_path.trim()
        };

        let mut cmd = Command::new(bin);
        cmd.stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        #[cfg(windows)]
        {
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        if cfg.mode == "quick" {
            let target_url = if cfg.local_url.trim().is_empty() {
                format!("http://127.0.0.1:{}", local_port)
            } else {
                cfg.local_url.trim().to_string()
            };
            cmd.arg("tunnel")
                .arg("--no-autoupdate")
                .arg("--url")
                .arg(&target_url);
        } else {
            cmd.arg("tunnel")
                .arg("--no-autoupdate")
                .arg("run")
                .arg("--token")
                .arg(cfg.tunnel_token.trim());
        }

        for extra in cfg.extra_args.split_whitespace() {
            if !extra.is_empty() {
                cmd.arg(extra);
            }
        }

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                let msg = format!("启动 `{}` 失败: {}", bin, e);
                let mut g = self.inner.lock().await;
                g.state = "error".to_string();
                g.last_error = Some(msg.clone());
                return Err(msg);
            }
        };

        let pid = child.id();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        {
            let mut guard = self.inner.lock().await;
            guard.child = Some(child);
            guard.pid = pid;
            guard.state = "running".to_string();
            guard.started_at = Some(chrono::Utc::now().timestamp());
        }

        logging::log(
            "[Tunnel]",
            &format!(
                "✅ Cloudflare 隧道已启动 (mode={}, pid={})",
                cfg.mode,
                pid.map(|p| p.to_string()).unwrap_or_else(|| "?".into())
            ),
        );

        if let Some(out) = stdout {
            let mgr = Arc::clone(self);
            tokio::spawn(async move {
                pump_output(mgr, generation, out).await;
            });
        }
        if let Some(err) = stderr {
            let mgr = Arc::clone(self);
            tokio::spawn(async move {
                pump_output(mgr, generation, err).await;
            });
        }

        Ok(self.status().await)
    }

    pub async fn stop(&self) -> CfTunnelStatus {
        let mut guard = self.inner.lock().await;
        let had_child = guard.child.is_some();
        kill_child_if_any(&mut guard).await;
        guard.state = "stopped".to_string();
        guard.pid = None;
        guard.started_at = None;
        if had_child {
            logging::log("[Tunnel]", "🛑 Cloudflare 隧道进程已停止");
        }
        drop(guard);
        self.status().await
    }
}

pub async fn stop_global() {
    if let Some(mgr) = MANAGER.get() {
        let _ = mgr.stop().await;
    }
}

async fn kill_child_if_any(guard: &mut RuntimeState) {
    if let Some(mut child) = guard.child.take() {
        let _ = child.kill().await;
        let _ = child.wait().await;
    }
}

fn refresh_child_exit(guard: &mut RuntimeState) -> bool {
    let Some(child) = guard.child.as_mut() else {
        return false;
    };
    match child.try_wait() {
        Ok(Some(status)) => {
            guard.child = None;
            guard.pid = None;
            guard.started_at = None;
            if status.success() {
                guard.state = "stopped".to_string();
            } else {
                guard.state = "error".to_string();
                guard.last_error = Some(format!("cloudflared 异常退出 ({})", status));
            }
            true
        }
        Ok(None) => false,
        Err(err) => {
            guard.child = None;
            guard.pid = None;
            guard.state = "error".to_string();
            guard.last_error = Some(err.to_string());
            true
        }
    }
}

async fn pump_output<R>(mgr: Arc<CfTunnelManager>, generation: u64, reader: R)
where
    R: tokio::io::AsyncRead + Unpin,
{
    let mut lines = BufReader::new(reader).lines();
    while let Ok(Some(line)) = lines.next_line().await {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut guard = mgr.inner.lock().await;
        if guard.generation != generation {
            break;
        }
        if guard.public_url.is_none() {
            if let Some(url) = extract_trycloudflare_url(trimmed) {
                guard.public_url = Some(url);
            }
        }
        if trimmed.contains("Registered tunnel connection") {
            guard.last_error = None;
        } else if (trimmed.contains(" ERR ")
            || trimmed.contains("Unauthorized:")
            || trimmed.contains("failed to "))
            && !is_transient_request_error(trimmed)
        {
            guard.last_error = Some(trimmed.to_string());
        }
        if guard.logs.len() >= MAX_LOG_LINES {
            guard.logs.pop_front();
        }
        guard.logs.push_back(trimmed.to_string());
    }
}

fn is_transient_request_error(line: &str) -> bool {
    let lower = line.to_ascii_lowercase();
    lower.contains("context canceled")
        || lower.contains("client disconnected")
        || lower.contains("request failed")
        || lower.contains("stream error")
        || lower.contains("incoming request ended")
        || lower.contains("broken pipe")
        || lower.contains("connection reset by peer")
}

fn extract_trycloudflare_url(line: &str) -> Option<String> {
    let idx = line.find("https://")?;
    let rest = &line[idx..];
    let end = rest
        .find(|c: char| c.is_whitespace() || c == '|' || c == '"' || c == '\'')
        .unwrap_or(rest.len());
    let candidate = &rest[..end];
    if candidate.contains(".trycloudflare.com") {
        Some(candidate.to_string())
    } else {
        None
    }
}

fn check_binary_available(bin: &str) -> bool {
    let target = if bin.trim().is_empty() {
        "cloudflared"
    } else {
        bin.trim()
    };
    let mut cmd = std::process::Command::new(target);
    cmd.arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.status().map(|s| s.success()).unwrap_or(false)
}

fn load_config_from_db() -> Option<CfTunnelConfig> {
    let db = current_db()?;
    db.with(|conn| -> rusqlite::Result<Option<CfTunnelConfig>> {
        let raw: Option<String> = conn
            .query_row(
                "SELECT value FROM kv WHERE key = ?1",
                params![KV_CF_TUNNEL_CONFIG],
                |row| row.get(0),
            )
            .optional()?;
        Ok(raw.and_then(|s| serde_json::from_str::<CfTunnelConfig>(&s).ok()))
    })
    .and_then(|r| r.ok())
    .flatten()
}
