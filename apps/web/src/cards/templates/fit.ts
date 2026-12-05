import { currentFontPlan, fontString, wrapText } from '@/cards/compositor'
import { measurer } from '@/cards/compositor/text'

import { estimateEm } from './format'

// Fitting user text (questions, verdicts, celebrity names) into a fixed box
// without cutting it: step the size down until the text wraps into the lines
// the box allows. Inside `draw` the compositor's own font is active, so text is
// measured and wrapped exactly as it will be drawn (same wrapText, same
// measurer); outside it (scrim and font-preload passes) an estimate is used.
//
// Minimum sizes per use and format (card px, 1080 wide; documented in README.md):
//   C quote / question   9:16 ≥ 30, 4:5 ≥ 28
//   A celebrity name     9:16 ≥ 56, 4:5 ≥ 50

export interface FitSpec {
  /** Sizes to try, largest first. The last is the minimum readable size. */
  sizes: readonly number[]
  width: number
  /** Height of the box in px; with lineHeight it caps the lines. */
  height: number
  /** Never more lines than this. */
  maxLines: number
  weight: number
  lineHeight: number
  letterSpacing?: number
  clauseBreak?: number
}

export interface Fit {
  size: number
  /** Lines the text wraps to at `size`. */
  lines: number
  /** Lines the box allows at `size` (use as the node's maxLines). */
  maxLines: number
  /** True only when even the minimum size cannot hold the text. */
  truncated: boolean
  measured: boolean
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
let scratch: Ctx | null | undefined

function measuringContext(): Ctx | null {
  if (scratch !== undefined) return scratch
  try {
    scratch =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(8, 8).getContext('2d')
        : typeof document !== 'undefined'
          ? document.createElement('canvas').getContext('2d')
          : null
  } catch {
    scratch = null
  }
  return scratch
}

function activePlan() {
  try {
    return currentFontPlan()
  } catch {
    return null
  }
}

/** Fit results of the layouts drawn since the last reset (lab harness / e2e). */
const report: { text: string; fit: Fit }[] = []
export function takeFitReport(): { text: string; fit: Fit }[] {
  return report.splice(0, report.length)
}

export function fitText(text: string, spec: FitSpec): Fit {
  const plan = activePlan()
  const ctx = plan ? measuringContext() : null
  const allowed = (size: number) =>
    Math.max(1, Math.min(spec.maxLines, Math.floor(spec.height / (size * spec.lineHeight))))
  const linesAt = (size: number): number => {
    if (plan && ctx) {
      ctx.font = fontString(plan, spec.weight, size)
      return wrapText(text, measurer(ctx, spec.letterSpacing ?? 0), {
        maxWidth: spec.width,
        clauseBreak: spec.clauseBreak,
      }).lines.length
    }
    // Estimate, with slack for clause breaks and 禁則.
    const em = estimateEm(text) * 1.12 + graphemeSpacing(text, spec.letterSpacing ?? 0, size)
    return Math.max(1, Math.ceil((em * size) / spec.width))
  }
  let fit: Fit | null = null
  for (const size of spec.sizes) {
    const lines = linesAt(size)
    if (lines <= allowed(size)) {
      fit = { size, lines, maxLines: allowed(size), truncated: false, measured: !!(plan && ctx) }
      break
    }
  }
  if (!fit) {
    const size = spec.sizes[spec.sizes.length - 1]!
    fit = {
      size,
      lines: linesAt(size),
      maxLines: allowed(size),
      truncated: true,
      measured: !!(plan && ctx),
    }
  }
  if (fit.measured) report.push({ text, fit })
  return fit
}

function graphemeSpacing(text: string, spacing: number, size: number): number {
  return spacing ? (Array.from(text).length * spacing) / size : 0
}

/** Sizes from `max` down to `min` in steps of `step`. */
export function sizeSteps(max: number, min: number, step = 2): number[] {
  const out: number[] = []
  for (let s = max; s > min; s -= step) out.push(s)
  out.push(min)
  return out
}
