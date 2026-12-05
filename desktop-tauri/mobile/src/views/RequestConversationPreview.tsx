import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchRequestRaw, summarizeRequest, type RequestRawBody } from '../core/api-extras'
import { store } from '../core/store'
import { ConnectedButtonGroup, TonalChip } from '../ui/components'

type RoleFilter = 'all' | 'user' | 'assistant'

type MobileTurn = {
  id: string
  role: 'user' | 'assistant' | 'system'
  label: string
  text: string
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
        if (!text) return
        const role: MobileTurn['role'] =
          roleRaw === 'assistant' ? 'assistant' : roleRaw === 'system' || roleRaw === 'developer' ? 'system' : 'user'
        turns.push({
          id: `req-${idx}`,
          role,
          label: role === 'user' ? '用户' : role === 'assistant' ? '助手' : '系统',
          text,
        })
      })
    } else if (typeof req.input === 'string' && req.input.trim()) {
      turns.push({ id: 'req-input', role: 'user', label: '用户', text: req.input.trim() })
    }
  } catch { /* ignore */ }

  const reply = extractSseOrJsonReply(raw.responseBody || '')
  if (reply) {
    turns.push({ id: 'res-0', role: 'assistant', label: '助手回复', text: reply })
  }
  return turns
}

const mobileSummaryCache = new Map<string, { summary: string; model?: string }>()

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
  const [summaryData, setSummaryData] = useState<{ summary: string; model?: string } | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const seqRef = useRef(0)

  const cacheKey = `${requestId}:${roleFilter}`

  useEffect(() => {
    seqRef.current += 1
    setSummaryLoading(false)
    setSummaryError('')
    setSummaryData(mobileSummaryCache.get(cacheKey) || null)
  }, [cacheKey])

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

  const handleSummarize = async () => {
    if (summaryLoading) return
    const seq = ++seqRef.current
    setSummaryLoading(true)
    setSummaryError('')
    try {
      const res = await summarizeRequest({ id: requestId, rowId, focus: roleFilter })
      if (seqRef.current !== seq) return
      const entry = { summary: res.summary, model: res.resolvedModel || res.model }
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--fc-text)' }}>对话预览</span>
        {!rawLoading && !rawError && turns.length > 0 ? (
          <button
            type='button'
            className='fc-btn is-sm is-pill'
            disabled={summaryLoading}
            onClick={() => void handleSummarize()}
          >
            {summaryLoading ? '总结中…' : summaryData ? '重新总结' : '✨ AI 总结'}
          </button>
        ) : null}
      </div>

      {(summaryData || summaryError || summaryLoading) ? (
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
                    className='fc-inner-block'
                    style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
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
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
