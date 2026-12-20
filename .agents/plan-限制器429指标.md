# 限制器新增「触发 429」本地指标

## 目标
账号请求上游收到 HTTP 429 时计一次「触发 429」；限制器条件可配置（如：≥ 1 次、自然日、北京时间 UTC+8），
命中后按现有 `skip`/`disable` 动作拦截账号；自然日 0 点（所选时区）翻页后计数归零、账号自动恢复。

## 现状 / 根因
- `limiter::types::Metric` 只有 tokens / requests 两个本地指标；`account_limiter_events` 无 429 计数列。
- 上游 429 只在 `error_policy_finish` 做短时冷却 / 换号，冷却到期后下次对话仍会回到该账号；
  账号 `api.daseinai.xyz` 的 429 要等次日才恢复，当前机制无法表达「今日已 429，明日再用」。

## 改动
1. `db/schema.rs`：SCHEMA_VERSION 52 → 53，`account_limiter_events` 加 `rate_limit_hits INTEGER NOT NULL DEFAULT 0`。
2. `limiter/types.rs`：`Metric::RateLimitHits`（serde `rate_limit_hits`）；`is_local_metric` 助手。
3. `limiter/counter.rs`：`ModelCount` / `Count` / `Event` 增加 `rate_limit_hits`；
   `refresh` 读取新列；新增 `note_rate_limit(account_id, request_id, model, channel, ts)`（幂等 id `{request}:429:{account}`，写库并更新内存 facts）。
4. `limiter/groups.rs`：新指标按本地整数阈值校验、要求统计周期；legacy 转换忽略。
5. `limiter/evaluate.rs`：新指标走本地计数读取路径（总数 / 按模型），unlimited 不拦截本地指标。
6. `upstream/error_policy_finish.rs`：`finish_failure` 与 `record_parallel_failure` 在 `counts_as_upstream_429(error)`（status 429 且非本地合成的 `model_cooling_down`）且账号存在时调用 `note_rate_limit`。
7. `account_store/codearts_accounts.rs`、`store_batch.rs`：本地指标判断改用 `is_local_metric`（排除 rate_limit_hits 被当余额条件/触发查询余额）。
8. 前端 `ui-islands`：`LimiterMetric` 加 `rate_limit_hits`；`accounts-limiter-model.ts`（metricLabel / conditionText / readingText / limiterHit / readingText 本地判断）；
   `accounts-limiter-condition.tsx`（metricsFor 本地来源加入该指标、local 判定、单位、codearts 过滤、说明文案）；`accounts-batch-dialog.tsx` needsBalance。
9. i18n：新增「触发 429」等词条，补 en/ja/ko/pt-BR 译文并重编词典与 islands 产物。
10. 测试：limiter 单测覆盖 429 计数（note_rate_limit 幂等、窗口翻页归零、按模型、normalize、evaluate）；前端 typecheck + vitest + build。

## 验证结果（2026-12-20，已完成）
- `node scripts/cargo-test.mjs limiter::`：**29 passed / 0 failed**（含新增 4 条：429 事件计数/去重/滚动过期/固定窗口清零、evaluate 读取与阈值校验）。
- `node scripts/cargo-test.mjs schema::`：**10 passed / 0 failed**（含新增 `v52_to_v53_adds_rate_limit_hits_preserving_existing_limiter_events`）。
- `node scripts/cargo-test.mjs error_policy`：11 passed。
- `ui-islands`：`npm run typecheck` 通过；`npm test` **46 passed**（新增「触发 429」指标 2 条）；`npm run build` 通过（`ui/islands` 已重建）。
- `i18n`：`node build.mjs` 通过（5 语言 combined + accounts 域已重编）；`node scan.mjs --check` 退出 0。
- 全量 `node scripts/cargo-test.mjs`（`RUST_MIN_STACK=33554432`）：**1183 passed / 0 failed / 11 ignored**（EXIT=0；含新增 `only_real_upstream_429_counts_as_rate_limit_hit`，并发路径本地冷却 429 不误记）。

## 配置用法
限制器 → 添加条件 → 额度来源「本地用量保护」→ 模型范围按需 → 限制指标「触发 429」→ 触发条件 `≥ 1 次`
→ 统计周期「自然日」→ 重置时区「北京时间（UTC+8）」→ 动作 `skip`（或 `disable`）。