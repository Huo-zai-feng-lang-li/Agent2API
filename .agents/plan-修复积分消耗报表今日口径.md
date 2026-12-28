# 修复积分消耗报表「今日」口径（2026-12-28）

## 背景

2026-12-28 副机生产库显示 Loomy 4 个账号各消耗 5,000、AutoClaw 4 个账号消耗 300/200/200/200，
但这些账号当天在网关内真实请求数均为 0。

取证：

- 11:07 Loomy 插件升级 0.1.5 重启；11:14–11:17 四个号余额同时从 21000→16000（一个 11000→6000），
  正好少掉每日赠送的 5,000；新插件读数里「每日赠送积分」为 0，永久积分 16000 未变。
- 快照层 `account_credit_snapshots` 在 11:14 已把这笔下降标成 `credit_expired=5000`。
- `daily_credit_burn` 把任何余额下降都累计为 `used`，并经 `persist_report_usage` 写入
  `account_credit_daily`（today 行）；`credit_snapshots::usage_by_day` 对今天优先读按天表、
  `merge_usage` 用 `or_insert`，于是报表今天显示成「使用 5000」而非「过期 5000」。
- 3.6.30 引入这条桥接时 `credit_snapshots` 还不支持只回剩余余额的账号；v3.7.6 已支持
  （`BALANCE_WALLET` + 过期拆分），桥接已冗余且与过期拆分冲突。

## 改动边界

1. `credit_snapshots.rs::usage_by_day`
   - 今天不再让 `account_credit_daily` 的旧行盖过快照明细：当天明细 ≥2 条时用明细现算结果覆盖；
     明细缺失或只有 1 条（partial）时仍保留按天表兜底。
   - 过完的日子逻辑不变（先读汇总表、缺的用明细补）。`merge_usage` 只用于过完的日子。
2. `daily_credit_burn.rs`
   - 删除 `persist_report_usage` / `report_day_row` 及 `record` 里写报表按天表的分支；
     账号页「今日消耗」的口径不变（本次不动）。
3. 测试
   - 调整 `report_reads_balance_only_days_from_the_daily_table` 对「今天」的断言：
     有明细后今天以明细为准，不再叠加/被按天表旧行覆盖。
   - 新增 Loomy 场景回归：今日无请求、余额掉 5000 且有一条按天表 `used=5000` 旧行，
     报表应显示 `creditUsed=0 / creditExpired=5000`。

## 验证

- `cargo test --manifest-path desktop-tauri/src-tauri/Cargo.toml -p agent2api-server --lib credit_snapshots::tests`：41 passed / 0 failed
- `cargo test --manifest-path desktop-tauri/src-tauri/Cargo.toml -p agent2api-server --lib daily_credit_burn::tests`：5 passed / 0 failed
- `cargo test --manifest-path desktop-tauri/src-tauri/Cargo.toml -p agent2api-server --no-run`：通过
- `node scripts/cargo-test.mjs`：1465 passed / 0 failed / 11 ignored

## 状态

- 已随 `v3.7.13` 发布（发布提交 `c5444218`，tag `v3.7.13`，`build` run `52265760609` 全绿并产出 4 份 Release 附件）。
- 发布提交包含的改动：
  - `desktop-tauri/src-tauri/server/src/server/core/credit_snapshots.rs`
  - `desktop-tauri/src-tauri/server/src/server/core/daily_credit_burn.rs`
  - `desktop-tauri/ui-islands/src/islands/report-page.tsx`（积分消耗卡片移至用量分布上方）
- 部署后无需手工清库：`usage_by_day` 今天改用明细现算，库里今天被旧桥接写错的按天行会被直接忽略；
  过了零点 `refresh_daily_rollup` 用快照 `INSERT OR REPLACE` 重算当天行。
- 副机 ZK-FUJI 已升级到 3.7.13 并校验通过（服务 PID 93488、`/api/panel/status` `version=3.7.13`、`/health` 200、安装 exe 与 UI 文件均对齐 Release/tag，升级前备份 `C:\Agent2API\backup-20261228-175140`）。

## 未包含（后续可选）

- 账号页「今日消耗」列仍走 `daily_credit_burn` 原始余额下降口径，Loomy/AutoClaw 今天仍会显示
  5,000 / 300；要与报表一致需把过期拆分接入该列。
- Loomy 插件 0.1.5 自身把「每日赠送积分」读成 0 的问题（在 Agent2Providers 插件仓库）。