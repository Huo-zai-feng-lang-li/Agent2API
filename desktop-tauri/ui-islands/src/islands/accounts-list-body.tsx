import * as React from 'react'
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { TableBody, TableCell, TableRow } from '@ui'
import { providerOf, supportsCreditDetail, supportsUsage, type AccountGroup } from './accounts-domain'
import { GroupBandRow } from './accounts-panels'
import { shared, type AccountRecord } from './accounts-shared'
import { getStore, setVisibleUsageIds } from './accounts-store'
import { usageEntryOf } from './accounts-usage-cache'
import { groupWindows, usageWindows } from './accounts-usage-windows-data'
import { splitUsageRows } from './accounts-usage-folds-data'
import { syncBalancesSnapshot } from './accounts-usage'
import { AccountsLoadMoreSkeleton, type SkeletonColumn } from './accounts-loading-skeleton'

export type AccountsBodyProps = {
  groups: AccountGroup[]
  accounts: AccountRecord[]
  collapsed: ReadonlySet<string>
  columns: number
  columnDefs: readonly SkeletonColumn[]
  detailErrorIds?: ReadonlySet<string>
  continuous: boolean
  loading?: boolean
  total: number
  scrollRef: React.RefObject<HTMLDivElement | null>
  loadMore: () => Promise<void>
  renderRow: (account: AccountRecord, rank: number, index?: number, measure?: (element: HTMLTableRowElement | null) => void) => React.ReactNode
  groupLocked?: boolean
  groupLockTitle?: string
  showDailyBurn?: boolean
  onOpenGroupOrder?: (provider?: string) => void
}

type Item = { key: string; group: AccountGroup; account?: AccountRecord; rank?: number }
type VisibleItem = { key: string | number | bigint; index: number; start: number; end: number; size: number }

/**
 * 未测量行的估算高度。数值按当前表格样式实测（page-accounts-table.css /
 * accounts-usage-windows.css）：单行账号 52.078125px、分组条 33px。
 * 余额格按真实 CSS 盒模型拆开：固定外框 63.5px（td 内边距边框 15 + 顶部状态行
 * 15.5 + 间距 7 + 底部 4+22）；网格外边框 2px、每组上下内边距 14px、组名
 * 19.125px（13.125 行高 + 6 下间距）、窗口项 22.34375px、项间距 7px、
 * 溢出分组行顶部边框 1px；折叠行 24.171875px；“+N”胶囊 19px + 间距 7px；
 * 积分明细按钮 5+30px。旧公式漏算多分组行、积分明细、折叠行与“+N”，
 * 向上滚动挂载上方新行时估算差会直接变成可见跳动。
 */
const GROUP_BAND_HEIGHT = 33
const PLAIN_ROW_HEIGHT = 52.078125
const PLAIN_ACTIVE_ROW_HEIGHT = 70
const USAGE_FRAME_HEIGHT = 63.5
const USAGE_TOP_HEIGHT = 15.5
const USAGE_TOP_BADGE_HEIGHT = 19
const USAGE_TOP_RESET_HEIGHT = 19.5
const USAGE_GRID_BORDER_HEIGHT = 2
const USAGE_GROUP_PADDING_Y = 14
const USAGE_GROUP_NAME_HEIGHT = 19.125
const USAGE_WINDOW_HEIGHT = 22.34375
const USAGE_WINDOW_GAP = 7
const USAGE_OVERFLOW_BORDER_HEIGHT = 1
const USAGE_MORE_HEIGHT = 19
const USAGE_FOLD_HEIGHT = 24.171875
const USAGE_CREDIT_HEIGHT = 35
const USAGE_CHILD_LINE_HEIGHT = 20.15

function usageReadingOf(account: AccountRecord): Record<string, unknown> | null {
  const entry = usageEntryOf(account)
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
  const lastUsage = (entry as { lastUsage?: unknown }).lastUsage
  return lastUsage && typeof lastUsage === 'object' && !Array.isArray(lastUsage)
    ? lastUsage as Record<string, unknown>
    : entry as Record<string, unknown>
}

function hasObjectItem(value: unknown): boolean {
  return Array.isArray(value) && value.some(item => item && typeof item === 'object' && !Array.isArray(item))
}

function hasCreditDetail(account: AccountRecord, reading: Record<string, unknown>): boolean {
  if (!supportsCreditDetail(account)) return false
  return hasObjectItem(reading.credits) || hasObjectItem(reading.packages)
}

function hasPendingPlan(reading: Record<string, unknown>): boolean {
  if (!Array.isArray(reading.plans)) return false
  return reading.plans.some(item => item && typeof item === 'object'
    && String((item as Record<string, unknown>).state || '') === 'pending')
}

function hasLocalActiveClients(account: AccountRecord): boolean {
  return Array.isArray(account.localActiveClients)
    && account.localActiveClients.some(item => Boolean(String(item || '').trim()))
}

function usageTopHeight(account: AccountRecord, reading: Record<string, unknown>, rows: ReturnType<typeof usageWindows>, now: number): number {
  const lowWithReset = rows.some(row => {
    if (row.aside || row.unlimited) return false
    const low = row.percent !== null ? row.percent < 20 : row.remaining !== null && row.remaining <= 0
    if (!low) return false
    return (row.resetsAt !== null && row.resetsAt > now)
      || (row.constrainedByModel && row.modelResetsAt !== null && row.modelResetsAt > now)
  })
  if (lowWithReset) return USAGE_TOP_RESET_HEIGHT
  const subscription = reading.subscription && typeof reading.subscription === 'object' && !Array.isArray(reading.subscription)
    ? reading.subscription as Record<string, unknown>
    : null
  const planName = typeof subscription?.planName === 'string' ? subscription.planName.trim() : ''
  return planName || hasLocalActiveClients(account) ? USAGE_TOP_BADGE_HEIGHT : USAGE_TOP_HEIGHT
}

function usageGroupCellHeight(rows: number, hasName: boolean): number {
  return USAGE_GROUP_PADDING_Y
    + (hasName ? USAGE_GROUP_NAME_HEIGHT : 0)
    + rows * USAGE_WINDOW_HEIGHT
    + Math.max(0, rows - 1) * USAGE_WINDOW_GAP
}

function usageGridHeight(visible: ReturnType<typeof usageWindows>, groups: ReturnType<typeof groupWindows>, grouped: boolean, hasMore: boolean): number {
  if (!grouped) {
    const rowCount = visible.length
    const rowsHeight = rowCount * USAGE_WINDOW_HEIGHT + Math.max(0, rowCount - 1) * USAGE_WINDOW_GAP
    const moreHeight = hasMore ? USAGE_WINDOW_GAP + USAGE_MORE_HEIGHT : 0
    return USAGE_GRID_BORDER_HEIGHT + USAGE_GROUP_PADDING_Y + rowsHeight + moreHeight
  }
  const columns = Math.min(2, groups.length)
  let height = USAGE_GRID_BORDER_HEIGHT
  for (let start = 0; start < groups.length; start += columns) {
    if (start > 0) height += USAGE_OVERFLOW_BORDER_HEIGHT
    let rowHeight = 0
    for (const group of groups.slice(start, start + columns)) {
      rowHeight = Math.max(rowHeight, usageGroupCellHeight(group.rows.length, Boolean(group.name)))
    }
    height += rowHeight
  }
  return height
}

/** 只用于未挂载行的起算位置；真实高度由 ResizeObserver 量回。 */
function estimateAccountRowHeight(account: AccountRecord): number {
  if (!supportsUsage(account)) return PLAIN_ROW_HEIGHT
  const plainHeight = hasLocalActiveClients(account) ? PLAIN_ACTIVE_ROW_HEIGHT : PLAIN_ROW_HEIGHT
  const reading = usageReadingOf(account)
  if (!reading) return plainHeight
  const now = Date.now()
  const rows = usageWindows(reading, now)
  if (!rows.length) return plainHeight
  const split = splitUsageRows(rows)
  const visible = rows.filter(row => !split.hiddenIds.has(row.id))
  if (!visible.length) return plainHeight
  const groups = groupWindows(visible)
  const grouped = visible.some(row => row.group)
  const grid = usageGridHeight(visible, groups, grouped, !grouped && split.hiddenPrimary.length > 0)
  let height = USAGE_FRAME_HEIGHT
    + (usageTopHeight(account, reading, rows, now) - USAGE_TOP_HEIGHT)
    + grid
    + split.folds.length * USAGE_FOLD_HEIGHT
  if (hasCreditDetail(account, reading)) height += USAGE_CREDIT_HEIGHT
  if (hasPendingPlan(reading)) height += USAGE_CHILD_LINE_HEIGHT
  return Math.max(PLAIN_ROW_HEIGHT, height)
}

function useNarrowViewport(): boolean {
  const query = '(max-width: 767px)'
  const [narrow, setNarrow] = React.useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  React.useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setNarrow(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return narrow
}

export function AccountsListBody(props: AccountsBodyProps) {
  const { groups, accounts, collapsed, columns, columnDefs, detailErrorIds, continuous, loading = false, total, scrollRef, loadMore, renderRow, groupLocked, groupLockTitle, showDailyBurn, onOpenGroupOrder } = props
  const narrowViewport = useNarrowViewport()
  const { byProvider, loadingByProvider } = React.useMemo(() => {
    const map = new Map<string, AccountRecord[]>()
    const pending = new Map<string, number>()
    for (const account of accounts) {
      const provider = providerOf(account)
      const members = map.get(provider) || []
      members.push(account)
      map.set(provider, members)
      if (account.detailsLoaded === false && !detailErrorIds?.has(account.id)) {
        pending.set(provider, (pending.get(provider) || 0) + 1)
      }
    }
    return { byProvider: map, loadingByProvider: pending }
  }, [accounts, detailErrorIds])
  const ranks = React.useMemo(() => new Map(groups.flatMap(group => group.members.map((account, index) => [account.id, index + 1] as const))), [groups])
  const items = React.useMemo(() => groups.flatMap(group => {
    const rows = byProvider.get(group.provider) || []
    if (!rows.length && !collapsed.has(group.provider)) return []
    const heading: Item = { key: `group:${group.provider}`, group }
    return [heading, ...(collapsed.has(group.provider) ? [] : rows.map(account => ({
      key: account.id, group, account, rank: ranks.get(account.id) || 1,
    })))]
  }), [groups, byProvider, collapsed, ranks])
  // 常规 50 条分页直接原生渲染（避免合并边框表格在虚拟滚动下出现高度漂移与空白）；
  // 连续滚动模式或超大分页（>80 项）再启用虚拟滚动。窄屏表格会切成卡片布局，行高由
  // 列项换行决定且带 margin，无法用桌面公式估算；虚拟化在卡片布局下会让占位高度和
  // 真实行高脱节，直接整表渲染交给浏览器滚动。
  const virtual = (continuous ? items.length > 50 : items.length > 80) && !narrowViewport
  const estimates = React.useMemo(
    () => items.map(item => item.account ? estimateAccountRowHeight(item.account) : GROUP_BAND_HEIGHT),
    [items],
  )
  const getItemKey = React.useCallback((index: number) => items[index]?.key ?? index, [items])
  const estimateSize = React.useCallback((index: number) => estimates[index] ?? GROUP_BAND_HEIGHT, [estimates])
  const measureRow = React.useCallback((element: Element) => {
    const height = element.getBoundingClientRect().height
    if (height > 0) return height
    const raw = element.getAttribute('data-index')
    const index = raw !== null ? Number(raw) : -1
    return estimates[index] ?? GROUP_BAND_HEIGHT
  }, [estimates])
  const [headerHeight, setHeaderHeight] = React.useState(32)
  // 吸顶表头会盖住滚动视口顶部 headerHeight 的区域；落在表头后方的整行仍然
  // 算“视口上方”，高度变化时补偿 scrollTop，避免它把下方可见内容整体推走。
  const shouldAdjustRowResize = React.useCallback((item: { start: number; size: number }, _delta: number, instance: { scrollOffset: number | null }) => {
    const offset = instance.scrollOffset ?? 0
    return item.start + item.size <= offset + headerHeight + 0.01
  }, [headerHeight])
  // 滚动容器在父组件（accounts-page）里，首次 layout effect 时它的 ref 还没挂上：
  // 只靠 useVirtualizer 挂载那次 _willUpdate 会拿到 null、一直不绑定滚动元素，
  // 列表渲染成全高占位且不响应滚动。等 ref 挂好后补一次渲染（值相同则自动跳过）。
  const [scrollHost, setScrollHost] = React.useState<HTMLDivElement | null>(null)
  React.useEffect(() => {
    if (scrollHost !== scrollRef.current) setScrollHost(scrollRef.current)
  })
  React.useLayoutEffect(() => {
    const header = scrollHost?.querySelector('thead')
    if (!header) return
    const resize = () => {
      const next = header.getBoundingClientRect().height
      if (next > 0) setHeaderHeight(next)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(header)
    return () => observer.disconnect()
  }, [virtual, scrollHost])
  const [focusedKey, setFocusedKey] = React.useState<string | null>(null)
  React.useEffect(() => {
    const host = scrollRef.current
    if (!host) return
    const update = (event: FocusEvent) => {
      const row = (event.target as Element | null)?.closest?.<HTMLElement>('tr[data-id], tr.grp-band')
      setFocusedKey(row?.dataset.id || (row?.dataset.provider ? `group:${row.dataset.provider}` : null))
    }
    const clear = (event: FocusEvent) => {
      if (!host.contains(event.relatedTarget as Node | null)) setFocusedKey(null)
    }
    host.addEventListener('focusin', update)
    host.addEventListener('focusout', clear)
    return () => { host.removeEventListener('focusin', update); host.removeEventListener('focusout', clear) }
  }, [scrollRef])
  const [draggedKey, setDraggedKey] = React.useState<string | null>(null)
  React.useEffect(() => {
    const host = scrollRef.current
    if (!host) return
    const start = (event: PointerEvent) => {
      if (event.button !== 0) return
      const target = event.target as Element | null
      if (target?.closest('.order-grip')) {
        setDraggedKey(target.closest<HTMLElement>('tr[data-id]')?.dataset.id || null)
      } else if (target?.closest('.queue-grip')) {
        const provider = target.closest<HTMLElement>('.acct-group, tr[data-provider]')?.dataset.provider
        setDraggedKey(provider ? `group:${provider}` : null)
      }
    }
    const finish = () => setDraggedKey(null)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDraggedKey(null)
    }
    host.addEventListener('pointerdown', start)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('blur', finish)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      host.removeEventListener('pointerdown', start)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('blur', finish)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [scrollRef])
  const rangeExtractor = React.useCallback((range: Range) => {
    const focused = focusedKey ? items.findIndex(item => item.key === focusedKey) : -1
    let heading = range.startIndex
    while (heading > 0 && items[heading]?.account) heading--
    const indexes = defaultRangeExtractor(range)
    const dragged = draggedKey ? items.findIndex(item => item.key === draggedKey) : -1
    return [...new Set([...indexes, heading, ...(focused < 0 ? [] : [focused]), ...(dragged < 0 ? [] : [dragged])])].sort((left, right) => left - right)
  }, [items, focusedKey, draggedKey])
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize,
    getItemKey,
    rangeExtractor,
    measureElement: measureRow,
    overscan: 12,
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
    enabled: virtual,
  })
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = shouldAdjustRowResize
  const previousLayoutRef = React.useRef<{ order: string[]; estimates: Map<string, number> }>({ order: [], estimates: new Map() })
  React.useLayoutEffect(() => {
    const previousLayout = previousLayoutRef.current
    const currentKeys = items.map(item => String(item.key))
    const nextEstimates = new Map<string, number>()
    const staleKeys: string[] = []
    const offset = scrollRef.current?.scrollTop ?? 0
    let oldStart = headerHeight
    const oldStarts = new Map<string, number>()
    for (const key of previousLayout.order) {
      oldStarts.set(key, oldStart)
      const oldEstimate = previousLayout.estimates.get(key)
      const oldSize = virtualizer.itemSizeCache.get(key) ?? oldEstimate
      if (oldSize !== undefined) oldStart += oldSize
    }
    const sameOrder = previousLayout.order.length === currentKeys.length
      && previousLayout.order.every((key, index) => key === currentKeys[index])
    let scrollDelta = 0
    for (let index = 0; index < items.length; index++) {
      const key = currentKeys[index]
      const estimate = estimates[index] ?? GROUP_BAND_HEIGHT
      nextEstimates.set(key, estimate)
      const previousEstimate = previousLayout.estimates.get(key)
      if (previousEstimate === undefined || Math.abs(previousEstimate - estimate) <= 0.01) continue
      const oldSize = virtualizer.itemSizeCache.get(key) ?? previousEstimate
      if (Math.abs(oldSize - estimate) <= 0.01) continue
      staleKeys.push(key)
      const oldItemStart = oldStarts.get(key)
      if (virtual && sameOrder && oldItemStart !== undefined && oldItemStart + oldSize <= offset + headerHeight + 0.01) {
        scrollDelta += estimate - oldSize
      }
    }
    previousLayoutRef.current = { order: currentKeys, estimates: nextEstimates }
    if (!virtual || !staleKeys.length) return
    const kept = new Map(virtualizer.itemSizeCache)
    for (const key of staleKeys) kept.delete(key)
    // itemSizeCache 不会随 estimateSize 变化失效：行在用量到达前被量成占位高度、
    // 随后卸载，就会一直保留旧高度；换到估算已变的行前先清掉这些缓存。
    virtualizer.measure()
    for (const [key, size] of kept) virtualizer.itemSizeCache.set(key, size)
    if (scrollDelta && scrollRef.current) {
      scrollRef.current.scrollTop = Math.max(0, scrollRef.current.scrollTop + scrollDelta)
    }
  }, [items, estimates, virtual, virtualizer, scrollRef, headerHeight])
  const visible: VisibleItem[] = virtual ? virtualizer.getVirtualItems() : items.map((item, index) => ({ key: item.key, index, start: 0, end: 0, size: 0 }))
  const visibleKey = visible.map(item => item.key).join('|')
  const headings = React.useMemo(() => new Map(items.flatMap((item, index) => !item.account ? [[item.group.provider, index] as const] : [])), [items])
  const last = visible.at(-1)
  React.useLayoutEffect(() => {
    // @tanstack/virtual-core 在滚动中会跳过 measureElement，且 Chromium 对 border-collapse
    // 表格的 <tr> ResizeObserver 不可靠；这里在可视项变化及滚动停止时主动同步实测行高。
    if (!virtual) return
    const host = scrollRef.current
    if (!host) return
    const rows = host.querySelectorAll<HTMLTableRowElement>('tr[data-index]')
    for (const row of rows) {
      const raw = row.getAttribute('data-index')
      if (raw === null) continue
      const index = Number(raw)
      if (!Number.isInteger(index) || index < 0 || index >= items.length) continue
      const height = row.getBoundingClientRect().height
      if (height <= 0) continue
      const cached = virtualizer.measurementsCache[index]?.size
      if (cached === undefined || Math.abs(cached - height) > 0.5) {
        virtualizer.resizeItem(index, height)
      }
    }
  }, [virtual, visibleKey, virtualizer.isScrolling, items.length, scrollRef, virtualizer])
  React.useEffect(() => {
    if (loading || !continuous || accounts.length >= total) return
    if (virtual) {
      if (!last || last.index >= items.length - 12) void loadMore()
      return
    }
    const host = scrollRef.current
    if (!host) return
    const check = () => {
      if (host.scrollHeight - host.scrollTop - host.clientHeight <= 240) void loadMore()
    }
    check()
    host.addEventListener('scroll', check, { passive: true })
    return () => host.removeEventListener('scroll', check)
  }, [loading, continuous, accounts.length, total, virtual, last?.index, items.length, loadMore, scrollRef])
  React.useLayoutEffect(() => {
    const page = shared().wbApp?.currentPage
    if (document.hidden || (page && page !== 'accounts')) return
    const ids: string[] = []
    for (const item of visible) {
      const row = items[item.index]
      if (row?.account) ids.push(row.account.id)
    }
    const previous = getStore().visibleUsageIds
    const sameIds = previous.length === ids.length && previous.every((id, idx) => id === ids[idx])
    if (!sameIds) {
      setVisibleUsageIds(ids)
      const timer = window.setTimeout(() => {
        const activePage = shared().wbApp?.currentPage
        if (document.hidden || (activePage && activePage !== 'accounts')) return
        void syncBalancesSnapshot()
      }, 250)
      return () => window.clearTimeout(timer)
    }
  }, [visibleKey])
  const top = virtual ? Math.max(0, (visible[0]?.start || headerHeight) - headerHeight) : 0
  const bottom = virtual ? Math.max(0, virtualizer.getTotalSize() + headerHeight - (last?.end || headerHeight)) : 0
  const sections: Array<{ group: AccountGroup; rows: typeof visible; gap: number }> = []
  for (const row of visible) {
    const group = items[row.index]?.group
    if (!group) continue
    const previous = sections.at(-1)
    const previousRow = previous?.rows.at(-1)
    if (previous?.group.provider === group.provider) previous.rows.push(row)
    else sections.push({ group, rows: [row], gap: virtual && previousRow ? Math.max(0, row.start - previousRow.end) : 0 })
  }
  return <>
    {top > 0 ? <Spacer height={top} columns={columns} /> : null}
    {sections.map(({ group, rows, gap }) => <React.Fragment key={group.provider}>
      {gap > 0 ? <Spacer height={gap} columns={columns} /> : null}
      <TableBody className='acct-group' data-provider={group.provider}>
      {!items[rows[0].index]?.account ? null : <GroupBandRow group={group} collapsed={false} colSpan={columns} loadingCount={loadingByProvider.get(group.provider) || 0} stickyTop={headerHeight} groupLocked={groupLocked} groupLockTitle={groupLockTitle} showDailyBurn={showDailyBurn} onOpenGroupOrder={onOpenGroupOrder} />}
      {rows.map((row, index) => {
        const item = items[row.index]
        const gap = virtual && index > 0 ? Math.max(0, row.start - rows[index - 1].end) : 0
        return <React.Fragment key={row.key}>
          {gap > 0 ? <TableRow aria-hidden='true' className='acct-virtual-spacer'><TableCell colSpan={columns} style={{ height: gap, padding: 0, border: 0 }} /></TableRow> : null}
          {item.account
            ? renderRow(item.account, item.rank || 1, virtual ? row.index : undefined, virtual ? virtualizer.measureElement : undefined)
            : <GroupBandRow group={group} collapsed={collapsed.has(group.provider)} colSpan={columns}
              pageCount={continuous ? undefined : byProvider.get(group.provider)?.length || 0}
              loadingCount={collapsed.has(group.provider) ? 0 : (loadingByProvider.get(group.provider) || 0)}
              stickyTop={virtual && headings.get(group.provider) === row.index ? headerHeight : undefined}
              virtualIndex={virtual ? row.index : undefined} measure={virtual ? virtualizer.measureElement : undefined}
              groupLocked={groupLocked} groupLockTitle={groupLockTitle} showDailyBurn={showDailyBurn} onOpenGroupOrder={onOpenGroupOrder} />}
        </React.Fragment>
      })}
    </TableBody></React.Fragment>)}
    {bottom > 0 ? <Spacer height={bottom} columns={columns} /> : null}
    {continuous && accounts.length < total ? <AccountsLoadMoreSkeleton columns={columnDefs} /> : null}
  </>
}

function Spacer({ height, columns }: { height: number; columns: number }) {
  return <TableBody aria-hidden='true'><TableRow className='acct-virtual-spacer'>
    <TableCell colSpan={columns} style={{ height, padding: 0, border: 0 }} />
  </TableRow></TableBody>
}



