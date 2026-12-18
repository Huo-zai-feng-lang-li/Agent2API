# 账号列表展开/滚动抖动排查与修复

## 现象

账号列表（连续加载 + 虚拟滚动）展开分组或滚动时出现行位置跳动、滚动条长度抖动。

## 取证（Chromium 159 + 真实 AccountsListBody 组件复现）

- 真实行高（`page-accounts-table.css` / `accounts-usage-windows.css`）：
  - 分组条 `tr.grp-band`：**33px**
  - 账号行：无读数 **52.08px**；1 个窗口 101.84px；2 个窗口 131.19px；3 个窗口 160.53px；分组双列 150.31px
- 虚拟列表 `estimateSize` 写死 **96 / 52**（旧卡片时代数值），与实际相差 19–70px/行。
- `collapsed / groups / columns` 变化的 `useEffect` 里调用 `virtualizer.measure()`：清空全部 `itemSizeCache`，且在 **paint 之后**执行。
- 滚动时 `useLayoutEffect` 每换一批可见 key 就 `patch({ visibleUsageIds })`，触发整页 `AccountsPage` 重渲染。

## 复现数据（修复前）

1. 滚动条拖到 `scrollTop=4000`：TanStack 测量修正把 `scrollTop` 改写 `4000 → 3693 → 3649`，首行从 acct-56 跳成 acct-50（无读数 52px 场景）。
2. 展开被折叠的分组：`scrollHeight 8060 → 10714 → 10450`，`scrollTop 2061 → 1734`，首行 acct-27 → acct-21。
3. 平滑滚 80 帧：`scrollHeight 9509 → 8093`，分组边界有 33px 位置偏差。
4. 混合用量行高时展开：首行 `top` 118 → 65，再跳 acct-27 → acct-28，`scrollTop +138`。

## 修复

1. 删除 `virtualizer.measure()` 的 `useEffect`（展开/收起/改列不再清空测量缓存；`count`/`getItemKey` 变化与 ResizeObserver 已能驱动重算/重测）。
2. 估算高度改为贴近真实：分组条 33px；账号行按用量读数形态给出估算（无窗口读数 52，有窗口读数按窗口数量与分组列数估算，含分组名/折叠行开销）。真实高度仍由 ResizeObserver 量回。
3. `visibleUsageIds` 改为静默更新 store（新增 `setVisibleUsageIds`，不 bump version / 不触发整页重渲染），滚动只影响命令式读取方。
4. 虚拟器回调（`estimateSize` / `getItemKey` / `rangeExtractor` / `measureElement`）稳定化，避免每次渲染触发测量重算。
5. 补 `scrollHost` 就绪状态：滚动容器在父组件，首次 layout effect 时其 ref 尚未挂上；删除 `measure()` 后需在挂载后补一次渲染，让 `useVirtualizer` 的 `_willUpdate` 绑定滚动元素并重新测 thead 高度（否则列表只渲染全高占位、不响应滚动）。

## 验证

同一复现页（真实 `AccountsListBody` + 5 种用量行高混排，Chromium 159）：

| 场景 | 修复前 | 修复后 |
|---|---|---|
| 滚动条拖到 4000 | `scrollTop 4000→3693→3649`，首行 acct-56→acct-50，`scrollHeight 9860→9553→…→6347` | `scrollTop` 恒 4000，行 top 变化 0，`scrollHeight` 恒 14398 |
| 平滑滚动 80 帧 | `scrollHeight` 9509→8093，分组边界行位置偏差 33px | 偏差 0，`scrollHeight` 14398→14399 |
| 收起/展开分组（滚动在 2500） | 收起 `st 2500→2061`，展开 `2061→1734`；`scrollHeight 8060→10714→10450`；首行跳 acct-27→acct-21 | `scrollTop` 恒 2500，`scrollHeight` 14399↔7248，展开后首行仍 acct-22（top 118） |

- 无用量（52.08px 行高）场景：同样 0 跳变。
- `npm run typecheck` 通过；`npx vitest run` 7 个文件 / 44 用例全过；`npm run build` 重建 `desktop-tauri/ui/islands/` 产物完成。
- 已删除 `.tmp-harness` 与临时 CDP 脚本。