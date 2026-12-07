// U1a legibility audit helpers: measure text and controls against the background actually
// rendered under them (docs/design/legibility.md §Audit).
//
// Three captures of one state:
// - normal: the page as seen;
// - textless: every glyph in the page column made transparent, fills and borders kept. The pixels
//   under a text line are what the text sits on (universe, quiet zone, button surface);
// - bare: the whole column hidden except the action bar's scrim and solid box: the universe as
//   rendered under the content (its mask is unchanged: hidden elements keep their boxes).
// The pixel maths runs in the page (OffscreenCanvas decodes the PNGs), as in C7.

import type { Page } from '@playwright/test'

/** WCAG 1.4.3: body text. */
export const BODY_MIN = 4.5
/** WCAG 1.4.3 large text, and 1.4.11 control boundaries and icons. */
export const LARGE_MIN = 3
/**
 * Texture cap: the standard deviation of lightness (CIE L*, 0–100) of the background under one
 * text line. Calibrated on the halftone (legibility.md): even its dimmest hollow rings swing ≥ 8
 * L* between ring and gap; a quiet zone is flat to within the glow's soft gradient (< 2).
 */
export const TEXTURE_MAX = 4

const SCOPE = 'main[data-route]'

/** Every glyph in the column transparent; no transition may slow that down. */
const TEXTLESS_CSS = `
${SCOPE} *, ${SCOPE} *::placeholder, ${SCOPE} *::before, ${SCOPE} *::after {
  color: transparent !important; -webkit-text-fill-color: transparent !important;
  text-decoration-color: transparent !important; caret-color: transparent !important;
  transition: none !important;
}`

/** The column's contents hidden (boxes kept, so the quiet mask stays), the bar's scrim kept. */
const BARE_CSS = `
${SCOPE} * { visibility: hidden !important; transition: none !important; }
${SCOPE} :is([data-action-bar-scrim], [data-action-bar-body]) { visibility: visible !important; }
${SCOPE} [data-action-bar-body] * { visibility: hidden !important; }`

/** Only the controls hidden: what surrounds each control (its container's fill, or the universe). */
const NOCONTROLS_CSS = `
${SCOPE} :is(button, input, textarea, select, [role="switch"], [role="checkbox"], [role="radio"]) {
  visibility: hidden !important; transition: none !important;
}`

export interface TextBox {
  kind: 'text'
  text: string
  x: number
  y: number
  width: number
  height: number
  /** sRGB 0–255 and alpha 0–1 of the computed text colour. */
  color: [number, number, number, number]
  large: boolean
  inBar: boolean
  /** Covered by another element (its description); then it is a collision, not a contrast case. */
  occludedBy: string | null
  occluderInBar: boolean
}

export interface ControlBox {
  kind: 'control'
  text: string
  x: number
  y: number
  width: number
  height: number
}

export interface Measured {
  texts: (TextBox & {
    contrast: number
    texture: number
    universeTexture: number
    need: number
    pass: boolean
  })[]
  controls: (ControlBox & { contrast: number; pass: boolean })[]
  /** Text lines of different nodes that overlap (e.g. content scrolled under a bar). */
  collisions: { a: string; b: string; inBar: boolean }[]
}

/** Text lines and controls of the page column that are on screen. */
export function readBoxes(page: Page): Promise<{ texts: TextBox[]; controls: ControlBox[] }> {
  return page.evaluate((scopeSel) => {
    const scope = document.querySelector(scopeSel)
    if (!scope) return { texts: [], controls: [] }
    const vw = innerWidth
    const vh = innerHeight
    const onScreen = (r: DOMRect) =>
      r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw
    const parseColor = (c: string): [number, number, number, number] => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (m) {
        const p = m[1]!
          .split(/[ ,/]+/)
          .filter(Boolean)
          .map(Number)
        return [p[0]!, p[1]!, p[2]!, p[3] ?? 1]
      }
      // color(srgb r g b / a) from color-mix(): channels 0..1.
      const s = c.match(/color\(srgb ([^)]+)\)/)
      if (s) {
        const p = s[1]!.split(/[ /]+/).filter(Boolean).map(Number)
        return [p[0]! * 255, p[1]! * 255, p[2]! * 255, p[3] ?? 1]
      }
      return [255, 255, 255, 1]
    }
    const disabled = (el: Element) =>
      !!el.closest(':disabled, [data-disabled], [aria-disabled="true"]')
    const hidden = (el: Element) => {
      if (el.closest('[aria-hidden="true"]')) return true
      for (let e: Element | null = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e)
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05)
          return true
      }
      return false
    }

    /** Opaque floating controls (`data-floating-control`), as boxes on screen. */
    const floating = Array.from(document.querySelectorAll('[data-floating-control]'))
      .filter((e) => parseColor(getComputedStyle(e).backgroundColor)[3] >= 0.8)
      .map((e) => e.getBoundingClientRect())

    /** The part of a box its scrolling or clipping ancestors leave visible (null when none). */
    const clipOf = (el: Element, r: DOMRect): DOMRect | null => {
      let { left, top, right, bottom } = r
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e)
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
        const c = e.getBoundingClientRect()
        left = Math.max(left, c.left)
        top = Math.max(top, c.top)
        right = Math.min(right, c.right)
        bottom = Math.min(bottom, c.bottom)
      }
      // A floating control on its own opaque backing (the music toggle on its ink disc) hides
      // the part of a page line that scrolls under it, as the action bar does: that part is
      // not measured. The control's own text and glyph are measured as themselves.
      for (const f of floating) {
        if (el.closest('[data-floating-control]')) break
        if (f.bottom <= top || f.top >= bottom) continue
        if (f.left >= (left + right) / 2) right = Math.min(right, f.left)
        else left = Math.max(left, f.right)
      }
      return right - left > 1 && bottom - top > 1
        ? new DOMRect(left, top, right - left, bottom - top)
        : null
    }

    /** A hit inside the action bar that hides what is behind it: its fade, or its opaque box. */
    const underBar = (hit: Element): boolean => {
      if (hit.closest('[data-action-bar-scrim]')) return true
      const body = hit.closest('[data-action-bar-body]')
      return !!body && parseColor(getComputedStyle(body).backgroundColor)[3] === 1
    }

    const texts: TextBox[] = []
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim() ?? ''
      const el = node.parentElement
      if (!text || !el || hidden(el) || disabled(el)) continue
      const cs = getComputedStyle(el)
      const size = parseFloat(cs.fontSize)
      const weight = Number(cs.fontWeight) || 400
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const raw of range.getClientRects()) {
        const r = clipOf(el, raw)
        if (!r || !onScreen(r)) continue
        const x = Math.max(0, r.left)
        const y = Math.max(0, r.top)
        // Whatever is painted on top at the line's centre must be this text's own element.
        const hit = document.elementFromPoint(
          Math.min(vw - 1, (Math.max(0, r.left) + Math.min(vw, r.right)) / 2),
          Math.min(vh - 1, (Math.max(0, r.top) + Math.min(vh, r.bottom)) / 2),
        )
        const covered = hit && !el.contains(hit) && !hit.contains(el) ? hit : null
        // Page text behind the action bar is hidden, neither measured nor a collision, only where
        // it is: inside the scrim's fade, or under the bar's opaque box. Anything else painted
        // over it (bar text over a see-through bar included) is a collision.
        if (covered && !el.closest('[data-action-bar]') && underBar(covered)) continue
        texts.push({
          occludedBy: covered
            ? `${covered.tagName.toLowerCase()} "${(covered.textContent ?? '').trim().slice(0, 20)}"`
            : null,
          occluderInBar: !!covered?.closest('[data-action-bar]'),
          kind: 'text',
          text: text.slice(0, 40),
          x,
          y,
          width: Math.min(vw, r.right) - x,
          height: Math.min(vh, r.bottom) - y,
          color: parseColor(cs.color),
          large: size >= 24 || (size >= 18.66 && weight >= 700),
          inBar: !!el.closest('[data-action-bar]'),
        })
      }
    }

    const controls: ControlBox[] = []
    const sel =
      'button, input, textarea, select, [role="switch"], [role="checkbox"], [role="radio"]'
    for (const el of scope.querySelectorAll(sel)) {
      if (hidden(el) || disabled(el)) continue
      // Inner parts of a composite (a hidden native input inside a switch) are not the control.
      if (el.parentElement?.closest(sel)) continue
      const r = el.getBoundingClientRect()
      const seen = clipOf(el, r)
      // Only controls fully in view (and not clipped by a scroller) have all four sides to judge.
      if (
        !seen ||
        !onScreen(r) ||
        r.top < 0 ||
        r.bottom > vh ||
        seen.height < r.height - 1 ||
        seen.width < r.width - 1
      )
        continue
      // A page control with an edge behind the action bar (in its fade or under its opaque box,
      // as for text lines) has that edge painted over by design, so its boundary is not judged.
      const edge = (y: number) => document.elementFromPoint((r.left + r.right) / 2, y)
      if (
        !el.closest('[data-action-bar]') &&
        [edge(r.top + 1), edge(r.bottom - 1)].some((hit) => !!hit && underBar(hit))
      )
        continue
      // A control drawn as text only (a disclosure row, a text link) has no boundary to judge;
      // its label is audited as text (WCAG 1.4.11 asks for the indicator, not a box).
      const cs = getComputedStyle(el)
      const alpha = (c: string) => parseColor(c)[3]
      const bordered = parseFloat(cs.borderTopWidth) > 0 && alpha(cs.borderTopColor) > 0
      if (!bordered && alpha(cs.backgroundColor) === 0) continue
      controls.push({
        kind: 'control',
        text: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40),
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
      })
    }
    return { texts, controls }
  }, SCOPE)
}

/** Capture with an injected style, then remove it. */
async function shotWith(page: Page, css: string | null): Promise<string> {
  const tag = css ? await page.addStyleTag({ content: css }) : null
  if (tag) await page.waitForTimeout(80)
  const png = (await page.screenshot()).toString('base64')
  if (tag) await tag.evaluate((el: Element) => el.remove())
  return png
}

export interface Captures {
  normal: string
  textless: string
  bare: string
  nocontrols: string
}

export async function capture(page: Page): Promise<Captures> {
  const normal = await shotWith(page, null)
  const textless = await shotWith(page, TEXTLESS_CSS)
  const bare = await shotWith(page, BARE_CSS)
  const nocontrols = await shotWith(page, NOCONTROLS_CSS)
  return { normal, textless, bare, nocontrols }
}

/** The audit's numbers for one captured state. */
export function analyse(
  page: Page,
  shots: Captures,
  boxes: { texts: TextBox[]; controls: ControlBox[] },
): Promise<Measured> {
  return page.evaluate(
    async ({ shots, boxes, BODY_MIN, LARGE_MIN, TEXTURE_MAX }) => {
      const decode = async (b64: string) => {
        const img = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob(),
        )
        const c = new OffscreenCanvas(img.width, img.height)
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0)
        return ctx.getImageData(0, 0, img.width, img.height)
      }
      const [normal, textless, bare, around] = await Promise.all([
        decode(shots.normal),
        decode(shots.textless),
        decode(shots.bare),
        decode(shots.nocontrols),
      ])
      const k = normal.width / innerWidth
      const lin = (v: number) => {
        const c = v / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      const lum = (r: number, g: number, b: number) =>
        0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
      const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      const lstar = (y: number) => (y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y)
      const px = (img: ImageData, x: number, y: number) => {
        const xi = Math.min(img.width - 1, Math.max(0, Math.round(x)))
        const yi = Math.min(img.height - 1, Math.max(0, Math.round(y)))
        const i = (yi * img.width + xi) * 4
        return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!] as const
      }

      const texts = boxes.texts
        .filter((t) => !t.occludedBy)
        .map((t) => {
          const [fr, fg, fb, fa] = t.color
          let worst = Infinity
          let sum = 0
          let sum2 = 0
          let usum = 0
          let usum2 = 0
          let n = 0
          const x0 = Math.floor(t.x * k)
          const y0 = Math.floor(t.y * k)
          const x1 = Math.ceil((t.x + t.width) * k)
          const y1 = Math.ceil((t.y + t.height) * k)
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const [r, g, b] = px(textless, x, y)
              const bg = lum(r, g, b)
              // Semi-transparent text (cream-muted) is drawn over this very pixel.
              const fl = lum(fa * fr + (1 - fa) * r, fa * fg + (1 - fa) * g, fa * fb + (1 - fa) * b)
              worst = Math.min(worst, ratio(fl, bg))
              const l = lstar(bg)
              sum += l
              sum2 += l * l
              const [ur, ug, ub] = px(bare, x, y)
              const ul = lstar(lum(ur, ug, ub))
              usum += ul
              usum2 += ul * ul
              n++
            }
          }
          const texture = n ? Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2)) : 0
          // The universe alone under the line (whatever fills sit between): reported, not asserted.
          const universeTexture = n ? Math.sqrt(Math.max(0, usum2 / n - (usum / n) ** 2)) : 0
          const need = t.large ? LARGE_MIN : BODY_MIN
          const contrast = Number.isFinite(worst) ? worst : 21
          return {
            ...t,
            contrast: Math.round(contrast * 100) / 100,
            texture: Math.round(texture * 100) / 100,
            universeTexture: Math.round(universeTexture * 100) / 100,
            need,
            pass: contrast >= need && texture <= TEXTURE_MAX,
          }
        })

      // Boundaries: along the middle half of each side, the most distinct pixel just inside
      // the edge (border or fill, normal capture) against the pixel just outside (bare capture).
      const controls = boxes.controls.map((c) => {
        let worst = Infinity
        const sides: [number, number, number, number, number, number][] = []
        // Rounded corners (pills) curve away from the box: top and bottom sides are sampled over
        // the middle half of the width, the left and right sides only near mid-height.
        const steps = 9
        for (let i = 0; i < steps; i++) {
          const fx =
            c.x +
            Math.max(c.height / 2, c.width * 0.25) +
            ((c.width - 2 * Math.max(c.height / 2, c.width * 0.25)) * i) / (steps - 1)
          sides.push([fx, c.y, 0, 1, 0, 0], [fx, c.y + c.height, 0, -1, 0, 0])
        }
        for (const f of [0.45, 0.5, 0.55]) {
          const fy = c.y + c.height * f
          sides.push([c.x, fy, 1, 0, 0, 0], [c.x + c.width, fy, -1, 0, 0, 0])
        }
        for (const [x, y, dx, dy] of sides) {
          const [or, og, ob] = px(around, (x - dx * 3) * k, (y - dy * 3) * k)
          const out = lum(or, og, ob)
          let best = 1
          // The border or fill: the most distinct pixel within 3 CSS px inside the edge. A box
          // edge at a fractional position is drawn snapped to the pixel row or column before it.
          for (const d of [-0.75, -0.25, 0.25, 0.75, 1.25, 2, 3]) {
            const [ir, ig, ib] = px(normal, (x + dx * d) * k, (y + dy * d) * k)
            best = Math.max(best, ratio(lum(ir, ig, ib), out))
          }
          worst = Math.min(worst, best)
        }
        const contrast = Number.isFinite(worst) ? worst : 21
        return { ...c, contrast: Math.round(contrast * 100) / 100, pass: contrast >= LARGE_MIN }
      })

      const collisions: { a: string; b: string; inBar: boolean }[] = boxes.texts
        .filter((t) => t.occludedBy)
        .map((t) => ({ a: t.text, b: t.occludedBy!, inBar: t.inBar || t.occluderInBar }))
      const tb = boxes.texts
      for (let i = 0; i < tb.length; i++) {
        for (let j = i + 1; j < tb.length; j++) {
          const a = tb[i]!
          const b = tb[j]!
          if (a.inBar === b.inBar && a.text === b.text) continue
          const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
          const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
          if (w > 2 && h > 2 && (a.inBar !== b.inBar || a.text !== b.text)) {
            collisions.push({ a: a.text, b: b.text, inBar: a.inBar || b.inBar })
          }
        }
      }
      return { texts, controls, collisions }
    },
    { shots, boxes, BODY_MIN, LARGE_MIN, TEXTURE_MAX },
  )
}
