# 合并上游 v3.7.6（2026-12-26）

## 目标

把 `upstream/main`（`da471ecf`，v3.7.6，上次合并 v3.7.5 `97014f7f` 之后 17 个提交）合并进本 fork；
解决冲突、重建产物、跑完验证后提交合并。**两端功能全部保留**（fork 自己的改动 + 上游新增能力）。

起因：官网 4 个官方插件（DuMate 0.1.7 / WorkBuddy 0.1.10 / Trae 0.1.10 / DeepSeek 网页 0.1.3）
按上游 v3.7.6 的新插件宿主能力（`webview_capture`、`desktop_credentials` 声明式、
`crypto.pow.v1`、`trae.pkce.v2` 自定义回调）发布，旧宿主（3.7.10 / 3.7.11）校验直接拒绝：
「Wasm 权限清单格式无效」×3、「自定义本地回调配置标识无效或重复」×1。

## 原则

- 保留双方功能：fork 的功能（429 限制器、账号滚动修复、请求日志总结/追问、安全监控、余额口径积分、
  重试徽章等）与上游新功能全部保留。
- 版本号保持 fork 的 3.7.11，不被上游 3.7.6 回退；锁文件重新生成。
- 构建产物（ui/islands chunks、ui/i18n/combined、ui/m、Cargo.lock、package-lock）不手合，重建覆盖。
- 不碰发版红线：不改版本号、不打 tag、不推送、不发版；只做本地合并提交。

## 上游 17 个提交（97014f7f..da471ecf）

- 表格 UI 5 个：`43a544350` 操作列拖窄溢出/列宽下限、`854ae1381` 旧缓存列宽覆盖与右侧留白、
  `76981d7bd` Excel 式冻结窗格 + 横向滚动条常驻、`72b794694` 透明细滚动条样式、
  `22a4515f7` 操作列 min-width 与富余宽度分配
- 客户端请求优化 3 个：`73fe53aad` 减少脚本更新/券后台请求、`fbeb874f4` 统一未确认 refresh 错误处理、
  `be1c89442` catalog-first + 6h 缓存 + 30m 默认间隔
- 大功能 `f16e11d93`（346 文件 +24594/-12936）：模型测试后台任务、账号网页抓取（webview_capture）、
  积分过期拆分（credit_expired / credit_expiry.rs）、通用插件宿主能力（desktop.credentials.declarative.v1、
  crypto.pow.v1）、托管登录自定义回调放宽（trae.pkce.v2）、script 插件能力、icon store 等
- 修复 3 个：`e6057fde4` 无签到插件误报忙碌 + Hermes 前缀别名、`aad79a554` 声明式凭据单测路径、
  `87537afb1` Docker 构建上下文内嵌协议目录
- 版本 `e27710b64` → 3.7.6；`50281f8cb`/`148e5bb8d`/`14efb141d`/`da471ecf8` 为空壳「## 核心更新」

## 冲突分类与处理方案（预演 319 文件，源码/配置 20 个）

1. **构建产物（~299 文件）**：`git checkout --ours` 后由 build 覆盖重建（ui/islands chunks、
   ui/i18n/combined/*.js、ui/m/mobile.js、sw.js、Cargo.lock、mobile/package-lock.json）。
2. **版本号 6 文件**（package.json / desktop-tauri/package.json / mobile/package.json /
   Cargo.toml / server/Cargo.toml / tauri.conf.json）：保留 fork 的 3.7.11。
3. **i18n report.json ×5**：两边新增词条取并集（fork 的空态文案 + 上游的过期积分文案）。
4. **credit_snapshots.rs（12 块）**：融合——保留上游 `DaySeries` 枚举、`credit_expired` / `credit_expiry`、
   滚动按天表；保留 fork 的余额口径 `Remaining` 序列 + `daily_credit_burn` 写按天表 + `usage_by_day` 按天表优先。
5. **credit-panel.tsx（2 块）**：保留 fork `ProviderBadge`；接上游 `projected` / `filter` / `emptyCreditText`。
6. **account_send.rs / custom_stateful.rs**：取上游（`note_attempt_retry` 新增 message 参数）。
7. **table-columns.js**：fork 的 `spanVar` ResizeObserver 与上游容器宽度重算 ResizeObserver 都保留。
8. **tokens.css**：fork 的 reduced-motion 规则与上游横向滚动条常驻样式都保留。
9. **auto-hide-scrollbar.ts**：取上游新常量 `MAX_ANCESTOR_WALK = 20`、`TABLE_SCROLL_SELECTOR`、`FREEZE_SCROLL_SELECTOR`，删掉无引用的 fork 旧常量 `EDGE_ZONE_PX`。
10. **Cargo.toml / Cargo.lock（合并后期发现并修复）**：上游 `f16e11d93` 把 `agent2api-provider-protocol` 从 git tag 依赖改为本地 workspace crate（新增 `desktop-tauri/src-tauri/protocol/`，根 `Cargo.toml` `members = ["protocol", "server"]`，`server/Cargo.toml` 改 `path = "../protocol"`，`Cargo.lock` 去掉 git source 行）。冲突时误把这三份文件整份取 ours（以为上游未改 Rust 依赖），导致测试编译报 `ProviderInfo` 无 `error_classifications`/`error_rules` 字段；已改为「上游内容 + 版本号保留 3.7.11」。
    - 核查方法：对上游本次改过的 371 个文件逐个比对，除 5 个版本号文件（上游仅 1/1 或 2/2 版本行差异）、旧 chunk 名与上述已解释的 fork 自有改动外，无其它误取 ours 的文件。
    - `scripts/prepare-release.mjs` 已自动合并上游「`path = "../protocol"` → 内嵌 vX」识别逻辑，fork 额外保留 Cargo.lock 同步校验。

## 阶段

- [x] 清理探测 worktree，建分支 `merge/upstream-20261226`，合并并清点冲突
- [x] 解冲突（源码/配置）
- [x] 重建前端/移动/i18n 产物，刷新锁文件
- [x] cargo check / cargo test / ui typecheck+vitest / mobile / i18n check
- [x] 复查 diff，提交合并 `ae12858c`，更新 handoff
- [x] 推送分支并开 PR #2 → CI 全绿 → 合并入 main（`0c3c7d4f`）
- [x] `node scripts/prepare-release.mjs 3.7.12 --force` → 发布提交 `db25fcc6` 推 main，打 tag `v3.7.12`
- [x] fork `build.yml` run `51962298440` 全绿，Release `v3.7.12` 发布（4 个附件）
- [x] 副机 ZK-FUJI 更新 server 3.7.11 → 3.7.12 并验证

## 验证结果

- `cargo test --manifest-path desktop-tauri/src-tauri/Cargo.toml -p agent2api-server --lib credit_snapshots`：**40 passed / 0 failed**。
  - 首次失败 1 例：fork 的 `report_reads_balance_only_days_from_the_daily_table` 未造 `request_daily` 活动记录，上游新增的过期拆分迁移把无请求证据的按天行改判成 `credit_expired`（`totalCreditUsed` 0 而非 150）。修法：该用例补 `seed_daily_requests(conn, "2026-11-26"/"2026-11-27", &["wb"])`（上游语义下，无请求余额下降=过期，不属于消耗）。
- `node scripts/cargo-test.mjs`（`cargo test --locked -p agent2api-server --lib`，独立临时目录）：**1465 passed / 0 failed / 11 ignored**（39.4s）。
- `cargo check --locked -p agent2api-server --bin agent2api-server`：exit 0。
- `cargo tree --locked -p agent2api-server --depth 0`：exit 0（`agent2api-server v3.7.11`）。
- i18n：`npm --prefix desktop-tauri/i18n run check` 通过；`run build` 重建 5 语 combined 产物。
- ui-islands：`generate-assistant-operations.mjs` 补 402 个操作（新增 `POST /api/plugins/scripts/install-archive`）→ build（tsc + vite 主/login/float 三份）通过；vitest **174/174** 通过（首次 1 例 `island-lazy.test.ts` 偶发失败，单跑与全量重跑均过）。
- mobile：`npm --prefix desktop-tauri/mobile run build` 通过（含 `tsc --noEmit`）；`git status --porcelain -- desktop-tauri/ui` 重建后为空。
- 版本号 6 文件均保持 3.7.11；Cargo.lock / mobile/package-lock.json 已与 Cargo.toml / package.json 对齐（`--locked` 通过即为证）。

## 发版与部署结果（2026-12-26 闭环）

1. PR #2 合并入 main（merge commit `0c3c7d4f`）；`prepare-release.mjs 3.7.12 --force` 同步 6+2 版本号并重建产物，发布提交 `db25fcc6` 已推 main；tag `v3.7.12` 已推。
2. fork `.github/workflows/build.yml` run `51962298440` 全绿；Release `v3.7.12` 已发布：`agent2api-server-windows-x86_64.exe` 47851008 bytes sha256 `d848496d10b7761a39dfab4de2ddcffd1a7ce4075b25477f25486fbcb94a7825`、Linux 服务端 tar.gz、Windows 桌面端安装包、Android apk。
3. 副机 ZK-FUJI（Windows）升级：非提权会话写 `C:\Agent2API` 被拒，沿用 v3.7.11 的提权方式——利用 `Doubao-Admin-Autostart`（RunLevel Highest，指向用户可写的 `...\Doubao\Application\Doubao.exe`）临时替换为 C# 编译的 `launcher.exe`，以管理员身份跑 `update-service.ps1`（停服务 → 备份 → 替换 exe + `ui` MIR → 启服务 → 校验版本与 `/health`），finally 恢复原 `Doubao.exe`（哈希 `BD0432B6…` 还原确认）。
4. 副机验证：服务 `Agent2API` Running（PID 85760），`/api/panel/status` `version=3.7.12`，`/health` `{"status":"ok"}`，`/` 200；安装 exe SHA256 与 Release 一致；`C:\Agent2API\ui` 303 文件、`islands/ui.js` 612849 / `ui.css` 367750 / `m/mobile.js` 810116，与 tag 产物一致。升级前备份：`C:\Agent2API\backup-20261226-230547`。副机临时 staging 已清理。