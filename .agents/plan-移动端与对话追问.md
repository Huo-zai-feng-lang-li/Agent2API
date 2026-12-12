# 计划：移动端请求问答 + 对话助手接入请求详情

> 状态：已完成并随 3.6.17 发布（3.6.19 将手机端追问收进统一总结卡；3.6.20、3.6.21 继承）
> 历史基线：`main` @ `0d03df5c`（v3.6.16）

## 目标

1. 移动端请求详情支持「就这条对话继续问」，复用现有 `/api/stats/requests/ask`。
2. AI 助手对话能查某条请求的具体对话/工具动作，不再只看到诊断摘要。

## 边界

- 不改请求日志写库路径，不改总结缓存协议。
- 移动端只做单条请求追问，不做完整工具链 / 不做助手工具循环。
- 对话侧新增一个只读工具，返回「检索到的原文片段」，不嵌套调用第二个模型：
  助手自己基于片段回答，避免一次提问两次模型调用。
- 片段接口复用 `stats_ask` 的原文读取、12 MB 上限、问题 2000 字上限与引用编号。

## 接口

`POST /api/stats/requests/excerpt`

请求：`{ id, rowId?, question }`

响应：`{ success, evidence, citations }`

- `evidence` 是带 `[#n]` 的片段，≤ 约 6k 字。
- `citations` 与现有追问一致：`index / role / label / excerpt / tool?`。
- 不解析模型、不调用模型、不写请求日志。

现有 `POST /api/stats/requests/ask` 行为不变。

## 实现落点

### 后端

- `server/src/server/api/stats_ask.rs`
  - 抽出 `build_evidence(req_raw, res_raw, question)`，`ask` 与 `excerpt` 共用；
  - 新增 `stats_request_excerpt` handler 与纯函数测试。
- `server/src/server/http.rs`
  - 在 `/api/stats/requests/ask` 旁注册 `/excerpt`，保持通配之前。

### 对话助手

- `ui-islands/src/islands/assistant-gateway-tools.ts`
  - 新增只读工具 `read_request_excerpt`：参数 `id`、`question`、`rowId?`；
  - 调 `POST /api/stats/requests/excerpt`，返回 JSON（片段 + 引用），卡片摘要显示条数。
- `ui-islands/src/islands/assistant-tools.ts`
  - 工具进入 `ASSISTANT_TOOLS` 与 `TOOL_META`。
- `server/src/server/config/assistant_config.rs`
  - `ALL_TOOL_IDS` / `DEFAULT_ENABLED_TOOLS` 增加该 ID（31 → 32）；
  - 默认系统提示词补一句：先 `list_request_logs` 拿 id，再 `read_request_excerpt`，回答用 `[#n]`。
- `ui-shared/assistant-read-logs.ts`
  - `list_request_logs` 描述补一句指向新工具。
- i18n：新增工具名/描述/摘要文案，五语补齐并重建 combined 产物。

### 移动端

- `mobile/src/core/api-extras.ts`
  - 增加 `askRequest` 类型与函数，直接 POST `/api/stats/requests/ask`。
- `mobile/src/views/RequestConversationPreview.tsx`
  - 总结卡下增加追问块：线程、问题输入、发送、清空、引用 chip；
  - 线程按 `requestId` 存内存 + `localStorage`（`wb.reqThreads.mobile.v1`），最多 8 轮；
  - 历史只带最近 4 轮，问题 ≤ 2000 字；请求切换时清空 UI 状态；
  - 失败内联展示，不弹重复 toast。

## 性能

- 对话工具不调用模型，只做一次原文读取 + 关键词选段；模型调用仍只有助手本轮一次。
- 移动端每次追问只发问题 + 最近 4 轮历史；证据由后端限制在 6k 字。
- 不新增常驻缓存；移动端线程缓存只存问答文本和引用，不存原文。

## 验证

1. 后端：`cargo test -p agent2api-server --lib stats_ask`、`cargo test ... stats_transcript`。
2. 后端：`cargo check --locked` + `cargo tree --locked`。
3. 桌面：`ui-islands npm run typecheck && npm run build`。
4. 移动：`mobile npm run typecheck` + `npm run build`。
5. i18n：`node build.mjs`，检查新增键在五语产物中存在。
6. 隔离服务端（临时 `AGENT2API_PROXY_HOME`、13065、127.0.0.1）：
   - `/excerpt` 缺 id / 缺 question → 400；
   - 无原文 → 404；
   - 正常原文 → 200，含 `evidence` 与 `citations`；
   - `/ask` 回归仍正常。
7. 桌面助手手工检查：工具列表出现「读取请求对话片段」，勾选状态默认开启，调用卡片能展开片段。

### 实际结果

- `stats_ask` 5 个用例全过；`assistant_config` 新增 1 个用例全过。
- `cargo check --locked`、桌面/移动 typecheck + build、i18n 构建均通过。
- 隔离服务端：缺 id 400、缺 question 400、无原文 404、插入测试原文后 200
  且返回 `evidence` / `citations`；测试后已停进程并清理。
- 当时未改版本号；后续随 3.6.17 提交并发布。

## 回滚

- 后端：移除 `/excerpt` 路由与 handler；`ask` 仍可独立工作。
- 助手：从 `ASSISTANT_TOOLS` / `ALL_TOOL_IDS` 移除 `read_request_excerpt`，旧配置忽略未知键。
- 移动端：移除追问块与 `askRequest`，总结链路不受影响。
