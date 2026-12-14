/**
 * 全局自动隐藏滚动条控制（类 macOS 浮现体验）：
 * - 静止时滚动条滑块完全透明隐藏，不占用额外视觉注意力、也不引起内容晃动；
 * - 鼠标移入任意可滚动容器即平滑淡入，移出后淡出 —— 只点亮指针所在的那一层，
 *   免得整页滚动容器跟着亮、一屏同时出现两三条滚动条；
 * - 任意可滚动容器发生滚动时同样淡入，停止滚动约 0.9 秒后平滑淡出；
 * - 按住滚动条拖动期间保持常亮，松手后恢复自动隐藏；窗口切入后台时清零所有定时器。
 */

const IDLE_HIDE_MS = 900
const FADE_OUT_MS = 380
const MAX_ANCESTOR_WALK = 10

type ScrollEntry = {
  scrolling: boolean
  hover: boolean
  dragging: boolean
  idleTimer: number | null
  fadeTimer: number | null
}

const entries = new WeakMap<HTMLElement, ScrollEntry>()
const activeElements = new Set<HTMLElement>()
const hoverElements = new Set<HTMLElement>()
let initialized = false
let pointerRaf = 0
let lastPointer: { x: number; y: number; target: EventTarget | null } | null = null
let lastTarget: EventTarget | null = null

function getEntry(el: HTMLElement): ScrollEntry {
  let entry = entries.get(el)
  if (!entry) {
    entry = { scrolling: false, hover: false, dragging: false, idleTimer: null, fadeTimer: null }
    entries.set(el, entry)
  }
  return entry
}

function clearTimers(entry: ScrollEntry): void {
  if (entry.idleTimer !== null) {
    window.clearTimeout(entry.idleTimer)
    entry.idleTimer = null
  }
  if (entry.fadeTimer !== null) {
    window.clearTimeout(entry.fadeTimer)
    entry.fadeTimer = null
  }
}

function showScrollbar(el: HTMLElement, entry: ScrollEntry): void {
  if (entry.fadeTimer !== null) {
    window.clearTimeout(entry.fadeTimer)
    entry.fadeTimer = null
  }
  activeElements.add(el)
  if (el.dataset.sbState !== 'visible') {
    el.dataset.sbState = 'visible'
  }
}

function scheduleFadeOut(el: HTMLElement, entry: ScrollEntry): void {
  if (entry.scrolling || entry.hover || entry.dragging) return
  if (el.dataset.sbState !== 'visible') return
  el.dataset.sbState = 'fading'
  if (entry.fadeTimer !== null) window.clearTimeout(entry.fadeTimer)
  entry.fadeTimer = window.setTimeout(() => {
    entry.fadeTimer = null
    if (!entry.scrolling && !entry.hover && !entry.dragging) {
      delete el.dataset.sbState
      activeElements.delete(el)
    }
  }, FADE_OUT_MS)
}

function isScrollableOverflow(value: string): boolean {
  return value === 'auto' || value === 'scroll' || value === 'overlay'
}

/** 指针是否落在这一层可滚动容器里（左右、上下两个方向都算，横向溢出的容器同样要浮出滑条） */
function hitScrollableContainer(el: HTMLElement, clientX: number, clientY: number): boolean {
  const canY = el.scrollHeight > el.clientHeight + 1
  const canX = el.scrollWidth > el.clientWidth + 1
  if (!canY && !canX) return false

  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return false

  const style = window.getComputedStyle(el)
  if (canY && isScrollableOverflow(style.overflowY)) return true
  if (canX && isScrollableOverflow(style.overflowX)) return true
  return false
}

/** 找出指针当前所处的最近一层可滚动容器 —— 父级那几层整页都在指针范围内，不能一起点亮 */
function scrollableContainerAt(target: EventTarget | null, clientX: number, clientY: number): HTMLElement | null {
  let node: HTMLElement | null = target instanceof HTMLElement
    ? target
    : target instanceof Node
      ? target.parentElement
      : null

  for (let depth = 0; node && depth < MAX_ANCESTOR_WALK; depth++) {
    if (hitScrollableContainer(node, clientX, clientY)) return node
    if (node === document.body) break
    node = node.parentElement
  }
  return null
}

function updateHoverTarget(target: EventTarget | null, clientX: number, clientY: number): void {
  const hovered = scrollableContainerAt(target, clientX, clientY)

  for (const prev of [...hoverElements]) {
    if (prev === hovered) continue
    hoverElements.delete(prev)
    const entry = entries.get(prev)
    if (entry) {
      entry.hover = false
      scheduleFadeOut(prev, entry)
    }
  }

  if (hovered) {
    hoverElements.add(hovered)
    const entry = getEntry(hovered)
    entry.hover = true
    showScrollbar(hovered, entry)
  }
}

function clearHover(): void {
  lastTarget = null
  for (const el of [...hoverElements]) {
    hoverElements.delete(el)
    const entry = entries.get(el)
    if (entry) {
      entry.hover = false
      scheduleFadeOut(el, entry)
    }
  }
}

function resetAll(): void {
  if (pointerRaf) {
    window.cancelAnimationFrame(pointerRaf)
    pointerRaf = 0
  }
  lastPointer = null
  lastTarget = null
  hoverElements.clear()
  for (const el of [...activeElements]) {
    const entry = entries.get(el)
    if (entry) {
      clearTimers(entry)
      entry.scrolling = false
      entry.hover = false
      entry.dragging = false
    }
    delete el.dataset.sbState
  }
  activeElements.clear()
}

export function initAutoHideScrollbars(): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return
  initialized = true

  document.addEventListener('scroll', (event) => {
    const target = event.target === document
      ? document.scrollingElement
      : event.target
    if (!(target instanceof HTMLElement)) return
    if (target.scrollHeight <= target.clientHeight + 1 && target.scrollWidth <= target.clientWidth + 1) {
      return
    }
    const entry = getEntry(target)
    entry.scrolling = true
    showScrollbar(target, entry)
    if (entry.idleTimer !== null) window.clearTimeout(entry.idleTimer)
    entry.idleTimer = window.setTimeout(() => {
      entry.idleTimer = null
      entry.scrolling = false
      scheduleFadeOut(target, entry)
    }, IDLE_HIDE_MS)
  }, { capture: true, passive: true })

  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return
    // 停在同一个节点上时容器不会变：pointermove 一次网格都几十次，只有换了节点才值得量一遍布局
    if (event.target === lastTarget) return
    lastTarget = event.target
    lastPointer = { x: event.clientX, y: event.clientY, target: event.target }
    if (pointerRaf) return
    pointerRaf = window.requestAnimationFrame(() => {
      pointerRaf = 0
      const latest = lastPointer
      if (latest) updateHoverTarget(latest.target, latest.x, latest.y)
    })
  }, { passive: true })

  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') return
    lastTarget = event.target
    updateHoverTarget(event.target, event.clientX, event.clientY)
    for (const el of hoverElements) {
      const entry = getEntry(el)
      entry.dragging = true
      showScrollbar(el, entry)
    }
  }, { passive: true })

  const releaseDrag = () => {
    for (const el of [...activeElements]) {
      const entry = entries.get(el)
      if (!entry || !entry.dragging) continue
      entry.dragging = false
      scheduleFadeOut(el, entry)
    }
  }

  window.addEventListener('pointerup', releaseDrag, { passive: true })
  window.addEventListener('pointercancel', releaseDrag, { passive: true })

  document.addEventListener('pointerleave', () => {
    clearHover()
  }, { passive: true })

  window.addEventListener('blur', () => {
    releaseDrag()
    clearHover()
  }, { passive: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetAll()
  })
}

initAutoHideScrollbars()