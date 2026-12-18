import * as React from 'react'
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { TableBody, TableCell, TableRow } from '@ui'
import { providerOf, supportsUsage, type AccountGroup } from './accounts-domain'
import { GroupBandRow } from './accounts-panels'
import type { AccountRecord } from './accounts-shared'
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
 * accounts-usage-windows.css）：单行账号 52px、分组条 33px；带窗口读数的余额格
 * 外层固定 72.5px，每行窗口 +29.34px，分组名 +19.12px。
 * 旧值 96/52 是卡片行时代的，与表格行最多差 70px；虚拟列表会在滚动中把估计值
 * 逐行修回真实高度（并补偿 scrollTop），这就是滚动/展开时抖动的来源。
 */
const GROUP_BAND_HEIGHT = 33
const PLAIN_ROW_HEIGHT = 52
const USAGE_CHROME_HEIGHT = 72.5
const USAGE_WINDOW_LINE_HEIGHT = 29.34
const USAGE_GROUP_NAME_HEIGHT = 19.12

function usageReadingOf(account: AccountRecord): Record<string, unknown> | null {
  const entry = usageEntryOf(account)
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
  const lastUsage = (entry as { lastUsage?: unknown }).lastUsage
  return lastUsage && typeof lastUsage === 'object' && !Array.isArray(lastUsage)
    ? lastUsage as Record<string, unknown>
    : entry as Record<string, unknown>
}

/** 只用于未挂载行的起算位置；真实高度由 ResizeObserver 量回。 */
function estimateAccountRowHeight(account: AccountRecord): number {
  if (!supportsUsage(account)) return PLAIN_ROW_HEIGHT
  const reading = usageReadingOf(account)
  if (!reading) return PLAIN_ROW_HEIGHT
  const rows = usageWindows(reading)
  if (!rows.length) return PLAIN_ROW_HEIGHT
  const split = splitUsageRows(rows)
  const visible = rows.filter(row => !split.hiddenIds.has(row.id))
  if (!visible.length) return PLAIN_ROW_HEIGHT
  const groups = groupWindows(visible)
  const grouped = visible.some(row => row.group)
  let lines = visible.length
  let extra = split.folds.length * USAGE_WINDOW_LINE_HEIGHT
  if (grouped) {
    const columns = Math.min(2, groups.length)
    lines = 0
    for (let start = 0; start < groups.length; start += columns) {
      lines += Math.max(...groups.slice(start, start + columns).map(group => group.rows.length))
    }
    if (groups.some(group => group.name)) extra += USAGE_GROUP_NAME_HEIGHT
  }
  return USAGE_CHROME_HEIGHT + lines * USAGE_WINDOW_LINE_HEIGHT + extra
}

export function AccountsListBody(props: AccountsBodyProps) {
  const { groups, accounts, collapsed, columns, columnDefs, detailErrorIds, continuous, loading = false, total, scrollRef, loadMore, renderRow, groupLocked, groupLockTitle, showDailyBurn, onOpenGroupOrder } = props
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
  const virtual = continuous && total > 50
  const estimates = React.useMemo(
    () => items.map(item => item.account ? estimateAccountRowHeight(item.account) : GROUP_BAND_HEIGHT),
    [items],
  )
  const getItemKey = React.useCallback((index: number) => items[index]?.key ?? index, [items])
  const estimateSize = React.useCallback((index: number) => estimates[index] ?? GROUP_BAND_HEIGHT, [estimates])
  const measureRow = React.useCallback((element: Element) => element.getBoundingClientRect().height, [])
  // 滚动容器在父组件（accounts-page）里，首次 layout effect 时它的 ref 还没挂上：
  // 只靠 useVirtualizer 挂载那次 _willUpdate 会拿到 null、一直不绑定滚动元素，
  // 列表渲染成全高占位且不响应滚动。等 ref 挂好后补一次渲染（值相同则自动跳过）。
  const [scrollHost, setScrollHost] = React.useState<HTMLDivElement | null>(null)
  React.useEffect(() => {
    if (scrollHost !== scrollRef.current) setScrollHost(scrollRef.current)
  })
  const [headerHeight, setHeaderHeight] = React.useState(32)
  React.useLayoutEffect(() => {
    const header = scrollHost?.querySelector('thead')
    if (!header) return
    const resize = () => setHeaderHeight(header.getBoundingClientRect().height)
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
    overscan: 6,
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
    enabled: virtual,
  })
  const visible: VisibleItem[] = virtual ? virtualizer.getVirtualItems() : items.map((item, index) => ({ key: item.key, index, start: 0, end: 0, size: 0 }))
  const headings = React.useMemo(() => new Map(items.flatMap((item, index) => !item.account ? [[item.group.provider, index] as const] : [])), [items])
  const last = visible.at(-1)
  React.useEffect(() => {
    if (!loading && continuous && accounts.length < total && (!virtual || !last || last.index >= items.length - 12)) void loadMore()
  }, [loading, continuous, accounts.length, total, virtual, last?.index, items.length, loadMore])
  React.useLayoutEffect(() => {
    const ids: string[] = []
    for (const item of visible) {
      const row = items[item.index]
      if (row?.account) ids.push(row.account.id)
    }
    if (JSON.stringify(ids) !== JSON.stringify(getStore().visibleUsageIds)) {
      setVisibleUsageIds(ids)
      const timer = window.setTimeout(() => { void syncBalancesSnapshot() }, 150)
      return () => window.clearTimeout(timer)
    }
  }, [visible.map(item => item.key).join('|')])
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
