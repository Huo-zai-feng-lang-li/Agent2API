-- v39: IP 安全监控、访问日志、黑白名单与 GeoIP 缓存表

CREATE TABLE IF NOT EXISTS ip_access_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ip TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    method TEXT NOT NULL DEFAULT '',
    path TEXT NOT NULL DEFAULT '',
    status INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    user_agent TEXT,
    api_key_masked TEXT,
    country TEXT,
    is_blocked INTEGER NOT NULL DEFAULT 0,
    block_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_ip_access_logs_ip ON ip_access_logs(ip);
CREATE INDEX IF NOT EXISTS idx_ip_access_logs_ts ON ip_access_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_ip_access_logs_blocked ON ip_access_logs(is_blocked, timestamp DESC);

CREATE TABLE IF NOT EXISTS ip_blacklist (
    id TEXT PRIMARY KEY,
    ip_pattern TEXT NOT NULL UNIQUE,
    reason TEXT,
    added_by TEXT NOT NULL DEFAULT 'manual',
    created_at INTEGER NOT NULL,
    expires_at INTEGER,
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_ip_blacklist_active ON ip_blacklist(is_active, expires_at);

CREATE TABLE IF NOT EXISTS ip_whitelist (
    id TEXT PRIMARY KEY,
    ip_pattern TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at INTEGER NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_ip_whitelist_active ON ip_whitelist(is_active);

CREATE TABLE IF NOT EXISTS ip_geo (
    ip TEXT PRIMARY KEY,
    geo_info_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);
