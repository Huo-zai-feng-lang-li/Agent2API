# 重试悬停 / 详情里「尝试 2 → 无结果记录」修复

## 现象

请求日志 08:42:47（标签「重试 2」、状态 200）的悬停面板：

- 切换路径：Loomy → OfficeAce 果办
- 尝试 1 · Loomy … → 失败（400）：上游返回 400: 内容太长了，请精简输入或开启新对话
- 尝试 2 · OfficeAce 果办 … → **无结果记录**（应为成功）

## 取证（只读查 `C:\ProgramData\Agent2API\agent2api.db`，requests.row_id=16786）

- 该请求 `attempts=2`、`status=200`、`duration_ms=272360`：尝试 1 loomy 400（134.2s）→ 尝试 2 officeace 成功（136.8s；`responseAt` / `finishedAt` 有值，`status=null`，`error=null`）。
- 近 6 天所有请求统计（`ts >= 1797000000000`）：`status=null` + `error=null` + `finishedAt` 有值 共 10134 条，其中：
  - **10118 条**：父行 2xx 且无 error，本轮 `responseAt` 有值、`notice` 为空 → 真正的会话式/插件转发成功（officeace 3770、workbuddy 2631、dumate 1160、raccoon 750、workswarm 604、lobsterai 467、qwenwork 299、codearts 246、loomy 117、trae 42…）。
  - **16 条异常**：11 条并发落败被取消（`notice`=「并发请求已由其他候选率先响应，本次尝试已取消（不计失败）」，`responseAt` 为空、父行 200）；3 条 408 + 2 条 504（父行非 2xx，无 error）。初版按「`finishedAt` 有值即成功」会把它们误标成成功，已收紧判据排除。
- 根因：`custom_stateful.rs` 成功时 `finish_last_attempt(None, None)`（注释约定「status=None → 前端渲染成成功（无状态码）」），但 `request-hover.tsx` 的 `AttemptRow` 与 `request-detail-pane.tsx` 的 `AttemptCard` 只在 `status` 有值时才显示成功，`status` 为空直接落到「无结果记录」。
- 相邻 08:47:20 那条（row_id=16787）是另一条新请求（attempts=1，会话粘住果办），不是这条的重试。

## 改动

- `desktop-tauri/ui-islands/src/islands/request-hover.tsx`：`AttemptDetail` 补 `responseAt` / `finishedAt`；`ChainPanel` 算整条请求是否成功（`requestOk`：2xx 且无 error）传给 `AttemptRow`；`AttemptRow` 在「无 error、无 status、非 inFlight、`requestOk`、本轮 `responseAt` 与 `finishedAt` 有值」时显示「成功」（绿色，沿用既有 `成功` 词条）。
- `desktop-tauri/ui-islands/src/islands/requests/request-detail-pane.tsx`：`AttemptDetail` 补 `responseAt` / `finishedAt`；`AttemptsSection` 用 `isOk(row)` 传 `requestOk`；`AttemptCard` 同一判据算 `settledSuccess`，徽章显示「成功」（success variant），`ok` 样式同步。
- 重建 `desktop-tauri/ui/islands/`：`ui.js`、`chunks/request-hover-SmkZMB-W.js`、`chunks/request-detail-B5wP5fod.js`；删除旧分片（`request-hover-DJj6gcXq.js`、`request-detail-D2YaZnx4.js` 及初版中间产物 `request-hover-C32BcvTi.js`、`request-detail-XXuNqGRd.js`）。

## 验证

- `npm run build`（`tsc --noEmit` + 3 个 vite build）通过；`npm test` 7 文件 / 44 用例全通过。
- 构建产物比对：仅 `ui.js` 与 request-hover / request-detail 两个分片变化，其余产物逐字节一致。
- 未改后端与词典（`成功` 词条已有 en / ja / ko / pt-BR / zh-Hant 译文）。