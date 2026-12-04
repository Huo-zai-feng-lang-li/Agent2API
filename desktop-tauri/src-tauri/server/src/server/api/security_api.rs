//! IP 安全监控、黑白名单、GeoIP 状态与 Cloudflare 隧道管理接口。

use axum::extract::{Path, Query};
use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::Json;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::server::core::cf_tunnel::{self, CfTunnelConfig};
use crate::server::core::security_store::{self, SecurityConfig};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogsQuery {
    #[serde(default = "default_limit")]
    pub limit: usize,
    #[serde(default)]
    pub offset: usize,
    pub search: Option<String>,
    #[serde(default)]
    pub blocked_only: bool,
    #[serde(default)]
    pub external_only: bool,
}

fn default_limit() -> usize {
    50
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddBlacklistBody {
    pub ip_pattern: String,
    pub reason: Option<String>,
    pub expires_at: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddWhitelistBody {
    pub ip_pattern: String,
    pub description: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityOverview {
    pub config: SecurityConfig,
    pub stats: security_store::IpSecurityStats,
    pub tunnel: cf_tunnel::CfTunnelStatus,
}

fn err_response(status: StatusCode, msg: impl Into<String>) -> axum::response::Response {
    (status, Json(json!({ "error": msg.into() }))).into_response()
}

pub async fn get_status() -> impl IntoResponse {
    let config = security_store::current_config();
    let stats = match security_store::get_security_stats() {
        Ok(s) => s,
        Err(e) => return err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    };
    let tunnel = cf_tunnel::manager().status().await;
    Json(SecurityOverview {
        config,
        stats,
        tunnel,
    })
    .into_response()
}

pub async fn get_logs(Query(q): Query<LogsQuery>) -> impl IntoResponse {
    let limit = q.limit.clamp(1, 500);
    match security_store::get_ip_access_logs(
        limit,
        q.offset,
        q.search.as_deref(),
        q.blocked_only,
        q.external_only,
    ) {
        Ok((logs, total)) => Json(json!({ "logs": logs, "total": total })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn clear_logs() -> impl IntoResponse {
    match security_store::clear_ip_access_logs() {
        Ok(deleted) => Json(json!({ "ok": true, "deleted": deleted })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn get_stats() -> impl IntoResponse {
    match security_store::get_security_stats() {
        Ok(stats) => Json(stats).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn get_blacklist() -> impl IntoResponse {
    match security_store::get_blacklist() {
        Ok(entries) => Json(json!({ "entries": entries })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn add_blacklist(Json(body): Json<AddBlacklistBody>) -> impl IntoResponse {
    match security_store::add_to_blacklist(&body.ip_pattern, body.reason, body.expires_at) {
        Ok(entry) => (StatusCode::CREATED, Json(json!({ "entry": entry }))).into_response(),
        Err(e) => err_response(StatusCode::BAD_REQUEST, e),
    }
}

pub async fn remove_blacklist(Path(id): Path<String>) -> impl IntoResponse {
    match security_store::remove_from_blacklist(&id) {
        Ok(removed) => Json(json!({ "ok": removed })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn clear_blacklist() -> impl IntoResponse {
    match security_store::clear_blacklist() {
        Ok(deleted) => Json(json!({ "ok": true, "deleted": deleted })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn get_whitelist() -> impl IntoResponse {
    match security_store::get_whitelist() {
        Ok(entries) => Json(json!({ "entries": entries })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn add_whitelist(Json(body): Json<AddWhitelistBody>) -> impl IntoResponse {
    match security_store::add_to_whitelist(&body.ip_pattern, body.description) {
        Ok(entry) => (StatusCode::CREATED, Json(json!({ "entry": entry }))).into_response(),
        Err(e) => err_response(StatusCode::BAD_REQUEST, e),
    }
}

pub async fn remove_whitelist(Path(id): Path<String>) -> impl IntoResponse {
    match security_store::remove_from_whitelist(&id) {
        Ok(removed) => Json(json!({ "ok": removed })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn clear_whitelist() -> impl IntoResponse {
    match security_store::clear_whitelist() {
        Ok(deleted) => Json(json!({ "ok": true, "deleted": deleted })).into_response(),
        Err(e) => err_response(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

pub async fn get_config() -> impl IntoResponse {
    Json(security_store::current_config()).into_response()
}

pub async fn save_config(Json(body): Json<SecurityConfig>) -> impl IntoResponse {
    match security_store::save_config(body) {
        Ok(cfg) => Json(cfg).into_response(),
        Err(e) => err_response(StatusCode::BAD_REQUEST, e),
    }
}

pub async fn get_tunnel() -> impl IntoResponse {
    Json(cf_tunnel::manager().status().await).into_response()
}

pub async fn save_tunnel(Json(body): Json<CfTunnelConfig>) -> impl IntoResponse {
    match cf_tunnel::manager().save_config(body).await {
        Ok(_cfg) => Json(cf_tunnel::manager().status().await).into_response(),
        Err(e) => err_response(StatusCode::BAD_REQUEST, e),
    }
}

pub async fn start_tunnel() -> impl IntoResponse {
    match cf_tunnel::manager().start().await {
        Ok(status) => Json(status).into_response(),
        Err(e) => err_response(StatusCode::BAD_REQUEST, e),
    }
}

pub async fn stop_tunnel() -> impl IntoResponse {
    Json(cf_tunnel::manager().stop().await).into_response()
}
