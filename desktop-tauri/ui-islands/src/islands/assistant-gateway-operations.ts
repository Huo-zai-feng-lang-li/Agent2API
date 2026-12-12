/**
 * 网关通用操作：把管理面 /api 路由生成成一份“操作菜单”，助手只能按
 * operation id 调用，不能自己拼 URL。读操作与写操作分开成两张工具卡，
 * 写操作沿用现有确认卡机制；执行记录保存在本机，便于回看。
 *
 * 边界：注册表来自 server/http.rs，不包含登录态、助手自身接口、二进制上传
 * 下载与插件 UI 内部接口。它不是 shell，也不是任意 HTTP 代理。
 */

import { t } from '../i18n'
import { callJson } from './assistant-api'
import { GATEWAY_OPERATIONS, type GatewayOperation } from './assistant-gateway-operations.generated'
import type { AssistantTool, ToolPlan, ToolResult } from './assistant-tools'

type GatewayOperationToolMeta = {
  id: string
  label: string
  desc: string
  tag?: 'danger' | 'cost'
}

const OPERATION_MAP = new Map(GATEWAY_OPERATIONS.map(operation => [operation.id, operation]))
const OPERATION_LIST_LIMIT = 200
const OPERATION_TEXT_LIMIT = 24000
const AUDIT_KEY = 'wb.gatewayOps.audit.v1'
const AUDIT_LIMIT = 200

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function compactJson(data: unknown, maxChars = OPERATION_TEXT_LIMIT): string {
  const raw = JSON.stringify(data)
  return raw.length <= maxChars ? raw : `${raw.slice(0, maxChars)}…(truncated, total=${raw.length})`
}

function preview(data: unknown, maxChars = 500): string {
  if (data === undefined || data === null) return ''
  const raw = typeof data === 'string' ? data : JSON.stringify(data)
  return raw.length <= maxChars ? raw : `${raw.slice(0, maxChars)}…`
}

const SECRET_FIELD = /(token|secret|password|passwd|authorization|cookie|api[_-]?key|private[_-]?key|client[_-]?secret|credential|^key$)/i

/** 管理接口的原始响应可能带账号凭证 / 子 Key；回给模型和本机审计前一律打码。 */
function redactResult(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[层级过深]'
  if (typeof value === 'string') return value.length > 4000 ? `${value.slice(0, 4000)}…` : value
  if (Array.isArray(value)) return value.slice(0, 100).map(item => redactResult(item, depth + 1))
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 120)) {
    out[key] = SECRET_FIELD.test(key) ? '[已打码]' : redactResult(item, depth + 1)
  }
  return out
}

function methodOf(operation: GatewayOperation, requested: unknown): string {
  if (operation.method !== 'ANY') return operation.method
  const method = text(requested).toUpperCase()
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    throw new Error(t('这个操作需要 method：GET / POST / PUT / PATCH / DELETE'))
  }
  return method
}

function pathOf(operation: GatewayOperation, args: Record<string, unknown>): string {
  const params = asObject(args.pathParams)
  return operation.path.replace(/\{([^}]+)\}/g, (_match, token: string) => {
    const catchAll = token.startsWith('*')
    const name = catchAll ? token.slice(1) : token
    const value = params[name]
    if (value === undefined || value === null || String(value).trim() === '') {
      throw new Error(t('缺少路径参数：{name}', { name }))
    }
    const raw = String(value).replace(/^\/+/, '')
    if (raw.split('/').some(segment => segment === '.' || segment === '..')) {
      throw new Error(t('路径参数不能包含 . 或 ..'))
    }
    if (catchAll) return raw.split('/').map(encodeURIComponent).join('/')
    return encodeURIComponent(raw)
  })
}

function queryOf(args: Record<string, unknown>): string {
  const query = asObject(args.query)
  const search = new URLSearchParams()
  for (const [key, raw] of Object.entries(query)) {
    if (raw === undefined || raw === null) continue
    if (Array.isArray(raw)) {
      for (const value of raw) {
        if (value !== undefined && value !== null) search.append(key, String(value))
      }
      continue
    }
    search.append(key, String(raw))
  }
  const textValue = search.toString()
  return textValue ? `?${textValue}` : ''
}

function bodyOf(args: Record<string, unknown>): unknown {
  return args.body
}

function findOperation(id: unknown): GatewayOperation {
  const operation = OPERATION_MAP.get(text(id))
  if (!operation) throw new Error(t('没有这个网关操作；先用 list_gateway_operations 查 operation id'))
  return operation
}

function operationView(operation: GatewayOperation) {
  return {
    id: operation.id,
    method: operation.method,
    path: operation.path,
    scope: operation.scope,
    risk: operation.risk,
    pathParams: operation.pathParams,
  }
}

type AuditEntry = {
  at: number
  operation: string
  method: string
  path: string
  body?: string
  ok: boolean
  result: string
}

function readAudit(): AuditEntry[] {
  try {
    const raw = window.localStorage.getItem(AUDIT_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(item => item && typeof item === 'object') as AuditEntry[] : []
  } catch {
    return []
  }
}

function writeAudit(entry: AuditEntry): void {
  try {
    window.localStorage.setItem(AUDIT_KEY, JSON.stringify([entry, ...readAudit()].slice(0, AUDIT_LIMIT)))
  } catch {
    // 本地记录失败不影响操作本身。
  }
}

async function executeOperation(
  operation: GatewayOperation,
  method: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ path: string; result: unknown }> {
  const path = `${pathOf(operation, args)}${queryOf(args)}`
  const body = method === 'GET' ? undefined : bodyOf(args)
  const result = await callJson<unknown>(method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path, body, signal)
  return { path, result }
}

export function createGatewayOperationTools(): {
  readTools: AssistantTool[]
  writeTools: AssistantTool[]
  meta: GatewayOperationToolMeta[]
} {
  const listGatewayOperations: AssistantTool = {
    id: 'list_gateway_operations',
    label: t('列出网关操作'),
    kind: 'read',
    desc: '按关键词、scope 或风险级别查询网关管理操作清单。每条含 operation id、method、path、scope、risk 和路径参数；需要执行时把 operation id 交给 run_gateway_read 或 run_gateway_write，不要自己拼 URL。',
    params: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '搜索 id / path / scope，例如 accounts、backup、plugins。' },
        scope: { type: 'string', description: '只看某个 scope，例如 accounts / models / routing / plugins / tasks / logs。' },
        risk: { type: 'string', enum: ['read', 'write', 'cost', 'danger'], description: '只看某个风险级别。' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: '最多返回多少条，默认 40。' },
      },
    },
    async run(args, context): Promise<ToolResult> {
      if (context?.signal?.aborted) throw new Error(t('已取消'))
      const keyword = text(args.keyword).toLowerCase()
      const scope = text(args.scope).toLowerCase()
      const risk = text(args.risk).toLowerCase()
      const limit = typeof args.limit === 'number' && Number.isFinite(args.limit)
        ? Math.max(1, Math.min(OPERATION_LIST_LIMIT, Math.trunc(args.limit)))
        : 40
      const matched = GATEWAY_OPERATIONS.filter(operation => {
        if (scope && operation.scope.toLowerCase() !== scope) return false
        if (risk && operation.risk !== risk) return false
        if (!keyword) return true
        return `${operation.id} ${operation.path} ${operation.scope} ${operation.risk}`.toLowerCase().includes(keyword)
      })
      const payload = {
        total: GATEWAY_OPERATIONS.length,
        matched: matched.length,
        returned: Math.min(limit, matched.length),
        operations: matched.slice(0, limit).map(operationView),
        note: matched.length > limit ? t('结果已截断，缩小 keyword / scope 或提高 limit。') : undefined,
      }
      return {
        text: compactJson(payload, 18000),
        summary: t('{matched}/{total} 个网关操作', { matched: matched.length, total: GATEWAY_OPERATIONS.length }),
      }
    },
  }

  const runGatewayRead: AssistantTool = {
    id: 'run_gateway_read',
    label: t('执行网关只读操作'),
    kind: 'read',
    desc: '执行注册表里的 GET 只读操作。operation 必须是 list_gateway_operations 返回的 id；pathParams / query 按清单填写。不要用它执行写操作，也不要自己拼 URL。响应中的凭证、Token、子 Key 等密钥字段会自动打码。',
    params: {
      type: 'object',
      properties: {
        operation: { type: 'string', description: '操作 id，例如 get_config、get_accounts、get_plugins。' },
        method: { type: 'string', enum: ['GET'], description: '只有 ANY 操作需要传；只读工具只接受 GET。' },
        pathParams: { type: 'object', description: '路径参数，例如 { "id": "..." }；通配参数名见清单 pathParams。' },
        query: { type: 'object', description: '查询参数对象，值可为字符串 / 数字 / 布尔 / 数组。' },
      },
      required: ['operation'],
    },
    async run(args, context): Promise<ToolResult> {
      const operation = findOperation(args.operation)
      const method = methodOf(operation, args.method)
      if (method !== 'GET') throw new Error(t('只读工具只接受 GET 操作；写操作请用 run_gateway_write'))
      const { path, result } = await executeOperation(operation, method, args, context?.signal)
      return {
        text: compactJson({ operation: operation.id, method, path, result: redactResult(result) }),
        summary: t('已读取 {operation}', { operation: operation.id }),
      }
    },
  }

  const runGatewayWrite: AssistantTool = {
    id: 'run_gateway_write',
    label: t('执行网关写操作'),
    kind: 'write',
    desc: '执行注册表里的非 GET 管理操作。operation 必须是 list_gateway_operations 返回的 id；pathParams / query / body 按清单填写。写操作会走确认卡，危险操作请先用只读工具核对目标。不要自己拼 URL。',
    params: {
      type: 'object',
      properties: {
        operation: { type: 'string', description: '操作 id，例如 post_config、put_routing、post_plugins_uninstall。' },
        method: { type: 'string', enum: ['POST', 'PUT', 'PATCH', 'DELETE'], description: '只有 ANY 操作需要传；写工具不接受 GET。' },
        pathParams: { type: 'object', description: '路径参数对象，例如 { "id": "..." }。' },
        query: { type: 'object', description: '查询参数对象。' },
        body: { description: '请求体；按接口需要传对象、数组或字符串。' },
      },
      required: ['operation'],
    },
    plan(args): ToolPlan {
      const operation = findOperation(args.operation)
      let method: string = operation.method
      try {
        method = methodOf(operation, args.method)
      } catch {
        // 参数没填全时先显示模板方法，真正执行时还会再校验。
      }
      let path = operation.path
      try {
        path = pathOf(operation, args)
      } catch {
        // 参数还没填全时，确认卡仍显示模板路径。
      }
      return {
        lead: t('将执行网关写操作：{operation}', { operation: operation.id }),
        table: {
          head: [t('项'), t('值')],
          rows: [
            [t('方法'), method],
            [t('路径'), path],
            [t('风险'), operation.risk],
            [t('请求体'), preview(bodyOf(args)) || t('（无）')],
          ],
        },
        note: t('只会执行注册表里的 operation id，不会执行任意 URL；执行后会在本机留一条操作记录。'),
      }
    },
    async run(args, context): Promise<ToolResult> {
      const operation = findOperation(args.operation)
      const method = methodOf(operation, args.method)
      if (method === 'GET') throw new Error(t('写工具不接受 GET；只读操作请用 run_gateway_read'))
      let executed: { path: string; result: unknown }
      try {
        executed = await executeOperation(operation, method, args, context?.signal)
      } catch (error) {
        writeAudit({
          at: Date.now(),
          operation: operation.id,
          method,
          path: operation.path,
          body: preview(bodyOf(args), 300),
          ok: false,
          result: preview(redactResult(error instanceof Error ? error.message : String(error)), 500),
        })
        throw error
      }
      const { path, result } = executed
      const safeResult = redactResult(result)
      const summary = t('已执行 {operation}', { operation: operation.id })
      writeAudit({
        at: Date.now(),
        operation: operation.id,
        method,
        path,
        body: preview(bodyOf(args), 300),
        ok: true,
        result: preview(safeResult, 500),
      })
      return {
        text: compactJson({ operation: operation.id, method, path, result: safeResult }),
        summary,
      }
    },
  }

  const meta: GatewayOperationToolMeta[] = [
    { id: 'list_gateway_operations', label: t('列出网关操作'), desc: t('按关键词 / scope / 风险查询完整管理操作清单，返回 operation id 与参数说明。') },
    { id: 'run_gateway_read', label: t('执行网关只读操作'), desc: t('按注册表 id 执行 GET 管理操作，不接受任意 URL。') },
    { id: 'run_gateway_write', label: t('执行网关写操作'), desc: t('按注册表 id 执行非 GET 管理操作，走确认卡并在本机留操作记录。'), tag: 'danger' },
  ]

  return { readTools: [listGatewayOperations, runGatewayRead], writeTools: [runGatewayWrite], meta }
}
