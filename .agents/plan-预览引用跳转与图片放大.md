# 计划：预览对话的引用跳转与图片放大

> 基线：`main`（3.6.22 准备中），工作区干净。仅前端交互，不改版本号。

## 目标

1. 「继续问」回答下方的「参考 · 第 N 条」从死标签变成可点跳转：点击后滚到预览列表里对应气泡并高亮 1.8s。
2. 预览里的 `.cv-img` 支持点击放大：全屏遮罩、点任意处 / Esc 关闭，打开期间锁住详情滚动。

## 关键约束

- 引用 `index` 来自服务端 `stats_transcript` 的编号，预览列表是 `conversation-preview.js` 重新解析的条目；报文被截断（128 KiB）或走本机直读时两套编号会错位。跳转必须先按「编号 + 角色」认，再按 `excerpt` 全文兜底，认不上给 toast，不硬跳。
- 预览列表只渲染末尾 N 条（懒加载）。跳转目标可能未加载、可能被「仅用户 / 仅回复」筛掉：跳转时按需抬高 `visibleCount`，必要时把筛选切回「全部」（不写回 localStorage）。
- 图片是 `HtmlContent` 重建出来的 React 节点，挂不了 `onClick`；在条目容器上做事件委托 `closest('img.cv-img')`。
- 遮罩用 `createPortal` 挂到 `document.body`，避免被抽屉的 `transform` 限制成局部定位。

## 落点

- `ui-islands/src/islands/requests/request-ask-panel.tsx`：chip 改 `button`，新 prop `onJumpToCitation`。
- `ui-islands/src/islands/requests/request-preview-pane.tsx`：引用解析、跳转高亮、图片遮罩。
- `ui/css/page-requests.css`：`.cv-img` 手势、`.cv-lightbox*`、`.cv-jump-target` 动画。
- i18n：4 条新文案（en / ja / ko / pt-BR 补译，zh-Hant 由 OpenCC 生成）。

## 验证

- `node scan.mjs` → 补译 → `node build.mjs` → `node scan.mjs --check` 通过。
- `npm --prefix desktop-tauri/ui-islands run build`（含 `tsc --noEmit`）通过。
- 人工：引用点击落点、筛选切换、未加载条目、图片放大与 Esc、关闭后滚动位置。

## 状态（已完成）

- 引用定位抽成 `resolveCitationIndex`，7 条边界用例（编号对上 / 越界按摘要兜底 / 角色不符改判 / 无摘要 / 空白差异）全部通过。
- `npm --prefix desktop-tauri/ui-islands run build` 通过；`ui/islands/ui.js` 已含新文案，`page-requests.css` 由 `index.html` 单独加载、无需构建。
- i18n：4 条文案 × 5 语言已登记（zh-Hant 空值交给 OpenCC），`scan.mjs --check` 无新增缺译/占位符问题（基线 690 条未登记与本改无关），词典 15 份产物已重建。
- 待人工：真实请求详情里的点击落点、遮罩与 Esc、关闭后滚动位置（需要带调试原文的实例）。

## 追加：AI 总结的读取档位

### 改动前

- 总结输入固定：对话正文 `10_500` 字（头 55% / 尾 45%）、动作索引 `1_500` 字；单条正文裁到 `2_000` 字，工具参数 / 结果各 `600` 字。
- 超时固定 60s；响应只有 `summary / model / resolvedModel / focus`，界面无法知道读了多少、漏了多少条。
- 1M 上下文的模型（GLM-5.3）只被喂进不到 1% 的窗口，长会话中段永远看不到。

### 改动后

- `SummaryScope` 五档，默认 `Auto`（全文）；预算（正文 / 动作索引 / 单条正文 / 工具参数 / 工具结果 / 超时）：
  - 自动：8,000,000 / 24,000 / 40,000 / 10,000 / 10,000 / 240s（= 整段塞入，不截断）
  - 精简：10,500 / 1,500 / 2,000 / 600 / 600 / 60s（= 改动前的行为）
  - 标准：40,000 / 4,000 / 6,000 / 1,500 / 2,000 / 90s
  - 加大：120,000 / 8,000 / 10,000 / 3,000 / 4,000 / 120s（仅作降档中间态，界面不暴露）
  - 尽量全：300,000 / 12,000 / 20,000 / 6,000 / 6,000 / 150s
- 上游报上下文超限（`context length` / `prompt is too long` / `上下文长度` 等关键词）时**逐级退档重试**：Auto → Full → Extended → Standard → Lite，Lite 到底；鉴权 / 限流类错误不重试。
- 响应新增 `scope / budgetChars / usedChars / totalTurns / keptTurns / omittedTurns / degraded`；卡片显示「已读 N 字 · 覆盖 X/Y 条 · 省略 M 条 /（全文）」。
- 前端：筛选栏右侧四档分段控件「自动 / 精简 / 标准 / 尽量全」（记住选择，`localStorage: wb.reqSummaryScope.v2`），换档会按新档重算（该档有缓存则直接读缓存）；总结缓存键加档位、版本升 `v7`。

### 影响范围

- 只有「AI 总结」的输入体量与超时变了：默认从 1.05 万字变成「整段全文」，长会话的费用与首字延迟明显上升；想控成本选「精简 / 标准 / 尽量全」即可。
- 全文只覆盖**文本**：`parse.rs` 仍把图片折叠成 `[图片]`，图片转述未做。
- 「继续问」的选轮逻辑与预算（5,000 字 / 1,000 字索引）未动；`complete_json` 只多了一个超时参数，追问仍传 60s。
- 老前端 / 未带 `scope` 的调用按「自动」处理；响应多字段是纯增量，旧字段不变。
- `Auto` 不预判模型窗口：小窗口模型会先吃一次超限错误再退档重试（多一次失败调用的耗时，通常不计费）。

### 验证

- `cargo check -p agent2api-server` 通过；`cargo test -p agent2api-server --lib stats_transcript` 14 passed（新增 `summary_scope_budget_scales_with_selected_scope`、`auto_scope_reads_everything_without_truncation`）。
- `npm --prefix desktop-tauri/ui-islands run build`（含 `tsc --noEmit`）通过；产物已含「总结读取范围」「自动」。
- i18n 11 条文案 × 5 语言，`build.mjs` 重建 15 份产物，`scan.mjs --check` 无新增缺译（基线 690 条与本改无关）、占位符冲突 0。
- 待人工：真实长会话下全文档的耗时 / 费用体感，以及小窗口模型触发退档时的提示。

## 追加：总结直接带图（不转述）

### 为什么不做「视觉转述」

转述要多一次模型调用、一张按哈希的缓存表和一套设置项；而现有网关本来就做三协议互转，直接把图按 Chat 的 `image_url` 块塞进总结请求，上游转换器会翻成 Anthropic `image` / Gemini `inlineData`。少一条链路，少一份缓存要维护。

### 改动前

- `parse.rs` 遇到 `image` / `image_url` / `input_image` / `inlineData` 一律折成字面量 `[图片]`，URL、base64、尺寸全丢。
- 总结请求的 `content` 是纯字符串，模型永远看不到画面。

### 改动后

- 新增 `stats_transcript/images.rs`：独立扫一遍报文（不动每天都要跑的 `parse` 热路径），按出现顺序收 `data:` URI 图片；只认内联 data URI，外链 / 超大 / 超张数统一计「跳过」，不赌上游能不能抓到外链。
- 上限：单次最多 6 张、单张 ≤ 2,000,000 字符（约 1.5 MiB 原图）、合计 ≤ 6,000,000 字符。
- 总结消息改成多模态数组：正文文本 +「【图片附件】」说明 + 每张图的编号/来源/`image_url` 块；无图时仍是纯字符串，不给文本模型塞空数组。
- 降级：上游回 400/415/422 且不是「上下文超限」时，判为不支持视觉，去掉图片重试一次，`imagesDropped=true`；上下文超限仍走逐级退档。
- 响应新增 `images / imagesSkipped / imagesDropped`；卡片显示「含 N 张图」「N 张图未随附（外链或过大）」「图片未随附（模型不支持视觉）」。
- 「继续问」维持纯文本（`[图片]` 占位），本次不动。

### 影响范围

- 只有「AI 总结」会带图；请求体最多多出约 6 MB，视觉模型按像素计费，长会话多图时单次费用上升。
- 文本模型不会因此失败：一次 400 后自动退成纯文本，只是多一次往返。
- 图片仍走同一条上游通道，和正文的隐私边界一致。

### 验证

- `cargo test --lib stats_transcript` 17 passed：新增 `collects_inline_images_in_order`、`collects_gemini_and_anthropic_images`、`oversized_image_is_skipped`。
- 前端 `tsc + vite build` 通过；i18n 新增 3 条 × 5 语言。
- 未做：真实视觉模型下的端到端出图验证（需要一条带图的请求 + 支持视觉的模型）。

## 长会话多图：最近优先 + 同图去重 + 8 张

### 改动前

`images.rs` 从报文头开始扫，先到先得，攒够 6 张就停。聊到几十轮时，被带走的全是最早那几张图，最近的图反而只剩 `[图片]` 占位；同一张图在历史里重复出现也会各占一个额度。

### 改动后

1. 先扫完全部报文，收集所有内联图（顺序 = 报文出现顺序）。
2. 去重：同一张 data URI 只保留最后一次出现，既省额度，也让它落在「最近」一侧。
3. 挑选：从后往前取，最多 8 张、单张 ≤2,000,000 字符、合计 ≤6,000,000 字符；挑不进的计入 `images_skipped`。
4. 输出：按原顺序排序，正文里的 `[图片]` 占位位置不变，编号仍对得上。
5. 提示语改为「对话里最近的 N 张图片（相同图片只附一次）」，界面跳过原因补上「超出数量」。

### 影响范围

- 只影响「AI 总结」随附的图片集合；解析层、追问、正文渲染都不动。
- 请求体上限仍是 6 MB 量级，不会因为长会话变胖；图片数量上界 6 → 8，视觉模型单次费用略升。
- 旧缓存不失效也不冲突：缓存键里没有图片字段，但缓存命中的是文本结果，行为不变。

### 验证

- `cargo test --lib stats_transcript` 19 passed：新增 `keeps_most_recent_images_in_order`（10 张留最近 8 张且顺序不乱、跳过 2）、`duplicate_images_are_kept_once`（重复图只留一份、顺序保持）。
- 前端 `tsc + vite build` 通过；i18n 改 1 条 × 5 语言，`scan.mjs --check` 无新增缺译。

## 追问也能读图

### 改动前

`stats_ask.rs` 只拼纯文本：证据里图片一律是「[图片]」占位，模型完全看不到画面。用户点「继续问」问「这张图里是什么」，回答只能是编的，界面上也看不出来。

### 改动后

1. 追问复用 `Transcript::build` 已经扫出的图片（不重复解析报文），只取**最近 3 张**、单张 ≤1.5M 字符、合计 ≤2M 字符 —— 追问要快，图越多首字延迟越高。
2. 只在这条问题的证据里出现「[图片]」时才带图：问题跟图片无关时白白传图只是多花钱。
3. 消息 content 改多模态数组，与总结共用同一个 `content_with_images` 拼装函数（说明文字由调用方给）。
4. 上游对图片报 400/415/422（且不是上下文超限）时，去掉图片重试一次，回答本身不受影响。
5. 响应新增 `images / imagesSkipped / imagesDropped`，面板在回答下方显示「含 N 张图」或「图片未随附（模型不支持视觉）」。
6. 追问的系统提示补一条：文中出现「[图片]」时可以就画面回答，看不清就说看不清。

### 影响范围

- 只动追问链路；总结、预览、跳转、协议转换都没改（`stats_summarize` 仅抽出两个公共函数，行为不变）。
- 请求体最多多出约 2 MB；无图的请求走原来的纯字符串分支，和改动前逐字节一致。
- 追问历史、引用编号、12 MB 报文字节上限均不变。

### 验证

- `cargo test --lib stats_` 31 passed：新增 `ask_keeps_only_recent_images_when_evidence_has_placeholders`（5 张图只带最近 3 张、顺序不乱）、`ask_attaches_no_images_when_evidence_has_none`；`evidence_*` 旧用例改读结构体字段后仍通过。
- 前端 `tsc + vite build` 通过；文案复用已有的「含 {n} 张图」「图片未随附（模型不支持视觉）」，无需新增词条。

### 全量回归（诚实记录）

`cargo test -p agent2api-server --lib` 全量：991 passed / 2 failed / 11 ignored。失败的两条是 `native_gateway_tests::full_lifecycle_bootstrap_maintenance_and_panel_smoke` 与 `native_gateway_regression_matrix`，都报 `has overflowed its stack`（原生转发用例的线程栈不够）。已在 HEAD `d43e4919` 的干净 worktree 上复跑，同样两条以同样方式失败 —— 与本次改动无关，属既有环境问题。临时 worktree 已删除。

## 移动端对齐（PWA / APK 同一份源码）

### 改动前

`mobile/src/views/RequestConversationPreview.tsx` 是一套独立实现：只渲染纯文本，图片只有「[图片]」三个字；引用 chip 是死 `<span>`，点了没反应；总结和追问的返回字段被丢掉，看不出读了多少、带没带图。

### 改动后

1. 解析阶段顺带摘出内联 data URI（OpenAI `image_url`、Anthropic `source.base64`、Gemini `inlineData`），每条消息挂 `images`。
2. 气泡下方渲染 96×96 缩略图，点击打开全屏遮罩（fixed + object-contain + 点击任意处或 Esc 关闭）；外链不内联，和桌面同口径。
3. 引用 chip 改 `<button>`：先按「角色 + 摘要」认条目，认不上再按序号+角色兜底，认不上 toast 提示；命中后自动切回「全部」筛选、展开被折叠的条目，再 `scrollIntoView` 并高亮 1.6s。
4. 总结卡显示「已读 N 字 · 覆盖 x/y 条 · 省略 n 条 · 含 N 张图 · 图片未随附 / n 张图未随附」；追问每条显示「含 N 张图」或「图片未随附」。
5. `api-extras.ts` 的返回类型补齐 `usedChars / totalTurns / keptTurns / omittedTurns / degraded / images / imagesSkipped / imagesDropped`。

### 刻意保留的差异

移动端不提供档位选择控件：窄屏上四个档位挤不下，且「自动（全文）」几乎总是对的，超窗口服务端会自动降档。这是产品取舍，不是漏做；接口层已经支持 `scope`，将来要加只是加一排按钮。

### 影响范围

- 只动 `mobile/src` 两处；构建产物 `ui/m/mobile.js` 与 `ui/sw.js`（内容哈希）随之更新。
- 桌面端、服务端不受影响：两边各自独立实现，共用同一个后端。

### 验证

- `npm --prefix desktop-tauri/mobile run build`（含 `tsc --noEmit`）通过，产物含新逻辑。
- 桌面端 `npm --prefix desktop-tauri/ui-islands run build` 通过。

## 最新修复（3.6.23）

- Responses 协议 `input[]` 消息常不带 `type:"message"`，原扫描只看 type 导致图片全漏；改为「有 role + content 即按消息处理」，补单测 `collects_responses_message_without_type`。
- 文本模型收到多模态 content 不报错也不返回，总结/追问挂到总超时；改为带图首试 75 秒（追问 45 秒），超时或 4xx 拒收后按模型记住「无视觉」并回退纯文本，返回 `imagesDroppedReason`，桌面与移动端分别提示「超时/不支持视觉」。
