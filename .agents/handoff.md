# 会话工作总结与交接摘要

> 更新时间：2027-01-02　版本基线：v3.7.16（已发布，发布提交 `5a2410ea`；上一版 v3.7.15 `4630a263`）
>
> 当前 `main` 与 tag `v3.7.16` 均指向发布提交 `5a2410ea`（本仓库自建构建 Release 已发布）；副机 ZK-FUJI 本次按用户决定保持 3.7.15 未升级。

## 0. 当前接续状态

- **「请求标识」User-Agent 预置版本刷新并发布 v3.7.16（2027-01-02，已闭环）**：预置 UA 来自 `core/client/catalog.rs` 的 `CLIENTS` 写死快照（不自动同步；选中仅填入输入框，已保存账号 UA 不变；客户端识别只看产品名）。本次只更新 16 条数组项（Claude Code/Desktop `2.1.358`、Codex `0.180.0`、ZCode `4.0.0`、Cherry Studio `2.2.12`、Magpie `0.1.8258`、Hermes `1.1.3`、Cline `3.0.77`、Cursor `3.37.16`、OpenCode `2.7.0`、Kimi Code `2.12.0`、Zed `1.33.0`、Crush `1.2.1`、Qwen Code `0.36.1`、Goose `1.64.0`、Gemini CLI `0.74.1`），均经 npm registry / GitHub Releases / Cursor 官方下载接口于 2027-01-02 核实；Copilot（Marketplace 最高仅查到 `0.48.1` 低于现有 `0.68.0`）、DSH（latest 为 `0.4.0-rc.2` 预发布）、WorkBuddy 及无公开源 `1.0` 占位项保持不动。未改：Codex 订阅 `http.rs`（已每 12h 自动同步最新版）、OpenCode 免费档伪装 `emulation.rs`（官方 v2.7.0 UA 已变为 `opencode/<channel>/<version>/<name>` 或 `opencode/<version>` 且开始发 `x-opencode-project`，盲改版本号会拼出非官方格式，需抓包重做消融）、`egress.rs` 兜底 `Chrome/147.0.0.0`（当前 Chrome 稳定版 `160.0.8195.45`）及 Cline Pass `Cline/3.0.62` 成套头。版本号 `3.7.15 → 3.7.16`（不含数字 4）经 `prepare-release.mjs 3.7.16` 生成。已闭环：源码提交 `e23eab48` + 发布提交 `5a2410ea` 推 main，轻量 tag `v3.7.16` 指向 `5a2410ea`；本地 `client` 单测 62/62 通过（沙箱内需把 `TEMP`/`TMP` 指到 `target/` 下临时目录，否则系统 Temp 建目录报 OS error 5）、发版脚本自带 `cargo check --tests` 与冒烟测试通过、`cargo tree --locked` 通过；CI `frontend-artifacts`（`53258075728`）、`rust-tests`（`53258075754`，Win+Ubuntu 全过）、`build`（`53258080770`，5 个 job 全绿）全 success。Release `https://github.com/Huo-zai-feng-lang-li/Agent2API/releases/tag/v3.7.16` 非草稿非预发布，正文与确认草稿逐字一致，4 附件齐全（`Agent2API-3.7.16.apk` 6874840B、`agent2api-server-linux-x86_64.tar.gz` 21608406B、`agent2api-server-windows-x86_64.exe` 47859712B、`Agent2API_3.7.16_x64-setup.exe` 25410450B），`releases/latest` 已返回 `v3.7.16`。副机 ZK-FUJI 未升级（用户选择）。
- **报表悬停重复提示修复（2026-12-29，已发布 v3.7.15）**：报表页「模型用量」图例悬停时蓝色自定义气泡与系统黑色 `title` 提示框同时出现并重叠。已移除 8 处与自定义悬停气泡重复的原生 `title`（`report-recharts.tsx`、`rank-panel.tsx`、`provider-badge.tsx`、`chart-tooltips.tsx`、`request-cells.tsx`、`request-detail-pane.tsx`、`desktop-shell.tsx`、`accounts-usage-windows.tsx`）并重建 `desktop-tauri/ui/islands`；全量核对 `data-tip` / `@ui Tooltip` / `data-req-hover` / 图表 tooltip 无剩余重叠。验证：`tsc --noEmit` 通过、vitest 33 文件 174 项全过、`prepare-release 3.7.15` 通过。已闭环：修复提交 `0e0ad4fb` + 发布提交 `4630a263` 推 main，tag `v3.7.15`；`rust-tests`、`frontend-artifacts` 全绿，`build`（`52525438274`）全绿并发布 Release（4 附件，非草稿非预发布；Windows 服务端 exe SHA256 `32af190022df0eb3c930d836b0befa94b153f10e3a64bd4ff253fa31eccbb2b0`）。副机 ZK-FUJI 已升级到 3.7.15：服务 Running、PID 60888，`/api/panel/status` version=3.7.15，`/health` 200，`.service-update\ready.json` version=3.7.15，`C:\Agent2API\ui` 303 文件、新分片 `report-page-DsXCxlNv.js`，HTTP 返回的 `ui.js` 与本地哈希一致，升级前备份 `C:\Agent2API\backup-20261229-211849`。升级时发现：从 `C:\Temp` 解压后 Move 的 `ui` 会带着 `Authenticated Users:(M)` 继承权限，必须 `icacls C:\Agent2API\ui /reset /T /C /Q` 恢复安全继承并重启服务，否则 `ready.json` 不更新且影响一键更新。详见 `.agents/plan-修复报表悬停重复提示.md`。
- **积分消耗报表「今日」口径修复（2026-12-28，已发布 v3.7.13）**：生产库 12-28 显示 Loomy 4 个号各消耗 5000、AutoClaw 300/200/200/200，实际当天请求数均为 0；根因是 3.6.30 的 `daily_credit_burn::persist_report_usage` 桥接把任何余额下降写成 `account_credit_daily.credit_used`，与 v3.7.6 的过期拆分冲突，而 `usage_by_day` 对今天优先读按天表。修复：① 删除 `daily_credit_burn` 写报表按天表的桥接（`persist_report_usage` / `report_day_row`）及对应旧测试；② `credit_snapshots::usage_by_day` 今天改用快照明细现算（同一套过期拆分口径），当天明细 ≥2 条时覆盖按天表里的今日旧行，仅 1 条或缺失时保底；③ 新增回归 `today_ignores_stale_daily_row_when_balance_drop_is_expired_bonus`，更新 `report_reads_balance_only_days_from_the_daily_table` 的今日断言；④ 报表页「积分消耗」卡片移到「用量分布」上方。验证：`credit_snapshots::tests` 41 passed、`daily_credit_burn::tests` 5 passed、`cargo test --no-run` 通过、全量 `node scripts/cargo-test.mjs` 1465 passed / 0 failed / 11 ignored。已闭环：源码提交 `341c6c5f` + 发布提交 `c5444218` 推 main，tag `v3.7.13`；`frontend-artifacts`（`52265750821`）与 `rust-tests`（`52265751103`）全绿，`build`（`52265760609`）全绿并发布 Release（4 附件：`Agent2API-3.7.13.apk`、`agent2api-server-linux-x86_64.tar.gz`、`agent2api-server-windows-x86_64.exe`、`Agent2API_3.7.13_x64-setup.exe`，非草稿、非预发布）。副机 ZK-FUJI 已升级到 3.7.13 并校验通过（服务 Running、PID 93488，`/api/panel/status` version=3.7.13，`/health` 200，安装 exe SHA256 `d2cf24cb0c676d7262958b390f64f901217e5549aff47e11dc0c54b6fe4c753b` 与 Release 一致，`C:\Agent2API\ui` 303 文件、新分片 `report-page-BhOLBvL9.js`，升级前备份 `C:\Agent2API\backup-20261228-175140`）。未覆盖：账号页「今日消耗」列仍走原始余额下降口径（Loomy/AutoClaw 今天仍会显示 5,000 / 300）；Loomy 插件 0.1.5 自身把每日赠送积分读成 0（在插件仓库）。详见 `.agents/plan-修复积分消耗报表今日口径.md`。
- **合并上游 v3.7.6 并发布 v3.7.12（2026-12-26，已闭环）**：把 `upstream/main`（`da471ecf`，`97014f7f` 之后 17 个提交，371 个文件）合进 fork 的 3.7.11，两端功能全保留（表格冻结窗格/横向滚动条、refresh 未确认错误收口、模型测试后台任务、账号网页抓取 webview_capture、积分过期拆分 credit_expiry、通用插件宿主能力 desktop.credentials.declarative.v1 / crypto.pow.v1、trae.pkce.v2 自定义回调；解决官网 4 个官方插件在旧宿主报「Wasm 权限清单格式无效」「自定义本地回调配置标识无效或重复」）。关键点：① 上游把 `agent2api-provider-protocol` 从 git tag 依赖收回本地 workspace crate `desktop-tauri/src-tauri/protocol/`（根 `Cargo.toml` members 加 `protocol`、`server/Cargo.toml` 改 `path = "../protocol"`、`Cargo.lock` 去掉 git source 行），冲突时一度整份取 ours 导致测试编译报 `ProviderInfo` 缺字段，已按「上游内容 + 版本号 3.7.11」修复；② `credit_snapshots.rs` 融合上游 `DaySeries`/`credit_expired`/`credit_expiry` 与 fork 余额口径按天表优先，并给 fork 用例 `report_reads_balance_only_days_from_the_daily_table` 补 `seed_daily_requests`（上游语义：余额口径无请求证据的按天行判过期）；③ 产物全部重建（402 个 assistant operations 含 `POST /api/plugins/scripts/install-archive`、i18n 5 语、ui-islands、mobile）。验证：`node scripts/cargo-test.mjs` 1465 passed / 0 failed / 11 ignored；`cargo check --locked --bin agent2api-server`、`cargo tree --locked` 通过；ui-islands vitest 174/174、build（tsc + 三份 vite）通过；i18n check/build、mobile build 通过。已闭环（2026-12-26 晚）：PR #2 合并入 main（`0c3c7d4f`）→ `node scripts/prepare-release.mjs 3.7.12 --force` 发布提交 `db25fcc6` 推 main、打 tag `v3.7.12` → fork `build.yml` run `51962298440` 全绿、Release `v3.7.12` 4 个附件（`agent2api-server-windows-x86_64.exe` 47851008 bytes sha256 `d848496d10b7761a39dfab4de2ddcffd1a7ce4075b25477f25486fbcb94a7825`）→ 副机 ZK-FUJI 升级成功（复用 `Doubao-Admin-Autostart` 高权限计划任务临时替换 `Doubao.exe` 跑 `update-service.ps1`，结束后已恢复原 `Doubao.exe`）：安装 exe 哈希匹配、`C:\Agent2API\ui` 303 文件与 tag 产物一致、`/api/panel/status` `version=3.7.12`、`/health` 200，备份 `C:\Agent2API\backup-20261226-230547`，副机临时 staging 已清理。详见 `.agents/plan-合并上游v3.7.6.md`。
- **安全监控「仅看外网」同时隐藏内网 IP（2026-12-21，工作区未发布）**：原 `external_only` 只排除 `127.0.0.1 / ::1 / localhost`，局域网来源（如 `192.168.110.150`）仍出现在日志列表与 TOP 5 活跃 IP。`security_store.rs` 新增 `EXTERNAL_IP_SQL`（排除 IPv4 回环/10/8/172.16-31/192.168/16/169.254/16/0.0.0.0 与 IPv6 回环/未指定/fc00::/7/fe80::/10），`get_ip_access_logs(external_only)` 与 `get_security_stats().top_ips` 共用；`is_private_ip` 补 IPv6 链路本地；前端标签改为「仅看外网 (隐藏 127 与内网)」并重建 `ui/islands`。新增单测 `external_only_filter_hides_loopback_and_lan_ips`（SQL 与 Rust 判定对拍）；`security_store::tests` 2 passed，ui-islands typecheck/build、vitest 46 passed。
- **构建缓存预热 workflow（2026-12-20，已提交 `4cdebb5c` 并推 `main`）**：排查 v3.7.5～v3.7.9 构建发现 Windows 桌面/服务端仅 restore-key 命中 `main` 上 2026-12-12 旧缓存、Linux 服务端 5 次全 miss（tag 缓存按 ref 隔离，且 `Cargo.lock` 的包版本随发版变化导致主 key 必 miss）。新增 `.github/workflows/warm-build-cache.yml`：监听 `build` workflow 成功（push）后在默认分支 `main` 作用域重跑 Windows 桌面端、Windows 服务端、Linux 服务端构建并写缓存，保留 `workflow_dispatch`；已手动触发 run `50631925144`（ref `main` / head `4cdebb5c`）三个 job 全部成功，确认 `Windows-cargo-v2-846658cb...`、`Windows-cargo-server-v2-846658cb...`、`Linux-cargo-v2-1c38bd82...` 三个新缓存均挂在 `refs/heads/main`，下一版 tag 的 `restore-keys` 可直接恢复上一版 `target/`。详见 `.agents/plan-缓存预热.md`。
- **限制器新增「触发 429」本地指标（2026-12-20，工作区未发布）**：需求——自定义 API（如 `api.daseinai.xyz`）上游 429 后需次日才恢复，原 `error_policy_finish` 只做短时冷却，冷却到期后下次对话会重试该账号；限制器本地指标原只有 tokens/requests，无法表达「今日已 429，次日再用」。现新增本地指标 `rate_limit_hits`（UI 标签「触发 429」）：`error_policy_finish` 的 `finish_failure` 与 `record_parallel_failure` 遇到真实上游 429（`counts_as_upstream_429`：status 429 且排除本地合成的 `model_cooling_down`）且账号存在时调用 `limiter::counter::note_rate_limit`（幂等键 `{requestId}:429:{accountId}`，`INSERT OR IGNORE`，只累加 `rate_limit_hits`）；schema v53 给 `account_limiter_events` 加 `rate_limit_hits INTEGER NOT NULL DEFAULT 0`；`Metric::RateLimitHits` 走 `is_local` 本地计数路径（总数/按模型、统计周期校验、unlimited 不拦截）；前端限制器指标下拉（本地来源）加入该项、默认阈值 1，`conditionText/readingText/limiterHit/needsBalance` 同步；i18n 新增 2 词条并补 en/ja/ko/pt-BR、重编词典与 `ui/islands` 产物。验证：cargo-test `limiter::` 29 passed、`schema::` 10 passed、`error_policy` 11 passed，全量 `cargo-test.mjs` 1183 passed / 0 failed / 11 ignored；ui-islands typecheck/46 vitest/build 通过。用法：本地用量保护 → 触发 429 ≥ 1 次 → 自然日 → 北京时间（UTC+8）→ skip/disable，次日 0 点自动恢复。详见 `.agents/plan-限制器429指标.md`。
- **请求日志「尝试 2 → 无结果记录」修复（2026-12-20，工作区未发布）**：会话式/插件转发（OfficeAce、Loomy、qwenwork 等）成功时明细 `status=null, error=null, responseAt/finishedAt` 有值（`custom_stateful.rs` 的 `finish_last_attempt(None, None)`），而 `request-hover.tsx` 的 AttemptRow 与 `request-detail-pane.tsx` 的 AttemptCard 只在 status 有值时显示成功 → 成功的第二轮显示成「无结果记录」。已按「无 error、无 status、非进行中、父行 2xx 且无 error、本轮 responseAt 与 finishedAt 有值 = 成功（无状态码）」修复两处并重建 `ui/islands` 产物（`ui.js` + request-hover-SmkZMB-W / request-detail-B5wP5fod 分片）。判据刻意排除 16 条边缘记录（11 条并发落败被取消、3 条 408、2 条 504 超时）不标成功；近 6 天命中 10118 条真实成功。`重试 2` 的 2 是轮数（attempts=2：尝试 1 Loomy 400 失败 → 尝试 2 OfficeAce 成功），不是重试失败次数。typecheck、vitest（44 passed）、build 通过。详见 `.agents/plan-尝试明细成功显示.md`。
- **列表徽章「重试 N」改按失败轮数计数（2026-12-20，工作区未发布）**：原数字取 `attempts`（含首次总轮数），1 败 1 胜显示「重试 2」；用户确认按失败轮数（`attempt_details` 中 `error` 非空项数）显示，1 也显示数字，并发落败被取消不计失败。后端 `request_stats` 列表查询新增 `failed_attempts` 列并下发 `failedAttempts`（仅 attempts>1），前端 `request-cells.tsx` 徽章改用该值，运行中「第 N 轮」仍用 attempts；新增 i18n 词条「重试 {n} 次」并重编 dictionaries 与 islands。前端 tsc/44 单测/vite build、i18n check/build 通过；真实库 SQL 对拍 0 差异；Rust 本机 cargo 在 SMB target 编译阶段报 os error 2 卡住未能完成，待构建端验证。详见 `.agents/plan-重试徽章失败计数.md`。
- **账号列表滚动抖动二修（2026-12-18，工作区未提交）**：首轮修复已随 v3.7.6 发布；反馈“还有轻微晃动”后继续定位：① 估算公式漏算多分组换行/积分明细/徽标/恢复倒计时/折叠行/“+N”胶囊，已按真实 CSS 盒模型精确到 0.001px；② TanStack `itemSizeCache` 不随 `estimateSize` 失效，用量到达前测得的占位高度（52.08/70px）在行卸载后残留，滚回重测造成 100px 级跳动，现按旧布局清理估算变化行的缓存并补偿视口上方 `scrollTop`（含吸顶表头遮挡区）；③ 窄屏 ≤767px 卡片布局禁用虚拟化并改底部滚动分页。Chromium 160 账号/12 变体复测：桌面上下滚、快速上滑 `moveCount=0`，窄屏非虚拟 `moveCount=0`，异步用量到达可见锚点漂移 0~0.14px；typecheck、vitest（44）、build 全通过，已重建 `ui/islands` 产物。详见 `.agents/plan-账号列表滚动抖动.md`。
- **账号列表展开/滚动抖动修复（2026-12-18，工作区未发布）**：
  - 取证：`accounts-list-body.tsx` 的 `estimateSize` 写死 96/52（旧卡片高度），实测表行高为分组条 33px、账号行 52.08px（无读数）/101.84（1 窗口）/131.19（2 窗口）/160.53（3 窗口）/150.31（双列分组）；`collapsed/groups/columns` 变化的 `useEffect` 调用 `virtualizer.measure()` 清空全部 `itemSizeCache`，且滚动时每次可见 key 变化都 `patch({visibleUsageIds})` 触发整页重渲染。Chromium 复现：展开分组 `scrollTop` 跳 2061→1734、`scrollHeight` 8060→10714→10450；滚动条拖到 4000 时 `scrollTop` 被改写 4000→3693→3649。
  - 改动：删除 `measure()` 调用；估算高度改为 33px 分组条 + 按用量窗口/分组形态估算账号行（`estimateAccountRowHeight`）；新增 `setVisibleUsageIds` 静默更新（不 bump version）；稳定虚拟器回调；补 `scrollHost` 挂载后补渲染以绑定父组件滚动容器并重测 `thead`。重建 `desktop-tauri/ui/islands/` 产物。
  - 验证：同页复现三种场景（跳转/平滑滚/收起展开）行 top 偏差 0、`scrollTop` 不再被改写、`scrollHeight` 稳定；`npm run typecheck`、`vitest run`（44 passed）、`npm run build` 通过。详见 `.agents/plan-账号列表滚动抖动.md`。
- **积分消耗表显示服务商徽章（2026-12-16，工作区未发布）**：
  - 现象：报表页「Top 账号」每行有提供商徽章，下方「积分消耗」表只有账号名。
  - 原因：`credit-panel.tsx` 的 `CreditRow` 没渲染 `ProviderBadge`（此前它只是 `report-page.tsx` 的私有函数）；`/api/stats/credits` 的账号行也缺 `provider / providerLabel`。
  - 改动：`ProviderBadge`（含 `inferLocalDirectProvider` 与窗口窄类型）抽到 `ui-islands/src/islands/report/provider-badge.tsx`，`report-page.tsx` 改为引用；`credit-panel.tsx` 账号名后渲染徽章；`credit-data.ts` 的 `CreditAccount` 加可选 `provider / providerLabel`；后端 `request_stats.rs` 抽出 `fill_account_providers`，`usage_summary` 与 `credit_report` 共用（`credit_snapshots.rs` 响应文档注明由调用方补齐）。
  - 验证：`ui-islands` typecheck + build 通过（`ui/islands/ui.js` 已重建）；`cargo check -p agent2api-server --lib` 通过；新增 `credit_report_accounts_get_provider_from_account_table_and_request_history` 通过，`credit_snapshots` 33 passed、`request_stats::tests` 27 passed。
- **积分消耗报表空态修复（2026-12-15，随 v3.6.30 发布）**：
  - 取证：报表只认 CodeArts 的 `wallets[].creditUsed`；WorkBuddy / DuMate / OfficeAce 等只回剩余余额，`extract_wallets` 拿不到快照，所以这张卡永远空。真实库里只有 4 个 `codearts-account-*` 有快照且 `credit_used` 恒 0；而账号页「今日消耗」（`daily_credit_burn`，余额下降口径）同一天是有数的（DuMate 50 份样本 1535.99→533.55）。
  - 改动：`daily_credit_burn` 在余额读数变化时把当日结论（used/resets/samples）upsert 进报表的按天表 `account_credit_daily`（只对「没有 creditUsed」的账号写，CodeArts 仍由 `credit_snapshots` 的原钱包口径汇总，不双写）；`credit_snapshots::usage_by_day` 改为「按天表优先、含今天，明细只补按天表没有的 (账号, 日)」；`firstSnapshotAt` 取「明细最早」与「按天表最早」更早者；空态文案改为「没有测到积分消耗（余额读数有变化才算得出，充值或重置的那一段不计）」并补 en/ja/ko/pt-BR/zh-Hant 词典与合并产物。
  - 验证：全量 `cargo test --lib` **995 passed / 0 failed**（`RUST_MIN_STACK=33554432`，Windows 默认栈会溢出既有的两个 gateway 用例）；`credit_snapshots` 33 passed、`daily_credit_burn` 6 passed（新增用例覆盖：余额口径按天行被报表读到、今天按天表优先不叠加、`firstSnapshotAt` 取按天表最早）；`ui-islands` tsc+build、i18n build 通过。
  - 遗留：余额口径的消耗从 3.6.30 起才有账，升级前历史补不回来（余额明细只留 2 天）；账号页「今日消耗」逻辑不变。
- **报表热力图横向滑条 + 积分消耗空态诊断（2026-12-15，滑条修复随 v3.6.29 发布）**：
  - 热力图滑条取证：`desktop-tauri/ui/css/page-report.css` 的 `.report-hm-scroll` 写了 `scrollbar-width: thin`，Chromium 121+ 因此弃用整站的自定义滚动条、换成带箭头的原生细滑条常亮；真正的溢出只是 53 列 `1fr` 在部分引擎里凑整出的几像素，落在末列空白格上看不见。悬停提示不是原因：`.report-hm-tooltip` 是 `position: fixed` 且挂在外层 `.report-hm-body`（`activity-panel.tsx:225`），实测显示前后 `scrollWidth` 都是 1177 不变。
  - 改动：去掉该容器的 `scrollbar-width: thin`「恢复移入才浮现」，`.report-hm-pt-wrap` 加 `overflow-x: clip` 裁掉凑整溢出。验证（Chromium 159 + 真实 report-page + 模拟一年热力图）：1536 宽下 `scrollWidth == clientWidth`（1177）；人为给网格加 3px 溢出时，有 clip 仍是 1177（不修则 1180 > 1177，必出滑条）；700 宽下 560 > 508 仍照常横向滚动。
  - 积分消耗空态取证（只读查 `C:\Users\Administrator\.agent2api\agent2api.db`，`mode=ro`）：`account_credit_snapshots` 1820 行，只有 4 个 `codearts-account-*`；每个钱包 `credit_used` 最小=最大=0、`credit_remaining == credit_total`（300–400）；`account_credit_daily` 11 行（12-10～12-14）全为 `credit_used=0 / resets=0`、每天 19–39 条样本。`credit_snapshots.rs::build_report` 只列 `creditUsed>0 || resets>0` 的账号 → `accounts: []`，而 `firstSnapshotAt` 非空 → 前端落到「所选范围内未测得积分消耗（快照不足时无法计算）」。真正在跑量的账号（OfficeAce 果办 / WorkBuddy / DuMate）余额响应里没有 `wallets[].creditUsed`（`extract_wallets` 只认这个形状），从来不会进这张表。
  - 遗留：「快照不足时无法计算」对这种「有快照但读数一直是 0」不准确；要分档需后端多回一个「区间内有快照的账号数」，前端在 `credit-panel.tsx:93` 分开写。滑条改动已随 v3.6.29 发布，装好的 v3.6.28 需更新到 3.6.29 才看得到；积分空态只做了诊断，没有改代码。
- **报表排行卡重叠与悬停溢出修复（2026-12-15，随 v3.6.28 发布）**：
  - 取证：`desktop-tauri/ui/css/page-report.css` 的数值列定宽 60px，而单元格内容是「tokens + 费用」且 `white-space: nowrap`，实测 83–89px（超宽时 `text-align: right` 退化成靠左溢出），于是费用压到占比列上、tokens 压住进度条末端；`desktop-tooltip.tsx` 每行文本是弹性子项，自动最小尺寸取「最长不可断片段」，账号 id（`workbuddy-account-` + 64 位哈希）把整行撑出 320px 气泡 —— 后者已在真实桌面窗口点开账号行提示截图确认。
  - 改动：数值列改 `minmax(<下限>, max-content)`（基础 / ≤1400 / ≤1180 / ≤767 四档同步）；费用文本从 Tailwind 工具类挪到 `.report-rank-cost`（11px、6px 间距）；进度条轨道加 `border-radius: var(--r-pill)`；提示文本 span 加 `min-w-0 [overflow-wrap:anywhere]`。涉及 `page-report.css`、`report/rank-panel.tsx`、`desktop-tooltip.tsx` 与重建后的 `ui/islands/ui.js`（`ui.css`、`login.js` 重建后无差异）。
  - 验证：`ui-islands` typecheck + build 通过；用本地静态服务挂真实 `ui/` 目录 + 模拟 `workbuddyDesktop.getStatsSummary`，在 1536 / 1366 / 1060 / 700 四个视口量取：数值文本不越列、不碰占比、不压进度条，列表无横向溢出，页面零报错；长 id 提示气泡 320×69，文本在气泡内换行。
  - 状态：已随 v3.6.28 发布（tag 推 origin 后由本仓库 build.yml 自建构建）。已安装的桌面端需更新到新版才有变化；提示里仍显示完整账号 id（只修溢出，没动内容）。
- 3.6.21 发布提交包含以下修复：总结/追问优先复用「AI 助手」当前对话模型；总结缓存升到 `v6` 失效旧结果；点击「AI 总结」或「继续问」都会把「总结 + 追问」整张卡滚到顶部，并在程序滚动期间锁住懒加载，避免旧请求把卡片顶走；请求详情关闭按钮与上/下条按钮统一为 `outline` 同组样式。
- **3.6.21 之后追加修复（工作区未发布）**：总结/追问卡改为与筛选栏共用吸顶容器，删除 `scrollIntoView`，对话再长、懒加载补多少历史卡片都固定在 `DialogBody` 顶部可见；卡片限高 `62vh` 并内部滚动，打开追问时自动收起总结正文，输入框始终可见。详见 `.agents/plan-总结追问卡吸顶.md`。
- **3.6.22 发布内容（准备中）**：上述吸顶修复 + 请求链路第一批性能优化（`verbose_hot` 热路径、下行 `TCP_NODELAY`、8 条固定 SQL `prepare_cached`、转发 body `mem::take`、启动预热路由快照、server release `opt-level=3`）。审计与验证见 `.agents/audit-2026-12-12-性能-请求链路.md`、`.agents/plan-性能修复.md`；`cargo check`、`cargo test --lib`（补栈 984/0）、`cargo check --release`、`ui-islands` typecheck/build 均通过。
- **3.6.22 追加（工作区未发布）**：请求日志「继续问」的参考条改为可点跳转（按编号+角色认条目，摘要兜底，必要时切回「全部」并按需抬高懒加载，落点高亮 1.8s）；预览里的 `.cv-img` 支持点击放大（portal 遮罩，Esc / 点任意处关闭，打开时锁详情滚动）。计划与验证见 `.agents/plan-预览引用跳转与图片放大.md`；`ui-islands` typecheck/build 通过，四语补译 + 词典重建。
- **3.6.22 再追加（工作区未发布）**：AI 总结默认改为「自动（全文）」——整段对话不截断塞入，上游报上下文超限时逐级退档重试（Auto → Full → Extended → Standard → Lite），并放大超时到 240s；界面保留「自动/精简/标准/尽量全」四档手动控件，卡片显示「已读 N 字 · 覆盖 X/Y 条 · 省略 M 条 /（全文）」。`cargo test --lib stats_transcript` 14 passed（含全文不截断用例）、`ui-islands` typecheck/build 通过。详见同一份 plan 的「读取档位」段。
- **3.6.22 图片追加（工作区未发布）**：总结直接带图，不做转述——新增 `stats_transcript/images.rs` 按顺序收集内联 data URI（当时上限 6 张、单张 ≤2MB 字符、合计 ≤6MB，后由下条改为最近 8 张），总结消息改多模态数组，400/415/422 时自动退成纯文本重试；响应回传 `images / imagesSkipped / imagesDropped`，卡片显示「含 N 张图」。`stats_transcript` 17 passed、前端 build 通过。
- **3.6.22 多图追加（工作区未发布）**：长会话图片改为「最近的优先 + 同图去重 + 上限 6→8 张」，总大小仍卡 6MB；输出按原顺序，正文占位不乱。提示语同步为「最近的 N 张（相同图片只附一次）」，跳过原因补「超出数量」。`stats_transcript` 19 passed。
- **3.6.22 追问带图（工作区未发布）**：`stats_ask` 复用 `Transcript::build` 的图片（不重复解析），只带最近 3 张、单张 ≤1.5M 字、合计 ≤2M 字，且仅当证据里出现「[图片]」时；content 改多模态，与总结共用 `content_with_images`，400/415/422 去图重试一次；响应回传 `images/imagesSkipped/imagesDropped`，面板显示「含 N 张图」。`stats_` 31 passed。
- 请求详情改为**右侧**半屏抽屉；3.6.20 曾是左侧、3.6.19 是居中弹窗，安装包含本次修复的版本才能看到右侧抽屉。
- 验证：`stats_summarize` 5 passed、`stats_ask` 5 passed；`ui-islands` typecheck/build 通过。
- 构建加速：Windows 双 job 并行 + 仓库根 `target/` 缓存已实测；`48954095041` 冷缓存 19m01s，`48955864647` 命中缓存 12m58s。
- `v3.6.21` Release 已发布（四份产物：Windows NSIS、Windows 服务端 exe、Linux 服务端 tar.gz、Android APK）；构建 run `48962577594` 全绿，Release 任务成功；页面：`https://github.com/Huo-zai-feng-lang-li/Agent2API/releases/tag/v3.6.21`。
- `v3.6.20` Release 四份产物未改动。
- 更新日志正文与 GitHub Release 一致；tag、Release 与安装包均指向发布提交 `df69bced`。
- 已知边界：手机端对话没有接入 37 个助手工具（其背后是 369 个网关操作）；369 个操作没有逐个真实执行；真实模型 `tool_call → 确认卡 → 执行 → 回填` 仍未做完整端到端验证。
- 详细方案与验证记录见 `.agents/plan-发布构建加速.md` 与 `.agents/plan-请求总结模型与追问滚动.md`。

以下第 1–7、9 节保留为历史记录，部分“未提交/未发版”表述已过时；第 8 节是仍未实施的手机端风险决策。均以本节为准。

## 1. 历史记录：3.6.13 前后的工作区改动（已归档）

三块安全/显示修复，全部在 `desktop-tauri/`：

1. **面板登录锁定改用真实客户端 IP**（`server/src/server/api/panel.rs`）
   - `client_ip()` 复用 `ip_util::extract_client_ip`（仅 TCP 对端为 loopback 且
     `trust_proxy_headers` 开启时采信 `CF-Connecting-IP` / `X-Real-IP` / `XFF`）。
   - 锁定、记录失败、清除失败三处统一用该 IP；隧道下不再全网共用一个
     `127.0.0.1` 锁定桶（旧行为：任何人打 5 次错密码即可锁死管理员）。
   - `/api/panel/captcha` 也取同一来源，供签发配额使用。

2. **ALTCHA 台账改造**（`server/src/server/altcha.rs`）
   - 旧实现满 4096 条直接清空整表；仅改成「淘汰最早到期」仍会先淘汰真人
     正在解的旧题（该回归测试实测必挂）。
   - 现为 `make_room`：满额先淘汰**发起者自己**签发的题，再淘汰超过
     `GRACE_MS`(2 分钟) 保护期的闲置题；全是别人的新题时**拒绝签发**
     （`IssueError::Busy` → 429），不动在案条目。
   - 台账条目带 `source: IpAddr`，容量仍由 `STORE_CAP=4096` 限住。

3. **提示词自述身份补「来源」显示**（新模块 `core/client/prompt_identity.rs`
   及 `api/pipeline.rs`、`chat.rs`、`protocol.rs`、`gemini.rs`、
   `ui-shared/client-identification.ts`）
   - 只在头部识别为 `other` 时生效，从 system prompt 抓「你是 X / You are X」，
     只改显示字段 `client` 与 evidence，**不动 `behavior_client`**。
   - 覆盖 OpenAI Chat（含 `developer` 角色）、Anthropic `system`（字符串 /
     数组 / 历史 `content` 数组）、Responses `instructions`、Gemini
     `systemInstruction`。
   - 防误判：通用开头词（冠词/代词/中文数量词）、泛称整名、>4 词、
     多词无大写、公式起始符（CSV 注入）一律拒绝。

4. **UA 兜底拆词**（`ui-shared/model-api-key.ts`）：排除平台/引擎词并跟踪
   括号深度，浏览器式 UA 不再显示 `NT`；拆不出回退「未知客户端」。

5. **文案**：新增「提示词自述身份」，en / ja / ko / pt-BR 已补译，
   `ui/i18n/combined/*.js` 已重建（5 个文件各 1 行）。

## 2. 验证结果

- `node scripts/cargo-test.mjs`（隔离临时目录）：**960 passed / 0 failed / 11 ignored**。
  本机需 `RUST_MIN_STACK=33554432`，否则 `native_gateway_tests` 两个用例
  在 Windows 默认栈下溢出（既有问题，与本次改动无关；单跑或加大栈即通过）。
- `cargo check --locked -p agent2api-server --bin agent2api-server`：通过。
- `ui-islands` / `mobile` `npm run typecheck`：通过。
- `desktop-tauri/i18n` 的 `node build.mjs`：产物与源一致。

## 3. 残留风险（已知）

- ALTCHA 同一公网 IP（NAT / CGNAT 后多人）仍会互相消耗配额；单来源刷题
  只会踩自己的题，不影响其他 IP。
- `trust_proxy_headers` 关闭时锁定退回「按 TCP 对端」，隧道下等于退回旧行为。
- 来源统计里的 `client` 是调用方自述文本，可被伪造（仅影响显示与统计归类）。

## 4. 下一步

- 按 `AGENTS.md` 与 `.agents/skills/release-flow/SKILL.md` 走提交/发版；
  本次未改版本号，无需 `prepare-release`。
- 若继续加固：可给 `/api/panel/captcha` 增加按 IP 的签发令牌桶（当前靠
  自淘汰已阻断跨用户影响，未引入新配置项）。

## 5. 历史任务（2026-12-10）：请求日志总结优化 + 单条追问

> 原 `plan-请求日志追问.md` 已过时删除；当前实现、模型优先级与滚动修复见第 0 节及 `.agents/plan-请求总结模型与追问滚动.md`。本节保留 3.6.17 当时的设计记录。

### 5.1 改动

- 新增 `server/src/server/api/stats_transcript/`（`mod.rs` / `parse.rs` / `tests.rs`）：
  把 OpenAI Chat、Anthropic Messages、Responses `input`、Gemini `contents` 的请求，
  以及 JSON / SSE 响应解析成带编号的 `Turn`，保留工具名、工具参数、工具结果。
- 重写 `server/src/server/api/stats_summarize.rs`：总结输入改为「概况 + 工具动作索引 +
  头尾对话」，工具参数/结果不再被 300 字截断；提示词改为四段结构化输出并带 `[#n]`
  依据；当时模型优先级为「显式 model > assistant.model > titleModel > 原请求模型」，
  该顺序已在 3.6.21 修正为「assistant.model > 显式 model > 原请求模型 > titleModel」；
  `max_tokens` 600 → 1200。
- 新增 `server/src/server/api/stats_ask.rs` 与 `POST /api/stats/requests/ask`：
  按问题用关键词、中文二元组、工具名、显式序号、最近轮次选片段，证据 ≤ 6k 字，
  回答带 `[#n]` 引用；空 `RequestTelemetry`，不写请求日志。
- 桌面端新增 `ui-islands/src/islands/requests/request-ask-panel.tsx`，并在
  `request-preview-pane.tsx` / `request-detail.tsx` 接入「继续问」；线程按
  `requestId` 存 localStorage，最多 8 轮 / 12 条请求。总结缓存键升到
  `wb.reqSummaries.v2`。
- 桥接：`src-tauri/src/bridge.rs` 与 `server/src/web_shim.rs` 增加 `askStatsRequest`。
- i18n：`requests` 域新增 20/29 条文案（en/ja/ko/pt-BR/zh-Hant），
  `i18n/scan.mjs` 登记 `request-preview-pane.tsx` / `request-ask-panel.tsx`，
  `ui/i18n/combined/*.js` 已重建。

### 5.2 验证

- `cargo test -p agent2api-server --lib`：**976 passed / 0 failed / 11 ignored**。
- `cargo test ... stats_transcript`：11 passed；`stats_ask`：3 passed；
  `stats_summarize`：2 passed。
- `cargo build -p agent2api-server --bin agent2api-server`：通过。
- `ui-islands` `npm run typecheck` + `npm run build`：通过。
- `mobile` `npm run typecheck`：通过。
- `i18n` `node build.mjs`：15 个产物生成，新增文案在 5 种语言中可查。
- 隔离服务端（`AGENT2API_PROXY_HOME` 临时空目录、`13065`、`127.0.0.1`）：
  `POST /api/stats/requests/ask` 无原文 → 404；缺 `question` → 400；
  `POST /api/stats/requests/summarize` 无原文 → 404；测试后已停进程并清理目录。

### 5.3 残留风险 / 未做

- 未做真实模型端到端验收（需要可用的 provider/model）：总结质量与追问命中率
  仍需在真实请求日志上人工抽检。
- 移动端 `mobile/src/views/RequestConversationPreview.tsx` 当时只有总结，无追问 UI；
  后端接口对移动端兼容（已在 6 中补齐）。
- 追问检索是关键词 + 结构加权，不是向量检索；极长对话中非常隐晦的问法可能漏片段。
- 总结模型优先级改成主对话模型优先后，原本用 `titleModel` 省成本的用户会变慢/变贵；
  是否需要独立「总结模型」配置项尚未确认。
- 原文 >12 MB 直接拒绝追问；无调试原文时只能看本机直读预览。
- i18n 全量 scan 仍有基线遗留的 3k+ 未登记键（与本次无关），本次新增键已补齐。

## 6. 历史任务（2026-12-10）：移动端请求问答 + 对话助手片段工具

> 计划：`.agents/plan-移动端与对话追问.md`。基线 v3.6.16，未改版本号。

### 6.1 改动

- 后端 `api/stats_ask.rs`：抽出 `build_evidence`，新增
  `POST /api/stats/requests/excerpt`，只返回带 `[#n]` 的片段与引用，不调用模型；
  `ask` 与 `excerpt` 共用同一套原文读取、12 MB 上限、问题 2000 字上限与选段逻辑。
- AI 助手新增只读工具 `read_request_excerpt`（`assistant-gateway-tools.ts`）：
  参数 `id / question / rowId?`，先 `list_request_logs` 拿 id，再读片段；
  回答用 `[#n]` 引用。工具进入 `ASSISTANT_TOOLS` / `TOOL_META` /
  `ALL_TOOL_IDS`（31 → 32），默认开启；默认系统提示词与 `list_request_logs`
  描述已补用法。
- 移动端 `api-extras.ts` 增加 `askRequest`；`RequestConversationPreview.tsx`
  增加追问块（线程、输入、发送、清空、引用 chip），线程存
  `wb.reqThreads.mobile.v1`，最多 8 轮 / 缓存 12 条，历史只带最近 4 轮。
- i18n：助手工具新增 7 条文案，en / ja / ko / pt-BR / zh-Hant 已补，
  `ui/i18n/combined/*.js` 已重建。
- 前端默认系统提示词（`assistant-state.ts`）同步后端版本，补上请求片段工具用法。

### 6.2 验证

- `cargo test -p agent2api-server --lib`：**980 passed / 0 failed / 11 ignored**。
- `cargo check --locked -p agent2api-server --bin agent2api-server`：通过。
- `ui-islands` typecheck + build：通过；`mobile` typecheck + build：通过。
- i18n `node build.mjs`：通过；五语 combined 均含新增键。
- 隔离服务端（临时目录 / 13065 / 127.0.0.1）：
  `/excerpt` 缺 id → 400；缺 question → 400；无原文 → 404；
  插入测试 `request_raw` 后 → 200，返回 `evidence` 与 `citations`。
  测试后已停进程并清理临时目录。

### 6.3 边界 / 未做

- 移动端 AI 助手对话页（`ChatView.tsx`）仍没有工具循环，不能直接调用
  `read_request_excerpt`；本次接入的是桌面端 / 网页面板助手。
- 移动端问答是单条请求追问，不做跨请求检索。
- 片段选择仍是关键词 + 结构加权，不是向量检索。

## 7. 历史发布（2026-12-12）：3.6.19 网关操作台

> 发布提交 `9c175767`，tag `v3.6.19`；更新日志 `docs/release-notes/3.6.19.md`。

### 7.1 已完成

- 空对话快捷入口：「最近请求复盘」，读取最近 10 条请求正文并详细分析。
- 新只读工具 `summarize_recent_requests`：1–20 条，3 路并发、5 分钟缓存，
  单条证据 700/1500 字，总输出 24000 字；无正文标注 `rawAvailable=false`。
- 新只读工具 `audit_model_duplicates`：同提供商重复 / 跨提供商同名 / 别名冲突。
- 新通用操作工具：`list_gateway_operations`、`run_gateway_read`、`run_gateway_write`；
  注册表 229 条，从 `server/http.rs` 生成，`prebuild` 校验过期。
- 通用操作按 operation id 执行，路径参数拒绝 `.` / `..`；读写响应递归打码
  Token / secret / key / cookie 等字段；写操作走确认卡并写本机审计。
- 助手工具 32 → 37，默认开启；五语文案补齐；桌面与手机共用一张总结/追问卡。
- 全链路验证：UI typecheck/build、mobile build、Rust `cargo check`、
  assistant_config 2 项、冒烟测试、229 操作清单检查均通过。
- CI：`build` v3.6.19 四 job 全绿，Release 已发布 4 个产物；
  `rust-tests` / `frontend-artifacts` 在 main 全绿。

### 7.2 已知边界

- 移动端 `ChatView.tsx` 仍未接入 37 个助手工具的执行循环；手机端可使用
  请求总结 / 追问，但不能直接操作整个网关。
- 通用操作没有服务端审计表、配置快照或回滚；本机审计只存
  `wb.gatewayOps.audit.v1`，最多 200 条。
- `glm-5.3-flash` 强制思考，只支持 low/high/max，不能完全关闭思考。
- Windows 默认 2 MiB 测试线程栈下，全链路冒烟会栈溢出；`prepare-release.mjs`
  已显式设置 `RUST_MIN_STACK=16 MiB`，产品运行不受影响。

## 8. 待决策：手机对话操控整个网关的风险

> 记录于 2026-12-12，尚未做。当前手机端 ChatView 没有工具循环。

### 8.1 主要风险

- 高破坏面：手机可执行删账号、清日志、换 Key、改安全/CORS、停隧道、还原备份；
  误触和丢失设备后的后果比桌面端更大。
- 确认链更弱：小屏、滚动、后台切换、通知预览、截图/录屏都可能泄露或误确认；
  必须沿用桌面端确认卡，不能只在模型侧“答应不执行”。
- 提示词注入：请求正文、工具结果、模型输出都是不可信输入；一条恶意正文
  可能诱导模型选择危险操作。仅靠前端工具白名单不够。
- 身份与重放：手机 WebView 的登录态 / API Key 更容易被窃取；弱网重试会造成
  重复写、丢失响应后的“已执行但界面不知道”；需要服务端幂等键。
- 审计不足：当前通用操作只有本机 `wb.gatewayOps.audit.v1`，最多 200 条；
  手机清理数据即丢，无法做团队追责、回滚或异常复盘。
- 数据外发：手机对话会把请求正文片段发给总结模型；日志可能含客户数据、
  凭证或个人信息，需要脱敏与保留策略。
- 并发冲突：手机和桌面同时改配置，没有乐观锁/版本号，可能互相覆盖。

### 8.2 适合做吗

不建议一步做到“手机拥有整个网关权限”。更合适的分层：

1. 先做只读：最近请求复盘、重复模型审计、配置/账号/路由查询。
2. 再做少量可逆写：启停模型、改备注、清限流冷却；每步确认 + 服务端审计。
3. 最后才考虑高危写：删账号、清日志、换 Key、改安全配置、还原备份；
   需要二次验证（PIN/生物识别）、服务端权限策略、幂等键、快照/回滚。
4. 默认关闭“手机高危操作”，按设备/角色单独授权；服务端记录操作者、
   设备、请求体摘要与结果，不只依赖 localStorage。

结论：手机端适合先做“只读网关助手”；全权限操控应作为独立高风险功能，
先补服务端审计、权限分级、幂等与回滚，再评估是否开放。

## 7.3 3.6.19 发布后：清空日志与工具调用修复（已随 3.6.20 发布）

- `clear_logs` 改为 `DELETE /api/logs?all=1`；工具描述与前后端默认提示词
  明确只走 `run_checkin_tasks_maintenance`，不要猜维护路径。
- 404 误判收窄为仅 `/api/assistant/`；管理接口保留 `Not found: METHOD PATH`。
- 操作注册表生成器改为括号平衡解析，排除 `/api/logs`、`/api/maintenance/{*rest}`；
  重新生成 **369** 个操作（原 229 是旧解析漏路由的数量）。
- 桌面 UI build、移动端 build、Rust `cargo check`、assistant_config 测试通过。
- 隔离临时数据目录冒烟：`DELETE /api/logs?all=1` 200；猜的
  `POST /api/maintenance/clear-logs` 404；39 个只读工具路径全部 200。
- 已随 `3.6.20` 提交并发版（发布提交 `fa24c7d2`，tag `v3.6.20`）。

## 7.4 37 个助手工具审计与请求详情抽屉（已随 3.6.20 发布）

- 37/37 契约通过；20/20 只读工具执行通过；17/17 写/执行工具 plan 通过。
- 17/17 写/执行工具有执行返回；`manage_accounts_advanced` 的 `refresh_expiring` 命中后端冷却保护，工具按“已执行过，跳过重复刷新”返回。
- `clear_logs` 工具级隔离执行通过（DELETE /api/logs?all=1）；`clear_sticky` 自动补 all:true 后通过；`manage_models_catalog` add/remove 通过。
- 39 个直接管理端点与 369 个注册表操作静态交叉核对，除有意排除的 logs/update 两处外均命中真实路由。
- 请求详情改为半屏抽屉，遮罩点击或右上角 X 关闭；桌面 UI build 与 Rust cargo check 通过。（3.6.20 为左侧，后续修正为右侧）
- 仍未验证：真实模型 tool_call → 确认卡 → 执行 → 回填的完整链路；369 个通用操作未逐个执行。
- 已随 `3.6.20` 发布；后续版本若要继续扩大工具覆盖面，优先补 369 个操作的逐个执行与真实模型端到端验证。


## 9. 已完成（2026-12-12）：3.6.20 发布与构建加速

- `v3.6.20` 已发布：Release 四份产物齐全（Windows NSIS、Windows 服务端 exe、Linux 服务端 tar.gz、Android APK）。
- 当前构建基线：Linux 约 7 分钟、Android 约 1.5 分钟、Windows 桌面约 24 分钟、Windows 服务端约 13 分钟，Windows 合计约 37 分钟。
- 构建加速方案见 `.agents/plan-发布构建加速.md`：Windows 桌面/服务端拆并行、官方 `actions/cache` 复用 Cargo 产物、Release 全平台成功才发布、`dry_run` 验证入口；仓库 Actions 白名单不允许第三方 action，因此未引入 sccache/rust-cache。
- 已在 `ci/build-speed` 分支 dry-run 验证：run `48946492479`，Windows 桌面 16m11s、服务端 14m39s 并行，整轮 16m11s；Release 按 dry_run 跳过，v3.6.20 Release 未改动。
- 加速提交已合并到 `main`：`68ff88ec`；`v3.6.20` 安装包不包含这次 CI 改动，下一次打 tag 才会生效。
- 仅改 `.github/workflows/build.yml`，未改版本号、未改 release profile、未改产物命名；回滚该文件即可。
- **3.6.22 三端对齐（工作区未发布）**：移动端（PWA/APK 同源）补齐预览交互——内联图缩略图+全屏放大、引用 chip 可点跳转并高亮、总结/追问显示「已读/覆盖/含图」；档位选择只在桌面端（窄屏取舍，接口已支持）。构建产物 `ui/m/mobile.js`、`ui/sw.js` 已更新。

## 10. 2026-12-13 请求日志图片能力端到端验证（工作区未提交）

- 隔离实例：`AGENT2API_PROXY_HOME=%TEMP%\agent2api-e2e`、端口 3066、`AGENT2API_HOST=127.0.0.1`；未碰 `~/.agent2api` 与 3065。临时库副本里的管理员被重置为测试账号，隧道自启已关。
- 真机验证通过：带图请求预览 7 张缩略图；点图全屏放大、点任意处/Esc 关闭；AI 总结默认「自动」读全文（58,032 字、112/112 条、全文）；追问回答生成 12 个引用 chip，点击后滚动到目标并高亮（scrollTop 550→55）。
- 修 1：Responses 协议的 `input[]` 消息常常不带 `type=message`，原扫描只看 type，导致图片全漏（接口 `images:0`）。改为「有 role + content 即按消息处理」，补单测 `collects_responses_message_without_type`。
- 修 2：文本模型收到多模态 content 会一直挂到总超时，总结/追问直接 504。改为带图首试只等 75 秒（追问 45 秒），超时后记住该模型「吃不下图」并退回纯文本重试；返回 `imagesDroppedReason`（unsupported / timeout），界面显示「图片响应超时，已改用纯文本」。实测：首次总结 117 秒成功、二次 27 秒（不再等图）；无图请求总结仍 200。
- 验证：`cargo test --lib` 992 passed / 2 failed，两个失败均为既有的 `native_gateway_*` 栈溢出基线；`stats_` 32 条全过；桌面/移动/i18n 重建通过；`scan.mjs --check` 3462 条缺译基线未增加。
- 未验证：真正支持视觉的模型下「图片随附」正面路径（当前路由的 glm-5.3-flash 实测拒收图片）；移动端 PWA 端到端只做了构建，未跑点击。

## 11. 2026-12-13 3.6.23 发版（请求日志图片能力）

- 功能提交 `250cfd92`：引用条跳转高亮、图片全屏放大、总结默认全文并按上下文降档、总结/追问直接带图（最近优先、同图去重，8/3 张）、Responses 无 type 消息补扫、文本模型带图超时回退纯文本。
- 版本已由 `prepare-release.mjs 3.6.23` 升到 3.6.23，6+2 处一致，`Cargo.lock` 已同步；`cargo tree --locked` 退出 0；桌面 UI、移动端、i18n 产物均已重建。
- 验证：全量 `cargo-test.mjs` 992 passed / 2 failed（既有 `native_gateway_*` 栈溢出基线）；加 `RUST_MIN_STACK=33554432` 单跑 3 个网关用例全过。桌面端此前已跑完端到端：7 图预览/放大、全文总结 112/112 条、12 个引用 chip 跳转高亮、带图超时回退提示。
- 未验证：真正支持视觉的模型下图片随附的正面路径；移动端只做构建，未跑点击级端到端。
- 发版说明：`docs/release-notes/3.6.23.md`（该目录被 gitignore，正文以发布提交信息为准）。

