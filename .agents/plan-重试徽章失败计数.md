# 列表徽章「重试 N」改按失败轮数计数

## 现象

请求日志 08:42:47（重试 2、200）实际是：第 1 轮 Loomy 400 失败 → 第 2 轮 OfficeAce 果办成功，只重试了 1 次。
徽章数字此前取 `attempts`（后端契约「含首次、恒 ≥1」的总轮数），把首次也算了进去，读起来像重试了 2 次。

## 口径（用户确认：按失败轮数）

- 徽章数字 = 失败轮数（`attempt_details` 里 `error` 非空的项数）。
- 数字为 1 也显示（原先 `displayCount > 1` 才渲染数字，1 会只剩「重试」两字）。
- 并发同时试两家、一家先回另一家被取消（`notice` 配置，不计失败、`error` 为空）不算失败 → 数字 0，只显示「重试」不带数字。
- 运行中「重试中 · 第 N 轮」仍用 `attempts`（第几轮），不受影响。
- 详情弹窗「共 N 轮 · 失败 M 次」本来就正确，不动。

## 数据（近 6 天，attempts > 1 共 174 条）

- 143 条先失败后成功（其中 1 败 1 胜 117 条：由「重试 2」变「重试 1」）。
- 11 条全部失败（由「重试 N」变「重试 N」，N = 失败轮数 = 总轮数）。
- 6 条并发落败被取消（失败 0 → 由「重试 2」变不带数字的「重试」）。
- 14 条旧行 `attempt_details` 为空（失败 0 → 不带数字的「重试」）。

## 改动

- `desktop-tauri/src-tauri/server/src/server/request_stats/sql.rs`：`REQUEST_LIST_SELECT` 末尾追加 `failed_attempts`（`json_each(attempt_details)` 统计 `$.error` 非空项；非合法 JSON / 空表给 0）；`decode_request_list` 读第 55 列。
- `record.rs`：`RequestListRow` 加 `failed_attempts: i64`。
- `report.rs`：`list_entry_json` 仅 `attempts > 1` 时下发 `failedAttempts`（0 也下发，用于区分「多轮无失败」与「字段缺失」）。
- `desktop-tauri/ui-islands/src/islands/requests/request-cells.tsx`：`RequestEntry` 加 `failedAttempts`；徽章数字改为「多轮取 `failedAttempts`（缺字段退回 attempts - 1），单轮仍取内部重试数」；retry 徽章数字为 1 也显示；aria-label 改「重试 {n} 次」；运行中轮次标签改用 `attempts`。
- i18n：`i18n-src/{en,ja,ko,pt-BR,zh-Hant}/requests.json` 新增「重试 {n} 次」词条；重编 `ui/i18n/combined/*.js`。
- 重编 `ui/islands/`：`ui.js` + `request-cells-CLm3Slxr.js`、`request-detail-D1in_n69.js`、`requests-page-CrStHPRV.js`（旧分片同步删除）。

## 验证

- 真实库只读对拍：174 条多轮请求 SQL 计数与 Python 逐条 `json.loads` 计数 0 差异；抽样 row 16786 → failed_attempts=1，13235 → 0，13224 → 2；页大小 50 的列表查询 3.6ms。
- `i18n/check.mjs` 通过；`i18n/build.mjs` 通过。
- 前端 `npm run build`（tsc + 3× vite build）通过；`npm test` 7 文件 44 用例通过。
- Rust `cargo check -p agent2api-server`：本机未能完成（cargo 在 SMB target 目录编译阶段反复报 os error 2 卡住，已中止并清理进程）；改动仅为列表行字段透传，SQL 表达式已在真实库用 sqlite3 对拍（174 行 0 差异），待正常构建环境编服务端时一并验证。