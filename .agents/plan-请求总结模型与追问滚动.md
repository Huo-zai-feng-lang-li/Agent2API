# 请求日志总结模型与继续问滚动

> 状态：已修复并随 3.6.21 发布。**后续改动：3.6.21 的 `scrollIntoView` 方案在长对话中仍会被懒加载顶走，已改为吸顶悬浮，见 `.agents/plan-总结追问卡吸顶.md`。** 基线：v3.6.20（`ab9e5c7f`）。目标：不改数据结构；版本与更新日志按 `release-flow` 执行。

## 现象

1. 请求详情里的「AI 总结 / 继续问」没有使用 AI 助手对话菜单当前选择的模型，而是优先用了这条请求日志当时的上游模型。请求用了 `deepseek v4pro` 时，总结直接复述原文或无法产出结构化总结。
2. 点击「继续问」后，卡片会滚动到上方，但预览区的懒加载继续加载更早的对话项；加载后滚动锚点被调整，追问框又离开视口，看起来没有回到顶部。
3. 请求详情右上角关闭按钮是 `DialogContent` 自带的 `ghost` 绝对定位按钮，和标题栏里的上/下条 `outline` 按钮不同高、不同背景；请求详情在 3.6.20 是左侧半屏抽屉、3.6.19 是居中弹窗，本次按要求改为右侧半屏抽屉。

## 根因

- `stats_summarize::pick_model_name` 的优先级是：
  `请求模型 > 显式参数 > 助手对话模型 > 标题总结模型`。
  这与 3.6.17 计划里「主对话模型优先」的目标相反；UI 也没有把当前对话模型作为显式参数传下来。
- `request-preview-pane.tsx` 打开追问时用平滑 `scrollIntoView` 滚动到追问框；滚动事件被懒加载监听器当成「用户向上滚动」，触发 `loadMoreEarlier()`。加载更早消息后 `prependAnchor` 会调整 `scrollTop`，追问框被推离原位。

## 改动

1. `stats_summarize.rs`
   - 模型优先级改为：**AI 助手对话模型 > 显式参数 > 请求模型 > 标题总结模型**。
   - 更新注释与错误提示；补/改单元测试，锁定新顺序。
2. `request-preview-pane.tsx`
   - 打开追问时设置一次性「禁止自动加载更早消息」锁；点击按钮时先上锁，避免展开卡片自身的滚动事件抢跑。
   - 滚动目标改为「总结 + 追问」整张卡的顶部（`scroll-mt-14`），不再只滚到追问输入框。
   - 滚动结束后（`scrollend`，1000ms 兜底）解锁；用户之后手动向上滚动仍可正常加载。
   - 总结缓存键从 `v5` 升到 `v6`，让旧请求模型生成的总结失效一次。
3. `request-detail.tsx`
   - 关闭 `DialogContent` 自带的右上角关闭按钮，改为标题栏内与上/下条同组、同 `outline`、同尺寸的关闭按钮；标题栏右边距改为与内容一致的 `pr-5`。
   - 请求详情改为**右侧半屏抽屉**（`top-0 right-0 left-auto`，`lg:w-[min(720px,50vw)]`），从左滑入改为从右滑入；标题栏与关闭按钮逻辑不变。
4. 文档
   - 更新 `.agents/handoff.md` 的当前状态与残留风险。
   - 本计划记录根因、改动与验证结果。

## 不变量

- 不改请求日志表结构、不写数据库、不新增配置项。
- 不改总结/追问接口路径与返回字段。
- 不改移动端接口契约（后端模型选择对移动端同时生效）。
- 本次随已确认的 3.6.21 发版提交；tag、Release 与更新日志按 `release-flow` 执行。

## 验证

- `cargo test --locked -p agent2api-server --lib stats_summarize`：5 passed。
- `cargo test --locked -p agent2api-server --lib stats_ask`：5 passed。
- `ui-islands` `npm run typecheck`：通过。
- `ui-islands` `npm run build`：通过（`ui.js` / `ui.css` 已重建）。
- 代码审查：点击「AI 总结」和「继续问」都会触发同一个 `revealSummaryCard()`；总结卡在视口外时滚到卡片顶部，点击时先上锁，展开卡片或平滑滚动都不会触发 `loadMoreEarlier()`。
- 代码审查：关闭按钮与上下条共用 `Button variant='outline' size='icon-sm'`，位于同一 `inline-flex` 组；默认绝对定位关闭按钮已关闭。
- 代码审查：抽屉使用 `right-0 left-auto`，宽度为 `lg:min(720px, 50vw)`，从右侧滑入。
- 真实模型端到端仍需在用户可用模型上抽检（本机无可用 provider 时不做假验证）。
