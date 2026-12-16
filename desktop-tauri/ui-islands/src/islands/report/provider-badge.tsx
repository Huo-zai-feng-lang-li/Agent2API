import * as React from 'react'
import { Badge } from '@ui'
import { t } from '../../i18n'

/** 账号行徽章要读的那点账号信息（wbApp 状态里的一条） */
export type AccountLike = { id?: string; provider?: string; edition?: string; editionLabel?: string }

/** 本组件用到的壳侧接口（wbApp 账号表 / 提供商目录 / 账号展示模型） */
type ProviderBadgeWindow = {
  wbApp?: {
    /** 主状态（账号表）：徽章按账号 id 现查归属 */
    getState?: () => { accounts?: { accounts?: AccountLike[] } } | null
  }
  /** 提供商展示名目录（labelOf：后端 label → 目录 → 原样回显 id） */
  wbProviders?: { labelOf?: (provider: string) => string }
  /** 账号展示模型（editionSuffix：国际版 / 国内版的判定，与账号页同一处口径） */
  wbAccountsModel?: { editionSuffix?: (account: AccountLike) => string }
}

function shared(): ProviderBadgeWindow {
  return window as unknown as ProviderBadgeWindow
}

/**
 * 从本机直连虚拟账号 ID（`local-direct:<provider>:<identity>`）提取提供商 ID，
 * 兜底旧版后端未返回 `provider` 字段的情况。
 */
function inferLocalDirectProvider(accountId: string): string {
  if (!accountId.startsWith('local-direct:')) return ''
  const seg = accountId.slice('local-direct:'.length).split(':')[0]?.trim() || ''
  return seg && seg.toLowerCase() !== 'unknown' ? seg : ''
}

/**
 * 账号行的提供商徽章：与账号页「提供商」列**同一枚**（`pbadge p-<provider>`，配色按
 * provider id 生成，带 edition 的家把「国际版 / 国内版」拼在同一枚里，判定走
 * wbAccountsModel.editionSuffix）。
 *
 * 优先匹配当前账号表（保留国内版 / 国际版等账号级后缀），未命中时（本机直连 Antigravity、
 * 插件停用隐藏账号、已删除账号或首屏账号表未到达）回退到后端返回的 provider / providerLabel
 * 与 `local-direct:<provider>:` 前缀；仅对真正没有归属的「未知账号」省略徽章。
 */
export function ProviderBadge({ accountId, provider: rowProvider, providerLabel: rowProviderLabel }: {
  accountId: string
  provider?: string
  providerLabel?: string
}) {
  const account = accountId
    ? (shared().wbApp?.getState?.()?.accounts?.accounts || []).find(item => item?.id === accountId)
    : undefined
  const provider = (typeof account?.provider === 'string' && account.provider.trim())
    || (typeof rowProvider === 'string' && rowProvider.trim())
    || inferLocalDirectProvider(accountId)
  if (!provider) return null
  const catalogLabel = shared().wbProviders?.labelOf?.(provider) || ''
  const rawLabel = (catalogLabel && catalogLabel !== provider ? catalogLabel : '')
    || (typeof rowProviderLabel === 'string' ? rowProviderLabel.trim() : '')
    || catalogLabel
    || provider
  const suffix = (account && shared().wbAccountsModel?.editionSuffix?.(account)) || ''
  const displayLabel = t(rawLabel)
  const text = suffix && !rawLabel.includes(suffix) && !displayLabel.includes(suffix)
    ? `${displayLabel} ${suffix}`
    : displayLabel
  return <Badge variant='outline' shape='tag' className={`pbadge p-${provider}`} title={t('提供商：{text}', { text })}>{text}</Badge>
}