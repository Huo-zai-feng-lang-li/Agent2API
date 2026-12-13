import * as React from 'react'
import { createPortal } from 'react-dom'
import {
  Button, HtmlContent, SegmentedControl, Spinner,
  type SegmentedControlOption,
} from '@ui'
import { t } from '../../i18n'
import {
  MemoryCopyButton,
  PagedTextViewer,
  formatByteSize,
  utf8ByteLength,
} from './request-detail-guard'
import { RequestEmpty, type RawState } from '../request-raw-panes'
import {
  RequestAskPanel,
  type AskAnswer,
  type AskCitation,
  type AskPayload,
} from './request-ask-panel'

const INITIAL_VISIBLE_ITEMS = 12
const LOAD_MORE_STEP = 20
const TOP_SCROLL_THRESHOLD_PX = 140
const MAX_FULL_HTML_CHARS = 96000
const ROLE_FILTER_STORAGE_KEY = 'wb.requestPreviewRoleFilter'
// v6：总结/追问改为优先使用 AI 助手当前对话模型，旧缓存可能来自请求日志模型，
// 主动失效一次，避免升级后仍展示旧模型生成的总结。
// v7：总结加读取档位，缓存键带 scope，旧缓存自然失效。
const SUMMARY_CACHE_STORAGE_KEY = 'wb.reqSummaries.v7'
const SUMMARY_CACHE_LIMIT = 40

type RoleFilter = 'all' | 'user' | 'assistant'

/** 总结读取档位：默认 auto（全文），其余档位用于控成本或避开小窗口模型。 */
type SummaryScope = 'auto' | 'lite' | 'standard' | 'extended' | 'full'

const SUMMARY_SCOPE_STORAGE_KEY = 'wb.reqSummaryScope.v2'

type SummaryResult = {
  summary?: string
  model?: string
  resolvedModel?: string
  scope?: SummaryScope
  budgetChars?: number
  usedChars?: number
  totalTurns?: number
  keptTurns?: number
  omittedTurns?: number
  degraded?: boolean
  images?: number
  imagesSkipped?: number
  imagesDropped?: boolean
  /** unsupported=模型拒收图片；timeout=带图等到超时才退回纯文本。 */
  imagesDroppedReason?: string
}

type SummaryCacheEntry = SummaryResult & {
  summary: string
  ts: number
}

const memorySummaryCache = new Map<string, SummaryCacheEntry>()

function loadSavedRoleFilter(): RoleFilter {
  try {
    const val = window.localStorage.getItem(ROLE_FILTER_STORAGE_KEY)
    if (val === 'user' || val === 'assistant' || val === 'all') return val
  } catch { /* ignore */ }
  return 'all'
}

function saveRoleFilter(next: RoleFilter) {
  try {
    window.localStorage.setItem(ROLE_FILTER_STORAGE_KEY, next)
  } catch { /* ignore */ }
}

function loadSavedScope(): SummaryScope {
  try {
    const val = window.localStorage.getItem(SUMMARY_SCOPE_STORAGE_KEY)
    if (val === 'auto' || val === 'lite' || val === 'standard' || val === 'extended' || val === 'full') return val
  } catch { /* ignore */ }
  return 'auto'
}

function saveScope(next: SummaryScope) {
  try {
    window.localStorage.setItem(SUMMARY_SCOPE_STORAGE_KEY, next)
  } catch { /* ignore */ }
}

function readSummaryCache(cacheKey: string): SummaryCacheEntry | null {
  const mem = memorySummaryCache.get(cacheKey)
  if (mem) return mem
  try {
    const raw = window.localStorage.getItem(SUMMARY_CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, SummaryCacheEntry>
    const hit = parsed?.[cacheKey]
    if (hit && typeof hit.summary === 'string' && hit.summary) {
      memorySummaryCache.set(cacheKey, hit)
      return hit
    }
  } catch { /* ignore */ }
  return null
}

function writeSummaryCache(cacheKey: string, entry: SummaryCacheEntry) {
  memorySummaryCache.set(cacheKey, entry)
  try {
    const raw = window.localStorage.getItem(SUMMARY_CACHE_STORAGE_KEY)
    const map: Record<string, SummaryCacheEntry> = raw ? JSON.parse(raw) : {}
    map[cacheKey] = entry
    const keys = Object.keys(map)
    if (keys.length > SUMMARY_CACHE_LIMIT) {
      keys.sort((a, b) => (map[a]?.ts || 0) - (map[b]?.ts || 0))
      for (const oldKey of keys.slice(0, keys.length - SUMMARY_CACHE_LIMIT)) {
        delete map[oldKey]
      }
    }
    window.localStorage.setItem(SUMMARY_CACHE_STORAGE_KEY, JSON.stringify(map))
  } catch { /* ignore */ }
}

function classifyPreviewItem(item: PreviewItem): 'user' | 'assistant' | 'other' {
  if (item.kind === 'response') return 'assistant'
  if (item.kind === 'message') {
    const role = String(item.message?.role || 'user').toLowerCase()
    if (role === 'assistant') return 'assistant'
    if (role === 'user' || !role) return 'user'
  }
  return 'other'
}

type PreviewItem =
  | { id: string; kind: 'system'; text: string }
  | { id: string; kind: 'message'; message: Record<string, unknown> }
  | { id: string; kind: 'response'; result: Record<string, unknown> }
  | { id: string; kind: 'notice'; text: string }
  | { id: string; kind: 'raw-fallback'; notice: string; summary: string; rawText: string }

type ParsedConversation = {
  items: PreviewItem[]
  totalItems: number
}

type RenderedItem = {
  html: string
  truncated: boolean
  totalChars: number
}

type ConversationPreviewBridge = {
  render?: (request: unknown, response: unknown) => string
  parse?: (request: unknown, response: unknown) => ParsedConversation
  parseAsync?: (
    request: unknown,
    response: unknown,
    options?: { shouldCancel?: () => boolean },
  ) => Promise<ParsedConversation | null>
  renderItem?: (item: PreviewItem, options?: { full?: boolean; maxBlockChars?: number }) => RenderedItem
}

function previewBridge(): ConversationPreviewBridge | undefined {
  return (window as unknown as { wbConversationPreview?: ConversationPreviewBridge }).wbConversationPreview
}

function extractItemRawText(item: PreviewItem): string {
  if (item.kind === 'system') return item.text
  if (item.kind === 'notice') return item.text
  if (item.kind === 'raw-fallback') return item.rawText
  if (item.kind === 'message') {
    try { return JSON.stringify(item.message, null, 2) } catch { return '' }
  }
  if (item.kind === 'response') {
    const res = item.result
    const parts: string[] = []
    if (typeof res.reasoning === 'string' && res.reasoning) parts.push(res.reasoning)
    if (typeof res.text === 'string' && res.text) parts.push(res.text)
    if (typeof res.errorText === 'string' && res.errorText) parts.push(res.errorText)
    if (Array.isArray(res.calls) && res.calls.length > 0) {
      try { parts.push(JSON.stringify(res.calls, null, 2)) } catch { /* ignore */ }
    }
    return parts.join('\n\n')
  }
  return ''
}

/** 引用摘要与气泡正文都可能被截断或转义过，比对前统一去掉空白与转义换行。 */
function normalizeForMatch(text: string): string {
  return text.replace(/\\[nrt]/g, '').replace(/\s+/g, '').toLowerCase()
}

/** 引用里的 role 是服务端口径（user / assistant / tool / system / other），预览只分三类。 */
function citationRoleMatches(role: string, item: PreviewItem): boolean {
  if (role === 'user') return classifyPreviewItem(item) === 'user'
  if (role === 'assistant') return classifyPreviewItem(item) === 'assistant'
  return true
}

/**
 * 引用序号来自服务端对 transcript 的编号，预览列表是前端重新解析的条目 ——
 * 报文被截断（128 KiB）或走本机直读时两套编号会错位。先按「编号 + 角色」认，
 * 再按 excerpt 全文兜底；都认不上就返回 -1，由调用方提示，不硬跳到错的条目上。
 */
function resolveCitationIndex(citation: AskCitation, items: PreviewItem[]): number {
  const wanted = normalizeForMatch(citation.excerpt || '').slice(0, 40)
  const direct = citation.index - 1
  const matches = (item: PreviewItem) => citationRoleMatches(citation.role || '', item)
    && (!wanted || normalizeForMatch(extractItemRawText(item)).includes(wanted))

  if (items[direct] && matches(items[direct])) return direct
  if (wanted) {
    const fallback = items.findIndex(matches)
    if (fallback >= 0) return fallback
  }
  if (items[direct] && citationRoleMatches(citation.role || '', items[direct])) return direct
  return -1
}

function showToast(message: string, kind?: string) {
  (window as unknown as { toast?: (text: string, kind?: string) => void }).toast?.(message, kind)
}

const RawFallbackItem = React.memo(function RawFallbackItem({
  item,
}: {
  item: Extract<PreviewItem, { kind: 'raw-fallback' }>
}) {
  const [open, setOpen] = React.useState(false)
  const bytes = React.useMemo(() => utf8ByteLength(item.rawText), [item.rawText])

  return (
    <div className='flex min-w-0 flex-col gap-2'>
      <div className='cv-parse-empty'>{item.notice}</div>
      <div className='flex flex-wrap items-center gap-2'>
        <Button type='button' variant='outline' size='xs' onClick={() => setOpen(prev => !prev)}>
          {open ? t('收起{name}', { name: item.summary }) : t('查看{name}（{size}）', { name: item.summary, size: formatByteSize(bytes) })}
        </Button>
        <MemoryCopyButton text={item.rawText} />
      </div>
      {open ? (
        <PagedTextViewer
          text={item.rawText}
          label={item.summary}
          defaultCollapsed={false}
          maxHeightClass='max-h-72'
        />
      ) : null}
    </div>
  )
})

const RichConversationItem = React.memo(function RichConversationItem({
  item,
}: {
  item: Exclude<PreviewItem, { kind: 'notice' } | { kind: 'raw-fallback' }>
}) {
  const [expanded, setExpanded] = React.useState(false)
  const bridge = previewBridge()

  const collapsedRender = React.useMemo(
    () => bridge?.renderItem?.(item, { full: false }) || { html: '', truncated: false, totalChars: 0 },
    [bridge, item],
  )
  const usePagedFull = collapsedRender.totalChars > MAX_FULL_HTML_CHARS
  const fullRender = React.useMemo(
    () => (expanded && !usePagedFull
      ? (bridge?.renderItem?.(item, { full: true }) || collapsedRender)
      : collapsedRender),
    [bridge, collapsedRender, expanded, item, usePagedFull],
  )
  const fullRawText = React.useMemo(
    () => (expanded && usePagedFull ? extractItemRawText(item) : ''),
    [expanded, item, usePagedFull],
  )

  if (!collapsedRender.html && !fullRender.html) return null

  return (
    <div className='flex min-w-0 flex-col gap-1.5'>
      {expanded && usePagedFull ? (
        <div className='flex min-w-0 flex-col gap-1.5 rounded-md border border-border bg-surface-2 p-2.5'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <span className='text-[11.5px] text-muted-foreground'>
              {t('单条内容较长，已切换为分段查看')}
            </span>
            <div className='inline-flex items-center gap-1.5'>
              <MemoryCopyButton text={fullRawText} />
              <Button type='button' variant='ghost' size='xs' onClick={() => setExpanded(false)}>
                {t('收起')}
              </Button>
            </div>
          </div>
          <PagedTextViewer
            text={fullRawText}
            label={t('完整消息内容')}
            defaultCollapsed={false}
            maxHeightClass='max-h-72'
          />
        </div>
      ) : (
        <>
          <HtmlContent html={fullRender.html} />
          {collapsedRender.truncated ? (
            <div className='flex items-center gap-2 px-1'>
              <Button
                type='button'
                variant='ghost'
                size='xs'
                onClick={() => setExpanded(prev => !prev)}
              >
                {expanded
                  ? t('收起长内容')
                  : t('展开完整内容（约 {size}）', { size: formatByteSize(collapsedRender.totalChars) })}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
})

const ConversationItemView = React.memo(function ConversationItemView({
  item,
}: {
  item: PreviewItem
}) {
  if (item.kind === 'notice') {
    return <div className='cv-parse-empty'>{item.text}</div>
  }
  if (item.kind === 'raw-fallback') {
    return <RawFallbackItem item={item} />
  }
  return <RichConversationItem item={item} />
})

type PrependAnchor = {
  scrollHeight: number
  scrollTop: number
  wasOverflowing: boolean
}

export function PreviewPane({
  state,
  localDirect = false,
  active = true,
  requestKey = '',
  requestId = '',
  rowId,
  scrollContainerRef,
  onRetry,
  onSummarize,
  onAsk,
}: {
  state: RawState
  localDirect?: boolean
  active?: boolean
  requestKey?: string
  requestId?: string
  rowId?: number
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>
  onRetry?: () => void
  onSummarize?: (payload: { id: string; rowId?: number; focus?: RoleFilter; scope?: SummaryScope }) => Promise<SummaryResult>
  onAsk?: (payload: AskPayload) => Promise<AskAnswer>
}) {
  const body = typeof state === 'object' && state !== null && 'body' in state ? state.body : null
  const [parsing, setParsing] = React.useState(false)
  const [parsed, setParsed] = React.useState<ParsedConversation | null>(null)
  const [legacyHtml, setLegacyHtml] = React.useState('')
  const [visibleCount, setVisibleCount] = React.useState(INITIAL_VISIBLE_ITEMS)
  const [roleFilter, setRoleFilter] = React.useState<RoleFilter>(loadSavedRoleFilter)
  const [summaryScope, setSummaryScope] = React.useState<SummaryScope>(loadSavedScope)

  const [summaryLoading, setSummaryLoading] = React.useState(false)
  const [summaryEntry, setSummaryEntry] = React.useState<SummaryCacheEntry | null>(null)
  const [summaryError, setSummaryError] = React.useState('')
  const [summaryCollapsed, setSummaryCollapsed] = React.useState(false)
  const [askOpen, setAskOpen] = React.useState(false)
  const summaryCardRef = React.useRef<HTMLDivElement | null>(null)
  const summarySeqRef = React.useRef(0)

  const anchoredKeyRef = React.useRef('')
  const prependAnchorRef = React.useRef<PrependAnchor | null>(null)
  const ignoreScrollRef = React.useRef(false)
  const autoLoadLockRef = React.useRef(false)
  const autoLoadUnlockTimerRef = React.useRef(0)
  const loadingMoreRef = React.useRef(false)
  const lastScrollTopRef = React.useRef(0)
  const lastItemRef = React.useRef<HTMLDivElement | null>(null)

  // 引用跳转：pendingJumpRef 存目标条目 id，等目标渲染出来（可能要抬高 visibleCount）再滚。
  const [jumpTick, setJumpTick] = React.useState(0)
  const [flashItemId, setFlashItemId] = React.useState('')
  const pendingJumpRef = React.useRef('')
  const flashTimerRef = React.useRef(0)
  const [zoomImage, setZoomImage] = React.useState<{ src: string; alt: string } | null>(null)

  // 总结/追问卡改为吸顶悬浮后不再需要程序滚动；但展开或收起会改变上方内容高度，
  // 浏览器滚动锚定可能补一次 scroll 事件，短暂锁住懒加载避免被误判成“用户向上翻页”。
  const lockAutoLoadBriefly = React.useCallback(() => {
    autoLoadLockRef.current = true
    window.clearTimeout(autoLoadUnlockTimerRef.current)
    autoLoadUnlockTimerRef.current = window.setTimeout(() => {
      autoLoadLockRef.current = false
    }, 600)
  }, [])

  React.useEffect(() => () => window.clearTimeout(autoLoadUnlockTimerRef.current), [])

  // 档位进缓存键：同一请求在不同档位下是不同结论，不能互相顶掉。
  const summaryCacheKey = requestId ? `${requestId}:${roleFilter}:${summaryScope}` : ''
  // 换档后要补一次总结时先记在这里，等 summaryScope 真正提交再发请求，避免用旧档位重算。
  const pendingScopeRunRef = React.useRef<SummaryScope | null>(null)

  React.useEffect(() => {
    summarySeqRef.current += 1
    setSummaryLoading(false)
    setSummaryError('')
    setSummaryCollapsed(false)
    setSummaryEntry(summaryCacheKey ? readSummaryCache(summaryCacheKey) : null)
  }, [summaryCacheKey, requestKey])

  React.useEffect(() => {
    setAskOpen(false)
  }, [requestId, requestKey])

  // 追问框展开后可吸顶直接看到输入框，不需要再把它滚进视口。
  React.useEffect(() => {
    if (!askOpen) return
    const frame = window.requestAnimationFrame(() => {
      const card = summaryCardRef.current
      // 卡片自身可能超高（窗口很矮或总结被手动展开），把卡片内部滚到底保证输入框可见。
      if (card) card.scrollTop = card.scrollHeight
      card?.querySelector('textarea')?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [askOpen])

  const handleRoleChange = React.useCallback((next: RoleFilter) => {
    setRoleFilter(next)
    saveRoleFilter(next)
    anchoredKeyRef.current = ''
    prependAnchorRef.current = null
    loadingMoreRef.current = false
    setVisibleCount(INITIAL_VISIBLE_ITEMS)
  }, [])

  const runSummarize = React.useCallback(async (scopeOverride?: SummaryScope) => {
    if (!requestId || !onSummarize || summaryLoading) return
    const scope = scopeOverride ?? summaryScope
    const cacheKey = `${requestId}:${roleFilter}:${scope}`
    const seq = ++summarySeqRef.current
    setSummaryLoading(true)
    setSummaryError('')
    setSummaryCollapsed(false)
    lockAutoLoadBriefly()
    try {
      const res = await onSummarize({ id: requestId, rowId, focus: roleFilter, scope })
      if (summarySeqRef.current !== seq) return
      const text = typeof res?.summary === 'string' ? res.summary.trim() : ''
      if (!text) {
        setSummaryError(t('模型未返回有效总结'))
      } else {
        const entry: SummaryCacheEntry = {
          summary: text,
          model: typeof res?.model === 'string' ? res.model : undefined,
          resolvedModel: typeof res?.resolvedModel === 'string' ? res.resolvedModel : undefined,
          scope: res?.scope ?? scope,
          budgetChars: res?.budgetChars,
          usedChars: res?.usedChars,
          totalTurns: res?.totalTurns,
          keptTurns: res?.keptTurns,
          omittedTurns: res?.omittedTurns,
          degraded: res?.degraded === true,
          images: res?.images,
          imagesSkipped: res?.imagesSkipped,
          imagesDropped: res?.imagesDropped === true,
          imagesDroppedReason: res?.imagesDroppedReason,
          ts: Date.now(),
        }
        writeSummaryCache(cacheKey, entry)
        setSummaryEntry(entry)
      }
    } catch (error) {
      if (summarySeqRef.current !== seq) return
      setSummaryError(error instanceof Error ? error.message : String(error))
    } finally {
      if (summarySeqRef.current === seq) {
        setSummaryLoading(false)
      }
    }
  }, [lockAutoLoadBriefly, onSummarize, requestId, roleFilter, rowId, summaryScope, summaryLoading])

  const handleScopeChange = React.useCallback((next: SummaryScope) => {
    if (next === summaryScope || summaryLoading) return
    saveScope(next)
    // 已经看过总结再换档，要按新档位重算，否则卡片会挂着旧档位的结论。
    // 这一档之前算过就直接读缓存，不重复花钱。
    const cached = readSummaryCache(`${requestId}:${roleFilter}:${next}`)
    pendingScopeRunRef.current = summaryEntry && !cached ? next : null
    setSummaryScope(next)
  }, [requestId, roleFilter, summaryEntry, summaryLoading, summaryScope])

  React.useEffect(() => {
    const pending = pendingScopeRunRef.current
    if (!pending) return
    pendingScopeRunRef.current = null
    void runSummarize(pending)
  }, [runSummarize, summaryScope])

  React.useEffect(() => {
    anchoredKeyRef.current = ''
    prependAnchorRef.current = null
    loadingMoreRef.current = false
    pendingJumpRef.current = ''
    setVisibleCount(INITIAL_VISIBLE_ITEMS)
    setParsed(null)
    setLegacyHtml('')

    if (!body) {
      setParsing(false)
      return
    }
    const bridge = previewBridge()
    if (!bridge) {
      setParsing(false)
      return
    }

    let cancelled = false
    if (typeof bridge.parseAsync === 'function' && typeof bridge.renderItem === 'function') {
      setParsing(true)
      void bridge
        .parseAsync(body.requestBody, body.responseBody, { shouldCancel: () => cancelled })
        .then(result => {
          if (cancelled) return
          setParsed(result || { items: [], totalItems: 0 })
          setVisibleCount(Math.min(result?.items.length || 0, INITIAL_VISIBLE_ITEMS))
          setParsing(false)
        })
        .catch(() => {
          if (cancelled) return
          setParsed({ items: [], totalItems: 0 })
          setParsing(false)
        })
      return () => { cancelled = true }
    }

    if (typeof bridge.parse === 'function' && typeof bridge.renderItem === 'function') {
      const result = bridge.parse(body.requestBody, body.responseBody)
      setParsed(result)
      setVisibleCount(Math.min(result.items.length, INITIAL_VISIBLE_ITEMS))
      setParsing(false)
      return
    }

    setLegacyHtml(bridge.render?.(body.requestBody, body.responseBody) || '')
    setParsing(false)
  }, [body, requestKey])

  const roleCounts = React.useMemo(() => {
    const items = parsed?.items || []
    let user = 0
    let assistant = 0
    for (const item of items) {
      const kind = classifyPreviewItem(item)
      if (kind === 'user') user += 1
      else if (kind === 'assistant') assistant += 1
    }
    return { all: items.length, user, assistant }
  }, [parsed])

  const filteredItems = React.useMemo(() => {
    const items = parsed?.items || []
    if (roleFilter === 'all') return items
    return items.filter(item => classifyPreviewItem(item) === roleFilter)
  }, [parsed, roleFilter])

  const totalItems = filteredItems.length
  const clampedVisible = Math.min(totalItems, Math.max(INITIAL_VISIBLE_ITEMS, visibleCount))
  const startIndex = Math.max(0, totalItems - clampedVisible)
  const hiddenCount = startIndex
  const visibleItems = React.useMemo(
    () => filteredItems.slice(startIndex),
    [filteredItems, startIndex],
  )

  /**
   * 引用 → 原文。目标可能没被加载（懒加载只渲染末尾若干条）或落在当前筛选之外：
   * 先把筛选切回「全部」（只改本次会话，不写回 localStorage）、把 visibleCount 抬到
   * 目标所在位置，再由下面的 effect 滚动 + 高亮。
   */
  const jumpToCitation = React.useCallback((citation: AskCitation) => {
    const items = parsed?.items || []
    const targetIndex = resolveCitationIndex(citation, items)
    if (targetIndex < 0) {
      showToast(t('这一条不在当前预览里（可能已截断或未加载）'), 'err')
      return
    }
    const target = items[targetIndex]
    const targetRole = classifyPreviewItem(target)
    const nextFilter: RoleFilter = roleFilter === 'all' || targetRole === roleFilter ? roleFilter : 'all'
    const nextItems = nextFilter === 'all'
      ? items
      : items.filter(item => classifyPreviewItem(item) === roleFilter)
    const filteredIndex = nextItems.findIndex(item => item.id === target.id)
    if (filteredIndex < 0) return

    lockAutoLoadBriefly()
    if (nextFilter !== roleFilter) setRoleFilter(nextFilter)
    setVisibleCount(prev => Math.max(prev, nextItems.length - filteredIndex))
    // 预览的「初次加载滚到底部」按 `${requestKey}:${totalItems}` 触发；筛选/条数变了会
    // 判成一次新加载并把视口拉回底部，和这次跳转打架 —— 提前把该键写掉。
    anchoredKeyRef.current = `${requestKey}:${nextItems.length}`
    pendingJumpRef.current = target.id
    setJumpTick(prev => prev + 1)
  }, [lockAutoLoadBriefly, parsed, requestKey, roleFilter])

  // 目标条目渲染出来后再滚：element 还没出现时保留 pending，等下一次依赖变化重试。
  React.useLayoutEffect(() => {
    const pendingId = pendingJumpRef.current
    if (!pendingId) return
    const container = scrollContainerRef?.current
    const entry = Array.from(container?.querySelectorAll<HTMLElement>('[data-cv-id]') || [])
      .find(node => node.dataset.cvId === pendingId)
    if (!entry) return

    pendingJumpRef.current = ''
    entry.scrollIntoView({ block: 'center' })
    setFlashItemId(pendingId)
    window.clearTimeout(flashTimerRef.current)
    flashTimerRef.current = window.setTimeout(() => setFlashItemId(''), 1800)
  }, [jumpTick, scrollContainerRef, visibleCount])

  React.useEffect(() => () => window.clearTimeout(flashTimerRef.current), [])

  // 点图片放大。图片是 HtmlContent 重建出来的节点，挂不了 onClick，只能在条目容器委托。
  const handlePreviewClick = React.useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const img = (event.target as Element | null)?.closest?.('img.cv-img') as HTMLImageElement | null
    if (!img?.src) return
    event.preventDefault()
    setZoomImage({ src: img.src, alt: img.alt || '' })
  }, [])

  // 遮罩打开时锁住详情滚动并接管 Esc，避免滚轮/按键穿透到「自动加载更早」和抽屉关闭。
  React.useEffect(() => {
    if (!zoomImage) return
    const container = scrollContainerRef?.current
    const previousOverflow = container?.style.overflow || ''
    if (container) container.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setZoomImage(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      if (container) container.style.overflow = previousOverflow
    }
  }, [scrollContainerRef, zoomImage])

  const loadMoreEarlier = React.useCallback(() => {
    if (autoLoadLockRef.current || loadingMoreRef.current || hiddenCount <= 0) return
    const container = scrollContainerRef?.current
    loadingMoreRef.current = true
    if (container) {
      prependAnchorRef.current = {
        scrollHeight: container.scrollHeight,
        scrollTop: container.scrollTop,
        wasOverflowing: container.scrollHeight > container.clientHeight + 4,
      }
    }
    setVisibleCount(prev => Math.min(totalItems, prev + LOAD_MORE_STEP))
  }, [hiddenCount, scrollContainerRef, totalItems])

  // 初次加载长对话时，默认滚到底部展示最后几轮和本次最新回复
  React.useLayoutEffect(() => {
    if (!active || parsing || !parsed || !body) return
    const anchorKey = `${requestKey}:${totalItems}`
    if (anchoredKeyRef.current === anchorKey) return
    anchoredKeyRef.current = anchorKey
    const container = scrollContainerRef?.current
    if (!container || hiddenCount <= 0) return

    ignoreScrollRef.current = true
    const lastEl = lastItemRef.current
    if (lastEl && lastEl.offsetHeight > container.clientHeight * 0.85) {
      const desired = Math.max(TOP_SCROLL_THRESHOLD_PX + 20, lastEl.offsetTop - 16)
      container.scrollTop = Math.min(desired, Math.max(0, container.scrollHeight - container.clientHeight))
    } else {
      container.scrollTop = container.scrollHeight
    }
    lastScrollTopRef.current = container.scrollTop
    const raf = window.requestAnimationFrame(() => {
      ignoreScrollRef.current = false
    })
    return () => window.cancelAnimationFrame(raf)
  }, [active, body, hiddenCount, parsed, parsing, requestKey, scrollContainerRef, totalItems])

  // 向上加载更早消息后，用前后高度差稳住滚动位置，不跳屏
  React.useLayoutEffect(() => {
    const anchor = prependAnchorRef.current
    if (!anchor) return
    prependAnchorRef.current = null
    const container = scrollContainerRef?.current
    if (container && anchor.wasOverflowing) {
      ignoreScrollRef.current = true
      const delta = container.scrollHeight - anchor.scrollHeight
      container.scrollTop = anchor.scrollTop + delta
      lastScrollTopRef.current = container.scrollTop
      const raf = window.requestAnimationFrame(() => {
        ignoreScrollRef.current = false
        loadingMoreRef.current = false
      })
      return () => window.cancelAnimationFrame(raf)
    }
    loadingMoreRef.current = false
  }, [startIndex, scrollContainerRef])

  // 向上滚动接近顶部时自动加载更早一批消息
  React.useEffect(() => {
    if (!active || hiddenCount <= 0) return
    const container = scrollContainerRef?.current
    if (!container) return
    lastScrollTopRef.current = container.scrollTop

    const onScroll = () => {
      const currentTop = container.scrollTop
      const previousTop = lastScrollTopRef.current
      lastScrollTopRef.current = currentTop
      if (autoLoadLockRef.current || ignoreScrollRef.current || loadingMoreRef.current) return
      if (currentTop >= previousTop) return
      if (container.scrollHeight <= container.clientHeight + 20) return
      if (currentTop <= TOP_SCROLL_THRESHOLD_PX) {
        loadMoreEarlier()
      }
    }
    container.addEventListener('scroll', onScroll, { passive: true })
    return () => container.removeEventListener('scroll', onScroll)
  }, [active, hiddenCount, loadMoreEarlier, scrollContainerRef])

  if (state === 'idle' || state === 'loading') {
    return <RequestEmpty text={t('正在读取…')} loading />
  }
  if (state === 'gone') {
    return (
      <RequestEmpty
        text={localDirect
          ? t('未找到可展示的本机对话内容（可能原文件已删除或该版本仅记录了用量）')
          : t('无报文原文（未开启「调试模式」，或已被清理）')}
      />
    )
  }
  if ('error' in state) {
    return (
      <div className='flex flex-col items-center gap-2.5 py-6 text-center'>
        <div className='text-xs text-muted-foreground'>{state.error}</div>
        {state.retryable !== false && onRetry ? (
          <Button type='button' variant='outline' size='xs' onClick={onRetry}>{t('重试')}</Button>
        ) : null}
      </div>
    )
  }
  if (parsing) {
    return (
      <div className='flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground'>
        <Spinner className='size-3.5' />
        <span>{t('正在解析对话…')}</span>
      </div>
    )
  }

  const hasStructured = Boolean(parsed && parsed.items.length > 0)
  if (!hasStructured && !legacyHtml) {
    return (
      <RequestEmpty
        text={localDirect
          ? t('未找到可展示的本机对话内容（可能原文件已删除或该版本仅记录了用量）')
          : t('无报文原文（未开启「调试模式」，或已被清理）')}
      />
    )
  }

  const sourceFile = typeof body?.sourceFile === 'string' ? body.sourceFile : ''
  const nextStep = Math.min(LOAD_MORE_STEP, hiddenCount)
  const filterOptions: ReadonlyArray<SegmentedControlOption<RoleFilter>> = [
    { value: 'all', label: t('全部'), count: roleCounts.all },
    { value: 'user', label: t('仅用户'), count: roleCounts.user },
    { value: 'assistant', label: t('仅回复'), count: roleCounts.assistant },
  ]
  const scopeOptions: ReadonlyArray<SegmentedControlOption<SummaryScope>> = [
    { value: 'auto', label: t('自动') },
    { value: 'lite', label: t('精简') },
    { value: 'standard', label: t('标准') },
    { value: 'full', label: t('尽量全') },
  ]

  return (
    <div className='min-w-0'>
      {/* 筛选栏与总结/追问卡共用一个吸顶容器：卡片不再放在对话流上方，
          对话滚到任何位置（含懒加载补进来的更早消息）卡片都保持可见。 */}
      <div className='sticky -top-4 z-20 -mx-5 -mt-[18px] mb-2 border-b border-hairline bg-surface/92 px-5 pt-3 pb-2 backdrop-blur-md shadow-[0_4px_16px_-10px_rgba(0,0,0,0.45)]'>
        <div className='flex flex-wrap items-center justify-between gap-2.5'>
          {hasStructured ? (
            <SegmentedControl
              options={filterOptions}
              value={roleFilter}
              onValueChange={handleRoleChange}
              aria-label={t('按角色筛选对话')}
            />
          ) : <div />}

          {requestId && (onSummarize || onAsk) ? (
            <div className='inline-flex flex-wrap items-center justify-end gap-1.5'>
              {onSummarize ? (
                <SegmentedControl
                  options={scopeOptions}
                  value={summaryScope}
                  onValueChange={handleScopeChange}
                  disabled={summaryLoading}
                  className='h-6'
                  aria-label={t('总结读取范围')}
                />
              ) : null}
              {onSummarize ? (
                <Button
                  type='button'
                  variant={summaryEntry ? 'outline' : 'ghost'}
                  size='xs'
                  disabled={summaryLoading}
                  className={summaryEntry
                    ? 'rounded-full px-3'
                    : 'rounded-full border border-primary/30 bg-primary/12 px-3 text-primary hover:bg-primary/20 hover:text-primary'}
                  onClick={() => { void runSummarize() }}
                >
                  {summaryLoading ? (
                    <>
                      <Spinner className='mr-1.5 size-3' />
                      {t('总结中…')}
                    </>
                  ) : summaryEntry ? t('重新总结') : t('✨ AI 总结')}
                </Button>
              ) : null}
              {onAsk ? (
                <Button
                  type='button'
                  variant='ghost'
                  size='xs'
                  className='rounded-full px-3'
                  onClick={() => {
                    const opening = !askOpen
                    lockAutoLoadBriefly()
                    setAskOpen(opening)
                    // 追问优先：展开追问时收起总结正文，保证输入框始终在卡片可见范围内。
                    if (opening) setSummaryCollapsed(true)
                  }}
                >
                  {askOpen ? t('收起继续问') : t('继续问')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {(summaryLoading || summaryError || summaryEntry || askOpen) ? (
          <div
            ref={summaryCardRef}
            className='mt-2 max-h-[min(62vh,560px)] overflow-y-auto overscroll-contain rounded-lg border border-primary/25 bg-gradient-to-b from-primary/10 to-surface-2 px-3.5 py-2.5 text-xs shadow-xs'
          >
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='flex items-center gap-2 font-medium text-foreground'>
                <span>{t('✨ AI 对话总结')}</span>
                {summaryEntry?.resolvedModel || summaryEntry?.model ? (
                  <span className='rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground border border-border/60'>
                    {summaryEntry.resolvedModel || summaryEntry.model}
                  </span>
                ) : null}
              </div>
              <div className='inline-flex items-center gap-1'>
                {summaryEntry?.summary ? <MemoryCopyButton text={summaryEntry.summary} /> : null}
                {summaryEntry?.summary ? (
                  <Button
                    type='button'
                    variant='ghost'
                    size='xs'
                    onClick={() => setSummaryCollapsed(prev => !prev)}
                  >
                    {summaryCollapsed ? t('展开') : t('收起')}
                  </Button>
                ) : null}
              </div>
            </div>

            {summaryEntry ? (
              <div className='mt-1 text-[11px] leading-5 text-muted-foreground'>
                {typeof summaryEntry.usedChars === 'number'
                  ? t('已读 {chars} 字', { chars: summaryEntry.usedChars.toLocaleString() })
                  : null}
                {typeof summaryEntry.keptTurns === 'number' && typeof summaryEntry.totalTurns === 'number'
                  ? ` · ${t('覆盖 {kept}/{total} 条', { kept: summaryEntry.keptTurns, total: summaryEntry.totalTurns })}`
                  : null}
                {typeof summaryEntry.omittedTurns === 'number'
                  ? summaryEntry.omittedTurns > 0
                    ? ` · ${t('省略 {n} 条', { n: summaryEntry.omittedTurns })}`
                    : ` · ${t('（全文）')}`
                  : null}
                {summaryEntry.degraded ? ` · ${t('上游上下文超限，已自动降档')}` : null}
                {summaryEntry.images ? ` · ${t('含 {n} 张图', { n: summaryEntry.images })}` : null}
                {summaryEntry.imagesDropped
                  ? ` · ${summaryEntry.imagesDroppedReason === 'timeout'
                    ? t('图片响应超时，已改用纯文本')
                    : t('图片未随附（模型不支持视觉）')}`
                  : null}
                {!summaryEntry.imagesDropped && summaryEntry.imagesSkipped
                  ? ` · ${t('{n} 张图未随附（外链、过大或超出数量）', { n: summaryEntry.imagesSkipped })}`
                  : null}
              </div>
            ) : null}

            {summaryLoading && !summaryEntry ? (
              <div className='mt-2 flex items-center gap-2 text-muted-foreground'>
                <Spinner className='size-3.5' />
                <span>{t('正在提炼本次对话要点…')}</span>
              </div>
            ) : null}

            {summaryError ? (
              <div className='mt-1.5 text-danger'>{summaryError}</div>
            ) : null}

            {summaryEntry?.summary && !summaryCollapsed ? (
              <div className='mt-2 pr-1 whitespace-pre-wrap leading-relaxed text-foreground/95'>
                {summaryEntry.summary}
              </div>
            ) : null}

            {askOpen && requestId && onAsk ? (
              <div>
                <RequestAskPanel
                  requestId={requestId}
                  rowId={rowId}
                  requestKey={requestKey}
                  onAsk={onAsk}
                  onJumpToCitation={jumpToCitation}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {body?.liveLocal === true ? (
        <div className='mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-[11.5px] text-subtle'>
          <span>{t('实时读取自本机对话文件（不存入数据库）')}</span>
          {sourceFile ? (
            <span className='max-w-[55%] truncate font-mono text-[11px] text-muted-foreground' title={sourceFile}>
              {sourceFile}
            </span>
          ) : null}
        </div>
      ) : null}
      {state.truncated ? (
        <div className='mb-2 text-[11.5px] text-warning'>{t('旧版本保存的正文可能已截断，无法恢复缺失内容')}</div>
      ) : null}

      {hasStructured ? (
        filteredItems.length === 0 ? (
          <RequestEmpty text={t('当前筛选条件下没有可展示的对话')} />
        ) : (
          <div className='cv'>
            {hiddenCount > 0 ? (
              <div className='flex justify-center pb-1'>
                <Button
                  type='button'
                  variant='outline'
                  size='xs'
                  onClick={loadMoreEarlier}
                >
                  {t('加载更早 {step} 条（还有 {count} 条）', { step: nextStep, count: hiddenCount })}
                </Button>
              </div>
            ) : null}
            {visibleItems.map((item, idx) => (
              <div
                key={item.id}
                data-cv-id={item.id}
                ref={idx === visibleItems.length - 1 ? lastItemRef : undefined}
                className={item.id === flashItemId ? 'cv-jump-target min-w-0' : 'min-w-0'}
                onClick={handlePreviewClick}
              >
                <ConversationItemView item={item} />
              </div>
            ))}
          </div>
        )
      ) : (
        <HtmlContent html={legacyHtml} />
      )}

      {zoomImage ? createPortal(
        <div
          className='cv-lightbox'
          role='dialog'
          aria-modal='true'
          aria-label={t('图片预览')}
          onClick={() => setZoomImage(null)}
        >
          <img className='cv-lightbox-img' src={zoomImage.src} alt={zoomImage.alt} />
          <div className='cv-lightbox-hint'>{t('点击任意处或按 Esc 关闭')}</div>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
