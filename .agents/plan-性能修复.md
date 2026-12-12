# 计划：请求链路性能修复（第一批）

> 建立于 2026-12-12。基线 `main` @ `602ac9ef`（v3.6.21）。
> 依据：`.agents/audit-2026-12-12-性能-请求链路.md`。

## 目标

去掉请求热路径上白花的常数开销，不改任何对外行为（协议、字段、状态机、时序语义）。

## 边界（本次**不动**）

| 不做 | 理由 |
|---|---|
| 记账挪后台 writer | 承载「请求一进来就要在列表可见」「终止按钮要对得上行」的时序契约，须单独设计 |
| 选路 `&Value` 重构 | 生命周期传染到调用点，收益与账号数相关，风险不成比例 |
| `COUNT(*)` 近似化 | 涉及列表分页语义，要产品确认 |
| SHA-256 去重键换更快哈希 | 引入新依赖，收益小于上面几项 |

## 改动清单

| # | 文件 | 改法 | 期望 |
|---|---|---|---|
| 1 | `server/logging.rs` | 新增 `verbose_hot()`：先判 `is_verbose()` 再输出；6 个「每请求必过」的调用点改用它（`api/chat.rs`、`api/gemini.rs`、`api/protocol.rs` ×2、`api/record_persist.rs`、`api/pipeline.rs`）。`verbose()` 本体保持原样 | 关日志时热路径不再付 stderr + 文件写系统调用；低频排障日志照旧
| 2 | `server/listener.rs` | `tap_io` 里 `set_nodelay(true)` | 下行 SSE 不再受 Nagle + 延迟 ACK 的 ~40 ms 抖动 |
| 3 | `server/request_stats/sql.rs` | 8 条固定热语句改 `prepare_cached`（`exec_cached` / `query_cached` 两个小封装） | 每请求少编译 4–8 条 SQL |
| 4 | `server/upstream/mod.rs` | `upstream_body` 用 `mem::take` 接管 `request.body` | 每请求少一次整份 body 深拷贝 |
| 5 | `server/mod.rs` | 启动后预热一次路由快照 | 首个请求不再承担懒构建（读全表 + 解密全部凭证） |
| 6 | `src-tauri/Cargo.toml` | `[profile.release.package.agent2api-server] opt-level = 3` | 网关自身代码按速度编译（桌面外壳体积不变） |

### 明确不做（本轮）

- `TransportRequest.payload: String → Bytes`：要动 12 处构造点（含 7 个自定义提供商分支）与重试链，收益仅「少一次整份 body 拷贝」（2 MB 约 0.3 ms），风险不成比例。
- 记账挪后台 writer：收益最大（并发尾延迟），但承载「请求一进来就要在列表可见」「终止按钮要对得上行」的时序契约，需单独设计后再改。
- 选路 `&Value` 重构、`COUNT(*)` 近似化、SHA-256 换更快哈希：同上，收益与风险不匹配。

## 约束

- 3 只对**固定** SQL 生效；动态拼 WHERE 的一律不缓存（避免缓存膨胀）。
- 4 只在「`request.body` 之后无其它读点」成立时可行：后置读点只剩 `prompt_request` 兜底的 model，改为复用已取出的 `route_model`。

## 验收（已执行）

1. `cargo check -p agent2api-server` 通过（无新增 error/warning）。
2. `cargo test -p agent2api-server --lib`：不带栈环境变量时 982 passed / 2 failed；两个失败（`native_gateway_tests::{full_lifecycle_bootstrap_maintenance_and_panel_smoke, native_gateway_regression_matrix}`）**在基线上同样失败**（子进程 stack overflow，已用 `git stash` 对照验证）。补 `RUST_MIN_STACK=33554432` 后 **984 passed / 0 failed / 11 ignored**。
3. 隔离实例冒烟（临时目录 + 13065 端口 + `AGENT2API_ALLOW_NO_KEY=1`）：
   - 单请求 503（无账号）46 ms 返回，请求日志落一行且 `running=0`（进行中行被 UPDATE 收尾，未产生重复行）。
   - 连发 50 条：`total=51 running=0`，无异常状态码、无残留「进行中」行。
   - 详细日志关：stderr **无** `[Model] ← POST` / `[Stats] 记一条请求`，**有** `[Upstream] 候选提供商 …`（非热点 `verbose` 未受影响）；开（`AGENT2API_VERBOSE=1`）后前两行如期出现 —— 三个方向都对。
4. 临时实例已停止、临时目录已删除。
5. 发版前复核：`cargo check --release -p agent2api-server` 通过（7m13s）；`cargo test --lib` 补栈后 **984 passed / 0 failed / 11 ignored**；6 个热点调用点含 `api/gemini.rs`。

## 行为变化（已收敛到最小）

- 详细日志**关着**时，热路径不再打印 `[Model] ← POST …` / `[Stats] 记一条请求…` / 协议收尾帧提示（原先「先写后判」，开关形同虚设）。
- 其余低频 `verbose(` 调用点**不受影响**：签到失败、凭证维护失败、价格目录拉取失败这类信息，控制台照旧输出，不受详细日志开关影响。
- 要看热路径那几行：设置页打开详细日志，或 headless 设 `AGENT2API_VERBOSE=1`。

## 回滚

六项互相独立，可逐项 revert。6 只影响构建产物，回滚即删掉那三行 profile 覆盖。
