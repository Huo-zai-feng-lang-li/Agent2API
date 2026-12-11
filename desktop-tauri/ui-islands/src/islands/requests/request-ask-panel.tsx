import * as React from 'react'
import { Button, Spinner, Textarea } from '@ui'
import { t } from '../../i18n'

const THREAD_CACHE_KEY = 'wb.reqThreads.v1'
const THREAD_CACHE_LIMIT = 12
const MAX_TURNS = 8
const MAX_QUESTION_CHARS = 2_000
const MAX_HISTORY_TURNS = 4

export type AskCitation = {
  index: number
  role?: string
  label?: string
  excerpt?: string
  tool?: string
}

export type AskAnswer = {
  answer?: string
  citations?: AskCitation[]
  model?: string
  resolvedModel?: string
}

export type AskPayload = {
  id: string
  rowId?: number
  question: string
  history: Array<{ role: 'user' | 'assistant'; content: string }>
}

export type RequestAskPanelHandle = {
  focus: () => void
}

type StoredTurn = {
  q: string
  a: string
  citations: AskCitation[]
  ts: number
}

const memoryThreads = new Map<string, StoredTurn[]>()

function isCitation(value: unknown): value is AskCitation {
  return typeof value === 'object' && value !== null && typeof (value as AskCitation).index === 'number'
}

function normalizeTurns(value: unknown): StoredTurn[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is StoredTurn => {
      if (!item || typeof item !== 'object') return false
      const turn = item as StoredTurn
      return typeof turn.q === 'string' && typeof turn.a === 'string'
    })
    .map(turn => ({
      q: turn.q,
      a: turn.a,
      ts: typeof turn.ts === 'number' ? turn.ts : 0,
      citations: Array.isArray(turn.citations) ? turn.citations.filter(isCitation) : [],
    }))
    .slice(-MAX_TURNS)
}

function readThread(requestId: string): StoredTurn[] {
  if (!requestId) return []
  const memory = memoryThreads.get(requestId)
  if (memory) return memory
  try {
    const raw = window.localStorage.getItem(THREAD_CACHE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const turns = normalizeTurns(parsed?.[requestId])
    if (turns.length) memoryThreads.set(requestId, turns)
    return turns
  } catch {
    return []
  }
}

function writeThread(requestId: string, turns: StoredTurn[]) {
  if (!requestId) return
  if (turns.length) memoryThreads.set(requestId, turns)
  else memoryThreads.delete(requestId)
  try {
    const raw = window.localStorage.getItem(THREAD_CACHE_KEY)
    const map: Record<string, StoredTurn[]> = raw ? JSON.parse(raw) : {}
    if (turns.length) map[requestId] = turns.slice(-MAX_TURNS)
    else delete map[requestId]

    const keys = Object.keys(map)
    if (keys.length > THREAD_CACHE_LIMIT) {
      keys.sort((a, b) => {
        const aTs = map[a]?.[map[a].length - 1]?.ts || 0
        const bTs = map[b]?.[map[b].length - 1]?.ts || 0
        return aTs - bTs
      })
      for (const oldKey of keys.slice(0, keys.length - THREAD_CACHE_LIMIT)) {
        delete map[oldKey]
        memoryThreads.delete(oldKey)
      }
    }
    window.localStorage.setItem(THREAD_CACHE_KEY, JSON.stringify(map))
  } catch {
    // localStorage 不可用（隐私模式 / 配额满）时只保留内存态
  }
}

export const RequestAskPanel = React.forwardRef<RequestAskPanelHandle, {
  requestId: string
  rowId?: number
  requestKey: string
  onAsk: (payload: AskPayload) => Promise<AskAnswer>
}>(function RequestAskPanel({
  requestId,
  rowId,
  requestKey,
  onAsk,
}, ref) {
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const seqRef = React.useRef(0)
  const [turns, setTurns] = React.useState<StoredTurn[]>(() => readThread(requestId))
  const [question, setQuestion] = React.useState('')
  const [asking, setAsking] = React.useState(false)
  const [error, setError] = React.useState('')

  React.useImperativeHandle(ref, () => ({
    focus() {
      rootRef.current?.scrollIntoView({ block: 'nearest' })
      rootRef.current?.querySelector('textarea')?.focus()
    },
  }), [])

  React.useEffect(() => {
    seqRef.current += 1
    setAsking(false)
    setError('')
    setQuestion('')
    setTurns(requestId ? readThread(requestId) : [])
  }, [requestId, requestKey])

  const submit = React.useCallback(async () => {
    const text = question.trim()
    if (!requestId || !text || asking) return
    const seq = ++seqRef.current
    setAsking(true)
    setError('')
    const history = turns.slice(-MAX_HISTORY_TURNS).flatMap(turn => [
      { role: 'user' as const, content: turn.q },
      { role: 'assistant' as const, content: turn.a },
    ])
    try {
      const result = await onAsk({
        id: requestId,
        rowId,
        question: text,
        history,
      })
      if (seqRef.current !== seq) return
      const answer = typeof result?.answer === 'string' ? result.answer.trim() : ''
      if (!answer) {
        setError(t('模型没有返回有效回答'))
        return
      }
      const citations = Array.isArray(result?.citations)
        ? result.citations.filter(isCitation)
        : []
      const next = [...turns, { q: text, a: answer, citations, ts: Date.now() }].slice(-MAX_TURNS)
      setTurns(next)
      writeThread(requestId, next)
      setQuestion('')
    } catch (err) {
      if (seqRef.current !== seq) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (seqRef.current === seq) setAsking(false)
    }
  }, [asking, onAsk, question, requestId, rowId, turns])

  const clear = React.useCallback(() => {
    seqRef.current += 1
    setAsking(false)
    setError('')
    setTurns([])
    writeThread(requestId, [])
  }, [requestId])

  return (
    <div
      ref={rootRef}
      className='sticky bottom-0 z-20 -mx-5 mt-3 border-t border-hairline bg-surface/95 px-5 py-2.5 backdrop-blur-md shadow-[0_-6px_20px_-12px_rgba(0,0,0,0.55)]'
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex min-w-0 flex-wrap items-center gap-2'>
          <span className='text-[11.5px] font-medium text-foreground'>{t('就这条对话继续问')}</span>
          <span className='text-[10.5px] text-muted-foreground'>{t('只读原文，不写请求日志')}</span>
        </div>
        {turns.length ? (
          <Button type='button' variant='ghost' size='xs' onClick={clear} disabled={asking}>
            {t('清空')}
          </Button>
        ) : null}
      </div>

      {turns.length ? (
        <div className='mt-2 flex max-h-56 flex-col gap-2.5 overflow-y-auto pr-1'>
          {turns.map((turn, index) => (
            <div key={`${turn.ts}:${index}`} className='flex min-w-0 flex-col gap-1.5'>
              <div className='text-[11.5px] leading-relaxed text-muted-foreground'>
                <span className='font-medium text-foreground'>{t('你')}：</span>
                <span className='whitespace-pre-wrap break-words'>{turn.q}</span>
              </div>
              <div className='rounded-md border border-hairline bg-surface px-2.5 py-2 text-xs leading-relaxed text-foreground/95 whitespace-pre-wrap break-words'>
                {turn.a}
              </div>
              {turn.citations.length ? (
                <div className='flex flex-wrap items-center gap-1'>
                  <span className='text-[10.5px] text-muted-foreground'>{t('参考')}</span>
                  {turn.citations.map((citation, citationIndex) => (
                    <span
                      key={`${citation.index}:${citationIndex}`}
                      title={citation.excerpt || ''}
                      className='max-w-full truncate rounded border border-border bg-surface px-1.5 py-0.5 text-[10.5px] text-muted-foreground'
                    >
                      {citation.label || t('第 {n} 条', { n: citation.index })}
                      {citation.tool ? ` · ${citation.tool}` : ''}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className='mt-2 flex items-end gap-2'>
        <Textarea
          rows={2}
          value={question}
          maxLength={MAX_QUESTION_CHARS}
          disabled={asking}
          placeholder={t('例如：第 3 步到底改了什么参数？')}
          aria-label={t('就这条对话继续问')}
          className='min-h-0 flex-1 resize-none text-[12px]'
          onChange={event => setQuestion(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void submit()
            }
          }}
        />
        <Button
          type='button'
          size='sm'
          disabled={!question.trim() || asking}
          onClick={() => { void submit() }}
        >
          {asking ? (
            <>
              <Spinner className='mr-1.5 size-3' />
              {t('回答中…')}
            </>
          ) : t('发送')}
        </Button>
      </div>

      {error ? <div className='mt-1.5 text-[11.5px] text-danger'>{error}</div> : null}
    </div>
  )
})
