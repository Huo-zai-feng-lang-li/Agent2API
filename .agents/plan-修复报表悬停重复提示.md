# 修复报表悬停重复提示并发布 v3.7.15（2026-12-29）

## 背景

报表页「模型用量」图例悬停时，自定义蓝色气泡（`data-tip` / `@ui Tooltip`）与浏览器原生黑色 `title` 提示框同时出现并重叠。

## 改动

移除与自定义悬停气泡重复的原生 `title`，共 8 处前端源码，并重建 `desktop-tauri/ui/islands` 产物：

- `islands/report/report-recharts.tsx`：图例名称与 tokens 的 `title`
- `islands/report/rank-panel.tsx`：排行行名称与数值的 `title`
- `islands/report/provider-badge.tsx`：服务商徽章 `title`
- `islands/report/chart-tooltips.tsx`：Breakdown 模型名 `title`
- `islands/requests/request-cells.tsx`：状态列重试按钮 `title`
- `islands/requests/request-detail-pane.tsx`：预估费用 / 总耗时副文案 `title`
- `desktop-shell.tsx`：侧边栏品牌区 `h1` 的 `title`
- `islands/accounts-usage-windows.tsx`：用量窗口受限模型名 `title`

已全量检查 `data-tip`、`@ui Tooltip`、`data-req-hover`、图表 tooltip 四种悬停机制，无剩余重叠。

## 验证

- `npx tsc --noEmit` 通过
- `vitest`：33 文件 174 项全过
- `node scripts/prepare-release.mjs 3.7.15 --force` 通过，6+2 处版本号一致，`Cargo.lock` 同步，`cargo tree --locked` 通过
- `git status --porcelain -- desktop-tauri/ui` 为空

## 发布 v3.7.15

- 修复提交：`0e0ad4fb fix(ui): 移除重复的悬停提示避免与自定义气泡重叠`
- 发布提交：`4630a263`，tag `v3.7.15`
- `build` run `52525438274` 全绿（Windows 服务端 / Windows 桌面端 / Linux 服务端 / Android / 发布 Release），`rust-tests` 与 `frontend-artifacts` 全绿
- Release 非草稿、非预发布，4 份附件：
  - `agent2api-server-windows-x86_64.exe` 47,859,712 bytes，SHA256 `32af190022df0eb3c930d836b0befa94b153f10e3a64bd4ff253fa31eccbb2b0`
  - `agent2api-server-linux-x86_64.tar.gz`
  - `Agent2API-3.7.15.apk`
  - `Agent2API_3.7.15_x64-setup.exe`

## 副机 ZK-FUJI 升级到 3.7.15

- 升级前备份：`C:\Agent2API\backup-20261229-211849`（旧 exe + 旧 ui）
- 安装：替换 `C:\Agent2API\agent2api-server.exe`（SHA256 与 Release 一致），`C:\Agent2API\ui` 303 文件与 tag 产物一致（含新分片 `report-page-DsXCxlNv.js`）
- 验收：服务 `Agent2API` Running、PID 60888；`/health` 200 `{"status":"ok"}`；`/api/panel/status` `version=3.7.15`；`.service-update\ready.json` `version=3.7.15` pid 60888；HTTP 返回的 `ui.js` 哈希与本地一致；`report-page-DsXCxlNv.js` 200
- 注意：从 `C:\Temp` 解压后 Move 过来的 `ui` 会保留 `Authenticated Users:(M)` 继承权限，导致服务端安全校验失败（`notify_ready` 不写 `ready.json`，并可能影响一键更新）。部署后必须执行 `icacls C:\Agent2API\ui /reset /T /C /Q` 恢复从 `C:\Agent2API` 继承的安全权限，再重启服务确认 `ready.json` 已刷新。

## 状态

已闭环；副机临时包与 `.ui-old-upgrade` 已清理，仅保留升级备份。
