/* eslint-disable */
// 本文件由 scripts/generate-assistant-operations.mjs 从 server/http.rs 生成，请勿手改。
// 重新生成：node scripts/generate-assistant-operations.mjs
export type GatewayOperationRisk = 'read' | 'write' | 'cost' | 'danger'
export type GatewayOperation = {
  id: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'ANY'
  path: string
  label: string
  scope: string
  risk: GatewayOperationRisk
  pathParams: Array<{ name: string; catchAll: boolean }>
}

export const GATEWAY_OPERATIONS: GatewayOperation[] = [
  {
    "id": "any_accounts",
    "method": "ANY",
    "path": "/api/accounts",
    "label": "ANY /api/accounts",
    "scope": "accounts",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_accounts_2",
    "method": "ANY",
    "path": "/api/accounts/",
    "label": "ANY /api/accounts/",
    "scope": "accounts",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_accounts_rest",
    "method": "ANY",
    "path": "/api/accounts/{*rest}",
    "label": "ANY /api/accounts/{*rest}",
    "scope": "accounts",
    "risk": "danger",
    "pathParams": [
      {
        "name": "rest",
        "catchAll": true
      }
    ]
  },
  {
    "id": "any_checkin_records",
    "method": "ANY",
    "path": "/api/checkin-records/",
    "label": "ANY /api/checkin-records/",
    "scope": "checkin-records",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_checkin_records_rest",
    "method": "ANY",
    "path": "/api/checkin-records/{*rest}",
    "label": "ANY /api/checkin-records/{*rest}",
    "scope": "checkin-records",
    "risk": "danger",
    "pathParams": [
      {
        "name": "rest",
        "catchAll": true
      }
    ]
  },
  {
    "id": "any_checkin_schedules",
    "method": "ANY",
    "path": "/api/checkin-schedules",
    "label": "ANY /api/checkin-schedules",
    "scope": "checkin-schedules",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_checkin_schedules_2",
    "method": "ANY",
    "path": "/api/checkin-schedules/",
    "label": "ANY /api/checkin-schedules/",
    "scope": "checkin-schedules",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_checkin_schedules_rest",
    "method": "ANY",
    "path": "/api/checkin-schedules/{*rest}",
    "label": "ANY /api/checkin-schedules/{*rest}",
    "scope": "checkin-schedules",
    "risk": "danger",
    "pathParams": [
      {
        "name": "rest",
        "catchAll": true
      }
    ]
  },
  {
    "id": "any_proxies",
    "method": "ANY",
    "path": "/api/proxies",
    "label": "ANY /api/proxies",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_pool",
    "method": "ANY",
    "path": "/api/proxies/pool",
    "label": "ANY /api/proxies/pool",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_pool_enable",
    "method": "ANY",
    "path": "/api/proxies/pool/enable",
    "label": "ANY /api/proxies/pool/enable",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_pool_remove",
    "method": "ANY",
    "path": "/api/proxies/pool/remove",
    "label": "ANY /api/proxies/pool/remove",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_pool_sync_clash",
    "method": "ANY",
    "path": "/api/proxies/pool/sync-clash",
    "label": "ANY /api/proxies/pool/sync-clash",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_pool_test",
    "method": "ANY",
    "path": "/api/proxies/pool/test",
    "label": "ANY /api/proxies/pool/test",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_pool_update",
    "method": "ANY",
    "path": "/api/proxies/pool/update",
    "label": "ANY /api/proxies/pool/update",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_settings",
    "method": "ANY",
    "path": "/api/proxies/settings",
    "label": "ANY /api/proxies/settings",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_system",
    "method": "ANY",
    "path": "/api/proxies/system",
    "label": "ANY /api/proxies/system",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_proxies_test",
    "method": "ANY",
    "path": "/api/proxies/test",
    "label": "ANY /api/proxies/test",
    "scope": "proxies",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_scheduled_tasks",
    "method": "ANY",
    "path": "/api/scheduled-tasks",
    "label": "ANY /api/scheduled-tasks",
    "scope": "tasks",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_scheduled_tasks_2",
    "method": "ANY",
    "path": "/api/scheduled-tasks/",
    "label": "ANY /api/scheduled-tasks/",
    "scope": "tasks",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_scheduled_tasks_rest",
    "method": "ANY",
    "path": "/api/scheduled-tasks/{*rest}",
    "label": "ANY /api/scheduled-tasks/{*rest}",
    "scope": "tasks",
    "risk": "danger",
    "pathParams": [
      {
        "name": "rest",
        "catchAll": true
      }
    ]
  },
  {
    "id": "any_session_login_loomy_sms_send",
    "method": "ANY",
    "path": "/api/session/login/loomy/sms/send",
    "label": "ANY /api/session/login/loomy/sms/send",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_loomy_sms_verify",
    "method": "ANY",
    "path": "/api/session/login/loomy/sms/verify",
    "label": "ANY /api/session/login/loomy/sms/verify",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_oauth_captcha_config",
    "method": "ANY",
    "path": "/api/session/login/oauth/captcha-config",
    "label": "ANY /api/session/login/oauth/captcha-config",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_oauth_start",
    "method": "ANY",
    "path": "/api/session/login/oauth/start",
    "label": "ANY /api/session/login/oauth/start",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_sms_send",
    "method": "ANY",
    "path": "/api/session/login/sms/send",
    "label": "ANY /api/session/login/sms/send",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_sms_verify",
    "method": "ANY",
    "path": "/api/session/login/sms/verify",
    "label": "ANY /api/session/login/sms/verify",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_tabbit_sms_send",
    "method": "ANY",
    "path": "/api/session/login/tabbit/sms/send",
    "label": "ANY /api/session/login/tabbit/sms/send",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_session_login_tabbit_sms_verify",
    "method": "ANY",
    "path": "/api/session/login/tabbit/sms/verify",
    "label": "ANY /api/session/login/tabbit/sms/verify",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_stats",
    "method": "ANY",
    "path": "/api/stats",
    "label": "ANY /api/stats",
    "scope": "logs",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_stats_2",
    "method": "ANY",
    "path": "/api/stats/",
    "label": "ANY /api/stats/",
    "scope": "logs",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_stats_rest",
    "method": "ANY",
    "path": "/api/stats/{*rest}",
    "label": "ANY /api/stats/{*rest}",
    "scope": "logs",
    "risk": "danger",
    "pathParams": [
      {
        "name": "rest",
        "catchAll": true
      }
    ]
  },
  {
    "id": "any_subscriptions",
    "method": "ANY",
    "path": "/api/subscriptions",
    "label": "ANY /api/subscriptions",
    "scope": "subscriptions",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "any_subscriptions_rest",
    "method": "ANY",
    "path": "/api/subscriptions/{*rest}",
    "label": "ANY /api/subscriptions/{*rest}",
    "scope": "subscriptions",
    "risk": "danger",
    "pathParams": [
      {
        "name": "rest",
        "catchAll": true
      }
    ]
  },
  {
    "id": "delete_checkin_records",
    "method": "DELETE",
    "path": "/api/checkin-records",
    "label": "DELETE /api/checkin-records",
    "scope": "checkin-records",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_keys_id",
    "method": "DELETE",
    "path": "/api/keys/{id}",
    "label": "DELETE /api/keys/{id}",
    "scope": "keys",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_plugins_sources",
    "method": "DELETE",
    "path": "/api/plugins/sources",
    "label": "DELETE /api/plugins/sources",
    "scope": "plugins",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_security_blacklist",
    "method": "DELETE",
    "path": "/api/security/blacklist",
    "label": "DELETE /api/security/blacklist",
    "scope": "security",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_security_blacklist_id",
    "method": "DELETE",
    "path": "/api/security/blacklist/{id}",
    "label": "DELETE /api/security/blacklist/{id}",
    "scope": "security",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_security_logs",
    "method": "DELETE",
    "path": "/api/security/logs",
    "label": "DELETE /api/security/logs",
    "scope": "security",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_security_whitelist",
    "method": "DELETE",
    "path": "/api/security/whitelist",
    "label": "DELETE /api/security/whitelist",
    "scope": "security",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_security_whitelist_id",
    "method": "DELETE",
    "path": "/api/security/whitelist/{id}",
    "label": "DELETE /api/security/whitelist/{id}",
    "scope": "security",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_stats_requests",
    "method": "DELETE",
    "path": "/api/stats/requests",
    "label": "DELETE /api/stats/requests",
    "scope": "logs",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_task_jobs_id",
    "method": "DELETE",
    "path": "/api/task-jobs/{id}",
    "label": "DELETE /api/task-jobs/{id}",
    "scope": "task-jobs",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_task_jobs_id_runs",
    "method": "DELETE",
    "path": "/api/task-jobs/{id}/runs",
    "label": "DELETE /api/task-jobs/{id}/runs",
    "scope": "task-jobs",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_task_plugins_id",
    "method": "DELETE",
    "path": "/api/task-plugins/{id}",
    "label": "DELETE /api/task-plugins/{id}",
    "scope": "task-plugins",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_tools_custom_mcps_id",
    "method": "DELETE",
    "path": "/api/tools/custom-mcps/{id}",
    "label": "DELETE /api/tools/custom-mcps/{id}",
    "scope": "tools",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_tools_custom_skills_id",
    "method": "DELETE",
    "path": "/api/tools/custom-skills/{id}",
    "label": "DELETE /api/tools/custom-skills/{id}",
    "scope": "tools",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_tools_image_generation_config",
    "method": "DELETE",
    "path": "/api/tools/image-generation/config",
    "label": "DELETE /api/tools/image-generation/config",
    "scope": "tools",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "delete_tools_image_generation_jobs_id",
    "method": "DELETE",
    "path": "/api/tools/image-generation/jobs/{id}",
    "label": "DELETE /api/tools/image-generation/jobs/{id}",
    "scope": "tools",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_tools_providers_provider_key",
    "method": "DELETE",
    "path": "/api/tools/providers/{provider}/key",
    "label": "DELETE /api/tools/providers/{provider}/key",
    "scope": "tools",
    "risk": "danger",
    "pathParams": [
      {
        "name": "provider",
        "catchAll": false
      }
    ]
  },
  {
    "id": "delete_tools_vision_config",
    "method": "DELETE",
    "path": "/api/tools/vision/config",
    "label": "DELETE /api/tools/vision/config",
    "scope": "tools",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "get_activity_ambassador",
    "method": "GET",
    "path": "/api/activity/ambassador",
    "label": "GET /api/activity/ambassador",
    "scope": "activity",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_activity_banner",
    "method": "GET",
    "path": "/api/activity/banner",
    "label": "GET /api/activity/banner",
    "scope": "activity",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_advertisements",
    "method": "GET",
    "path": "/api/advertisements",
    "label": "GET /api/advertisements",
    "scope": "advertisements",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_agents",
    "method": "GET",
    "path": "/api/agents",
    "label": "GET /api/agents",
    "scope": "agents",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_agents_gateway_context",
    "method": "GET",
    "path": "/api/agents/gateway-context",
    "label": "GET /api/agents/gateway-context",
    "scope": "agents",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_agents_id_resources",
    "method": "GET",
    "path": "/api/agents/{id}/resources",
    "label": "GET /api/agents/{id}/resources",
    "scope": "agents",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_agents_local_direct",
    "method": "GET",
    "path": "/api/agents/local-direct",
    "label": "GET /api/agents/local-direct",
    "scope": "agents",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_agents_local_direct_client_stats",
    "method": "GET",
    "path": "/api/agents/local-direct/client-stats",
    "label": "GET /api/agents/local-direct/client-stats",
    "scope": "agents",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_agents_models",
    "method": "GET",
    "path": "/api/agents/models",
    "label": "GET /api/agents/models",
    "scope": "agents",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_auto_checkin",
    "method": "GET",
    "path": "/api/auto-checkin",
    "label": "GET /api/auto-checkin",
    "scope": "auto-checkin",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_auto_continue",
    "method": "GET",
    "path": "/api/auto-continue",
    "label": "GET /api/auto-continue",
    "scope": "auto-continue",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_backup_progress",
    "method": "GET",
    "path": "/api/backup/progress",
    "label": "GET /api/backup/progress",
    "scope": "backup",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_branding",
    "method": "GET",
    "path": "/api/branding",
    "label": "GET /api/branding",
    "scope": "branding",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_captcha",
    "method": "GET",
    "path": "/api/captcha",
    "label": "GET /api/captcha",
    "scope": "captcha",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_checkin_activity_status",
    "method": "GET",
    "path": "/api/checkin-activity/status",
    "label": "GET /api/checkin-activity/status",
    "scope": "checkin-activity",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_checkin_center",
    "method": "GET",
    "path": "/api/checkin-center",
    "label": "GET /api/checkin-center",
    "scope": "checkin-center",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_checkin_keepalive",
    "method": "GET",
    "path": "/api/checkin-keepalive",
    "label": "GET /api/checkin-keepalive",
    "scope": "checkin-keepalive",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_checkin_records",
    "method": "GET",
    "path": "/api/checkin-records",
    "label": "GET /api/checkin-records",
    "scope": "checkin-records",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_checkin_status",
    "method": "GET",
    "path": "/api/checkin/status",
    "label": "GET /api/checkin/status",
    "scope": "checkin",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_client_identification",
    "method": "GET",
    "path": "/api/client-identification",
    "label": "GET /api/client-identification",
    "scope": "client-identification",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_cline_headers",
    "method": "GET",
    "path": "/api/cline/headers",
    "label": "GET /api/cline/headers",
    "scope": "cline",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_cloud_sync",
    "method": "GET",
    "path": "/api/cloud-sync",
    "label": "GET /api/cloud-sync",
    "scope": "cloud-sync",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_cloud_sync_remote",
    "method": "GET",
    "path": "/api/cloud-sync/remote",
    "label": "GET /api/cloud-sync/remote",
    "scope": "cloud-sync",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_config",
    "method": "GET",
    "path": "/api/config",
    "label": "GET /api/config",
    "scope": "config",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_cors",
    "method": "GET",
    "path": "/api/cors",
    "label": "GET /api/cors",
    "scope": "cors",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_custom_providers",
    "method": "GET",
    "path": "/api/custom-providers",
    "label": "GET /api/custom-providers",
    "scope": "providers",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_debug",
    "method": "GET",
    "path": "/api/debug",
    "label": "GET /api/debug",
    "scope": "debug",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_debug_traffic",
    "method": "GET",
    "path": "/api/debug/traffic",
    "label": "GET /api/debug/traffic",
    "scope": "debug",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_developer_role_compat",
    "method": "GET",
    "path": "/api/developer-role-compat",
    "label": "GET /api/developer-role-compat",
    "scope": "developer-role-compat",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_docs",
    "method": "GET",
    "path": "/api/docs",
    "label": "GET /api/docs",
    "scope": "docs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_image_compress",
    "method": "GET",
    "path": "/api/image-compress",
    "label": "GET /api/image-compress",
    "scope": "image-compress",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_import_cc_switch",
    "method": "GET",
    "path": "/api/import/cc-switch",
    "label": "GET /api/import/cc-switch",
    "scope": "import",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_import_zcode_switch",
    "method": "GET",
    "path": "/api/import/zcode-switch",
    "label": "GET /api/import/zcode-switch",
    "scope": "import",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_keepalive_strip",
    "method": "GET",
    "path": "/api/keepalive-strip",
    "label": "GET /api/keepalive-strip",
    "scope": "keepalive-strip",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_keys",
    "method": "GET",
    "path": "/api/keys",
    "label": "GET /api/keys",
    "scope": "keys",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_local_collectors",
    "method": "GET",
    "path": "/api/local-collectors",
    "label": "GET /api/local-collectors",
    "scope": "local-collectors",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_local_collectors_id_export",
    "method": "GET",
    "path": "/api/local-collectors/{id}/export",
    "label": "GET /api/local-collectors/{id}/export",
    "scope": "local-collectors",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_logs_stats",
    "method": "GET",
    "path": "/api/logs/stats",
    "label": "GET /api/logs/stats",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_maintenance",
    "method": "GET",
    "path": "/api/maintenance",
    "label": "GET /api/maintenance",
    "scope": "maintenance",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_model_access_keys",
    "method": "GET",
    "path": "/api/model-access/keys",
    "label": "GET /api/model-access/keys",
    "scope": "model-access",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_model_access_models",
    "method": "GET",
    "path": "/api/model-access/models",
    "label": "GET /api/model-access/models",
    "scope": "model-access",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_model_pricing",
    "method": "GET",
    "path": "/api/model-pricing",
    "label": "GET /api/model-pricing",
    "scope": "model-pricing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_models_compact_routes",
    "method": "GET",
    "path": "/api/models/compact-routes",
    "label": "GET /api/models/compact-routes",
    "scope": "models",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_models_fingerprint_records",
    "method": "GET",
    "path": "/api/models/fingerprint/records",
    "label": "GET /api/models/fingerprint/records",
    "scope": "models",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_models_fingerprint_status",
    "method": "GET",
    "path": "/api/models/fingerprint/status",
    "label": "GET /api/models/fingerprint/status",
    "scope": "models",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_models_manage",
    "method": "GET",
    "path": "/api/models/manage",
    "label": "GET /api/models/manage",
    "scope": "models",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_models_metadata",
    "method": "GET",
    "path": "/api/models/metadata",
    "label": "GET /api/models/metadata",
    "scope": "models",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_models_title_routes",
    "method": "GET",
    "path": "/api/models/title-routes",
    "label": "GET /api/models/title-routes",
    "scope": "models",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_notifications",
    "method": "GET",
    "path": "/api/notifications",
    "label": "GET /api/notifications",
    "scope": "notifications",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins",
    "method": "GET",
    "path": "/api/plugins",
    "label": "GET /api/plugins",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_capacity",
    "method": "GET",
    "path": "/api/plugins/capacity",
    "label": "GET /api/plugins/capacity",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_helpers",
    "method": "GET",
    "path": "/api/plugins/helpers",
    "label": "GET /api/plugins/helpers",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_id_export",
    "method": "GET",
    "path": "/api/plugins/{id}/export",
    "label": "GET /api/plugins/{id}/export",
    "scope": "plugins",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_plugins_permissions",
    "method": "GET",
    "path": "/api/plugins/permissions",
    "label": "GET /api/plugins/permissions",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_progress",
    "method": "GET",
    "path": "/api/plugins/progress",
    "label": "GET /api/plugins/progress",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_provider_settings",
    "method": "GET",
    "path": "/api/plugins/provider-settings",
    "label": "GET /api/plugins/provider-settings",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_release",
    "method": "GET",
    "path": "/api/plugins/release",
    "label": "GET /api/plugins/release",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_scripts_check",
    "method": "GET",
    "path": "/api/plugins/scripts/check",
    "label": "GET /api/plugins/scripts/check",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_scripts_runtime",
    "method": "GET",
    "path": "/api/plugins/scripts/runtime",
    "label": "GET /api/plugins/scripts/runtime",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_settings",
    "method": "GET",
    "path": "/api/plugins/settings",
    "label": "GET /api/plugins/settings",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_sources",
    "method": "GET",
    "path": "/api/plugins/sources",
    "label": "GET /api/plugins/sources",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_startup",
    "method": "GET",
    "path": "/api/plugins/startup",
    "label": "GET /api/plugins/startup",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_tasks",
    "method": "GET",
    "path": "/api/plugins/tasks",
    "label": "GET /api/plugins/tasks",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_plugins_update",
    "method": "GET",
    "path": "/api/plugins/update",
    "label": "GET /api/plugins/update",
    "scope": "plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_privacy",
    "method": "GET",
    "path": "/api/privacy",
    "label": "GET /api/privacy",
    "scope": "privacy",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_prompt",
    "method": "GET",
    "path": "/api/prompt",
    "label": "GET /api/prompt",
    "scope": "prompt",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_prompt_rules",
    "method": "GET",
    "path": "/api/prompt/rules",
    "label": "GET /api/prompt/rules",
    "scope": "prompt",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_provider_settings",
    "method": "GET",
    "path": "/api/provider-settings",
    "label": "GET /api/provider-settings",
    "scope": "provider-settings",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_ps",
    "method": "GET",
    "path": "/api/ps",
    "label": "GET /api/ps",
    "scope": "ps",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_qoder_umid",
    "method": "GET",
    "path": "/api/qoder-umid",
    "label": "GET /api/qoder-umid",
    "scope": "qoder-umid",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_queue",
    "method": "GET",
    "path": "/api/queue",
    "label": "GET /api/queue",
    "scope": "queue",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_quota",
    "method": "GET",
    "path": "/api/quota",
    "label": "GET /api/quota",
    "scope": "quota",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_reasoning_collapse",
    "method": "GET",
    "path": "/api/reasoning-collapse",
    "label": "GET /api/reasoning-collapse",
    "scope": "reasoning-collapse",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_retention",
    "method": "GET",
    "path": "/api/retention",
    "label": "GET /api/retention",
    "scope": "retention",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_retry",
    "method": "GET",
    "path": "/api/retry",
    "label": "GET /api/retry",
    "scope": "retry",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing",
    "method": "GET",
    "path": "/api/routing",
    "label": "GET /api/routing",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_errors",
    "method": "GET",
    "path": "/api/routing/errors",
    "label": "GET /api/routing/errors",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_flow",
    "method": "GET",
    "path": "/api/routing/flow",
    "label": "GET /api/routing/flow",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_groups",
    "method": "GET",
    "path": "/api/routing/groups",
    "label": "GET /api/routing/groups",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_parallel",
    "method": "GET",
    "path": "/api/routing/parallel",
    "label": "GET /api/routing/parallel",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_queue",
    "method": "GET",
    "path": "/api/routing/queue",
    "label": "GET /api/routing/queue",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_replays",
    "method": "GET",
    "path": "/api/routing/replays",
    "label": "GET /api/routing/replays",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_sticky",
    "method": "GET",
    "path": "/api/routing/sticky",
    "label": "GET /api/routing/sticky",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_sticky_candidates",
    "method": "GET",
    "path": "/api/routing/sticky/candidates",
    "label": "GET /api/routing/sticky/candidates",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_trace",
    "method": "GET",
    "path": "/api/routing/trace",
    "label": "GET /api/routing/trace",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_trace_request",
    "method": "GET",
    "path": "/api/routing/trace/request",
    "label": "GET /api/routing/trace/request",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_routing_workspace",
    "method": "GET",
    "path": "/api/routing/workspace",
    "label": "GET /api/routing/workspace",
    "scope": "routing",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_safeguards",
    "method": "GET",
    "path": "/api/safeguards",
    "label": "GET /api/safeguards",
    "scope": "safeguards",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_sanitize",
    "method": "GET",
    "path": "/api/sanitize",
    "label": "GET /api/sanitize",
    "scope": "sanitize",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_blacklist",
    "method": "GET",
    "path": "/api/security/blacklist",
    "label": "GET /api/security/blacklist",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_config",
    "method": "GET",
    "path": "/api/security/config",
    "label": "GET /api/security/config",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_logs",
    "method": "GET",
    "path": "/api/security/logs",
    "label": "GET /api/security/logs",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_stats",
    "method": "GET",
    "path": "/api/security/stats",
    "label": "GET /api/security/stats",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_status",
    "method": "GET",
    "path": "/api/security/status",
    "label": "GET /api/security/status",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_tunnel",
    "method": "GET",
    "path": "/api/security/tunnel",
    "label": "GET /api/security/tunnel",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_security_whitelist",
    "method": "GET",
    "path": "/api/security/whitelist",
    "label": "GET /api/security/whitelist",
    "scope": "security",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session",
    "method": "GET",
    "path": "/api/session",
    "label": "GET /api/session",
    "scope": "session",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session_login_interaction",
    "method": "GET",
    "path": "/api/session/login/interaction",
    "label": "GET /api/session/login/interaction",
    "scope": "session",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session_login_methods",
    "method": "GET",
    "path": "/api/session/login/methods",
    "label": "GET /api/session/login/methods",
    "scope": "session",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session_login_remote_callback",
    "method": "GET",
    "path": "/api/session/login/remote-callback",
    "label": "GET /api/session/login/remote-callback",
    "scope": "session",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session_login_wait",
    "method": "GET",
    "path": "/api/session/login/wait",
    "label": "GET /api/session/login/wait",
    "scope": "session",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session_login_wasm_callback",
    "method": "GET",
    "path": "/api/session/login/wasm-callback",
    "label": "GET /api/session/login/wasm-callback",
    "scope": "session",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_session_login_wasm_callback_flow",
    "method": "GET",
    "path": "/api/session/login/wasm-callback/{flow}",
    "label": "GET /api/session/login/wasm-callback/{flow}",
    "scope": "session",
    "risk": "read",
    "pathParams": [
      {
        "name": "flow",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_settings_bootstrap",
    "method": "GET",
    "path": "/api/settings/bootstrap",
    "label": "GET /api/settings/bootstrap",
    "scope": "settings",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_sidebar_layout",
    "method": "GET",
    "path": "/api/sidebar-layout",
    "label": "GET /api/sidebar-layout",
    "scope": "sidebar-layout",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_credits",
    "method": "GET",
    "path": "/api/stats/credits",
    "label": "GET /api/stats/credits",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_requests",
    "method": "GET",
    "path": "/api/stats/requests",
    "label": "GET /api/stats/requests",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_requests_clear_preview",
    "method": "GET",
    "path": "/api/stats/requests/clear-preview",
    "label": "GET /api/stats/requests/clear-preview",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_requests_detail",
    "method": "GET",
    "path": "/api/stats/requests/detail",
    "label": "GET /api/stats/requests/detail",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_requests_filters",
    "method": "GET",
    "path": "/api/stats/requests/filters",
    "label": "GET /api/stats/requests/filters",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_requests_raw",
    "method": "GET",
    "path": "/api/stats/requests/raw",
    "label": "GET /api/stats/requests/raw",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stats_summary",
    "method": "GET",
    "path": "/api/stats/summary",
    "label": "GET /api/stats/summary",
    "scope": "logs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_storage",
    "method": "GET",
    "path": "/api/storage",
    "label": "GET /api/storage",
    "scope": "storage",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_stream_keepalive",
    "method": "GET",
    "path": "/api/stream-keepalive",
    "label": "GET /api/stream-keepalive",
    "scope": "stream-keepalive",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_system_info",
    "method": "GET",
    "path": "/api/system-info",
    "label": "GET /api/system-info",
    "scope": "system-info",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tags",
    "method": "GET",
    "path": "/api/tags",
    "label": "GET /api/tags",
    "scope": "tags",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_task_jobs",
    "method": "GET",
    "path": "/api/task-jobs",
    "label": "GET /api/task-jobs",
    "scope": "task-jobs",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_task_jobs_id_runs",
    "method": "GET",
    "path": "/api/task-jobs/{id}/runs",
    "label": "GET /api/task-jobs/{id}/runs",
    "scope": "task-jobs",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_task_plugins",
    "method": "GET",
    "path": "/api/task-plugins",
    "label": "GET /api/task-plugins",
    "scope": "task-plugins",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_task_plugins_id_export",
    "method": "GET",
    "path": "/api/task-plugins/{id}/export",
    "label": "GET /api/task-plugins/{id}/export",
    "scope": "task-plugins",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_task_plugins_id_export_zip",
    "method": "GET",
    "path": "/api/task-plugins/{id}/export-zip",
    "label": "GET /api/task-plugins/{id}/export-zip",
    "scope": "task-plugins",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_timeouts",
    "method": "GET",
    "path": "/api/timeouts",
    "label": "GET /api/timeouts",
    "scope": "timeouts",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_api_keys",
    "method": "GET",
    "path": "/api/tools/api-keys",
    "label": "GET /api/tools/api-keys",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_custom_mcps_id",
    "method": "GET",
    "path": "/api/tools/custom-mcps/{id}",
    "label": "GET /api/tools/custom-mcps/{id}",
    "scope": "tools",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_tools_custom_mcps_id_install_spec",
    "method": "GET",
    "path": "/api/tools/custom-mcps/{id}/install-spec",
    "label": "GET /api/tools/custom-mcps/{id}/install-spec",
    "scope": "tools",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_tools_custom_skills_id_package",
    "method": "GET",
    "path": "/api/tools/custom-skills/{id}/package",
    "label": "GET /api/tools/custom-skills/{id}/package",
    "scope": "tools",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_tools_image_generation_config",
    "method": "GET",
    "path": "/api/tools/image-generation/config",
    "label": "GET /api/tools/image-generation/config",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_image_generation_files_id",
    "method": "GET",
    "path": "/api/tools/image-generation/files/{id}",
    "label": "GET /api/tools/image-generation/files/{id}",
    "scope": "tools",
    "risk": "read",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "get_tools_image_generation_jobs",
    "method": "GET",
    "path": "/api/tools/image-generation/jobs",
    "label": "GET /api/tools/image-generation/jobs",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_install_info",
    "method": "GET",
    "path": "/api/tools/install-info",
    "label": "GET /api/tools/install-info",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_install_targets",
    "method": "GET",
    "path": "/api/tools/install-targets",
    "label": "GET /api/tools/install-targets",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_provider_selection",
    "method": "GET",
    "path": "/api/tools/provider-selection",
    "label": "GET /api/tools/provider-selection",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_providers",
    "method": "GET",
    "path": "/api/tools/providers",
    "label": "GET /api/tools/providers",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_servers",
    "method": "GET",
    "path": "/api/tools/servers",
    "label": "GET /api/tools/servers",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_tools_vision_config",
    "method": "GET",
    "path": "/api/tools/vision/config",
    "label": "GET /api/tools/vision/config",
    "scope": "tools",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_travel_schedule",
    "method": "GET",
    "path": "/api/travel-schedule",
    "label": "GET /api/travel-schedule",
    "scope": "travel-schedule",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_upgrade",
    "method": "GET",
    "path": "/api/upgrade",
    "label": "GET /api/upgrade",
    "scope": "upgrade",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_usage",
    "method": "GET",
    "path": "/api/usage",
    "label": "GET /api/usage",
    "scope": "usage",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_usage_schedule",
    "method": "GET",
    "path": "/api/usage-schedule",
    "label": "GET /api/usage-schedule",
    "scope": "usage-schedule",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_verification_captcha",
    "method": "GET",
    "path": "/api/verification/captcha",
    "label": "GET /api/verification/captcha",
    "scope": "verification",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_version",
    "method": "GET",
    "path": "/api/version",
    "label": "GET /api/version",
    "scope": "version",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_vision_compatibility",
    "method": "GET",
    "path": "/api/vision-compatibility",
    "label": "GET /api/vision-compatibility",
    "scope": "vision-compatibility",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_vouchers_active",
    "method": "GET",
    "path": "/api/vouchers/active",
    "label": "GET /api/vouchers/active",
    "scope": "vouchers",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_web_search",
    "method": "GET",
    "path": "/api/web-search",
    "label": "GET /api/web-search",
    "scope": "web-search",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_web_tool_emulation",
    "method": "GET",
    "path": "/api/web-tool-emulation",
    "label": "GET /api/web-tool-emulation",
    "scope": "web-tool-emulation",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_zcode_captcha",
    "method": "GET",
    "path": "/api/zcode/captcha",
    "label": "GET /api/zcode/captcha",
    "scope": "zcode",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_zcode_captcha_pool",
    "method": "GET",
    "path": "/api/zcode/captcha-pool",
    "label": "GET /api/zcode/captcha-pool",
    "scope": "zcode",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "get_zcode_version",
    "method": "GET",
    "path": "/api/zcode/version",
    "label": "GET /api/zcode/version",
    "scope": "zcode",
    "risk": "read",
    "pathParams": []
  },
  {
    "id": "patch_keys_id",
    "method": "PATCH",
    "path": "/api/keys/{id}",
    "label": "PATCH /api/keys/{id}",
    "scope": "keys",
    "risk": "write",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "patch_plugins_capacity",
    "method": "PATCH",
    "path": "/api/plugins/capacity",
    "label": "PATCH /api/plugins/capacity",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_plugins_helpers",
    "method": "PATCH",
    "path": "/api/plugins/helpers",
    "label": "PATCH /api/plugins/helpers",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_plugins_permissions",
    "method": "PATCH",
    "path": "/api/plugins/permissions",
    "label": "PATCH /api/plugins/permissions",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_plugins_provider_settings",
    "method": "PATCH",
    "path": "/api/plugins/provider-settings",
    "label": "PATCH /api/plugins/provider-settings",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_plugins_settings",
    "method": "PATCH",
    "path": "/api/plugins/settings",
    "label": "PATCH /api/plugins/settings",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_plugins_sources",
    "method": "PATCH",
    "path": "/api/plugins/sources",
    "label": "PATCH /api/plugins/sources",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_plugins_tasks",
    "method": "PATCH",
    "path": "/api/plugins/tasks",
    "label": "PATCH /api/plugins/tasks",
    "scope": "plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "patch_provider_settings",
    "method": "PATCH",
    "path": "/api/provider-settings",
    "label": "PATCH /api/provider-settings",
    "scope": "provider-settings",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "patch_task_jobs_id",
    "method": "PATCH",
    "path": "/api/task-jobs/{id}",
    "label": "PATCH /api/task-jobs/{id}",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "patch_task_plugins_id",
    "method": "PATCH",
    "path": "/api/task-plugins/{id}",
    "label": "PATCH /api/task-plugins/{id}",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "patch_tools_servers_id",
    "method": "PATCH",
    "path": "/api/tools/servers/{id}",
    "label": "PATCH /api/tools/servers/{id}",
    "scope": "tools",
    "risk": "write",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_agents_apply",
    "method": "POST",
    "path": "/api/agents/apply",
    "label": "POST /api/agents/apply",
    "scope": "agents",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_agents_id_resources_apply",
    "method": "POST",
    "path": "/api/agents/{id}/resources/apply",
    "label": "POST /api/agents/{id}/resources/apply",
    "scope": "agents",
    "risk": "write",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_agents_id_resources_preview",
    "method": "POST",
    "path": "/api/agents/{id}/resources/preview",
    "label": "POST /api/agents/{id}/resources/preview",
    "scope": "agents",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_agents_import",
    "method": "POST",
    "path": "/api/agents/import",
    "label": "POST /api/agents/import",
    "scope": "agents",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_agents_local_direct_ingest",
    "method": "POST",
    "path": "/api/agents/local-direct/ingest",
    "label": "POST /api/agents/local-direct/ingest",
    "scope": "agents",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_agents_local_direct_sync",
    "method": "POST",
    "path": "/api/agents/local-direct/sync",
    "label": "POST /api/agents/local-direct/sync",
    "scope": "agents",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_agents_preview",
    "method": "POST",
    "path": "/api/agents/preview",
    "label": "POST /api/agents/preview",
    "scope": "agents",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_agents_profiles",
    "method": "POST",
    "path": "/api/agents/profiles",
    "label": "POST /api/agents/profiles",
    "scope": "agents",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_agents_restore",
    "method": "POST",
    "path": "/api/agents/restore",
    "label": "POST /api/agents/restore",
    "scope": "agents",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_auto_checkin",
    "method": "POST",
    "path": "/api/auto-checkin",
    "label": "POST /api/auto-checkin",
    "scope": "auto-checkin",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_auto_checkin_run",
    "method": "POST",
    "path": "/api/auto-checkin/run",
    "label": "POST /api/auto-checkin/run",
    "scope": "auto-checkin",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_backup_export",
    "method": "POST",
    "path": "/api/backup/export",
    "label": "POST /api/backup/export",
    "scope": "backup",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_backup_import",
    "method": "POST",
    "path": "/api/backup/import",
    "label": "POST /api/backup/import",
    "scope": "backup",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_chat",
    "method": "POST",
    "path": "/api/chat",
    "label": "POST /api/chat",
    "scope": "chat",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_checkin",
    "method": "POST",
    "path": "/api/checkin",
    "label": "POST /api/checkin",
    "scope": "checkin",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_checkin_activity",
    "method": "POST",
    "path": "/api/checkin-activity",
    "label": "POST /api/checkin-activity",
    "scope": "checkin-activity",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_checkin_activity_reset",
    "method": "POST",
    "path": "/api/checkin-activity/reset",
    "label": "POST /api/checkin-activity/reset",
    "scope": "checkin-activity",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_checkin_claim_and_report",
    "method": "POST",
    "path": "/api/checkin/claim-and-report",
    "label": "POST /api/checkin/claim-and-report",
    "scope": "checkin",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_checkin_keepalive",
    "method": "POST",
    "path": "/api/checkin-keepalive",
    "label": "POST /api/checkin-keepalive",
    "scope": "checkin-keepalive",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_client_identification_preview",
    "method": "POST",
    "path": "/api/client-identification/preview",
    "label": "POST /api/client-identification/preview",
    "scope": "client-identification",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_cloud_sync_download",
    "method": "POST",
    "path": "/api/cloud-sync/download",
    "label": "POST /api/cloud-sync/download",
    "scope": "cloud-sync",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_cloud_sync_import_key",
    "method": "POST",
    "path": "/api/cloud-sync/import-key",
    "label": "POST /api/cloud-sync/import-key",
    "scope": "cloud-sync",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_cloud_sync_test",
    "method": "POST",
    "path": "/api/cloud-sync/test",
    "label": "POST /api/cloud-sync/test",
    "scope": "cloud-sync",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_cloud_sync_upload",
    "method": "POST",
    "path": "/api/cloud-sync/upload",
    "label": "POST /api/cloud-sync/upload",
    "scope": "cloud-sync",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_config",
    "method": "POST",
    "path": "/api/config",
    "label": "POST /api/config",
    "scope": "config",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_custom_providers",
    "method": "POST",
    "path": "/api/custom-providers",
    "label": "POST /api/custom-providers",
    "scope": "providers",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_custom_providers_fetch_models",
    "method": "POST",
    "path": "/api/custom-providers/fetch-models",
    "label": "POST /api/custom-providers/fetch-models",
    "scope": "providers",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_custom_providers_models",
    "method": "POST",
    "path": "/api/custom-providers/models",
    "label": "POST /api/custom-providers/models",
    "scope": "providers",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_custom_providers_remove",
    "method": "POST",
    "path": "/api/custom-providers/remove",
    "label": "POST /api/custom-providers/remove",
    "scope": "providers",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_custom_providers_update",
    "method": "POST",
    "path": "/api/custom-providers/update",
    "label": "POST /api/custom-providers/update",
    "scope": "providers",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_docs_refresh",
    "method": "POST",
    "path": "/api/docs/refresh",
    "label": "POST /api/docs/refresh",
    "scope": "docs",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_import_zcode_switch",
    "method": "POST",
    "path": "/api/import/zcode-switch",
    "label": "POST /api/import/zcode-switch",
    "scope": "import",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_keys",
    "method": "POST",
    "path": "/api/keys",
    "label": "POST /api/keys",
    "scope": "keys",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_keys_id_clone",
    "method": "POST",
    "path": "/api/keys/{id}/clone",
    "label": "POST /api/keys/{id}/clone",
    "scope": "keys",
    "risk": "write",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_keys_id_reset_usage",
    "method": "POST",
    "path": "/api/keys/{id}/reset-usage",
    "label": "POST /api/keys/{id}/reset-usage",
    "scope": "keys",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_local_collectors_enable",
    "method": "POST",
    "path": "/api/local-collectors/enable",
    "label": "POST /api/local-collectors/enable",
    "scope": "local-collectors",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_local_collectors_install_store",
    "method": "POST",
    "path": "/api/local-collectors/install-store",
    "label": "POST /api/local-collectors/install-store",
    "scope": "local-collectors",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_local_collectors_uninstall",
    "method": "POST",
    "path": "/api/local-collectors/uninstall",
    "label": "POST /api/local-collectors/uninstall",
    "scope": "local-collectors",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_model_pricing_fx_refresh",
    "method": "POST",
    "path": "/api/model-pricing/fx/refresh",
    "label": "POST /api/model-pricing/fx/refresh",
    "scope": "model-pricing",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_auto_enable",
    "method": "POST",
    "path": "/api/models/auto-enable",
    "label": "POST /api/models/auto-enable",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_models_capabilities",
    "method": "POST",
    "path": "/api/models/capabilities",
    "label": "POST /api/models/capabilities",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_models_custom",
    "method": "POST",
    "path": "/api/models/custom",
    "label": "POST /api/models/custom",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_models_custom_remove",
    "method": "POST",
    "path": "/api/models/custom/remove",
    "label": "POST /api/models/custom/remove",
    "scope": "models",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_models_fingerprint_analyze",
    "method": "POST",
    "path": "/api/models/fingerprint/analyze",
    "label": "POST /api/models/fingerprint/analyze",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_fingerprint_challenges",
    "method": "POST",
    "path": "/api/models/fingerprint/challenges",
    "label": "POST /api/models/fingerprint/challenges",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_fingerprint_records",
    "method": "POST",
    "path": "/api/models/fingerprint/records",
    "label": "POST /api/models/fingerprint/records",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_fingerprint_records_delete",
    "method": "POST",
    "path": "/api/models/fingerprint/records/delete",
    "label": "POST /api/models/fingerprint/records/delete",
    "scope": "models",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_models_fingerprint_refresh",
    "method": "POST",
    "path": "/api/models/fingerprint/refresh",
    "label": "POST /api/models/fingerprint/refresh",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_mappings",
    "method": "POST",
    "path": "/api/models/mappings",
    "label": "POST /api/models/mappings",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_models_mappings_remove",
    "method": "POST",
    "path": "/api/models/mappings/remove",
    "label": "POST /api/models/mappings/remove",
    "scope": "models",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_models_metadata_refresh",
    "method": "POST",
    "path": "/api/models/metadata/refresh",
    "label": "POST /api/models/metadata/refresh",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_refresh",
    "method": "POST",
    "path": "/api/models/refresh",
    "label": "POST /api/models/refresh",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_models_state",
    "method": "POST",
    "path": "/api/models/state",
    "label": "POST /api/models/state",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_models_state_batch",
    "method": "POST",
    "path": "/api/models/state/batch",
    "label": "POST /api/models/state/batch",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_models_test",
    "method": "POST",
    "path": "/api/models/test",
    "label": "POST /api/models/test",
    "scope": "models",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_notifications_test",
    "method": "POST",
    "path": "/api/notifications/test",
    "label": "POST /api/notifications/test",
    "scope": "notifications",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_plugins_enable",
    "method": "POST",
    "path": "/api/plugins/enable",
    "label": "POST /api/plugins/enable",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_install",
    "method": "POST",
    "path": "/api/plugins/install",
    "label": "POST /api/plugins/install",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_install_from_release",
    "method": "POST",
    "path": "/api/plugins/install-from-release",
    "label": "POST /api/plugins/install-from-release",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_provider",
    "method": "POST",
    "path": "/api/plugins/provider",
    "label": "POST /api/plugins/provider",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_provider_settings_upstream_sync",
    "method": "POST",
    "path": "/api/plugins/provider-settings/upstream-sync",
    "label": "POST /api/plugins/provider-settings/upstream-sync",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_reload",
    "method": "POST",
    "path": "/api/plugins/reload",
    "label": "POST /api/plugins/reload",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_catalog_refresh",
    "method": "POST",
    "path": "/api/plugins/scripts/catalog/refresh",
    "label": "POST /api/plugins/scripts/catalog/refresh",
    "scope": "plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_change",
    "method": "POST",
    "path": "/api/plugins/scripts/change",
    "label": "POST /api/plugins/scripts/change",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_install",
    "method": "POST",
    "path": "/api/plugins/scripts/install",
    "label": "POST /api/plugins/scripts/install",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_install_archive",
    "method": "POST",
    "path": "/api/plugins/scripts/install-archive",
    "label": "POST /api/plugins/scripts/install-archive",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_prompts",
    "method": "POST",
    "path": "/api/plugins/scripts/prompts",
    "label": "POST /api/plugins/scripts/prompts",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_runtime",
    "method": "POST",
    "path": "/api/plugins/scripts/runtime",
    "label": "POST /api/plugins/scripts/runtime",
    "scope": "plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_runtime_test",
    "method": "POST",
    "path": "/api/plugins/scripts/runtime/test",
    "label": "POST /api/plugins/scripts/runtime/test",
    "scope": "plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_plugins_scripts_settings",
    "method": "POST",
    "path": "/api/plugins/scripts/settings",
    "label": "POST /api/plugins/scripts/settings",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_sources",
    "method": "POST",
    "path": "/api/plugins/sources",
    "label": "POST /api/plugins/sources",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_sources_refresh",
    "method": "POST",
    "path": "/api/plugins/sources/refresh",
    "label": "POST /api/plugins/sources/refresh",
    "scope": "plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_plugins_tasks_run",
    "method": "POST",
    "path": "/api/plugins/tasks/run",
    "label": "POST /api/plugins/tasks/run",
    "scope": "plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_plugins_third_party_confirm",
    "method": "POST",
    "path": "/api/plugins/third-party/confirm",
    "label": "POST /api/plugins/third-party/confirm",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_third_party_prepare",
    "method": "POST",
    "path": "/api/plugins/third-party/prepare",
    "label": "POST /api/plugins/third-party/prepare",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_plugins_uninstall",
    "method": "POST",
    "path": "/api/plugins/uninstall",
    "label": "POST /api/plugins/uninstall",
    "scope": "plugins",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_plugins_update",
    "method": "POST",
    "path": "/api/plugins/update",
    "label": "POST /api/plugins/update",
    "scope": "plugins",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_privacy_test",
    "method": "POST",
    "path": "/api/privacy/test",
    "label": "POST /api/privacy/test",
    "scope": "privacy",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_prompt_rules_preview",
    "method": "POST",
    "path": "/api/prompt/rules/preview",
    "label": "POST /api/prompt/rules/preview",
    "scope": "prompt",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_provider_settings_upstream_sync",
    "method": "POST",
    "path": "/api/provider-settings/upstream-sync",
    "label": "POST /api/provider-settings/upstream-sync",
    "scope": "provider-settings",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_qoder_umid",
    "method": "POST",
    "path": "/api/qoder-umid",
    "label": "POST /api/qoder-umid",
    "scope": "qoder-umid",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_qoder_umid_install",
    "method": "POST",
    "path": "/api/qoder-umid/install",
    "label": "POST /api/qoder-umid/install",
    "scope": "qoder-umid",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_routing_preview",
    "method": "POST",
    "path": "/api/routing/preview",
    "label": "POST /api/routing/preview",
    "scope": "routing",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_routing_sticky_clear",
    "method": "POST",
    "path": "/api/routing/sticky/clear",
    "label": "POST /api/routing/sticky/clear",
    "scope": "routing",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_routing_sticky_rebind",
    "method": "POST",
    "path": "/api/routing/sticky/rebind",
    "label": "POST /api/routing/sticky/rebind",
    "scope": "routing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_security_blacklist",
    "method": "POST",
    "path": "/api/security/blacklist",
    "label": "POST /api/security/blacklist",
    "scope": "security",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_security_tunnel_start",
    "method": "POST",
    "path": "/api/security/tunnel/start",
    "label": "POST /api/security/tunnel/start",
    "scope": "security",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_security_tunnel_stop",
    "method": "POST",
    "path": "/api/security/tunnel/stop",
    "label": "POST /api/security/tunnel/stop",
    "scope": "security",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_security_whitelist",
    "method": "POST",
    "path": "/api/security/whitelist",
    "label": "POST /api/security/whitelist",
    "scope": "security",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_login_callback",
    "method": "POST",
    "path": "/api/session/login/callback",
    "label": "POST /api/session/login/callback",
    "scope": "session",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_login_cancel",
    "method": "POST",
    "path": "/api/session/login/cancel",
    "label": "POST /api/session/login/cancel",
    "scope": "session",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_login_interaction",
    "method": "POST",
    "path": "/api/session/login/interaction",
    "label": "POST /api/session/login/interaction",
    "scope": "session",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_login_kuku_complete",
    "method": "POST",
    "path": "/api/session/login/kuku/complete",
    "label": "POST /api/session/login/kuku/complete",
    "scope": "session",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_login_orcaterm_complete",
    "method": "POST",
    "path": "/api/session/login/orcaterm/complete",
    "label": "POST /api/session/login/orcaterm/complete",
    "scope": "session",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_login_start",
    "method": "POST",
    "path": "/api/session/login/start",
    "label": "POST /api/session/login/start",
    "scope": "session",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_session_logout",
    "method": "POST",
    "path": "/api/session/logout",
    "label": "POST /api/session/logout",
    "scope": "session",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_session_refresh",
    "method": "POST",
    "path": "/api/session/refresh",
    "label": "POST /api/session/refresh",
    "scope": "session",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_show",
    "method": "POST",
    "path": "/api/show",
    "label": "POST /api/show",
    "scope": "show",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_stats_requests_ask",
    "method": "POST",
    "path": "/api/stats/requests/ask",
    "label": "POST /api/stats/requests/ask",
    "scope": "logs",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_stats_requests_compact",
    "method": "POST",
    "path": "/api/stats/requests/compact",
    "label": "POST /api/stats/requests/compact",
    "scope": "logs",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_stats_requests_excerpt",
    "method": "POST",
    "path": "/api/stats/requests/excerpt",
    "label": "POST /api/stats/requests/excerpt",
    "scope": "logs",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_stats_requests_summarize",
    "method": "POST",
    "path": "/api/stats/requests/summarize",
    "label": "POST /api/stats/requests/summarize",
    "scope": "logs",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_stats_requests_terminate",
    "method": "POST",
    "path": "/api/stats/requests/terminate",
    "label": "POST /api/stats/requests/terminate",
    "scope": "logs",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_task_jobs",
    "method": "POST",
    "path": "/api/task-jobs",
    "label": "POST /api/task-jobs",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_jobs_cron_preview",
    "method": "POST",
    "path": "/api/task-jobs/cron-preview",
    "label": "POST /api/task-jobs/cron-preview",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_jobs_id",
    "method": "POST",
    "path": "/api/task-jobs/{id}",
    "label": "POST /api/task-jobs/{id}",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_jobs_id_action",
    "method": "POST",
    "path": "/api/task-jobs/{id}/action",
    "label": "POST /api/task-jobs/{id}/action",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_jobs_id_duplicate",
    "method": "POST",
    "path": "/api/task-jobs/{id}/duplicate",
    "label": "POST /api/task-jobs/{id}/duplicate",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_jobs_id_run",
    "method": "POST",
    "path": "/api/task-jobs/{id}/run",
    "label": "POST /api/task-jobs/{id}/run",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_jobs_id_stop",
    "method": "POST",
    "path": "/api/task-jobs/{id}/stop",
    "label": "POST /api/task-jobs/{id}/stop",
    "scope": "task-jobs",
    "risk": "danger",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_jobs_validate_cron",
    "method": "POST",
    "path": "/api/task-jobs/validate-cron",
    "label": "POST /api/task-jobs/validate-cron",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_plugins",
    "method": "POST",
    "path": "/api/task-plugins",
    "label": "POST /api/task-plugins",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_plugins_captcha_complete",
    "method": "POST",
    "path": "/api/task-plugins/captcha/complete",
    "label": "POST /api/task-plugins/captcha/complete",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_plugins_captcha_poll",
    "method": "POST",
    "path": "/api/task-plugins/captcha/poll",
    "label": "POST /api/task-plugins/captcha/poll",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_plugins_id",
    "method": "POST",
    "path": "/api/task-plugins/{id}",
    "label": "POST /api/task-plugins/{id}",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_plugins_id_permissions",
    "method": "POST",
    "path": "/api/task-plugins/{id}/permissions",
    "label": "POST /api/task-plugins/{id}/permissions",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_task_plugins_import",
    "method": "POST",
    "path": "/api/task-plugins/import",
    "label": "POST /api/task-plugins/import",
    "scope": "task-plugins",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_task_plugins_install_store",
    "method": "POST",
    "path": "/api/task-plugins/install-store",
    "label": "POST /api/task-plugins/install-store",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_plugins_parse",
    "method": "POST",
    "path": "/api/task-plugins/parse",
    "label": "POST /api/task-plugins/parse",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_task_plugins_preview",
    "method": "POST",
    "path": "/api/task-plugins/preview",
    "label": "POST /api/task-plugins/preview",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_tools_custom_mcps",
    "method": "POST",
    "path": "/api/tools/custom-mcps",
    "label": "POST /api/tools/custom-mcps",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_tools_custom_skills",
    "method": "POST",
    "path": "/api/tools/custom-skills",
    "label": "POST /api/tools/custom-skills",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_tools_custom_skills_inspect",
    "method": "POST",
    "path": "/api/tools/custom-skills/inspect",
    "label": "POST /api/tools/custom-skills/inspect",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_tools_install_mcp",
    "method": "POST",
    "path": "/api/tools/install-mcp",
    "label": "POST /api/tools/install-mcp",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_tools_install_skill",
    "method": "POST",
    "path": "/api/tools/install-skill",
    "label": "POST /api/tools/install-skill",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_tools_providers_provider_test",
    "method": "POST",
    "path": "/api/tools/providers/{provider}/test",
    "label": "POST /api/tools/providers/{provider}/test",
    "scope": "tools",
    "risk": "cost",
    "pathParams": [
      {
        "name": "provider",
        "catchAll": false
      }
    ]
  },
  {
    "id": "post_tools_uninstall_mcp",
    "method": "POST",
    "path": "/api/tools/uninstall-mcp",
    "label": "POST /api/tools/uninstall-mcp",
    "scope": "tools",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_tools_uninstall_skill",
    "method": "POST",
    "path": "/api/tools/uninstall-skill",
    "label": "POST /api/tools/uninstall-skill",
    "scope": "tools",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "post_tools_vision_config_test",
    "method": "POST",
    "path": "/api/tools/vision/config/test",
    "label": "POST /api/tools/vision/config/test",
    "scope": "tools",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_travel_schedule",
    "method": "POST",
    "path": "/api/travel-schedule",
    "label": "POST /api/travel-schedule",
    "scope": "travel-schedule",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_travel_schedule_run",
    "method": "POST",
    "path": "/api/travel-schedule/run",
    "label": "POST /api/travel-schedule/run",
    "scope": "travel-schedule",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_upgrade_run",
    "method": "POST",
    "path": "/api/upgrade/run",
    "label": "POST /api/upgrade/run",
    "scope": "upgrade",
    "risk": "cost",
    "pathParams": []
  },
  {
    "id": "post_verification_captcha",
    "method": "POST",
    "path": "/api/verification/captcha",
    "label": "POST /api/verification/captcha",
    "scope": "verification",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_vouchers_claim",
    "method": "POST",
    "path": "/api/vouchers/claim",
    "label": "POST /api/vouchers/claim",
    "scope": "vouchers",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_web_search_fetch",
    "method": "POST",
    "path": "/api/web-search/fetch",
    "label": "POST /api/web-search/fetch",
    "scope": "web-search",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_web_search_search",
    "method": "POST",
    "path": "/api/web-search/search",
    "label": "POST /api/web-search/search",
    "scope": "web-search",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_zcode_captcha",
    "method": "POST",
    "path": "/api/zcode/captcha",
    "label": "POST /api/zcode/captcha",
    "scope": "zcode",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "post_zcode_claim_verification",
    "method": "POST",
    "path": "/api/zcode/claim-verification",
    "label": "POST /api/zcode/claim-verification",
    "scope": "zcode",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_agents_local_direct",
    "method": "PUT",
    "path": "/api/agents/local-direct",
    "label": "PUT /api/agents/local-direct",
    "scope": "agents",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_agents_local_direct_device_name",
    "method": "PUT",
    "path": "/api/agents/local-direct/device-name",
    "label": "PUT /api/agents/local-direct/device-name",
    "scope": "agents",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_auto_continue",
    "method": "PUT",
    "path": "/api/auto-continue",
    "label": "PUT /api/auto-continue",
    "scope": "auto-continue",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_branding",
    "method": "PUT",
    "path": "/api/branding",
    "label": "PUT /api/branding",
    "scope": "branding",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_captcha",
    "method": "PUT",
    "path": "/api/captcha",
    "label": "PUT /api/captcha",
    "scope": "captcha",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_client_identification",
    "method": "PUT",
    "path": "/api/client-identification",
    "label": "PUT /api/client-identification",
    "scope": "client-identification",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_cline_headers",
    "method": "PUT",
    "path": "/api/cline/headers",
    "label": "PUT /api/cline/headers",
    "scope": "cline",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_cloud_sync",
    "method": "PUT",
    "path": "/api/cloud-sync",
    "label": "PUT /api/cloud-sync",
    "scope": "cloud-sync",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_config",
    "method": "PUT",
    "path": "/api/config",
    "label": "PUT /api/config",
    "scope": "config",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_cors",
    "method": "PUT",
    "path": "/api/cors",
    "label": "PUT /api/cors",
    "scope": "cors",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_debug",
    "method": "PUT",
    "path": "/api/debug",
    "label": "PUT /api/debug",
    "scope": "debug",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_developer_role_compat",
    "method": "PUT",
    "path": "/api/developer-role-compat",
    "label": "PUT /api/developer-role-compat",
    "scope": "developer-role-compat",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_image_compress",
    "method": "PUT",
    "path": "/api/image-compress",
    "label": "PUT /api/image-compress",
    "scope": "image-compress",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_keepalive_strip",
    "method": "PUT",
    "path": "/api/keepalive-strip",
    "label": "PUT /api/keepalive-strip",
    "scope": "keepalive-strip",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_model_pricing",
    "method": "PUT",
    "path": "/api/model-pricing",
    "label": "PUT /api/model-pricing",
    "scope": "model-pricing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_models_compact_routes",
    "method": "PUT",
    "path": "/api/models/compact-routes",
    "label": "PUT /api/models/compact-routes",
    "scope": "models",
    "risk": "danger",
    "pathParams": []
  },
  {
    "id": "put_models_metadata",
    "method": "PUT",
    "path": "/api/models/metadata",
    "label": "PUT /api/models/metadata",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_models_title_routes",
    "method": "PUT",
    "path": "/api/models/title-routes",
    "label": "PUT /api/models/title-routes",
    "scope": "models",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_notifications",
    "method": "PUT",
    "path": "/api/notifications",
    "label": "PUT /api/notifications",
    "scope": "notifications",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_privacy",
    "method": "PUT",
    "path": "/api/privacy",
    "label": "PUT /api/privacy",
    "scope": "privacy",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_prompt",
    "method": "PUT",
    "path": "/api/prompt",
    "label": "PUT /api/prompt",
    "scope": "prompt",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_prompt_rules",
    "method": "PUT",
    "path": "/api/prompt/rules",
    "label": "PUT /api/prompt/rules",
    "scope": "prompt",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_queue",
    "method": "PUT",
    "path": "/api/queue",
    "label": "PUT /api/queue",
    "scope": "queue",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_quota",
    "method": "PUT",
    "path": "/api/quota",
    "label": "PUT /api/quota",
    "scope": "quota",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_reasoning_collapse",
    "method": "PUT",
    "path": "/api/reasoning-collapse",
    "label": "PUT /api/reasoning-collapse",
    "scope": "reasoning-collapse",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_retention",
    "method": "PUT",
    "path": "/api/retention",
    "label": "PUT /api/retention",
    "scope": "retention",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_retry",
    "method": "PUT",
    "path": "/api/retry",
    "label": "PUT /api/retry",
    "scope": "retry",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_routing",
    "method": "PUT",
    "path": "/api/routing",
    "label": "PUT /api/routing",
    "scope": "routing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_routing_errors",
    "method": "PUT",
    "path": "/api/routing/errors",
    "label": "PUT /api/routing/errors",
    "scope": "routing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_routing_groups",
    "method": "PUT",
    "path": "/api/routing/groups",
    "label": "PUT /api/routing/groups",
    "scope": "routing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_routing_parallel",
    "method": "PUT",
    "path": "/api/routing/parallel",
    "label": "PUT /api/routing/parallel",
    "scope": "routing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_routing_profile",
    "method": "PUT",
    "path": "/api/routing/profile",
    "label": "PUT /api/routing/profile",
    "scope": "routing",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_safeguards",
    "method": "PUT",
    "path": "/api/safeguards",
    "label": "PUT /api/safeguards",
    "scope": "safeguards",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_sanitize",
    "method": "PUT",
    "path": "/api/sanitize",
    "label": "PUT /api/sanitize",
    "scope": "sanitize",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_security_config",
    "method": "PUT",
    "path": "/api/security/config",
    "label": "PUT /api/security/config",
    "scope": "security",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_security_tunnel",
    "method": "PUT",
    "path": "/api/security/tunnel",
    "label": "PUT /api/security/tunnel",
    "scope": "security",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_sidebar_layout",
    "method": "PUT",
    "path": "/api/sidebar-layout",
    "label": "PUT /api/sidebar-layout",
    "scope": "sidebar-layout",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_stream_keepalive",
    "method": "PUT",
    "path": "/api/stream-keepalive",
    "label": "PUT /api/stream-keepalive",
    "scope": "stream-keepalive",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_task_jobs_id",
    "method": "PUT",
    "path": "/api/task-jobs/{id}",
    "label": "PUT /api/task-jobs/{id}",
    "scope": "task-jobs",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "put_task_plugins_id",
    "method": "PUT",
    "path": "/api/task-plugins/{id}",
    "label": "PUT /api/task-plugins/{id}",
    "scope": "task-plugins",
    "risk": "cost",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "put_timeouts",
    "method": "PUT",
    "path": "/api/timeouts",
    "label": "PUT /api/timeouts",
    "scope": "timeouts",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_tools_custom_mcps_id",
    "method": "PUT",
    "path": "/api/tools/custom-mcps/{id}",
    "label": "PUT /api/tools/custom-mcps/{id}",
    "scope": "tools",
    "risk": "write",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "put_tools_custom_skills_id",
    "method": "PUT",
    "path": "/api/tools/custom-skills/{id}",
    "label": "PUT /api/tools/custom-skills/{id}",
    "scope": "tools",
    "risk": "write",
    "pathParams": [
      {
        "name": "id",
        "catchAll": false
      }
    ]
  },
  {
    "id": "put_tools_image_generation_config",
    "method": "PUT",
    "path": "/api/tools/image-generation/config",
    "label": "PUT /api/tools/image-generation/config",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_tools_provider_selection",
    "method": "PUT",
    "path": "/api/tools/provider-selection",
    "label": "PUT /api/tools/provider-selection",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_tools_providers_provider",
    "method": "PUT",
    "path": "/api/tools/providers/{provider}",
    "label": "PUT /api/tools/providers/{provider}",
    "scope": "tools",
    "risk": "write",
    "pathParams": [
      {
        "name": "provider",
        "catchAll": false
      }
    ]
  },
  {
    "id": "put_tools_vision_config",
    "method": "PUT",
    "path": "/api/tools/vision/config",
    "label": "PUT /api/tools/vision/config",
    "scope": "tools",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_usage_schedule",
    "method": "PUT",
    "path": "/api/usage-schedule",
    "label": "PUT /api/usage-schedule",
    "scope": "usage-schedule",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_vision_compatibility",
    "method": "PUT",
    "path": "/api/vision-compatibility",
    "label": "PUT /api/vision-compatibility",
    "scope": "vision-compatibility",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_web_tool_emulation",
    "method": "PUT",
    "path": "/api/web-tool-emulation",
    "label": "PUT /api/web-tool-emulation",
    "scope": "web-tool-emulation",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_zcode_captcha_pool",
    "method": "PUT",
    "path": "/api/zcode/captcha-pool",
    "label": "PUT /api/zcode/captcha-pool",
    "scope": "zcode",
    "risk": "write",
    "pathParams": []
  },
  {
    "id": "put_zcode_version",
    "method": "PUT",
    "path": "/api/zcode/version",
    "label": "PUT /api/zcode/version",
    "scope": "zcode",
    "risk": "write",
    "pathParams": []
  }
]
