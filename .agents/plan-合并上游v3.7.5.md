# 合并上游 v3.7.5（2026-12-23）

## 目标
把 `upstream/main`（`97014f7f`，v3.7.5，上次基点 `f79d0500` v3.7.1 之后 162 个提交）合并进本 fork，解决冲突、跑了编译与测试、确保不引入 bug 后推送。

## 原则
- 保留双方功能：我们的 fork 功能（429 限制器、账号滚动修复、请求日志总结/追问、安全监控、余额口径积分等）与上游新功能全部保留。
- 版本号保持我们的 3.7.10，不被上游 3.7.5 回退；锁文件重新生成。
- 构建产物（ui/islands、ui/m、ui/i18n combined、ui/*/accounts.js）不手合，合并源后重建。
- 不碰发版红线：不改版本号、不打 tag、不推 main 以外的发布动作；仅合并上游并推送分支（用户明确要求闭环合并推送）。

## 冲突分类与处理方案
1. **构建产物（97 文件）**：`git checkout --ours` 后由 build 覆盖重建。
2. **版本/锁文件（8 文件）**：版本保留 3.7.10；`Cargo.lock` 用 cargo 刷新，`mobile/package-lock.json` 用 npm 刷新。
3. **i18n 源（5 个 requests.json）**：两边新增词条取并集。
4. **rustfmt vs 上游功能（protocol.rs / provider_loop/* / update.rs / helpers.rs）**：取上游功能实现。
5. **error_policy_finish.rs**：保留我方 note_rate_limited/counts_as_upstream_429 与上游 blocked_reason/context_length 改动。
6. **限制器（types/evaluate + 前端 3 文件）**：`rate_limit_hits` 与 `time_window` 两个维度都保留。
7. **store_batch.rs**：`!metric.is_local() && !TimeWindow`。
8. **http.rs**：`ip_security_guard` 与上游 `enforce_*_ip_blacklist` 链式共存。
9. **checkin_schedules/tests.rs**：两边测试都保留；测试 provider 用上游 `legacy-unloaded-provider`。
10. **积分报表身份/徽章**（credit_snapshots.rs、request_stats.rs、report-page.tsx、credit-data/credit-panel）：后端采用上游 credit_names/AccountIdentity，保留我方 provider-badge.tsx、空态文案与余额口径；前端接上游 badge/resolveLabel。
11. **accounts-list-body.tsx**：以我方滚动抖动修复为主体，吸收上游「切页/隐藏暂停刷新」「非连续 >80 虚拟化」「shared 判断」。
12. **schema.rs**：保留我方 1..53 槽位，上游 v52 的 log_cleared 索引迁移落到槽位 54，SCHEMA_VERSION=54。
13. **accounts-management.test.ts**：两边测试块都保留。

## 阶段
- [x] 分支 `merge/upstream-20261223`，合并并清点冲突
- [x] 解冲突（源文件）
- [x] 重建前端/移动/i18n 产物，刷新锁文件
- [x] cargo check / cargo test / ui typecheck+vitest / mobile build
- [x] 复查 diff，提交，推送

## 验证结果
- UI：`ui-islands` typecheck 通过；vitest 31 文件 / 164 测试通过；`mobile` build（tsc + vite）通过；i18n check 通过。
- Rust：`cargo check --locked --workspace` 通过；`node scripts/cargo-test.mjs` 全量 1420 通过、0 失败、11 忽略。
- 合并修正：`credit_snapshots::report_from_db_with_identities` 恢复我方 `first_credit_data_ts`（保留余额口径按天表起点）；把误嵌在 `non_total_wallets_are_left_out_of_the_report` 里的余额口径测试提为独立测试并实际跑通；`counter_tests` 补齐 `rate_limit_hits` 字段。
- 版本保持 3.7.10，未打 tag、未走发版。