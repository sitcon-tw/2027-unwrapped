import type { ViColor } from '@unwrapped/model'
import qrcode from 'qrcode-generator'

import { VI_RGB } from '@/universe'

import { fontString, type FontPlan } from './fonts'
import { fillSpacedText, measurer, wrapText } from './text'

// A card's foreground as data: a list of positioned primitives in card pixels
// (1080 wide). Templates build the list; drawLayout paints it.

/** A VI colour, optionally with alpha. */
export type Paint = ViColor | { color: ViColor; alpha: number }

export type Align = 'left' | 'center' | 'right'

interface Positioned {
  /** Left edge of the box (or the anchor for center/right alignment, see `width`). */
  x: number
  /** Top edge. Inside a `stack`, the gap before this child instead. */
  y: number
}

export interface TextNode extends Positioned {
  type: 'text'
  text: string
  width: number
  size: number
  weight?: number
  color?: Paint
  /** Extra px between graphemes. */
  letterSpacing?: number
  /** Line height as a multiple of size. */
  lineHeight?: number
  maxLines?: number
  align?: Align
  /** Prefer breaking after a clause (see WrapOptions.clauseBreak). */
  clauseBreak?: number
}

export interface BigNumberNode extends Positioned {
  type: 'bigNumber'
  value: number | string
  width: number
  size: number
  weight?: number
  color?: Paint
  align?: Align
  letterSpacing?: number
  /** Unit under the number (C card) or after it on the baseline. */
  unit?: {
    text: string
    size: number
    weight?: number
    color?: Paint
    placement?: 'below' | 'after'
  }
}

export interface PillNode extends Positioned {
  type: 'pill'
  text: string
  size: number
  weight?: number
  color?: Paint
  /** Outline (default) or filled with `color` and the label in navy. */
  filled?: boolean
  /** `right` anchors the pill's right edge at x. */
  align?: 'left' | 'right'
  paddingX?: number
  height?: number
}

export interface AxisSlidersNode extends Positioned {
  type: 'axisSliders'
  width: number
  rows: { left: string; right: string; /** 0 = left pole, 1 = right pole. */ value: number }[]
  labelSize: number
  color?: Paint
  rowHeight?: number
}

export interface StatRowNode extends Positioned {
  type: 'statRow'
  width: number
  items: { value: string; unit?: string; label: string; color?: Paint }[]
  valueSize: number
  labelSize: number
  /** Value and unit use this weight; labels use 400. */
  weight?: number
  color?: Paint
  labelColor?: Paint
  gap?: number
}

export interface QrNode extends Positioned {
  type: 'qr'
  data: string
  size: number
  fg?: Paint
  bg?: Paint
  /** Quiet zone in modules. */
  margin?: number
  radius?: number
}

export interface DividerNode extends Positioned {
  type: 'divider'
  width: number
  color?: Paint
  thickness?: number
}

export interface LogoNode extends Positioned {
  type: 'logo'
  /** Wordmark text (cards.brand); drawn as spaced caps. */
  text: string
  size: number
  color?: Paint
  letterSpacing?: number
  /** An image mark to draw before the wordmark, if a template has one. */
  image?: CanvasImageSource
}

/** IG story safe lines; drawn only in debug renders. */
export interface SafeAreaGuideNode {
  type: 'safeAreaGuide'
  top: number
  bottom: number
  label?: string
  color?: Paint
}

/** Rounded rectangle bento tile (fill and/or stroke). */
export interface BoxNode extends Positioned {
  type: 'box'
  width: number
  height: number
  radius?: number
  fill?: Paint
  stroke?: Paint
  lineWidth?: number
}

/** Mini vertical bar chart (e.g. 12 months inside the COMMITS bento tile). */
export interface MiniBarsNode extends Positioned {
  type: 'miniBars'
  width: number
  height: number
  values: readonly number[]
  /** Index of the peak bar to highlight (0-based). */
  highlight?: number
  color?: Paint
  highlightColor?: Paint
  gap?: number
  radius?: number
}

/** Horizontal stacked bar (e.g. language breakdown). */
export interface SegmentBarNode extends Positioned {
  type: 'segmentBar'
  width: number
  height: number
  segments: readonly { weight: number; color: Paint }[]
  radius?: number
  gap?: number
}

/** Children laid out top to bottom; each child's y is the gap before it. */
export interface StackNode extends Positioned {
  type: 'stack'
  children: LayoutNode[]
}

export type LayoutNode =
  | TextNode
  | BigNumberNode
  | PillNode
  | AxisSlidersNode
  | StatRowNode
  | QrNode
  | DividerNode
  | LogoNode
  | SafeAreaGuideNode
  | BoxNode
  | MiniBarsNode
  | SegmentBarNode
  | StackNode

/** A dark, feathered scrim under a text block (fractions of the card). */
export interface Scrim {
  x: number
  y: number
  width: number
  height: number
  /** 0..1 opacity of the navy at the centre. */
  strength?: number
}

export interface CardLayout {
  /** Regions where the universe dims (renderer) and a scrim is laid (canvas). */
  scrims: Scrim[]
  nodes: LayoutNode[]
}

// ---------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export interface DrawEnv {
  ctx: Ctx
  fonts: FontPlan
  width: number
  height: number
  debug: boolean
}

export function paintCss(p: Paint | undefined, fallback: ViColor = 'cream'): string {
  const { color, alpha } = typeof p === 'object' ? p : { color: p ?? fallback, alpha: 1 }
  const [r, g, b] = VI_RGB[color].map((c) => Math.round(c * 255))
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** Glyph text and weights a layout draws, for font preloading. */
export function layoutText(nodes: readonly LayoutNode[]): { text: string; weights: number[] } {
  const parts: string[] = []
  const weights = new Set<number>([400])
  const visit = (n: LayoutNode): void => {
    switch (n.type) {
      case 'text':
        parts.push(n.text)
        weights.add(n.weight ?? 400)
        break
      case 'bigNumber':
        parts.push(String(n.value), n.unit?.text ?? '')
        weights.add(n.weight ?? 900)
        if (n.unit) weights.add(n.unit.weight ?? 400)
        break
      case 'pill':
        parts.push(n.text)
        weights.add(n.weight ?? 700)
        break
      case 'axisSliders':
        for (const r of n.rows) parts.push(r.left, r.right)
        break
      case 'statRow':
        for (const i of n.items) parts.push(i.value, i.unit ?? '', i.label)
        weights.add(n.weight ?? 900)
        break
      case 'logo':
        parts.push(n.text)
        weights.add(700)
        break
      case 'safeAreaGuide':
        parts.push(n.label ?? '')
        break
      case 'stack':
        n.children.forEach(visit)
        break
      default:
        break
    }
  }
  nodes.forEach(visit)
  return { text: parts.join(' '), weights: [...weights] }
}

function alignedX(align: Align, x: number, width: number, lineWidth: number): number {
  if (align === 'center') return x + (width - lineWidth) / 2
  if (align === 'right') return x + width - lineWidth
  return x
}

function setFont(env: DrawEnv, weight: number, size: number): void {
  env.ctx.font = fontString(env.fonts, weight, size)
  env.ctx.textBaseline = 'alphabetic'
  // Tabular figures where the engine supports it (Chrome); harmless elsewhere.
  if ('fontVariantNumeric' in env.ctx) {
    ;(env.ctx as { fontVariantNumeric?: string }).fontVariantNumeric = 'tabular-nums'
  }
}

/** Baseline offset from the top of a line box. */
const ascent = (size: number, lineHeight: number): number => size * (0.88 + (lineHeight - 1.2) / 2)

/** Draws one node; returns its bottom edge (px). */
function drawNode(env: DrawEnv, n: LayoutNode, top: number): number {
  const { ctx } = env
  switch (n.type) {
    case 'text': {
      const lh = n.lineHeight ?? 1.4
      const spacing = n.letterSpacing ?? 0
      setFont(env, n.weight ?? 400, n.size)
      const measure = measurer(ctx, spacing)
      const { lines } = wrapText(n.text, measure, {
        maxWidth: n.width,
        maxLines: n.maxLines,
        clauseBreak: n.clauseBreak,
      })
      ctx.fillStyle = paintCss(n.color)
      lines.forEach((line, i) => {
        const lx = alignedX(n.align ?? 'left', n.x, n.width, measure(line) - spacing)
        fillSpacedText(ctx, line, lx, top + i * n.size * lh + ascent(n.size, lh), spacing)
      })
      return top + lines.length * n.size * lh
    }
    case 'bigNumber': {
      const text =
        typeof n.value === 'number' ? new Intl.NumberFormat('en-US').format(n.value) : n.value
      const spacing = n.letterSpacing ?? 0
      setFont(env, n.weight ?? 900, n.size)
      const measure = measurer(ctx, spacing)
      const w = measure(text) - spacing
      const align = n.align ?? 'left'
      const baseline = top + n.size * 0.86
      ctx.fillStyle = paintCss(n.color)
      if (n.unit?.placement === 'after') {
        const unitGap = n.unit.size * 0.3
        setFont(env, n.unit.weight ?? 400, n.unit.size)
        const uw = ctx.measureText(n.unit.text).width
        const x = alignedX(align, n.x, n.width, w + unitGap + uw)
        setFont(env, n.weight ?? 900, n.size)
        fillSpacedText(ctx, text, x, baseline, spacing)
        setFont(env, n.unit.weight ?? 400, n.unit.size)
        ctx.fillStyle = paintCss(n.unit.color ?? n.color)
        ctx.fillText(n.unit.text, x + w + unitGap, baseline)
        return top + n.size
      }
      fillSpacedText(ctx, text, alignedX(align, n.x, n.width, w), baseline, spacing)
      if (!n.unit) return top + n.size
      setFont(env, n.unit.weight ?? 400, n.unit.size)
      ctx.fillStyle = paintCss(n.unit.color ?? n.color)
      const uw = ctx.measureText(n.unit.text).width
      const uTop = top + n.size * 0.98
      ctx.fillText(n.unit.text, alignedX(align, n.x, n.width, uw), uTop + n.unit.size * 0.88)
      return uTop + n.unit.size * 1.2
    }
    case 'pill': {
      const h = n.height ?? n.size * 2
      const pad = n.paddingX ?? n.size * 0.9
      setFont(env, n.weight ?? 700, n.size)
      const tw = ctx.measureText(n.text).width
      const w = tw + pad * 2
      const x = n.align === 'right' ? n.x - w : n.x
      ctx.beginPath()
      ctx.roundRect(x, top, w, h, h / 2)
      if (n.filled) {
        ctx.fillStyle = paintCss(n.color)
        ctx.fill()
        ctx.fillStyle = paintCss('navy')
      } else {
        ctx.lineWidth = Math.max(2, n.size * 0.1)
        ctx.strokeStyle = paintCss(n.color)
        ctx.stroke()
        ctx.fillStyle = paintCss(n.color)
      }
      ctx.fillText(n.text, x + pad, top + h / 2 + n.size * 0.36)
      return top + h
    }
    case 'axisSliders': {
      const rh = n.rowHeight ?? n.labelSize * 3.2
      const color = paintCss(n.color)
      setFont(env, 400, n.labelSize)
      n.rows.forEach((row, i) => {
        const y = top + i * rh
        ctx.fillStyle = paintCss({ color: 'cream', alpha: 0.85 })
        ctx.textAlign = 'left'
        ctx.fillText(row.left, n.x, y + n.labelSize)
        ctx.textAlign = 'right'
        ctx.fillText(row.right, n.x + n.width, y + n.labelSize)
        ctx.textAlign = 'left'
        const trackY = y + n.labelSize * 1.9
        ctx.fillStyle = paintCss({ color: 'cream', alpha: 0.25 })
        ctx.fillRect(n.x, trackY - 1.5, n.width, 3)
        ctx.fillStyle = color
        const v = Math.min(1, Math.max(0, row.value))
        ctx.beginPath()
        ctx.arc(n.x + v * n.width, trackY, n.labelSize * 0.45, 0, Math.PI * 2)
        ctx.fill()
      })
      return top + n.rows.length * rh
    }
    case 'statRow': {
      const count = n.items.length
      const colW = n.width / Math.max(1, count)
      const labelGap = n.gap ?? n.labelSize * 0.6
      const baseline = top + n.valueSize * 0.86
      n.items.forEach((item, i) => {
        const cx = n.x + colW * i + colW / 2
        setFont(env, n.weight ?? 900, n.valueSize)
        const vw = ctx.measureText(item.value).width
        const unitSize = n.valueSize * 0.72
        let uw = 0
        if (item.unit) {
          setFont(env, n.weight ?? 900, unitSize)
          uw = ctx.measureText(item.unit).width + n.valueSize * 0.2
        }
        const vx = cx - (vw + uw) / 2
        setFont(env, n.weight ?? 900, n.valueSize)
        ctx.fillStyle = paintCss(item.color ?? n.color)
        ctx.fillText(item.value, vx, baseline)
        if (item.unit) {
          setFont(env, n.weight ?? 900, unitSize)
          ctx.fillText(item.unit, vx + vw + n.valueSize * 0.2, baseline)
        }
        setFont(env, 400, n.labelSize)
        ctx.fillStyle = paintCss(n.labelColor ?? { color: 'cream', alpha: 0.85 })
        const measure = measurer(ctx, 0)
        const label = wrapText(item.label, measure, { maxWidth: colW - 8, maxLines: 1 }).lines[0]!
        ctx.fillText(label, cx - measure(label) / 2, baseline + labelGap + n.labelSize)
      })
      return baseline + labelGap + n.labelSize * 1.3
    }
    case 'qr': {
      const qr = qrcode(0, 'M')
      qr.addData(n.data)
      qr.make()
      const count = qr.getModuleCount()
      const margin = n.margin ?? 2
      const cell = n.size / (count + margin * 2)
      ctx.fillStyle = paintCss(n.bg ?? 'cream')
      ctx.beginPath()
      ctx.roundRect(n.x, top, n.size, n.size, n.radius ?? cell * 1.5)
      ctx.fill()
      ctx.fillStyle = paintCss(n.fg ?? 'navy')
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (!qr.isDark(r, c)) continue
          // Integer-snapped cells so neighbouring modules leave no hairline gaps.
          const x0 = Math.round(n.x + (c + margin) * cell)
          const y0 = Math.round(top + (r + margin) * cell)
          const x1 = Math.round(n.x + (c + margin + 1) * cell)
          const y1 = Math.round(top + (r + margin + 1) * cell)
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
        }
      }
      return top + n.size
    }
    case 'divider': {
      const t = n.thickness ?? 2
      ctx.fillStyle = paintCss(n.color ?? { color: 'cream', alpha: 0.3 })
      ctx.fillRect(n.x, top, n.width, t)
      return top + t
    }
    case 'logo': {
      const spacing = n.letterSpacing ?? n.size * 0.12
      let x = n.x
      if (n.image) {
        const h = n.size * 1.3
        ctx.drawImage(n.image, x, top + (n.size - h) / 2, h, h)
        x += h + n.size * 0.5
      }
      setFont(env, 700, n.size)
      ctx.fillStyle = paintCss(n.color)
      fillSpacedText(ctx, n.text, x, top + n.size * 0.86, spacing)
      return top + n.size
    }
    case 'safeAreaGuide': {
      if (!env.debug) return top
      ctx.save()
      ctx.strokeStyle = paintCss(n.color ?? { color: 'cream', alpha: 0.5 })
      ctx.lineWidth = 2
      ctx.setLineDash([12, 10])
      for (const y of [n.top, env.height - n.bottom]) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(env.width, y)
        ctx.stroke()
      }
      if (n.label) {
        setFont(env, 400, 22)
        ctx.fillStyle = paintCss(n.color ?? { color: 'cream', alpha: 0.5 })
        ctx.textAlign = 'right'
        ctx.fillText(n.label, env.width - 24, n.top + 30)
        ctx.fillText(n.label, env.width - 24, env.height - n.bottom + 30)
        ctx.textAlign = 'left'
      }
      ctx.restore()
      return top
    }
    case 'box': {
      const r = n.radius ?? 24
      ctx.beginPath()
      ctx.roundRect(n.x, top, n.width, n.height, r)
      if (n.fill) {
        ctx.fillStyle = paintCss(n.fill)
        ctx.fill()
      }
      if (n.stroke) {
        ctx.lineWidth = n.lineWidth ?? 2
        ctx.strokeStyle = paintCss(n.stroke)
        ctx.stroke()
      }
      return top + n.height
    }
    case 'miniBars': {
      const count = n.values.length
      if (count === 0) return top + n.height
      const gap = n.gap ?? 8
      const barW = Math.max(4, (n.width - gap * (count - 1)) / count)
      const max = Math.max(1, ...n.values)
      const r = n.radius ?? Math.min(6, barW / 2)
      for (let i = 0; i < count; i++) {
        const v = Math.max(0, n.values[i] ?? 0)
        const h = Math.max(v > 0 ? 8 : 4, (v / max) * n.height)
        const x = n.x + i * (barW + gap)
        const y = top + n.height - h
        ctx.fillStyle = paintCss(
          i === n.highlight ? (n.highlightColor ?? 'cream') : (n.color ?? { color: 'cream', alpha: 0.4 }),
        )
        ctx.beginPath()
        ctx.roundRect(x, y, barW, h, r)
        ctx.fill()
      }
      return top + n.height
    }
    case 'segmentBar': {
      const total = n.segments.reduce((s, seg) => s + Math.max(0, seg.weight), 0)
      if (total <= 0) return top + n.height
      const gap = n.gap ?? 4
      const r = n.radius ?? n.height / 2
      const avail = Math.max(1, n.width - gap * Math.max(0, n.segments.length - 1))
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(n.x, top, n.width, n.height, r)
      ctx.clip()
      let x = n.x
      for (let i = 0; i < n.segments.length; i++) {
        const seg = n.segments[i]!
        const w =
          i === n.segments.length - 1
            ? Math.max(0, n.x + n.width - x)
            : Math.max(4, (Math.max(0, seg.weight) / total) * avail)
        ctx.fillStyle = paintCss(seg.color)
        ctx.fillRect(x, top, w, n.height)
        x += w + gap
      }
      ctx.restore()
      return top + n.height
    }
    case 'stack': {
      let y = top
      for (const child of n.children) {
        y = drawNode(
          env,
          {
            ...child,
            x: child.type === 'safeAreaGuide' ? 0 : n.x + ('x' in child ? child.x : 0),
          } as LayoutNode,
          y + ('y' in child ? child.y : 0),
        )
      }
      return y
    }
  }
}

/** Feathered navy scrims under text: the "image under text dims itself" rule. */
export function drawScrims(env: DrawEnv, scrims: readonly Scrim[]): void {
  const { ctx, width, height } = env
  for (const s of scrims) {
    const x = s.x * width
    const y = s.y * height
    const w = s.width * width
    const h = s.height * height
    const strength = s.strength ?? 0.55
    const feather = Math.min(w, h) * 0.35
    // Vertical feather: transparent -> strength -> transparent.
    const grad = ctx.createLinearGradient(0, y, 0, y + h)
    const edge = Math.min(0.49, feather / h)
    grad.addColorStop(0, paintCss({ color: 'navy', alpha: 0 }))
    grad.addColorStop(edge, paintCss({ color: 'navy', alpha: strength }))
    grad.addColorStop(1 - edge, paintCss({ color: 'navy', alpha: strength }))
    grad.addColorStop(1, paintCss({ color: 'navy', alpha: 0 }))
    ctx.fillStyle = grad
    ctx.fillRect(x, y, w, h)
  }
}

/** Paints a layout's nodes (scrims are drawn separately, before). */
export function drawLayout(env: DrawEnv, nodes: readonly LayoutNode[]): void {
  const { ctx } = env
  ctx.save()
  ctx.textAlign = 'left'
  for (const n of nodes) drawNode(env, n, n.type === 'safeAreaGuide' ? 0 : n.y)
  ctx.restore()
}
