#!/usr/bin/env node
/**
 * 从 server/http.rs 的 axum 路由表生成 AI 助手的网关操作清单。
 *
 * 为什么要生成而不是手写：管理面新增一条路由时，手写清单一定会漏；漏掉后
 * 助手就会说「没有这个能力」。生成文件随源码提交，CI 可重跑本脚本比对。
 *
 * 用法：node scripts/generate-assistant-operations.mjs [--check]
 *   --check 只比较，不写文件；有差异时退出码 1。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourcePath = join(root, 'desktop-tauri/src-tauri/server/src/server/http.rs')
const targetPath = join(root, 'desktop-tauri/ui-islands/src/islands/assistant-gateway-operations.generated.ts')
const checkOnly = process.argv.includes('--check')

const source = readFileSync(sourcePath, 'utf8')
/**
 * 从 axum 的 `.route(` 调用中抽出完整参数体。
 * 不能按行匹配：很多路由写成
 *   .route(
 *     "/api/config",
 *     get(...).post(...),
 *   )
 * 按行匹配会静默漏掉它们，操作清单就永远少一截。
 */
function routeBodies(text) {
  const bodies = []
  const marker = '.route('
  let cursor = 0
  while ((cursor = text.indexOf(marker, cursor)) >= 0) {
    let depth = 1
    let quote = ''
    let escaped = false
    let index = cursor + marker.length
    for (; index < text.length; index += 1) {
      const char = text[index]
      if (quote) {
        if (escaped) escaped = false
        else if (char === '\\') escaped = true
        else if (char === quote) quote = ''
        continue
      }
      if (char === '"' || char === "'") { quote = char; continue }
      if (char === '(') depth += 1
      else if (char === ')') {
        depth -= 1
        if (depth === 0) break
      }
    }
    if (depth === 0) bodies.push(text.slice(cursor + marker.length, index))
    cursor = index + 1
  }
  return bodies
}
const routeSource = source.split(/\n#\[cfg\(test\)\]/)[0]
const routeLines = routeBodies(routeSource)
const excluded = [
  /^\/api\/panel(?:\/|$)/,
  /^\/api\/assistant(?:\/|$)/,
  /^\/api\/plugin-ui(?:\/|$)/,
  /^\/api\/plugin-theme(?:\/|$)/,
  /^\/api\/plugins\/desktop-(?:launch|import)(?:\/|$)/,
  /^\/api\/branding\/logo(?:\/|$)/,
  /^\/api\/logs$/, // 清空日志必须显式 all=1；由 run_checkin_tasks_maintenance 专用工具处理
  /^\/api\/logs\/download(?:\/|$)/,
  /^\/api\/logs\/(?:\{|$)/,
  /^\/api\/maintenance\/\{\*rest\}$/, // 维护子路径由专用工具处理，避免模型猜路径
  /^\/api\/update\//,
  /^\/api\/backup\/(?:download|upload)(?:\/|$)/,
  /^\/api\/models\/test\/images(?:\/|$)/,
  /^\/api\/tools\/mcp-bridge(?:\/|$)/,
  /\/(?:stream|events)(?:\/|$)/,
]

function scopeOf(path) {
  const first = path.replace(/^\/api\//, '').split('/')[0].replace(/\{.*/, '')
  const map = {
    'scheduled-tasks': 'tasks',
    'stats': 'logs',
    'custom-providers': 'providers',
    'api-keys': 'keys',
    'agent': 'agents',
  }
  return map[first] || first || 'gateway'
}

function riskOf(method, path) {
  if (method === 'GET') return 'read'
  if (method === 'DELETE' || method === 'ANY') return 'danger'
  if (/(?:delete|remove|clear|uninstall|restore|import|upload|reset|terminate|stop|logout|compact|revoke)/i.test(path)) return 'danger'
  if (/(?:test|refresh|checkin|run|summarize|ask|fingerprint|preview|export|compact|rebuild)/i.test(path)) return 'cost'
  return 'write'
}

function operationId(method, path) {
  const suffix = path
    .replace(/^\/api\//, '')
    .replace(/[{}*]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
  return `${method.toLowerCase()}_${suffix || 'root'}`
}

function pathParams(path) {
  return [...path.matchAll(/\{([^}]+)\}/g)].map(match => ({
    name: match[1].replace(/^\*/, ''),
    catchAll: match[1].startsWith('*'),
  }))
}

const operations = []
const seen = new Map()
for (const body of routeLines) {
  const pathMatch = body.match(/^\s*"([^"]+)"/)
  if (!pathMatch) continue
  const path = pathMatch[1]
  if (!path.startsWith('/api/')) continue
  if (excluded.some(pattern => pattern.test(path))) continue
  const methods = [...body.matchAll(/\b(get|post|put|patch|delete|any)\s*\(/g)].map(match => match[1].toUpperCase())
  for (const method of [...new Set(methods)]) {
    const baseId = operationId(method, path)
    let id = baseId
    let suffix = 2
    while (seen.has(id)) {
      const previous = seen.get(id)
      if (previous.method === method && previous.path === path) break
      id = `${baseId}_${suffix++}`
    }
    if (seen.has(id)) continue
    seen.set(id, { method, path })
    operations.push({
      id,
      method,
      path,
      label: `${method} ${path}`,
      scope: scopeOf(path),
      risk: riskOf(method, path),
      pathParams: pathParams(path),
    })
  }
}
operations.sort((a, b) => a.id.localeCompare(b.id))

const header = `/* eslint-disable */
// 本文件由 scripts/generate-assistant-operations.mjs 从 server/http.rs 生成，请勿手改。
// 重新生成：node scripts/generate-assistant-operations.mjs
export type GatewayOperationRisk = 'read' | 'write' | 'cost' | 'danger'
export type GatewayOperation = {
  id: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'ANY'
  path: string
  label: string
  scope: string
  risk: GatewayOperationRisk
  pathParams: Array<{ name: string; catchAll: boolean }>
}

export const GATEWAY_OPERATIONS: GatewayOperation[] = ${JSON.stringify(operations, null, 2)}
`
if (checkOnly) {
  if (!existsSync(targetPath) || readFileSync(targetPath, 'utf8') !== header) {
    console.error('assistant gateway operations are stale; run node scripts/generate-assistant-operations.mjs')
    process.exit(1)
  }
  console.log(`assistant gateway operations up to date (${operations.length})`)
} else {
  writeFileSync(targetPath, header)
  console.log(`wrote ${operations.length} operations to ${targetPath}`)
}
