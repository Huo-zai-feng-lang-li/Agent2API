import * as React from 'react'
import { createRoot } from 'react-dom/client'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  SegmentedControl,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ui'
import { mountOnPage } from '../island-lazy'
import { t } from '../i18n'

type IpGeoInfo = {
  country?: string | null
  region?: string | null
  city?: string | null
  isp?: string | null
  scene?: string | null
  riskScore?: string | null
  riskDetail?: string | null
}

type IpAccessLog = {
  id: number
  ip: string
  timestamp: number
  method: string
  path: string
  status: number
  durationMs: number
  userAgent?: string | null
  apiKeyMasked?: string | null
  apiKeyName?: string | null
  country?: string | null
  geo?: IpGeoInfo | null
  isBlocked: boolean
  blockReason?: string | null
}

type IpBlacklistEntry = {
  id: string
  ipPattern: string
  reason?: string | null
  addedBy?: string
  createdAt: number
  expiresAt?: number | null
  isActive: boolean
}

type IpWhitelistEntry = {
  id: string
  ipPattern: string
  description?: string | null
  createdAt: number
  isActive: boolean
}

type TopIpStat = {
  ip: string
  count: number
  blockedCount: number
  country?: string | null
  geo?: IpGeoInfo | null
}

type IpSecurityStats = {
  totalRequests: number
  blockedRequests: number
  uniqueIps: number
  blacklistCount: number
  whitelistCount: number
  topIps: TopIpStat[]
}

type SecurityConfig = {
  ipLoggingEnabled: boolean
  whitelistMode: boolean
  blockMessage: string
  trustProxyHeaders: boolean
  allowLoopback: boolean
  geoLookupEnabled: boolean
  retentionDays: number
}

type CfTunnelConfig = {
  autoStart: boolean
  mode: string
  tunnelToken: string
  customDomain: string
  localUrl: string
  binaryPath: string
  extraArgs: string
}

type CfTunnelStatus = {
  state: 'stopped' | 'starting' | 'running' | 'error' | string
  pid?: number | null
  publicUrl?: string | null
  binaryAvailable: boolean
  lastError?: string | null
  startedAt?: number | null
  logs: string[]
  config: CfTunnelConfig
}

type SecurityStatusResp = {
  config: SecurityConfig
  stats: IpSecurityStats
  tunnel: CfTunnelStatus
}

function formatLocationText(country?: string | null, geo?: IpGeoInfo | null): string {
  const parts: string[] = []
  for (const raw of [geo?.country, geo?.region, geo?.city]) {
    const val = raw?.trim()
    if (val && !parts.includes(val)) {
      parts.push(val)
    }
  }
  if (parts.length > 0) return parts.join(' · ')
  return country?.trim() || '—'
}

function getRiskBadgeStyle(score?: string | null): string {
  const s = score?.trim()
  if (s === '极高' || s === '高') {
    return 'border-[var(--danger-bd)] bg-[var(--danger-soft)] text-[var(--danger)]'
  }
  if (s === '中') {
    return 'border-[var(--warn-bd)] bg-[var(--warn-soft)] text-[var(--warn)]'
  }
  return 'border-[var(--ok-bd)] bg-[var(--ok-soft)] text-[var(--ok)]'
}

function renderGeoPortrait(country?: string | null, geo?: IpGeoInfo | null) {
  const location = formatLocationText(country, geo)
  const ispText = [geo?.isp?.trim(), geo?.scene?.trim() ? `(${geo.scene.trim()})` : '']
    .filter(Boolean)
    .join(' ')
  const riskScore = geo?.riskScore?.trim()
  const riskTags = geo?.riskDetail
    ? geo.riskDetail
        .split('、')
        .map(s => s.trim())
        .filter(Boolean)
    : []

  return (
    <div className='flex min-w-[168px] flex-col gap-1'>
      <div className='flex flex-wrap items-center gap-1.5'>
        <span className='text-[12px] font-medium text-[var(--text)]'>{location}</span>
        {riskScore && (
          <span
            className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] leading-4 font-medium ${getRiskBadgeStyle(riskScore)}`}
          >
            {riskScore === '低' || riskScore === '中' || riskScore === '高' || riskScore === '极高'
              ? t('{level}风险', { level: riskScore })
              : riskScore}
          </span>
        )}
      </div>
      {(ispText || riskTags.length > 0) && (
        <div className='flex flex-wrap items-center gap-1 text-[11px] text-[var(--text-3)]'>
          {ispText && (
            <span className='inline-flex items-center rounded bg-[var(--surface-inset)] px-1.5 py-0.5 text-[10px] leading-tight text-[var(--text-2)]'>
              {ispText}
            </span>
          )}
          {riskTags.slice(0, 2).map(tag => (
            <span
              key={tag}
              className='inline-flex items-center rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] leading-tight text-[var(--text-3)]'
            >
              {tag}
            </span>
          ))}
          {riskTags.length > 2 && (
            <span className='text-[10px] text-[var(--text-3)]'>+{riskTags.length - 2}</span>
          )}
        </div>
      )}
    </div>
  )
}

type PortraitDetailTarget = {
  ip: string
  country?: string | null
  geo?: IpGeoInfo | null
  count?: number
  blockedCount?: number
  log?: IpAccessLog | null
}

type HostWindow = {
  wbPortPanel?: { gatewayBase?: () => string }
  workbuddyDesktop?: { directCredentials?: (refresh?: boolean) => Promise<Record<string, string> | null | undefined> }
  wbApp?: { toast?: (msg: string, kind?: 'ok' | 'err' | 'warn') => void }
  wbSecurityPanel?: { load?: () => void }
}

function host(): HostWindow {
  return window as unknown as HostWindow
}

function showToast(msg: string, kind: 'ok' | 'err' | 'warn' = 'ok'): void {
  const fn = host().wbApp?.toast
  if (fn) fn(msg, kind)
}

async function securityFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isWeb = (host().workbuddyDesktop as { platform?: string } | undefined)?.platform === 'web'
  const base = isWeb ? '' : (host().wbPortPanel?.gatewayBase?.() || '').replace(/\/+$/, '')
  const creds = (await host().workbuddyDesktop?.directCredentials?.()) || {}
  const headers: Record<string, string> = {
    ...creds,
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string>) || {}),
  }
  const resp = await fetch(`${base}${path}`, {
    ...init,
    credentials: 'same-origin',
    headers,
  })
  const text = await resp.text()
  let parsed: unknown = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }
  if (!resp.ok) {
    const errObj = parsed as { error?: string | { message?: string } } | null
    const errMsg =
      (typeof errObj?.error === 'string' ? errObj.error : errObj?.error?.message) ||
      text ||
      `HTTP ${resp.status}`
    throw new Error(errMsg)
  }
  return parsed as T
}

function formatTs(ts?: number | null): string {
  if (!ts) return '—'
  const d = new Date(ts * 1000)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-CN', { hour12: false })
}

function SecurityApp() {
  const [tab, setTab] = React.useState<'logs' | 'lists' | 'tunnel'>('logs')
  const [loading, setLoading] = React.useState(false)
  const [status, setStatus] = React.useState<SecurityStatusResp | null>(null)
  const [logs, setLogs] = React.useState<IpAccessLog[]>([])
  const [logsTotal, setLogsTotal] = React.useState(0)
  const [searchIp, setSearchIp] = React.useState('')
  const [blockedOnly, setBlockedOnly] = React.useState(false)
  const [externalOnly, setExternalOnly] = React.useState(true)
  const [selectedPortrait, setSelectedPortrait] = React.useState<PortraitDetailTarget | null>(null)
  const [hoveredPortrait, setHoveredPortrait] = React.useState<{
    target: PortraitDetailTarget
    rect: { left: number; top: number; bottom: number }
  } | null>(null)

  const [blacklist, setBlacklist] = React.useState<IpBlacklistEntry[]>([])
  const [whitelist, setWhitelist] = React.useState<IpWhitelistEntry[]>([])
  const [newBlackIp, setNewBlackIp] = React.useState('')
  const [newBlackReason, setNewBlackReason] = React.useState('')
  const [newWhiteIp, setNewWhiteIp] = React.useState('')
  const [newWhiteDesc, setNewWhiteDesc] = React.useState('')

  const [cfg, setCfg] = React.useState<SecurityConfig>({
    ipLoggingEnabled: true,
    whitelistMode: false,
    blockMessage: 'Access denied by IP security policy',
    trustProxyHeaders: true,
    allowLoopback: true,
    geoLookupEnabled: true,
    retentionDays: 30,
  })

  const [tunnelCfg, setTunnelCfg] = React.useState<CfTunnelConfig>({
    autoStart: false,
    mode: 'token',
    tunnelToken: '',
    customDomain: 'agent2api.ai95.indevs.in',
    localUrl: '',
    binaryPath: 'cloudflared',
    extraArgs: '',
  })
  const [tunnelStatus, setTunnelStatus] = React.useState<CfTunnelStatus | null>(null)
  const [tunnelBusy, setTunnelBusy] = React.useState(false)

  const loadAll = React.useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ limit: '100', offset: '0' })
      if (searchIp.trim()) params.set('search', searchIp.trim())
      if (blockedOnly) params.set('blockedOnly', 'true')
      if (externalOnly) params.set('externalOnly', 'true')

      const [st, logRes, bl, wl] = await Promise.all([
        securityFetch<SecurityStatusResp>('/api/security/status'),
        securityFetch<{ logs: IpAccessLog[]; total: number }>(`/api/security/logs?${params}`),
        securityFetch<{ entries: IpBlacklistEntry[] }>('/api/security/blacklist'),
        securityFetch<{ entries: IpWhitelistEntry[] }>('/api/security/whitelist'),
      ])
      setStatus(st)
      setCfg(st.config)
      setTunnelStatus(st.tunnel)
      setTunnelCfg(st.tunnel.config)
      setLogs(logRes.logs || [])
      setLogsTotal(logRes.total || 0)
      setBlacklist(bl.entries || [])
      setWhitelist(wl.entries || [])
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    } finally {
      setLoading(false)
    }
  }, [searchIp, blockedOnly, externalOnly])

  React.useEffect(() => {
    void loadAll()
    host().wbSecurityPanel = { load: () => void loadAll() }
    return () => {
      if (host().wbSecurityPanel) delete host().wbSecurityPanel
    }
  }, [loadAll])

  const isTunnelActive = tunnelStatus?.state === 'running' || tunnelStatus?.state === 'starting'

  React.useEffect(() => {
    if (tab !== 'tunnel' || !isTunnelActive) return
    const timer = window.setInterval(() => {
      void securityFetch<CfTunnelStatus>('/api/security/tunnel')
        .then(next => setTunnelStatus(next))
        .catch(() => {})
    }, 3000)
    return () => window.clearInterval(timer)
  }, [tab, isTunnelActive])

  async function quickBan(ip: string) {
    try {
      await securityFetch('/api/security/blacklist', {
        method: 'POST',
        body: JSON.stringify({ ipPattern: ip, reason: t('安全监控日志一键封禁') }),
      })
      showToast(t('已加入黑名单：{ip}', { ip }), 'ok')
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function quickAllow(ip: string) {
    try {
      await securityFetch('/api/security/whitelist', {
        method: 'POST',
        body: JSON.stringify({ ipPattern: ip, description: t('安全监控一键加白') }),
      })
      showToast(t('已加入白名单：{ip}', { ip }), 'ok')
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function addBlacklist() {
    if (!newBlackIp.trim()) return
    try {
      await securityFetch('/api/security/blacklist', {
        method: 'POST',
        body: JSON.stringify({
          ipPattern: newBlackIp.trim(),
          reason: newBlackReason.trim() || undefined,
        }),
      })
      setNewBlackIp('')
      setNewBlackReason('')
      showToast(t('已添加黑名单规则'), 'ok')
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function removeBlacklist(id: string) {
    try {
      await securityFetch(`/api/security/blacklist/${encodeURIComponent(id)}`, { method: 'DELETE' })
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function addWhitelist() {
    if (!newWhiteIp.trim()) return
    try {
      await securityFetch('/api/security/whitelist', {
        method: 'POST',
        body: JSON.stringify({
          ipPattern: newWhiteIp.trim(),
          description: newWhiteDesc.trim() || undefined,
        }),
      })
      setNewWhiteIp('')
      setNewWhiteDesc('')
      showToast(t('已添加白名单规则'), 'ok')
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function removeWhitelist(id: string) {
    try {
      await securityFetch(`/api/security/whitelist/${encodeURIComponent(id)}`, { method: 'DELETE' })
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function clearLogs() {
    try {
      await securityFetch('/api/security/logs', { method: 'DELETE' })
      showToast(t('已清空访问日志'), 'ok')
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function saveSecurityConfig() {
    try {
      await securityFetch('/api/security/config', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      })
      showToast(t('安全策略已保存'), 'ok')
      await loadAll()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    }
  }

  async function saveTunnelConfig() {
    setTunnelBusy(true)
    try {
      const next = await securityFetch<CfTunnelStatus>('/api/security/tunnel', {
        method: 'PUT',
        body: JSON.stringify(tunnelCfg),
      })
      setTunnelStatus(next)
      setTunnelCfg(next.config)
      showToast(t('隧道配置已保存'), 'ok')
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    } finally {
      setTunnelBusy(false)
    }
  }

  async function startTunnel() {
    setTunnelBusy(true)
    try {
      await securityFetch('/api/security/tunnel', {
        method: 'PUT',
        body: JSON.stringify(tunnelCfg),
      })
      const next = await securityFetch<CfTunnelStatus>('/api/security/tunnel/start', {
        method: 'POST',
      })
      setTunnelStatus(next)
      showToast(t('Cloudflare 隧道已启动'), 'ok')
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    } finally {
      setTunnelBusy(false)
    }
  }

  async function stopTunnel() {
    setTunnelBusy(true)
    try {
      const next = await securityFetch<CfTunnelStatus>('/api/security/tunnel/stop', {
        method: 'POST',
      })
      setTunnelStatus(next)
      showToast(t('Cloudflare 隧道已停止'), 'ok')
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err')
    } finally {
      setTunnelBusy(false)
    }
  }

  const stats = status?.stats

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h2 className='text-[16px] font-semibold tracking-tight'>{t('安全监控与隧道')}</h2>
          <p className='text-[12px] text-[var(--text-3)]'>
            {t('IP 访问审计、GeoIP 归属地、黑白名单防护，以及 Cloudflare Tunnel (cloudflared) 托管')}
          </p>
        </div>
        <div className='flex items-center gap-2'>
          <SegmentedControl
            aria-label={t('安全监控分页')}
            value={tab}
            onValueChange={v => setTab(v as 'logs' | 'lists' | 'tunnel')}
            options={[
              { value: 'logs', label: t('访问日志') },
              { value: 'lists', label: t('黑白名单 & 策略') },
              { value: 'tunnel', label: t('CF 隧道') },
            ]}
          />
          <Button variant='outline' size='sm' onClick={() => void loadAll()} disabled={loading}>
            {loading ? t('刷新中…') : t('刷新')}
          </Button>
        </div>
      </div>

      {/* 顶部概览卡片 */}
      <div className='grid grid-cols-2 gap-3 md:grid-cols-4'>
        <Card className='p-3'>
          <div className='text-[11px] text-[var(--text-3)]'>{t('总请求数')}</div>
          <div className='mt-1 text-[20px] font-semibold tabular-nums'>{stats?.totalRequests ?? 0}</div>
        </Card>
        <Card className='p-3'>
          <div className='text-[11px] text-[var(--text-3)]'>{t('已拦截请求')}</div>
          <div className='mt-1 text-[20px] font-semibold tabular-nums text-[var(--danger)]'>{stats?.blockedRequests ?? 0}</div>
        </Card>
        <Card className='p-3'>
          <div className='text-[11px] text-[var(--text-3)]'>{t('独立 IP 数')}</div>
          <div className='mt-1 text-[20px] font-semibold tabular-nums'>{stats?.uniqueIps ?? 0}</div>
        </Card>
        <Card className='p-3'>
          <div className='text-[11px] text-[var(--text-3)]'>{t('Cloudflare 隧道')}</div>
          <div className='mt-1 flex items-center gap-2'>
            <Badge variant={tunnelStatus?.state === 'running' ? 'success' : tunnelStatus?.lastError || tunnelStatus?.state === 'error' ? 'destructive' : 'outline'}>
              {tunnelStatus?.state === 'running'
                ? t('运行中')
                : tunnelStatus?.state === 'starting'
                  ? t('启动中')
                  : tunnelStatus?.lastError || tunnelStatus?.state === 'error'
                    ? t('连接异常')
                    : t('未运行')}
            </Badge>
            {tunnelStatus?.publicUrl ? (
              <span className='truncate text-[11px] text-[var(--text-2)]' title={tunnelStatus.publicUrl}>
                {tunnelStatus.publicUrl}
              </span>
            ) : null}
          </div>
        </Card>
      </div>

      {tab === 'logs' && (
        <>
          {(logs.length > 0 || (stats?.topIps?.length ?? 0) > 0) && (() => {
            const dist = { high: 0, medium: 0, low: 0, unknown: 0 }
            const seenIps = new Map<string, IpGeoInfo | null | undefined>()
            for (const item of logs) {
              if (!seenIps.has(item.ip)) seenIps.set(item.ip, item.geo)
            }
            for (const item of stats?.topIps || []) {
              if (!seenIps.has(item.ip)) seenIps.set(item.ip, item.geo)
            }
            for (const g of seenIps.values()) {
              const s = g?.riskScore?.trim()
              if (s === '高' || s === '极高') dist.high++
              else if (s === '中') dist.medium++
              else if (s === '低' || (g && Boolean(g.isp?.trim() || g.scene?.trim() || g.country?.trim()))) dist.low++
              else dist.unknown++
            }
            const totalIps = Math.max(seenIps.size, 1)
            const topList = (stats?.topIps || []).slice(0, 5)
            return (
              <div className='flex flex-col gap-3'>
                <Card className='p-4'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='text-[13px] font-semibold'>{t('IP 风险画像分布')}</div>
                    <span className='text-[11px] text-[var(--text-3)]'>{t('覆盖 {n} 个活跃 IP', { n: seenIps.size })}</span>
                  </div>
                  <div className='mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-inset)]'>
                    {dist.high > 0 && (
                      <div
                        className='h-full bg-rose-500 transition-all'
                        style={{ width: `${(dist.high / totalIps) * 100}%` }}
                        title={`${t('高/极高风险')}: ${dist.high}`}
                      />
                    )}
                    {dist.medium > 0 && (
                      <div
                        className='h-full bg-amber-500 transition-all'
                        style={{ width: `${(dist.medium / totalIps) * 100}%` }}
                        title={`${t('中风险')}: ${dist.medium}`}
                      />
                    )}
                    {dist.low > 0 && (
                      <div
                        className='h-full bg-emerald-500 transition-all'
                        style={{ width: `${(dist.low / totalIps) * 100}%` }}
                        title={`${t('低风险')}: ${dist.low}`}
                      />
                    )}
                    {dist.unknown > 0 && (
                      <div
                        className='h-full bg-slate-400/50 transition-all'
                        style={{ width: `${(dist.unknown / totalIps) * 100}%` }}
                        title={`${t('未画像/内网')}: ${dist.unknown}`}
                      />
                    )}
                  </div>
                  <div className='mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4'>
                    <div className='flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-inset)] px-3 py-1.5'>
                      <div className='flex items-center gap-1.5 text-[11px] text-[var(--text-3)]'>
                        <span className='h-2 w-2 rounded-full bg-rose-500' />
                        <span>{t('高风险')}</span>
                      </div>
                      <span className='text-[14px] font-semibold tabular-nums text-rose-500'>{dist.high}</span>
                    </div>
                    <div className='flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-inset)] px-3 py-1.5'>
                      <div className='flex items-center gap-1.5 text-[11px] text-[var(--text-3)]'>
                        <span className='h-2 w-2 rounded-full bg-amber-500' />
                        <span>{t('中风险')}</span>
                      </div>
                      <span className='text-[14px] font-semibold tabular-nums text-amber-500'>{dist.medium}</span>
                    </div>
                    <div className='flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-inset)] px-3 py-1.5'>
                      <div className='flex items-center gap-1.5 text-[11px] text-[var(--text-3)]'>
                        <span className='h-2 w-2 rounded-full bg-emerald-500' />
                        <span>{t('低风险')}</span>
                      </div>
                      <span className='text-[14px] font-semibold tabular-nums text-emerald-500'>{dist.low}</span>
                    </div>
                    <div className='flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-inset)] px-3 py-1.5'>
                      <div className='flex items-center gap-1.5 text-[11px] text-[var(--text-3)]'>
                        <span className='h-2 w-2 rounded-full bg-slate-400/70' />
                        <span>{t('待画像')}</span>
                      </div>
                      <span className='text-[14px] font-semibold tabular-nums text-[var(--text-2)]'>{dist.unknown}</span>
                    </div>
                  </div>
                </Card>

                <Card className='p-4'>
                  <div className='flex items-center justify-between'>
                    <div className='text-[13px] font-semibold'>{t('TOP 5 活跃 IP 画像')}</div>
                    <span className='text-[11px] text-[var(--text-3)]'>{t('点击卡片查看完整安全画像')}</span>
                  </div>
                  {topList.length === 0 ? (
                    <div className='mt-3 text-[12px] text-[var(--text-3)]'>{t('暂无公网 IP 访问统计')}</div>
                  ) : (
                    <div className='mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5'>
                      {topList.map((item, idx) => {
                        const riskScore = item.geo?.riskScore?.trim()
                        return (
                          <button
                            key={item.ip}
                            type='button'
                            onClick={() => setSelectedPortrait({
                              ip: item.ip,
                              country: item.country,
                              geo: item.geo,
                              count: item.count,
                              blockedCount: item.blockedCount,
                              log: logs.find(l => l.ip === item.ip) || null,
                            })}
                            className='flex flex-col justify-between gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-inset)] px-3 py-2 text-left transition-colors hover:border-[var(--primary)] cursor-pointer'
                          >
                            <div className='flex items-center justify-between gap-1.5'>
                              <span className='text-[10px] font-semibold text-[var(--text-3)]'>#{idx + 1}</span>
                              {riskScore ? (
                                <span className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0 text-[10px] leading-4 font-medium ${getRiskBadgeStyle(riskScore)}`}>
                                  {riskScore}
                                </span>
                              ) : (
                                <span className='text-[10px] tabular-nums text-[var(--text-3)]'>
                                  {item.count} {t('次')}
                                </span>
                              )}
                            </div>
                            <div>
                              <div className='truncate font-mono text-[12px] font-medium text-[var(--text)]'>{item.ip}</div>
                              <div className='mt-0.5 truncate text-[11px] text-[var(--text-3)]'>
                                {formatLocationText(item.country, item.geo)}
                                {item.geo?.isp ? ` · ${item.geo.isp}` : ''}
                              </div>
                            </div>
                            <div className='flex items-center justify-between border-t border-[var(--border)]/60 pt-1 text-[10px]'>
                              <span className='tabular-nums text-[var(--text-2)]'>{t('请求 {n}', { n: item.count })}</span>
                              {item.blockedCount > 0 ? (
                                <span className='tabular-nums font-medium text-[var(--danger)]'>{t('拦截 {n}', { n: item.blockedCount })}</span>
                              ) : (
                                <span className='text-[var(--text-3)]'>{t('正常')}</span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </Card>
              </div>
            )
          })()}

          <Card className='p-4'>
          <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap items-center gap-2'>
              <input
                type='text'
                className='h-8 w-52 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 text-[12px]'
                placeholder={t('按 IP 搜索…')}
                value={searchIp}
                onChange={e => setSearchIp(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') void loadAll()
                }}
              />
              <label className='flex cursor-pointer items-center gap-1.5 text-[12px] text-[var(--text-2)]'>
                <Switch checked={blockedOnly} onCheckedChange={(v: boolean) => setBlockedOnly(Boolean(v))} />
                <span>{t('仅看拦截')}</span>
              </label>
              <label className='flex cursor-pointer items-center gap-1.5 text-[12px] text-[var(--text-2)]'>
                <Switch checked={externalOnly} onCheckedChange={(v: boolean) => setExternalOnly(Boolean(v))} />
                <span>{t('仅看外网 (隐藏 127 与内网)')}</span>
              </label>
              <Button size='sm' variant='secondary' onClick={() => void loadAll()}>
                {t('查询')}
              </Button>
            </div>
            <div className='flex items-center gap-2'>
              <span className='text-[11px] text-[var(--text-3)]'>{t('共 {n} 条', { n: logsTotal })}</span>
              <Button size='sm' variant='outline' onClick={() => void clearLogs()}>
                {t('清空日志')}
              </Button>
            </div>
          </div>

          {logs.length === 0 ? (
            <Empty className='py-8'>{t('暂无 IP 访问日志')}</Empty>
          ) : (
            <div className='overflow-x-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('时间')}</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead>{t('归属地 / 画像')}</TableHead>
                    <TableHead>{t('请求')}</TableHead>
                    <TableHead>{t('状态 / 耗时')}</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead className='text-right'>{t('操作')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map(row => (
                    <TableRow key={row.id}>
                      <TableCell className='whitespace-nowrap text-[11px] text-[var(--text-3)]'>
                        {formatTs(row.timestamp)}
                      </TableCell>
                      <TableCell className='font-mono text-[12px]'>
                        <div className='flex items-center gap-1.5'>
                          <span>{row.ip}</span>
                          {row.isBlocked && <Badge variant='destructive'>{t('已拦截')}</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <button
                          type='button'
                          onClick={() => {
                            setHoveredPortrait(null)
                            setSelectedPortrait({
                              ip: row.ip,
                              country: row.country,
                              geo: row.geo,
                              log: row,
                            })
                          }}
                          onMouseEnter={e => {
                            const rect = e.currentTarget.getBoundingClientRect()
                            setHoveredPortrait({
                              target: { ip: row.ip, country: row.country, geo: row.geo, log: row },
                              rect: { left: rect.left, top: rect.top, bottom: rect.bottom },
                            })
                          }}
                          onMouseLeave={() => setHoveredPortrait(prev => (prev?.target.ip === row.ip ? null : prev))}
                          className='w-full border-0 bg-transparent text-left rounded-md px-1.5 -mx-1.5 py-1 transition-colors hover:bg-[var(--surface-inset)] cursor-pointer'
                        >
                          {renderGeoPortrait(row.country, row.geo)}
                        </button>
                      </TableCell>
                      <TableCell className='max-w-[260px] truncate font-mono text-[11px]' title={`${row.method} ${row.path}`}>
                        <span className='font-semibold'>{row.method}</span> {row.path}
                      </TableCell>
                      <TableCell className='whitespace-nowrap text-[11px]'>
                        <Badge variant={row.status >= 400 ? 'destructive' : 'outline'}>{row.status}</Badge>
                        <span className='ml-1.5 text-[var(--text-3)]'>{row.durationMs}ms</span>
                      </TableCell>
                      <TableCell className='text-[11px]'>
                        {row.apiKeyName ? (
                          <Badge
                            variant='secondary'
                            className='font-medium'
                            title={row.apiKeyMasked || undefined}
                          >
                            {row.apiKeyName}
                          </Badge>
                        ) : (
                          <span className='font-mono text-[var(--text-3)]' title={row.apiKeyMasked || undefined}>
                            {row.apiKeyMasked ? t('未命名 Key') : '—'}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='text-right whitespace-nowrap'>
                        <div className='inline-flex gap-1'>
                          <Button
                            size='xs'
                            variant='ghost'
                            onClick={() => setSelectedPortrait({
                              ip: row.ip,
                              country: row.country,
                              geo: row.geo,
                              log: row,
                            })}
                          >
                            {t('画像')}
                          </Button>
                          <Button size='xs' variant='outline' onClick={() => void quickBan(row.ip)}>
                            {t('拉黑')}
                          </Button>
                          <Button size='xs' variant='ghost' onClick={() => void quickAllow(row.ip)}>
                            {t('加白')}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
        </>
      )}

      {tab === 'lists' && (
        <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
          <Card className='p-4'>
            <CardHeader className='mb-3 p-0'>
              <div className='flex items-center justify-between'>
                <span className='text-[14px] font-semibold'>{t('IP 黑名单')}</span>
                <Badge variant='outline'>{blacklist.length}</Badge>
              </div>
            </CardHeader>
            <div className='mb-3 flex gap-2'>
              <input
                type='text'
                className='h-8 flex-1 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 text-[12px]'
                placeholder={t('IP 或 CIDR，如 1.2.3.4/24')}
                value={newBlackIp}
                onChange={e => setNewBlackIp(e.target.value)}
              />
              <input
                type='text'
                className='h-8 w-36 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 text-[12px]'
                placeholder={t('原因（可选）')}
                value={newBlackReason}
                onChange={e => setNewBlackReason(e.target.value)}
              />
              <Button size='sm' onClick={() => void addBlacklist()}>{t('添加')}</Button>
            </div>
            {blacklist.length === 0 ? (
              <Empty className='py-6'>{t('黑名单为空')}</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IP / CIDR</TableHead>
                    <TableHead>{t('原因')}</TableHead>
                    <TableHead className='text-right'>{t('操作')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {blacklist.map(item => (
                    <TableRow key={item.id}>
                      <TableCell className='font-mono text-[12px]'>{item.ipPattern}</TableCell>
                      <TableCell className='text-[12px] text-[var(--text-2)]'>{item.reason || '—'}</TableCell>
                      <TableCell className='text-right'>
                        <Button size='xs' variant='outline' onClick={() => void removeBlacklist(item.id)}>
                          {t('移除')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <Card className='p-4'>
            <CardHeader className='mb-3 p-0'>
              <div className='flex items-center justify-between'>
                <span className='text-[14px] font-semibold'>{t('IP 白名单')}</span>
                <Badge variant='outline'>{whitelist.length}</Badge>
              </div>
            </CardHeader>
            <div className='mb-3 flex gap-2'>
              <input
                type='text'
                className='h-8 flex-1 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 text-[12px]'
                placeholder={t('IP 或 CIDR，如 10.0.0.0/8')}
                value={newWhiteIp}
                onChange={e => setNewWhiteIp(e.target.value)}
              />
              <input
                type='text'
                className='h-8 w-36 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 text-[12px]'
                placeholder={t('备注（可选）')}
                value={newWhiteDesc}
                onChange={e => setNewWhiteDesc(e.target.value)}
              />
              <Button size='sm' onClick={() => void addWhitelist()}>{t('添加')}</Button>
            </div>
            {whitelist.length === 0 ? (
              <Empty className='py-6'>{t('白名单为空')}</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IP / CIDR</TableHead>
                    <TableHead>{t('备注')}</TableHead>
                    <TableHead className='text-right'>{t('操作')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {whitelist.map(item => (
                    <TableRow key={item.id}>
                      <TableCell className='font-mono text-[12px]'>{item.ipPattern}</TableCell>
                      <TableCell className='text-[12px] text-[var(--text-2)]'>{item.description || '—'}</TableCell>
                      <TableCell className='text-right'>
                        <Button size='xs' variant='outline' onClick={() => void removeWhitelist(item.id)}>
                          {t('移除')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <Card className='p-4 lg:col-span-2'>
            <CardHeader className='mb-3 p-0'>
              <span className='text-[14px] font-semibold'>{t('防护策略设置')}</span>
            </CardHeader>
            <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
              <label className='flex items-center justify-between rounded-md border border-[var(--border)] p-2.5 text-[12px]'>
                <span>{t('记录 IP 访问日志')}</span>
                <Switch
                  checked={cfg.ipLoggingEnabled}
                  onCheckedChange={(v: boolean) => setCfg(prev => ({ ...prev, ipLoggingEnabled: Boolean(v) }))}
                />
              </label>
              <label className='flex items-center justify-between rounded-md border border-[var(--border)] p-2.5 text-[12px]'>
                <span>{t('仅允许白名单模式（Whitelist Mode）')}</span>
                <Switch
                  checked={cfg.whitelistMode}
                  onCheckedChange={(v: boolean) => setCfg(prev => ({ ...prev, whitelistMode: Boolean(v) }))}
                />
              </label>
              <label className='flex items-center justify-between rounded-md border border-[var(--border)] p-2.5 text-[12px]'>
                <span>{t('信任代理头（CF-Connecting-IP / X-Forwarded-For）')}</span>
                <Switch
                  checked={cfg.trustProxyHeaders}
                  onCheckedChange={(v: boolean) => setCfg(prev => ({ ...prev, trustProxyHeaders: Boolean(v) }))}
                />
              </label>
              <label className='flex items-center justify-between rounded-md border border-[var(--border)] p-2.5 text-[12px]'>
                <span>{t('GeoIP 归属地异步解析（百度 IP + 兜底）')}</span>
                <Switch
                  checked={cfg.geoLookupEnabled}
                  onCheckedChange={(v: boolean) => setCfg(prev => ({ ...prev, geoLookupEnabled: Boolean(v) }))}
                />
              </label>
              <label className='flex items-center justify-between rounded-md border border-[var(--border)] p-2.5 text-[12px]'>
                <span>{t('本地回环地址（127.0.0.1 / ::1）永久放行')}</span>
                <Switch
                  checked={cfg.allowLoopback}
                  onCheckedChange={(v: boolean) => setCfg(prev => ({ ...prev, allowLoopback: Boolean(v) }))}
                />
              </label>
              <div className='flex items-center gap-2 rounded-md border border-[var(--border)] p-2.5 text-[12px]'>
                <span className='whitespace-nowrap'>{t('日志保留天数')}</span>
                <input
                  type='number'
                  min={1}
                  max={365}
                  className='h-7 w-20 rounded border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2 text-[12px]'
                  value={cfg.retentionDays}
                  onChange={e => setCfg(prev => ({ ...prev, retentionDays: Number(e.target.value) || 30 }))}
                />
              </div>
            </div>
            <div className='mt-3 flex items-center gap-2'>
              <span className='text-[12px] whitespace-nowrap text-[var(--text-2)]'>{t('拦截提示语')}</span>
              <input
                type='text'
                className='h-8 flex-1 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 text-[12px]'
                value={cfg.blockMessage}
                onChange={e => setCfg(prev => ({ ...prev, blockMessage: e.target.value }))}
              />
              <Button size='sm' onClick={() => void saveSecurityConfig()}>{t('保存策略')}</Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'tunnel' && (
        <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
          <Card className='p-4'>
            <CardHeader className='mb-3 p-0'>
              <div className='flex items-center justify-between'>
                <span className='text-[14px] font-semibold'>{t('Cloudflare 隧道 (cloudflared)')}</span>
                <Badge variant={tunnelStatus?.lastError ? 'destructive' : isTunnelActive ? 'success' : 'outline'}>
                  {isTunnelActive
                    ? tunnelStatus?.lastError
                      ? t('连接异常 (PID {pid})', { pid: tunnelStatus?.pid ?? '?' })
                      : t('运行中 (PID {pid})', { pid: tunnelStatus?.pid ?? '?' })
                    : t('已停止')}
                </Badge>
              </div>
            </CardHeader>

            {tunnelStatus && !tunnelStatus.binaryAvailable && (
              <div className='mb-3 rounded-md border border-[var(--warn-bd)] bg-[var(--warn-soft)] p-2.5 text-[12px] text-[var(--text-2)]'>
                {t('未在默认 PATH 或指定路径检测到 cloudflared 可执行文件，请先安装 cloudflared 或填写完整路径。')}
              </div>
            )}

            {tunnelStatus?.lastError && (
              <div className='mb-3 rounded-md border border-[var(--danger-bd)] bg-[var(--danger-soft)] p-2.5 text-[12px] text-[var(--danger)]'>
                {tunnelStatus.lastError}
              </div>
            )}

            <div className='flex flex-col gap-3 text-[12px]'>
              <label className='flex items-center justify-between rounded-md border border-[var(--border)] p-2.5'>
                <span>{t('随网关自动启动，退出程序时自动关闭 cloudflared 进程')}</span>
                <Switch
                  checked={tunnelCfg.autoStart}
                  onCheckedChange={(v: boolean) => setTunnelCfg(prev => ({ ...prev, autoStart: Boolean(v) }))}
                />
              </label>

              <div className='flex items-center justify-between gap-2'>
                <span className='text-[var(--text-2)]'>{t('隧道模式')}</span>
                <SegmentedControl
                  aria-label={t('隧道模式')}
                  value={tunnelCfg.mode === 'quick' ? 'quick' : 'token'}
                  onValueChange={v => setTunnelCfg(prev => ({ ...prev, mode: v }))}
                  options={[
                    { value: 'token', label: t('Token 固定域名') },
                    { value: 'quick', label: t('Quick 临时域名') },
                  ]}
                />
              </div>

              {tunnelCfg.mode !== 'quick' && (
                <>
                  <div className='flex flex-col gap-1'>
                    <label className='text-[var(--text-2)]'>{t('自定义域名')}</label>
                    <input
                      type='text'
                      className='h-8 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 font-mono text-[12px]'
                      placeholder='agent2api.ai95.indevs.in'
                      value={tunnelCfg.customDomain}
                      onChange={e => setTunnelCfg(prev => ({ ...prev, customDomain: e.target.value }))}
                    />
                  </div>
                  <div className='flex flex-col gap-1'>
                    <label className='text-[var(--text-2)]'>{t('Cloudflare Tunnel Token')}</label>
                    <input
                      type='password'
                      className='h-8 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 font-mono text-[12px]'
                      placeholder='eyJhIjoi...'
                      value={tunnelCfg.tunnelToken}
                      onChange={e => setTunnelCfg(prev => ({ ...prev, tunnelToken: e.target.value }))}
                    />
                  </div>
                </>
              )}

              <div className='flex flex-col gap-1'>
                <label className='text-[var(--text-2)]'>{t('本地转发目标（留空默认本机网关地址）')}</label>
                <input
                  type='text'
                  className='h-8 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 font-mono text-[12px]'
                  placeholder='http://127.0.0.1:3065'
                  value={tunnelCfg.localUrl}
                  onChange={e => setTunnelCfg(prev => ({ ...prev, localUrl: e.target.value }))}
                />
              </div>

              <div className='grid grid-cols-2 gap-2'>
                <div className='flex flex-col gap-1'>
                  <label className='text-[var(--text-2)]'>{t('cloudflared 路径')}</label>
                  <input
                    type='text'
                    className='h-8 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 font-mono text-[12px]'
                    placeholder='cloudflared'
                    value={tunnelCfg.binaryPath}
                    onChange={e => setTunnelCfg(prev => ({ ...prev, binaryPath: e.target.value }))}
                  />
                </div>
                <div className='flex flex-col gap-1'>
                  <label className='text-[var(--text-2)]'>{t('附加参数')}</label>
                  <input
                    type='text'
                    className='h-8 rounded-md border border-[var(--control-border)] bg-[var(--surface-inset)] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--primary)] px-2.5 font-mono text-[12px]'
                    placeholder='--protocol http2'
                    value={tunnelCfg.extraArgs}
                    onChange={e => setTunnelCfg(prev => ({ ...prev, extraArgs: e.target.value }))}
                  />
                </div>
              </div>

              <div className='mt-2 flex flex-wrap gap-2'>
                <Button size='sm' onClick={() => void saveTunnelConfig()} disabled={tunnelBusy}>
                  {t('保存配置')}
                </Button>
                <Button
                  size='sm'
                  variant='secondary'
                  onClick={() => void startTunnel()}
                  disabled={tunnelBusy || isTunnelActive}
                >
                  {t('启动隧道')}
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => void stopTunnel()}
                  disabled={tunnelBusy || !isTunnelActive}
                >
                  {t('停止隧道')}
                </Button>
              </div>
            </div>
          </Card>

          <Card className='p-4'>
            <CardHeader className='mb-3 p-0'>
              <div className='flex items-center justify-between'>
                <span className='text-[14px] font-semibold'>{t('隧道运行日志')}</span>
                {tunnelStatus?.publicUrl && (
                  <code className='rounded bg-[var(--surface-2)] px-2 py-0.5 text-[11px]'>
                    {tunnelStatus.publicUrl}
                  </code>
                )}
              </div>
            </CardHeader>
            <div className='h-80 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface-inset)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-2)]'>
              {tunnelStatus?.logs?.length ? (
                tunnelStatus.logs.map((line, i) => <div key={i}>{line}</div>)
              ) : (
                <div className='text-[var(--text-3)]'>{t('暂无隧道输出日志')}</div>
              )}
            </div>
          </Card>
        </div>
      )}

      <Dialog open={Boolean(selectedPortrait)} onOpenChange={open => { if (!open) setSelectedPortrait(null) }}>
        <DialogContent className='max-w-lg'>
          {selectedPortrait && (() => {
            const g = selectedPortrait.geo
            const riskScore = g?.riskScore?.trim()
            const tags = (g?.riskDetail || '')
              .split(/[、,，]/)
              .map(s => s.trim())
              .filter(Boolean)
            const log = selectedPortrait.log
            return (
              <>
                <DialogHeader>
                  <DialogTitle className='flex items-center gap-2 font-mono text-[15px]'>
                    <span>{selectedPortrait.ip}</span>
                    {riskScore && (
                      <span className={`inline-flex items-center rounded border px-1.5 py-0 text-[11px] leading-5 font-medium ${getRiskBadgeStyle(riskScore)}`}>
                        {riskScore === '低' || riskScore === '中' || riskScore === '高' || riskScore === '极高'
                          ? t('{level}风险', { level: riskScore })
                          : riskScore}
                      </span>
                    )}
                  </DialogTitle>
                </DialogHeader>
                <DialogBody className='flex flex-col gap-3 text-[12px]'>
                  <div className='grid grid-cols-2 gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-inset)] p-3'>
                    <div>
                      <div className='text-[11px] text-[var(--text-3)]'>{t('归属地')}</div>
                      <div className='mt-0.5 font-medium text-[var(--text)]'>
                        {formatLocationText(selectedPortrait.country, g)}
                      </div>
                    </div>
                    <div>
                      <div className='text-[11px] text-[var(--text-3)]'>{t('运营商')}</div>
                      <div className='mt-0.5 font-medium text-[var(--text)]'>{g?.isp?.trim() || '—'}</div>
                    </div>
                    <div>
                      <div className='text-[11px] text-[var(--text-3)]'>{t('应用场景')}</div>
                      <div className='mt-0.5 font-medium text-[var(--text)]'>{g?.scene?.trim() || '—'}</div>
                    </div>
                    <div>
                      <div className='text-[11px] text-[var(--text-3)]'>{t('访问 / 拦截次数')}</div>
                      <div className='mt-0.5 font-medium tabular-nums text-[var(--text)]'>
                        {selectedPortrait.count !== undefined
                          ? `${selectedPortrait.count} / ${selectedPortrait.blockedCount ?? 0}`
                          : log
                            ? (log.isBlocked ? t('已拦截') : t('已放行'))
                            : '—'}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className='mb-1.5 text-[11px] text-[var(--text-3)]'>{t('安全风险标签')}</div>
                    {tags.length > 0 ? (
                      <div className='flex flex-wrap gap-1.5'>
                        {tags.map(tag => (
                          <span
                            key={tag}
                            className='inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface-inset)] px-2 py-0.5 text-[11px] text-[var(--text)]'
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className='text-[12px] text-[var(--text-3)]'>{t('暂无风险标签')}</div>
                    )}
                  </div>

                  {log && (
                    <div className='flex flex-col gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-inset)] p-3'>
                      <div className='text-[11px] font-medium text-[var(--text-2)]'>{t('最近请求详情')}</div>
                      <div className='grid grid-cols-2 gap-2 text-[11px]'>
                        <div>
                          <span className='text-[var(--text-3)]'>{t('时间')}: </span>
                          <span>{formatTs(log.timestamp)}</span>
                        </div>
                        <div>
                          <span className='text-[var(--text-3)]'>{t('状态 / 耗时')}: </span>
                          <span>{log.status} · {log.durationMs}ms</span>
                        </div>
                        <div className='col-span-2 truncate font-mono' title={`${log.method} ${log.path}`}>
                          <span className='font-sans text-[var(--text-3)]'>{t('路径')}: </span>
                          {log.method} {log.path}
                        </div>
                        <div className='col-span-2'>
                          <span className='text-[var(--text-3)]'>Key: </span>
                          <span>{log.apiKeyName || log.apiKeyMasked || '—'}</span>
                        </div>
                        {log.userAgent && (
                          <div className='col-span-2 break-all font-mono text-[10px] text-[var(--text-3)]'>
                            UA: {log.userAgent}
                          </div>
                        )}
                        {log.blockReason && (
                          <div className='col-span-2 text-[var(--danger)]'>
                            {t('拦截原因')}: {log.blockReason}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </DialogBody>
                <DialogFooter>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => {
                      const ip = selectedPortrait.ip
                      setSelectedPortrait(null)
                      void quickBan(ip)
                    }}
                  >
                    {t('加入黑名单')}
                  </Button>
                  <Button
                    size='sm'
                    variant='secondary'
                    onClick={() => {
                      const ip = selectedPortrait.ip
                      setSelectedPortrait(null)
                      void quickAllow(ip)
                    }}
                  >
                    {t('加入白名单')}
                  </Button>
                  <Button size='sm' onClick={() => setSelectedPortrait(null)}>
                    {t('关闭')}
                  </Button>
                </DialogFooter>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      {hoveredPortrait && !selectedPortrait && (() => {
        const { target, rect } = hoveredPortrait
        const g = target.geo
        const riskScore = g?.riskScore?.trim()
        const tags = (g?.riskDetail || '')
          .split(/[、,，]/)
          .map(s => s.trim())
          .filter(Boolean)
        const placeAbove = rect.bottom + 210 > window.innerHeight
        const top = placeAbove ? Math.max(12, rect.top - 8) : rect.bottom + 6
        const left = Math.min(Math.max(12, rect.left), window.innerWidth - 310)
        return (
          <div
            style={{
              position: 'fixed',
              left,
              top,
              transform: placeAbove ? 'translateY(-100%)' : undefined,
              zIndex: 60,
              pointerEvents: 'none',
            }}
            className='w-[296px] rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xl transition-all duration-150 ease-out animate-in fade-in-0 zoom-in-95'
          >
            <div className='flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2'>
              <span className='font-mono text-[12px] font-semibold text-[var(--text)]'>{target.ip}</span>
              {riskScore && (
                <span className={`inline-flex items-center rounded border px-1.5 py-0 text-[10px] leading-4 font-medium ${getRiskBadgeStyle(riskScore)}`}>
                  {riskScore === '低' || riskScore === '中' || riskScore === '高' || riskScore === '极高'
                    ? t('{level}风险', { level: riskScore })
                    : riskScore}
                </span>
              )}
            </div>
            <div className='mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]'>
              <div>
                <div className='text-[10px] text-[var(--text-3)]'>{t('归属地')}</div>
                <div className='truncate font-medium text-[var(--text)]'>{formatLocationText(target.country, g)}</div>
              </div>
              <div>
                <div className='text-[10px] text-[var(--text-3)]'>{t('运营商')}</div>
                <div className='truncate font-medium text-[var(--text)]'>{g?.isp?.trim() || '—'}</div>
              </div>
              <div className='col-span-2'>
                <div className='text-[10px] text-[var(--text-3)]'>{t('应用场景')}</div>
                <div className='truncate font-medium text-[var(--text)]'>{g?.scene?.trim() || '—'}</div>
              </div>
            </div>
            {tags.length > 0 && (
              <div className='mt-2 flex flex-wrap gap-1 border-t border-[var(--border)] pt-2'>
                {tags.map(tag => (
                  <span
                    key={tag}
                    className='inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface-inset)] px-1.5 py-0 text-[10px] leading-4 text-[var(--text-2)]'
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <div className='mt-2 text-[10px] text-[var(--text-3)]'>
              {t('点击单元格或「画像」按钮查看详情与拉黑/加白')}
            </div>
          </div>
        )
      })()}
    </div>
  )
}

mountOnPage('security', '.page[data-page="security"]', () => {
  const section = document.querySelector<HTMLElement>('.page[data-page="security"]')
  if (!section) return
  createRoot(section).render(<SecurityApp />)
})
