# 计划：积分消耗表显示服务商

## 现象

报表页「Top 账号」每行账号名后带提供商徽章（如 `OfficeAce 果办`、`WorkBuddy 国内版`），
下方「积分消耗」表只有账号名（`...94eda8`、`GT-zhangkuncccc`…），没有服务商徽章。

## 根因

1. 前端 `report/credit-panel.tsx` 的 `CreditRow` 没有渲染 `ProviderBadge`；
   `ProviderBadge` 是 `report-page.tsx` 内部私有函数，只传给了 `RankPanel` 的 `badge`。
2. 后端 `/api/stats/credits` 的 `accounts` 行只有 `id / label / creditUsed / resets / partial / daily`，
   没有 `provider / providerLabel`；`/api/stats/summary` 的账号行则由
   `request_stats.rs::usage_summary` 调 `daily::resolve_account_providers` 补齐（含已删除账号兜底）。

## 改动

- 后端 `request_stats.rs`：把 `usage_summary` 里补 `provider / providerLabel` 的那段抽成
  `fill_account_providers(&self, report: &mut Value)`；`usage_summary` 与 `credit_report` 都调用它。
- 后端 `core/credit_snapshots.rs`：更新 `build_report` / 响应文档，注明 `provider / providerLabel` 由调用方补齐。
- 前端：把 `ProviderBadge`（含 `inferLocalDirectProvider`、窗口窄类型）从 `report-page.tsx`
  挪到 `report/provider-badge.tsx` 并导出；`report-page.tsx` 改为引用新模块。
- 前端 `report/credit-data.ts`：`CreditAccount` 加可选 `provider / providerLabel`。
- 前端 `report/credit-panel.tsx`：`CreditRow` 账号名后渲染 `ProviderBadge`。

## 验证

- `cargo check -p agent2api-server --lib`、相关单测（credit_snapshots / request_stats）。
- `ui-islands` `npm run typecheck` + `npm run build`，检查产物 diff。