// The DOM side of the quiet mask. Any element with `data-legible` is a quiet zone; inside any
// `data-legible-scope` (FlowFrame sets it), every text block and control is one automatically,
// so a page cannot forget. The registry measures them on resize, scroll, DOM and style changes,
// coalesced to one measurement per animation frame, and reports only when something moved.

import type { PxRect, QuietTarget } from './mask'

/** Marks one element as text or a control that needs a quiet background. Value: strength 0..1. */
export const LEGIBLE_ATTR = 'data-legible'
/** Marks a content column whose text and controls are all quiet zones, and ornaments avoid. */
export const SCOPE_ATTR = 'data-legible-scope'
/**
 * Like SCOPE_ATTR, every text block and control inside is a quiet zone, but the box is not a
 * column ornaments must avoid: they keep clear of the text itself and stay everywhere else.
 * The story player sets it, so the universe stays rich around a story and quiet under its words.
 */
export const TEXT_SCOPE_ATTR = 'data-legible-text'

/** Controls: their whole box (fill, border, hit area) needs the quiet background. */
export const CONTROL_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'textarea',
  'select',
  'label',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="slider"]',
  '[role="button"]',
].join(',')

/** Elements this far outside the viewport are skipped (CSS px). */
const VIEWPORT_MARGIN = 96

function strengthOf(el: Element): number {
  const raw = el.getAttribute(LEGIBLE_ATTR)
  if (raw === null || raw === '') return 1
  const n = Number(raw)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1
}

/**
 * Elements that need a quiet background under `root`: explicit `data-legible` elements, and
 * inside each scope its controls and the elements that hold text directly. An element inside a
 * control is covered by the control's box and is not listed again.
 *
 * Inside a full scope, aria-hidden decoration is skipped. Inside a text scope it counts: stories
 * draw much of their visible text aria-hidden (count-up digits beside an sr-only value, SVG chart
 * labels), and it needs a quiet floor as much as any other word. Only a subtree that is both
 * aria-hidden and inert (the player's preloaded next story) is left out there.
 */
export function collectTargets(root: ParentNode): Element[] {
  const found = new Set<Element>()
  const textScoped = new Set<Element>()
  root.querySelectorAll(`[${LEGIBLE_ATTR}]`).forEach((el) => found.add(el))
  const scopes = [...root.querySelectorAll(`[${SCOPE_ATTR}], [${TEXT_SCOPE_ATTR}]`)]
  if (
    root instanceof Element &&
    (root.hasAttribute(SCOPE_ATTR) || root.hasAttribute(TEXT_SCOPE_ATTR))
  )
    scopes.push(root)
  for (const scope of scopes) {
    const textOnly = scope.hasAttribute(TEXT_SCOPE_ATTR) && !scope.closest(`[${SCOPE_ATTR}]`)
    const add = (el: Element) => {
      found.add(el)
      if (textOnly) textScoped.add(el)
    }
    scope.querySelectorAll(CONTROL_SELECTOR).forEach(add)
    const doc = scope.ownerDocument
    const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue
      const parent = node.parentElement
      if (parent && parent !== scope) add(parent)
    }
  }
  const controls = [...found].filter((el) => el.matches(CONTROL_SELECTOR))
  return [...found].filter((el) => {
    if (controls.some((c) => c !== el && c.contains(el))) return false
    if (textScoped.has(el)) return !el.closest('[aria-hidden="true"][inert]')
    return !el.closest('[aria-hidden="true"]')
  })
}

/** The content box of each scope, as a full-height band: ornaments keep out of it. */
export function columnsOf(root: ParentNode, viewportHeight: number): PxRect[] {
  return [...root.querySelectorAll(`[${SCOPE_ATTR}]`)].flatMap((scope) => {
    const r = scope.getBoundingClientRect()
    if (r.width <= 0) return []
    const cs = getComputedStyle(scope)
    const left = r.left + (parseFloat(cs.paddingLeft) || 0)
    const right = r.right - (parseFloat(cs.paddingRight) || 0)
    return [{ x: left, y: 0, width: Math.max(0, right - left), height: viewportHeight }]
  })
}

/** Measure targets in viewport CSS px; skips empty boxes and ones far off screen. */
export function measureTargets(
  elements: readonly Element[],
  viewport: { width: number; height: number },
): QuietTarget[] {
  const out: QuietTarget[] = []
  for (const el of elements) {
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) continue
    if (
      r.bottom < -VIEWPORT_MARGIN ||
      r.top > viewport.height + VIEWPORT_MARGIN ||
      r.right < -VIEWPORT_MARGIN ||
      r.left > viewport.width + VIEWPORT_MARGIN
    )
      continue
    out.push({
      key: el,
      rect: { x: r.left, y: r.top, width: r.width, height: r.height },
      strength: strengthOf(el),
    })
  }
  return out
}

const same = (a: PxRect, b: PxRect) =>
  Math.round(a.x) === Math.round(b.x) &&
  Math.round(a.y) === Math.round(b.y) &&
  Math.round(a.width) === Math.round(b.width) &&
  Math.round(a.height) === Math.round(b.height)

export type QuietListener = (targets: QuietTarget[], columns: PxRect[]) => void

/** Attributes whose change can move, show or hide a target. */
const WATCHED = [
  LEGIBLE_ATTR,
  SCOPE_ATTR,
  TEXT_SCOPE_ATTR,
  'style',
  'class',
  'hidden',
  'open',
  'data-open',
]

/**
 * Watches the document for quiet zones. Updates are coalesced to animation frames and only
 * reported when an element appeared, left, moved or resized (to the pixel).
 */
export class LegibleRegistry {
  private readonly win: Window
  private readonly listener: QuietListener
  private frame = 0
  private mutations: MutationObserver | null = null
  private resize: ResizeObserver | null = null
  private observed = new Set<Element>()
  private last: QuietTarget[] = []
  private lastColumns: PxRect[] = []
  private started = false
  /** Measurements so far (tests). */
  flushes = 0

  constructor(listener: QuietListener, win: Window = window) {
    this.listener = listener
    this.win = win
  }

  start(): void {
    if (this.started) return
    this.started = true
    const doc = this.win.document
    if (typeof MutationObserver !== 'undefined') {
      this.mutations = new MutationObserver(this.schedule)
      this.mutations.observe(doc.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: WATCHED,
      })
    }
    if (typeof ResizeObserver !== 'undefined') this.resize = new ResizeObserver(this.schedule)
    this.win.addEventListener('scroll', this.schedule, { capture: true, passive: true })
    this.win.addEventListener('resize', this.schedule, { passive: true })
    void doc.fonts?.ready.then(this.schedule)
    this.schedule()
  }

  stop(): void {
    if (!this.started) return
    this.started = false
    this.mutations?.disconnect()
    this.resize?.disconnect()
    this.observed.clear()
    this.win.removeEventListener('scroll', this.schedule, { capture: true })
    this.win.removeEventListener('resize', this.schedule)
    if (this.frame) this.win.cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  /** Measure on the next animation frame (many calls, one measurement). */
  readonly schedule = (): void => {
    if (!this.started || this.frame) return
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0
      this.flush()
    })
  }

  /** Measure now and report if anything changed. */
  flush(): void {
    this.flushes += 1
    const doc = this.win.document
    const elements = collectTargets(doc)
    if (this.resize) {
      const next = new Set(elements)
      for (const el of this.observed) if (!next.has(el)) this.resize.unobserve(el)
      for (const el of next) if (!this.observed.has(el)) this.resize.observe(el)
      this.observed = next
    }
    const viewport = { width: this.win.innerWidth, height: this.win.innerHeight }
    const targets = measureTargets(elements, viewport)
    const columns = columnsOf(doc, viewport.height)
    const changed =
      targets.length !== this.last.length ||
      columns.length !== this.lastColumns.length ||
      targets.some(
        (t, i) =>
          t.key !== this.last[i]!.key ||
          t.strength !== this.last[i]!.strength ||
          !same(t.rect, this.last[i]!.rect),
      ) ||
      columns.some((c, i) => !same(c, this.lastColumns[i]!))
    if (!changed) return
    this.last = targets
    this.lastColumns = columns
    this.listener(targets, columns)
  }
}
