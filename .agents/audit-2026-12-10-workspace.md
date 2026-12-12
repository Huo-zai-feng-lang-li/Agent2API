# 工作区改动审计报告

> 历史审计记录（基线 v3.6.13）；当前状态与残留风险以 [`.agents/handoff.md`](./handoff.md) 第 0 节为准。

- 日期：2026-12-10
- 基线：`main` @ `8ae607e5`（v3.6.13）
- 范围：工作区 21 个文件（19 个代码/文案/产物 + 新增审计报告与交接文档）
- 方法：源码逐行复核 + 单元测试（隔离临时目录）+ 前端 typecheck + 生产库只读抽查

## 0. 结论

| # | 问题 | 等级 | 状态 |
|---|---|---|---|
| 1 | 面板登录锁定在 CF 隧道下共用 `127.0.0.1` 桶，任何人可锁死管理员 | 严重 | 已修复，4 条测试覆盖 |
| 2 | 验证码台账满额清空整表 / 按到期淘汰仍先杀真人题 | 高 | 已修复（按来源淘汰 + 保护期 + 拒绝签发），5 条测试覆盖 |
| 3 | 提示词自述几乎必然误判、漏 Anthropic 真实形态、无 CSV 注入防护 | 中 | 已修复，12 条测试覆盖 |
| 4 | 浏览器 UA 被拆出 `NT` 当客户端名 | 低 | 已修复，7 例脚本验证 |
| 5 | 新增文案缺 en/ja/ko/pt-BR 翻译 | 低 | 已补，产物重建 |

全量回归：`960 passed / 0 failed / 11 ignored`（`node scripts/cargo-test.mjs`，隔离临时目录）。

## 1. 面板登录锁定（`server/src/server/api/panel.rs`）

**缺陷证据**：`ConnectInfo` 是 TCP 对端地址；cloudflared 在本机建连，隧道下所有公网用户的对端恒为 `127.0.0.1`，锁定共用一个桶 —— 匿名者打 5 次错密码即可锁死管理员。

**修复**：`client_ip()` 复用 `ip_util::extract_client_ip`，判据：
- 仅当 `trust_proxy && peer.is_loopback()` 才采信 `cf-connecting-ip` / `true-client-ip` / `x-real-ip` / `x-forwarded-for`
  （`core/ip_util.rs:175-203`），直连公网时伪造头无效；
- 解析失败退回 TCP 对端，不关掉锁定；
- 锁定判断、记录失败、清除失败三处已统一（`panel.rs` 368/391/406）。

**审计结论**
- 无新增对外暴露面：`/api/panel/captcha` 只多读了 `HeaderMap` 与 `ConnectInfo`，二者登录端点早已依赖。
- 权衡变化：分布式爆破不再触发全局锁定，每 IP 5 次；防护落到 ALTCHA PoW 与密码强度。这是有意取舍，已写入交接。
- 残留：`trust_proxy_headers=false` 时退回旧行为；CGNAT 下多人共享同一桶。

## 2. ALTCHA 台账（`server/src/server/altcha.rs`）

**缺陷证据**：旧实现 `retain(|_,_| false)` 满额清空；只改「淘汰最快到期」时，因到期时刻随签发递增，真人题必为最早到期，持续刷题下第一个被淘汰（本轮实测该回归断言失败）。

**现实现**（`make_room`）
1. 满额先淘汰**发起者自己**签发的题 → 刷题只消耗自己的配额；
2. 再淘汰超过 `GRACE_MS`(2 分钟) 保护期的闲置题；
3. 全是别人的新题 → 返回 `IssueError::Busy`（端点 429），**不删改在案条目**。

**审计结论**
- 终止性：每次循环至少删 1 条，`table.len()` 严格递减。
- 容量：`STORE_CAP=4096` 恒成立（测试 `capacity_is_bounded`）。
- 复杂度：满额时一次 O(n) 线性扫描（n≤4096），不再克隆整表并排序；旧实现每次满额分配约 4096 个 key 的副本。
- 一致性：`verify` 在互斥锁内 `remove` + 过期判断，与签发串行，无竞态。
- 残留：同一公网 IP 的多个用户（NAT/CGNAT）会互相消耗配额 —— 单来源淘汰无法区分「同 IP 的攻击者与受害者」，但已不会波及其他 IP。
- 仅内部状态变更，无协议/配置变更，旧客户端无需改动。

## 3. 提示词自述身份（新模块 `core/client/prompt_identity.rs` + 4 处接线）

**行为边界**
- 仅在 `source.client == "other"` 时补显示；只写 `client` 与 evidence（`method=prompt_identity`），**不写 `behavior_client`**，不参与模型选择与协议兼容。
- 接线点：`chat.rs`（/v1/chat/completions）、`protocol.rs`（/v1/responses、/v1/messages）、`gemini.rs`（generateContent/streamGenerateContent）。补齐了原先只有 chat 一处的不一致。

**防误判规则**（全部有测试）
- 前缀只认行首「你是 / 您是 / You are / You're」；
- 通用开头词（a/an/the/your/一个/一位/专业…）整名拒绝；
- 泛称整名（assistant/助手/AI 助手…）拒绝；
- 拉丁名 >4 词、多词无大写 → 拒绝（「You are responsible for writing code」不再成名）；
- 单小写词仍接受（aider / cline）；
- 公式起始符 `= + - @` 拒绝，防 CSV/Excel 公式注入（名字会进日志与统计导出）。

**形态覆盖**：OpenAI Chat（`system`/`developer`，字符串或文本块数组）、Anthropic `system`（字符串 / 数组块 / 历史 `{content:[…]}`）、Responses `instructions`、Gemini `systemInstruction.parts[]`。

**审计结论**
- 性能：仅 `other` 路径；截断 4096 字符、最多 8 行、前 3 条 message，开销可忽略。
- 借用安全：返回 `&str` 借用 payload，refine 内立即拷贝，无悬垂。
- 统计影响（预期内）：`client` 从 `other` 变为自述名，会作为新分桶进入来源统计/筛选；原先按 `other` 的视图不再包含这批请求。
- 残留：自述名可被调用方伪造（如自称某已知产品），只影响显示与统计归类，不影响转发与鉴权；「You are Bob」这类人名仍会被当作来源名（无法与产品名区分，接受）。

## 4. UA 兜底拆词（`ui-shared/model-api-key.ts`）

- 排除平台/引擎词（mozilla/applewebkit/nt/win64/x64/linux…），并按括号深度跳过注释段。
- 验证：无前端测试框架，用同构脚本跑 7 例（Chrome 桌面、Cuckoo、curl、python-requests、Safari 桌面、Codex、空串）全部符合预期。
- 只作用于 `client === 'other'` 且无 evidence 的历史日志显示，无后端影响。

## 5. 文案与产物

- `i18n-src/{en,ja,ko,pt-BR}/settings.json` 各 +1 行译文；`node i18n/build.mjs` 重建 `ui/i18n/combined/*.js`，5 个文件各 1 行差异。
- zh-Hant 由 opencc 自动生成，无需人工条目。

## 6. 验证矩阵

| 检查 | 命令 | 结果 |
|---|---|---|
| 后端全量单测 | `node scripts/cargo-test.mjs`（`RUST_MIN_STACK=33554432`） | 960 passed / 0 failed / 11 ignored |
| CI 同款 bin 编译 | `cargo check --locked -p agent2api-server --bin agent2api-server` | 通过 |
| 桌面 UI 类型 | `ui-islands: npm run typecheck` | 通过 |
| 移动端类型 | `mobile: npm run typecheck` | 通过 |
| i18n 产物 | `i18n: node build.mjs` | 与源一致，5 文件各 1 行 |

## 7. 风险清单（残留）

| 等级 | 描述 | 处置 |
|---|---|---|
| 低 | 同公网 IP（NAT/CGNAT）共用签发配额 | 接受；单来源只影响自身 |
| 低 | `trust_proxy_headers` 关闭时锁定退回共享桶 | 文档说明，默认开启 |
| 低 | 来源统计的 `client` 可被伪造 | 仅显示/统计，不影响鉴权与路由 |
| 低 | 满载且全为新题时新用户拿到 429 | 前端展示「安全校验获取失败 + 重试」 |
| 低 | Windows 默认测试栈下 `native_gateway_tests` 两例溢出 | 既有问题，与本次无关；单跑或 `RUST_MIN_STACK` 即过 |

## 8. 未采纳方案

- **按 IP 签发令牌桶**：自淘汰已阻断跨用户影响，引入新配置项与状态得不偿失；若后续出现分布式刷题再加。
- **无状态 HMAC challenge（去掉台账）**：可根治容量问题，但要重做防重放与本地面板语义，收益不匹配风险。

## 9. 过程备注

- 本轮曾直接执行一次裸 `cargo test`（未隔离 `AGENT2API_PROXY_HOME`），违反项目隔离约定；随后改用 `node scripts/cargo-test.mjs`。只读抽查生产库：`panelAdmin` 仍为本人账号、`securityConfig` 未被改写、测试时段无测试特征日志，判断未造成数据污染。
- 期间误建空文件 `=ro`（sqlite URI 写法导致），已删除。
- 未改版本号，不触发发版流程。
