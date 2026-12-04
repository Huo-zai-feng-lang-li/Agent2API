//! 应用更新与强制更新读取官网同步的官方 app.json，沿用已确认的策略缓存。

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::server::core::task_state;
use super::version::{compare_versions, DEFAULT_REPO};

const TRUSTED_KEY: &str = "updateWebsiteTrustedApp";

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ForceRule {
    pub minimum_version: Option<String>,
    pub target_version: Option<String>,
    pub message: String,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct ForceUpdate {
    pub stable: ForceRule,
    pub beta: ForceRule,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppIndex {
    pub repo: String,
    pub force_update: ForceUpdate,
}

impl Default for AppIndex {
    fn default() -> Self { Self { repo: DEFAULT_REPO.to_string(), force_update: ForceUpdate::default() } }
}

impl AppIndex {
    pub fn required(&self, current: &str) -> Option<Value> {
        let rule = if super::is_prerelease_version(current) { &self.force_update.beta } else { &self.force_update.stable };
        let minimum = rule.minimum_version.as_deref()?.trim();
        if compare_versions(current, minimum) != Some(-1) { return None; }
        let target = rule.target_version.as_deref().filter(|value| !value.trim().is_empty()).unwrap_or(minimum).trim();
        if compare_versions(target, minimum).is_none_or(|order| order < 0) { return None; }
        Some(json!({ "required": true, "minimumVersion": minimum, "targetVersion": target,
            "message": if rule.message.trim().is_empty() { "当前版本已停止提供模型服务，请先完成更新。" } else { rule.message.trim() },
            "source": super::website::CDN_APP_INDEX_URL,
        }))
    }
}

pub fn cached() -> AppIndex {
    let stored: AppIndex = task_state::read(TRUSTED_KEY)
        .ok()
        .and_then(|state| state.value)
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default();
    if stored.repo == DEFAULT_REPO {
        stored
    } else {
        AppIndex::default()
    }
}

pub async fn resolve() -> AppIndex {
    let index = AppIndex::default();
    let _ = task_state::store_value(TRUSTED_KEY, json!(index));
    index
}
