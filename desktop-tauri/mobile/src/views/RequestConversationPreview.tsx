import { useEffect, useMemo, useRef, useState } from 'react'
import {
  askRequest,
  fetchRequestRaw,
  summarizeRequest,
  type AskCitation,
  type RequestRawBody,
} from '../core/api-extras'
import { store } from '../core/store'
import { ConnectedButtonGroup, TonalChip } from '../ui/components'

type RoleFilter = 'all' | 'user' | 'assistant'

type MobileTurn = {
  id: string
  role: 'user' | 'assistant' | 'system'
  label: string
  text: string
  /** 内联图（data URI）。外链不内联：手机端拿不到账号上下文时抓图容易失败、也费流量。 */
  images: string[]
}

const FILTER_OPTIONS: ReadonlyArray<{ id: RoleFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'user', label: '仅用户' },
  { id: 'assistant', label: '仅回复' },
]

const MAX_TURN_DISPLAY_CHARS = 2400

function clipDisplay(text: string, expanded: boolean): { text: string; truncated: boolean } {
  if (expanded || text.length <= MAX_TURN_DISPLAY_CHARS) {
    return { text, truncated: text.length > MAX_TURN_DISPLAY_CHARS }
  }
  return { text: `${text.slice(0, MAX_TURN_DISPLAY_CHARS)}…`, truncated: true }
}

function extractTextFromContent(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const item of content) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const kind = String(obj.type || '')
    if (kind === 'image' || kind === 'image_url' || kind === 'input_image') {
      parts.push('[图片]')
    } else if (kind === 'tool_use') {
      parts.push(`[调用工具: ${String(obj.name || 'tool')}]`)
    } else if (kind === 'tool_result') {
      const inner = extractTextFromContent(obj.content)
      if (inner) parts.push(`[工具返回: ${inner.slice(0, 240)}${inner.length > 240 ? '…' : ''}]`)
    } else if (typeof obj.text === 'string' && obj.text.trim()) {
      parts.push(obj.text.trim())
    }
  }
  return parts.join('\n')
}

/** 从一条消息的 content 里摘出可直接显示的内联图（data URI），顺序与出现顺序一致。 */
function extractImagesFromContent(content: unknown): string[] {
  if (!Array.isArray(content)) return []
  const out: string[] = []
  const push = (value: unknown) => {
    if (typeof value === 'string' && value.startsWith('data:image/')) out.push(value)
  }
  for (const item of content) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const kind = String(obj.type || '')
    if (kind === 'image_url') {
      const url = obj.image_url
      if (typeof url === 'string') push(url)
      else if (url && typeof url === 'object') push((url as Record<string, unknown>).url)
    } else if (kind === 'image') {
      const source = obj.source as Record<string, unknown> | undefined
      if (source && source.type === 'base64' && typeof source.data === 'string' && source.data) {
        const media = typeof source.media_type === 'string' ? source.media_type : 'image/png'
        push(`data:${media};base64,${source.data}`)
      }
    } else if (kind === 'input_image') {
      push(obj.image_url)
    }
    const inline = (obj.inlineData || obj.inline_data) as Record<string, unknown> | undefined
    if (inline && typeof inline.data === 'string' && inline.data) {
      const mime = typeof inline.mimeType === 'string'
        ? inline.mimeType
        : typeof inline.mime_type === 'string' ? inline.mime_type : 'image/png'
      push(`data:${mime};base64,${inline.data}`)
    }
  }
  return out
}

function extractSseOrJsonReply(rawText: string): string {
  const trimmed = rawText.trim()
  if (!trimmed) return ''
  try {
    const json = JSON.parse(trimmed) as Record<string, unknown>
    if (json.error && typeof json.error === 'object') {
      const msg = (json.error as Record<string, unknown>).message
      return `[错误] ${String(msg || '上游返回错误')}`
    }
    const choices = Array.isArray(json.choices) ? json.choices : null
    if (choices && choices[0] && typeof choices[0] === 'object') {
      const msg = (choices[0] as Record<string, unknown>).message as Record<string, unknown> | undefined
      if (msg) return extractTextFromContent(msg.content)
    }
    if (Array.isArray(json.content)) return extractTextFromContent(json.content)
    if (typeof json.output_text === 'string') return json.output_text.trim()
  } catch {
    // 非整块 JSON，按 SSE 行解析
  }

  let out = ''
  for (const line of trimmed.split('\n')) {
    const t = line.trim()
    if (!t.startsWith('data:')) continue
    const payload = t.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    try {
      const chunk = JSON.parse(payload) as Record<string, unknown>
      const choices = Array.isArray(chunk.choices) ? chunk.choices : null
      if (choices && choices[0] && typeof choices[0] === 'object') {
        const delta = (choices[0] as Record<string, unknown>).delta as Record<string, unknown> | undefined
        if (typeof delta?.content === 'string') out += delta.content
      } else if (chunk.delta && typeof chunk.delta === 'object') {
        const d = chunk.delta as Record<string, unknown>
        if (typeof d.text === 'string') out += d.text
      } else if (chunk.type === 'response.output_text.delta' && typeof chunk.delta === 'string') {
        out += chunk.delta
      }
    } catch { /* ignore */ }
  }
  return out.trim()
}

function parseLightweightTurns(raw: RequestRawBody): MobileTurn[] {
  const turns: MobileTurn[] = []
  try {
    const req = JSON.parse(raw.requestBody || '{}') as Record<string, unknown>
    if (Array.isArray(req.messages)) {
      req.messages.forEach((m, idx) => {
        if (!m || typeof m !== 'object') return
        const msg = m as Record<string, unknown>
        const roleRaw = String(msg.role || 'user').toLowerCase()
        const text = extractTextFromContent(msg.content)
        const images = extractImagesFromContent(msg.content)
        if (!text && !images.length) return
        const role: MobileTurn['role'] =
          roleRaw === 'assistant' ? 'assistant' : roleRaw === 'system' || roleRaw === 'developer' ? 'system' : 'user'
        turns.push({
          id: `req-${idx}`,
          role,
          label: role === 'user' ? '用户' : role === 'assistant' ? '助手' : '系统',
          text,
          images,
        })
      })
    } else if (typeof req.input === 'string' && req.input.trim()) {
      turns.push({ id: 'req-input', role: 'user', label: '用户', text: req.input.trim(), images: [] })
    }
  } catch { /* ignore */ }

  const reply = extractSseOrJsonReply(raw.responseBody || '')
  if (reply) {
    turns.push({ id: 'res-0', role: 'assistant', label: '助手回复', text: reply, images: [] })
  }
  return turns
}

/** 总结结果：正文 + 这次读了多少、带了几张图，卡片上要如实说清。 */
type MobileSummary = {
  summary: string
  model?: string
  usedChars?: number
  totalTurns?: number
  keptTurns?: number
  omittedTurns?: number
  degraded?: boolean
  images?: number
  imagesSkipped?: number
  imagesDropped?: boolean
  imagesDroppedReason?: string
}

const mobileSummaryCache = new Map<string, MobileSummary>()

/** 引用摘要与气泡正文都可能被截断或转义过，比对前统一去掉空白与转义换行。 */
function normalizeForMatch(text: string): string {
  return text.replace(/\\[nrt]/g, '').replace(/\s+/g, '').toLowerCase()
}

/**
 * 引用序号来自服务端对 transcript 的编号（含工具轮），手机端这份是轻量解析出的
 * 消息列表 —— 两边未必一一对应。先按「角色 + 摘要」认，认不上再按序号+角色兜底，
 * 都认不上返回 -1，由调用方提示，不硬跳到错的条目。
 */
function resolveCitationTurn(citation: AskCitation, turns: MobileTurn[]): number {
  const wanted = normalizeForMatch(citation.excerpt || '').slice(0, 40)
  const roleOk = (turn: MobileTurn) => {
    if (citation.role === 'user') return turn.role === 'user'
    if (citation.role === 'assistant') return turn.role === 'assistant'
    return true
  }
  if (wanted) {
    const hit = turns.findIndex(turn => roleOk(turn) && normalizeForMatch(turn.text).includes(wanted))
    if (hit >= 0) return hit
  }
  const direct = citation.index - 1
  if (turns[direct] && roleOk(turns[direct])) return direct
  return -1
}

const ASK_CACHE_KEY = 'wb.reqThreads.mobile.v1'
const ASK_CACHE_LIMIT = 12
const ASK_MAX_TURNS = 8
const ASK_MAX_HISTORY_TURNS = 4
const ASK_MAX_QUESTION_CHARS = 2000

type MobileAskTurn = {
  q: string
  a: string
  citations: AskCitation[]
  /** 这次回答随附了几张图；`dropped` 表示上游不认多模态、已退成纯文本。 */
  images: number
  dropped: boolean
  droppedReason: string
  ts: number
}

const mobileAskThreads = new Map<string, MobileAskTurn[]>()

function isAskCitation(value: unknown): value is AskCitation {
  return typeof value === 'object' && value !== null && typeof (value as AskCitation).index === 'number'
}

function readMobileAskThread(requestId: string): MobileAskTurn[] {
  if (!requestId) return []
  const memory = mobileAskThreads.get(requestId)
  if (memory) return memory
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(ASK_CACHE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const turns = Array.isArray(parsed?.[requestId])
      ? (parsed[requestId] as unknown[])
          .filter((item): item is MobileAskTurn => {
            if (!item || typeof item !== 'object') return false
            const turn = item as MobileAskTurn
            return typeof turn.q === 'string' && typeof turn.a === 'string'
          })
          .map(turn => ({
            q: turn.q,
            a: turn.a,
            ts: typeof turn.ts === 'number' ? turn.ts : 0,
            images: typeof turn.images === 'number' ? turn.images : 0,
            dropped: turn.dropped === true,
            droppedReason: typeof turn.droppedReason === 'string' ? turn.droppedReason : '',
            citations: Array.isArray(turn.citations)
              ? turn.citations.filter(isAskCitation)
              : [],
          }))
          .slice(-ASK_MAX_TURNS)
      : []
    if (turns.length) mobileAskThreads.set(requestId, turns)
    return turns
  } catch {
    return []
  }
}

function writeMobileAskThread(requestId: string, turns: MobileAskTurn[]) {
  if (!requestId) return
  if (turns.length) mobileAskThreads.set(requestId, turns)
  else mobileAskThreads.delete(requestId)
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(ASK_CACHE_KEY)
    const map: Record<string, MobileAskTurn[]> = raw ? JSON.parse(raw) : {}
    if (turns.length) map[requestId] = turns.slice(-ASK_MAX_TURNS)
    else delete map[requestId]

    const keys = Object.keys(map)
    if (keys.length > ASK_CACHE_LIMIT) {
      keys.sort((a, b) => {
        const aTs = map[a]?.[map[a].length - 1]?.ts || 0
        const bTs = map[b]?.[map[b].length - 1]?.ts || 0
        return aTs - bTs
      })
      for (const oldKey of keys.slice(0, keys.length - ASK_CACHE_LIMIT)) {
        delete map[oldKey]
        mobileAskThreads.delete(oldKey)
      }
    }
    window.localStorage.setItem(ASK_CACHE_KEY, JSON.stringify(map))
  } catch {
    // localStorage 不可用时只保留内存态
  }
}

export function RequestConversationPreview({
  requestId,
  rowId,
}: {
  requestId: string
  rowId?: number
}) {
  const [raw, setRaw] = useState<RequestRawBody | null>(null)
  const [rawLoading, setRawLoading] = useState(true)
  const [rawError, setRawError] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryData, setSummaryData] = useState<MobileSummary | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const seqRef = useRef(0)

  const [askTurns, setAskTurns] = useState<MobileAskTurn[]>(() => readMobileAskThread(requestId))
  const [askOpen, setAskOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')
  const askSeqRef = useRef(0)
  const askThreadRef = useRef<HTMLDivElement | null>(null)
  const askCardRef = useRef<HTMLDivElement | null>(null)

  // 图片放大与引用跳转：手机端没有 hover，只能点击；跳转要等目标渲染出来再滚。
  const [zoomImage, setZoomImage] = useState<{ src: string; alt: string } | null>(null)
  const [flashTurnId, setFlashTurnId] = useState('')
  const [pendingJumpId, setPendingJumpId] = useState('')
  const turnRefs = useRef(new Map<string, HTMLDivElement>())
  const flashTimerRef = useRef(0)

  const cacheKey = `${requestId}:${roleFilter}`

  useEffect(() => {
    seqRef.current += 1
    setSummaryLoading(false)
    setSummaryError('')
    setSummaryData(mobileSummaryCache.get(cacheKey) || null)
  }, [cacheKey])

  useEffect(() => {
    askSeqRef.current += 1
    setAsking(false)
    setAskError('')
    setQuestion('')
    setAskOpen(false)
    setAskTurns(requestId ? readMobileAskThread(requestId) : [])
  }, [requestId])

  useEffect(() => {
    if (!askOpen) return
    const node = askThreadRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [askOpen, askTurns.length, asking])

  useEffect(() => {
    if (!askOpen) return
    const node = askCardRef.current
    if (!node) return
    const frame = window.requestAnimationFrame(() => {
      node.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [askOpen])

  useEffect(() => {
    const controller = new AbortController()
    setRawLoading(true)
    setRawError('')
    setRaw(null)
    fetchRequestRaw({ id: requestId, rowId }, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setRaw(data)
          setRawLoading(false)
        }
      })
      .catch(err => {
        if (controller.signal.aborted) return
        setRawError(err instanceof Error ? err.message : '未找到原始报文（需开启调试模式）')
        setRawLoading(false)
      })
    return () => controller.abort()
  }, [requestId, rowId])

  const turns = useMemo(() => (raw ? parseLightweightTurns(raw) : []), [raw])
  const visibleTurns = useMemo(() => {
    if (roleFilter === 'all') return turns
    return turns.filter(t => t.role === roleFilter)
  }, [turns, roleFilter])

  const jumpToCitation = (citation: AskCitation) => {
    const hit = resolveCitationTurn(citation, turns)
    if (hit < 0) {
      store.toast('这一条不在当前预览里（可能已截断或未加载）', 'danger')
      return
    }
    const target = turns[hit]
    if (roleFilter !== 'all' && target.role !== roleFilter) setRoleFilter('all')
    // 目标可能被折叠或未渲染：先展开，等这一帧渲染完再由下面的 effect 滚动。
    setExpandedIds(prev => ({ ...prev, [target.id]: true }))
    setPendingJumpId(target.id)
  }

  useEffect(() => {
    if (!pendingJumpId) return
    const node = turnRefs.current.get(pendingJumpId)
    if (!node) return
    setPendingJumpId('')
    node.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlashTurnId(pendingJumpId)
    window.clearTimeout(flashTimerRef.current)
    flashTimerRef.current = window.setTimeout(() => setFlashTurnId(''), 1600)
  }, [pendingJumpId, visibleTurns])

  useEffect(() => () => window.clearTimeout(flashTimerRef.current), [])

  useEffect(() => {
    if (!zoomImage) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoomImage(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [zoomImage])

  const handleSummarize = async () => {
    if (summaryLoading) return
    const seq = ++seqRef.current
    setSummaryLoading(true)
    setSummaryError('')
    try {
      const res = await summarizeRequest({ id: requestId, rowId, focus: roleFilter })
      if (seqRef.current !== seq) return
      const entry: MobileSummary = {
        summary: res.summary,
        model: res.resolvedModel || res.model,
        usedChars: res.usedChars,
        totalTurns: res.totalTurns,
        keptTurns: res.keptTurns,
        omittedTurns: res.omittedTurns,
        degraded: res.degraded === true,
        images: res.images,
        imagesSkipped: res.imagesSkipped,
        imagesDropped: res.imagesDropped === true,
        imagesDroppedReason: res.imagesDroppedReason,
      }
      mobileSummaryCache.set(cacheKey, entry)
      setSummaryData(entry)
    } catch (err) {
      if (seqRef.current !== seq) return
      const msg = err instanceof Error ? err.message : 'AI 总结失败'
      setSummaryError(msg)
      store.toast(msg, 'danger')
    } finally {
      if (seqRef.current === seq) setSummaryLoading(false)
    }
  }

  const handleAsk = async () => {
    const text = question.trim()
    if (!requestId || !text || asking) return
    const seq = ++askSeqRef.current
    setAsking(true)
    setAskError('')
    const history = askTurns.slice(-ASK_MAX_HISTORY_TURNS).flatMap(turn => [
      { role: 'user' as const, content: turn.q },
      { role: 'assistant' as const, content: turn.a },
    ])
    try {
      const res = await askRequest({
        id: requestId,
        rowId,
        question: text,
        history,
      })
      if (askSeqRef.current !== seq) return
      const answer = typeof res?.answer === 'string' ? res.answer.trim() : ''
      if (!answer) {
        setAskError('模型没有返回有效回答')
        return
      }
      const citations = Array.isArray(res?.citations)
        ? res.citations.filter(isAskCitation)
        : []
      const images = typeof res?.images === 'number' ? res.images : 0
      const dropped = res?.imagesDropped === true
      const droppedReason = typeof res?.imagesDroppedReason === 'string' ? res.imagesDroppedReason : ''
      const next = [...askTurns, { q: text, a: answer, citations, images, dropped, droppedReason, ts: Date.now() }].slice(
        -ASK_MAX_TURNS,
      )
      setAskTurns(next)
      writeMobileAskThread(requestId, next)
      setQuestion('')
    } catch (err) {
      if (askSeqRef.current !== seq) return
      setAskError(err instanceof Error ? err.message : '追问失败')
    } finally {
      if (askSeqRef.current === seq) setAsking(false)
    }
  }

  const clearAsk = () => {
    askSeqRef.current += 1
    setAsking(false)
    setAskError('')
    setAskTurns([])
    writeMobileAskThread(requestId, [])
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--fc-text)' }}>对话预览</span>
        {!rawLoading && !rawError && turns.length > 0 ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type='button'
              className='fc-btn is-sm is-pill'
              disabled={summaryLoading}
              onClick={() => void handleSummarize()}
            >
              {summaryLoading ? '总结中…' : summaryData ? '重新总结' : '✨ AI 总结'}
            </button>
            <button
              type='button'
              className='fc-btn is-sm is-primary is-pill'
              onClick={() => setAskOpen(v => !v)}
            >
              {askOpen ? '收起继续问' : '继续问'}
            </button>
          </div>
        ) : null}
      </div>

      {(summaryData || summaryError || summaryLoading || askOpen) ? (
        <div
          className='fc-inner-block'
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            borderColor: 'var(--fc-primary-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--fc-text)' }}>AI 对话总结</span>
            {summaryData?.model ? <TonalChip tone='primary'>{summaryData.model}</TonalChip> : null}
          </div>
          {summaryLoading && !summaryData ? (
            <div style={{ fontSize: 12.5, color: 'var(--fc-text-secondary)' }}>正在提炼对话要点…</div>
          ) : null}
          {summaryError ? (
            <div style={{ fontSize: 12.5, color: 'var(--fc-danger)' }}>{summaryError}</div>
          ) : null}
          {summaryData ? (
            <div
              style={{
                fontSize: 12.5,
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                color: 'var(--fc-text)',
              }}
            >
              {summaryData.summary}
            </div>
          ) : null}
          {summaryData ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                fontSize: 11,
                color: 'var(--fc-text-tertiary)',
              }}
            >
              {typeof summaryData.usedChars === 'number' ? <span>已读 {summaryData.usedChars.toLocaleString()} 字</span> : null}
              {typeof summaryData.keptTurns === 'number' && typeof summaryData.totalTurns === 'number'
                ? <span>覆盖 {summaryData.keptTurns}/{summaryData.totalTurns} 条</span>
                : null}
              {summaryData.omittedTurns ? <span>省略 {summaryData.omittedTurns} 条</span> : null}
              {summaryData.degraded ? <span>上游上下文超限，已自动降档</span> : null}
              {summaryData.images ? <span>含 {summaryData.images} 张图</span> : null}
              {summaryData.imagesDropped
                ? <span>{summaryData.imagesDroppedReason === 'timeout' ? '图片响应超时，已改用纯文本' : '图片未随附（模型不支持视觉）'}</span>
                : null}
              {!summaryData.imagesDropped && summaryData.imagesSkipped
                ? <span>{summaryData.imagesSkipped} 张图未随附（外链、过大或超出数量）</span>
                : null}
            </div>
          ) : null}

          {askOpen ? (
            <div
              ref={askCardRef}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                borderTop: '1px solid var(--fc-divider)',
                paddingTop: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--fc-text)' }}>就这条对话继续问</span>
                  <span style={{ fontSize: 11, color: 'var(--fc-text-tertiary)' }}>只读原文，不写请求日志</span>
                </div>
                {askTurns.length ? (
                  <button
                    type='button'
                    className='fc-btn is-sm is-pill'
                    disabled={asking}
                    onClick={clearAsk}
                  >
                    清空
                  </button>
                ) : null}
              </div>

              {askTurns.length ? (
                <div
                  ref={askThreadRef}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    maxHeight: 280,
                    overflowY: 'auto',
                  }}
                >
                  {askTurns.map((turn, index) => (
                    <div key={`${turn.ts}:${index}`} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--fc-text-secondary)' }}>
                        <b style={{ color: 'var(--fc-text)' }}>你：</b>
                        <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{turn.q}</span>
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          lineHeight: 1.55,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          color: 'var(--fc-text)',
                          background: 'var(--fc-card)',
                          border: '1px solid var(--fc-divider)',
                          borderRadius: 10,
                          padding: '8px 10px',
                        }}
                      >
                        {turn.a}
                      </div>
                      {turn.images > 0 || turn.dropped ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 10.5, color: 'var(--fc-text-tertiary)' }}>
                          {turn.images > 0 ? <span>含 {turn.images} 张图</span> : null}
                          {turn.dropped
                            ? <span>{turn.droppedReason === 'timeout' ? '图片响应超时，已改用纯文本' : '图片未随附（模型不支持视觉）'}</span>
                            : null}
                        </div>
                      ) : null}
                      {turn.citations.length ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: 10.5, color: 'var(--fc-text-tertiary)' }}>参考</span>
                          {turn.citations.map((citation, citationIndex) => (
                            <button
                              key={`${citation.index}:${citationIndex}`}
                              type='button'
                              title={citation.excerpt || ''}
                              onClick={() => jumpToCitation(citation)}
                              style={{
                                fontSize: 10.5,
                                color: 'var(--fc-text-secondary)',
                                background: 'transparent',
                                border: '1px solid var(--fc-divider)',
                                borderRadius: 999,
                                padding: '2px 7px',
                                maxWidth: '100%',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                cursor: 'pointer',
                              }}
                            >
                              {citation.label || `第 ${citation.index} 条`}
                              {citation.tool ? ` · ${citation.tool}` : ''}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className='fc-inner-block'
                  style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--fc-text-secondary)' }}
                >
                  还没有追问。可以问“第 3 步具体改了什么参数？”这类细节。
                </div>
              )}

              {asking ? (
                <div style={{ fontSize: 12.5, color: 'var(--fc-text-secondary)' }}>正在查找原文并回答…</div>
              ) : null}

              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                <textarea
                  className='fc-textarea'
                  rows={2}
                  maxLength={ASK_MAX_QUESTION_CHARS}
                  value={question}
                  disabled={asking}
                  placeholder='例如：第 3 步到底改了什么参数？'
                  aria-label='就这条对话继续问'
                  style={{ flex: 1, minHeight: 48, maxHeight: 120, resize: 'none', fontSize: 12.5 }}
                  onChange={event => setQuestion(event.target.value)}
                />
                <button
                  type='button'
                  className='fc-btn is-sm is-primary is-pill'
                  disabled={!question.trim() || asking}
                  onClick={() => void handleAsk()}
                >
                  {asking ? '回答中…' : '发送'}
                </button>
              </div>
              {askError ? (
                <div style={{ fontSize: 12.5, color: 'var(--fc-danger)' }}>{askError}</div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}


      {rawLoading ? (
        <div style={{ fontSize: 12.5, color: 'var(--fc-text-secondary)', padding: '6px 0' }}>
          正在读取对话内容…
        </div>
      ) : rawError ? (
        <div style={{ fontSize: 12.5, color: 'var(--fc-text-tertiary)', padding: '4px 0' }}>
          {rawError}
        </div>
      ) : turns.length === 0 ? (
        <div style={{ fontSize: 12.5, color: 'var(--fc-text-tertiary)', padding: '4px 0' }}>
          暂无可解析的对话内容
        </div>
      ) : (
        <>
          <ConnectedButtonGroup options={FILTER_OPTIONS} value={roleFilter} onChange={setRoleFilter} />
          {visibleTurns.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--fc-text-tertiary)', padding: '6px 0' }}>
              当前筛选条件下没有内容
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {visibleTurns.map(turn => {
                const isExpanded = Boolean(expandedIds[turn.id])
                const clipped = clipDisplay(turn.text, isExpanded)
                const tone = turn.role === 'user' ? 'primary' : turn.role === 'assistant' ? 'success' : 'neutral'
                return (
                  <div
                    key={turn.id}
                    ref={node => {
                      if (node) turnRefs.current.set(turn.id, node)
                      else turnRefs.current.delete(turn.id)
                    }}
                    className='fc-inner-block'
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      outline: flashTurnId === turn.id ? '2px solid var(--fc-primary)' : 'none',
                      outlineOffset: 2,
                      transition: 'outline-color 200ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <TonalChip tone={tone}>{turn.label}</TonalChip>
                      {clipped.truncated ? (
                        <button
                          type='button'
                          style={{
                            fontSize: 11.5,
                            color: 'var(--fc-primary-text)',
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                          }}
                          onClick={() =>
                            setExpandedIds(prev => ({ ...prev, [turn.id]: !prev[turn.id] }))
                          }
                        >
                          {isExpanded ? '收起' : '展开全文'}
                        </button>
                      ) : null}
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        color: 'var(--fc-text)',
                      }}
                    >
                      {clipped.text}
                    </div>
                    {turn.images.length ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {turn.images.map((src, imageIndex) => (
                          <img
                            key={`${turn.id}:${imageIndex}`}
                            src={src}
                            alt={`图片 ${imageIndex + 1}`}
                            loading='lazy'
                            onClick={() => setZoomImage({ src, alt: `图片 ${imageIndex + 1}` })}
                            style={{
                              width: 96,
                              height: 96,
                              objectFit: 'cover',
                              borderRadius: 8,
                              border: '1px solid var(--fc-divider)',
                              cursor: 'zoom-in',
                            }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {zoomImage ? (
        <div
          role='dialog'
          aria-modal='true'
          aria-label='图片预览'
          onClick={() => setZoomImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <img
            src={zoomImage.src}
            alt={zoomImage.alt}
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: 24,
              left: 0,
              right: 0,
              textAlign: 'center',
              fontSize: 12,
              color: 'rgba(255, 255, 255, 0.75)',
            }}
          >
            点击任意处或按 Esc 关闭
          </div>
        </div>
      ) : null}
    </div>
  )
}
