import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function readRelative(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8')
}

describe('island-registry 页面分片注册', () => {
  it('侧边栏的每个业务页面都登记了懒加载入口', () => {
    const sidebarSource = readRelative('../../ui/sidebar-layout.js')
    const registrySource = readRelative('./island-registry.ts')
    const sidebarPages = new Set(
      [...sidebarSource.matchAll(/key:\s*'([^']+)'/g)].map(match => match[1]),
    )
    const registeredPages = new Set(
      [...registrySource.matchAll(/registerPageLoader\('([^']+)'/g)].map(match => match[1]),
    )

    expect([...sidebarPages].filter(page => !registeredPages.has(page))).toEqual([])
    expect(registeredPages.has('security')).toBe(true)
  })
})