import { describe, expect, it } from 'vitest'

import type { DimRect } from './gl-core'
import {
  legacyDim,
  MASK_FEATHER,
  MASK_PAD,
  MASK_TEXEL,
  type MaskInput,
  MaskSource,
  maskSize,
  mergeQuietRects,
  padRect,
  QUIET_IN_MS,
  QUIET_OUT_MS,
  QuietTween,
  rasterizeMask,
} from './mask'

const W = 400
const H = 800
const at = (img: ReturnType<typeof rasterizeMask>, x: number, y: number, ch: 0 | 1 = 0) => {
  const col = Math.floor(x / (W / img.cols))
  const row = Math.floor(y / (H / img.rows))
  return img.data[(row * img.cols + col) * 2 + ch]!
}

describe('padRect', () => {
  it('grows a rect by the padding on every side', () => {
    expect(padRect({ x: 10, y: 20, width: 100, height: 30 }, 12)).toEqual({
      x: -2,
      y: 8,
      width: 124,
      height: 54,
    })
  })
})

describe('mergeQuietRects', () => {
  it('merges stacked lines of one paragraph into one rect', () => {
    const merged = mergeQuietRects([
      { x: 20, y: 100, width: 300, height: 20, strength: 1 },
      { x: 20, y: 124, width: 280, height: 20, strength: 1 },
    ])
    expect(merged).toEqual([{ x: 20, y: 100, width: 300, height: 44, strength: 1 }])
  })

  it('keeps an L-shape apart: the bounding box would cover empty space', () => {
    const merged = mergeQuietRects([
      { x: 0, y: 0, width: 300, height: 20, strength: 1 },
      { x: 0, y: 24, width: 20, height: 300, strength: 1 },
    ])
    expect(merged).toHaveLength(2)
  })

  it('never merges different strengths, and drops empty rects', () => {
    const merged = mergeQuietRects([
      { x: 0, y: 0, width: 100, height: 20, strength: 1 },
      { x: 0, y: 22, width: 100, height: 20, strength: 0.5 },
      { x: 0, y: 0, width: 0, height: 20, strength: 1 },
      { x: 0, y: 0, width: 10, height: 20, strength: 0 },
    ])
    expect(merged).toHaveLength(2)
  })

  it('leaves far-apart rects alone', () => {
    const merged = mergeQuietRects([
      { x: 0, y: 0, width: 100, height: 20, strength: 1 },
      { x: 0, y: 200, width: 100, height: 20, strength: 1 },
    ])
    expect(merged).toHaveLength(2)
  })
})

describe('rasterizeMask', () => {
  const box = { x: 100, y: 300, width: 200, height: 40, strength: 1 }
  const img = rasterizeMask({ width: W, height: H, quiet: [box], dim: [] })

  it('skips a zone wholly off the frame (a slide scrolled aside) instead of throwing', () => {
    const aside = [
      { x: -W - 400, y: 300, width: 200, height: 40, strength: 1 },
      { x: W + 400, y: 300, width: 200, height: 40, strength: 1 },
      { x: 100, y: H + 400, width: 200, height: 40, strength: 1 },
    ]
    const off = rasterizeMask({ width: W, height: H, quiet: aside, dim: [] })
    expect(off.data.every((v) => v === 0)).toBe(true)
  })

  it('is about one texel per 4 CSS px', () => {
    expect(img.cols).toBe(W / MASK_TEXEL)
    expect(img.rows).toBe(H / MASK_TEXEL)
  })

  it('is fully quiet over the box and its padding', () => {
    expect(at(img, 200, 320)).toBe(255)
    expect(at(img, box.x - MASK_PAD + 2, 320)).toBe(255)
    expect(at(img, 200, box.y + box.height + MASK_PAD - 2)).toBe(255)
  })

  it('feathers over at least 16 px beyond the padding, then nothing', () => {
    const edge = box.y + box.height + MASK_PAD
    const mid = at(img, 200, edge + MASK_FEATHER / 2)
    expect(mid).toBeGreaterThan(30)
    expect(mid).toBeLessThan(225)
    expect(MASK_FEATHER).toBeGreaterThanOrEqual(16)
    expect(at(img, 200, edge + MASK_FEATHER + 4)).toBe(0)
    expect(at(img, 20, 20)).toBe(0)
  })

  it('scales the zone by its strength and leaves the story channel alone', () => {
    const half = rasterizeMask({ width: W, height: H, quiet: [{ ...box, strength: 0.5 }], dim: [] })
    expect(at(half, 200, 320)).toBe(128)
    expect(at(img, 200, 320, 1)).toBe(0)
  })

  it('has no limit on the number of zones', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      x: 10,
      y: i * 26,
      width: 20,
      height: 10,
      strength: 1,
    }))
    const m = rasterizeMask({ width: W, height: H, quiet: many, dim: [] })
    expect(at(m, 20, 29 * 26 + 5)).toBe(255)
  })
})

describe('setDimRects compatibility (story channel)', () => {
  /** The old four-rect uniform dim, as the GLSL computed it in GL uv (y up). */
  function glslDimMask(rects: DimRect[], u: number, vUp: number): number {
    const ss = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    let m = 0
    for (const r of rects.slice(0, 4)) {
      const x0 = r.x
      const y0 = 1 - (r.y + r.height)
      const x1 = r.x + r.width
      const y1 = 1 - r.y
      const f = 0.035
      const a = [ss(x0 - f, x0 + f, u), ss(y0 - f, y0 + f, vUp)]
      const b = [1 - ss(x1 - f, x1 + f, u), 1 - ss(y1 - f, y1 + f, vUp)]
      m = Math.max(m, a[0]! * a[1]! * b[0]! * b[1]! * Math.min(1, Math.max(0, r.strength ?? 1)))
    }
    return m
  }

  const ZONES: DimRect[] = [
    { x: 0, y: 0.12, width: 1, height: 0.13, strength: 0.6 },
    { x: 0, y: 0.24, width: 1, height: 0.36, strength: 0.55 },
    { x: 0.1, y: 0.6, width: 0.7, height: 0.18, strength: 0.55 },
    { x: 0, y: 0.78, width: 1, height: 0.08 },
  ]

  it('stores the old falloff and strengths at every texel centre (within one 8-bit step)', () => {
    const img = rasterizeMask({ width: W, height: H, quiet: [], dim: ZONES })
    let worst = 0
    for (let row = 0; row < img.rows; row++) {
      for (let col = 0; col < img.cols; col++) {
        const u = (col + 0.5) / img.cols
        const v = (row + 0.5) / img.rows
        const want = glslDimMask(ZONES, u, 1 - v)
        const got = img.data[(row * img.cols + col) * 2 + 1]! / 255
        worst = Math.max(worst, Math.abs(want - got))
      }
    }
    expect(worst).toBeLessThanOrEqual(0.5 / 255 + 1e-9)
  })

  it('legacyDim matches the GLSL for one rect', () => {
    for (const [u, v] of [
      [0.5, 0.18],
      [0.02, 0.3],
      [0.81, 0.7],
    ] as const) {
      expect(legacyDim(ZONES[2]!, u, v)).toBeCloseTo(glslDimMask([ZONES[2]!], u, 1 - v), 9)
    }
  })

  it('takes more than four rects now', () => {
    const five: DimRect[] = Array.from({ length: 5 }, (_, i) => ({
      x: 0,
      y: i * 0.2,
      width: 0.2,
      height: 0.1,
    }))
    const img = rasterizeMask({ width: W, height: H, quiet: [], dim: five })
    expect(at(img, 40, 0.85 * H, 1)).toBe(255)
  })
})

describe('MaskSource', () => {
  const input = {
    width: W,
    height: H,
    quiet: [{ x: 10, y: 10, width: 100, height: 20, strength: 1 }],
    dim: [] as DimRect[],
  }

  it('rebuilds only when the rects change', () => {
    const m = new MaskSource()
    expect(m.update(input)).toBe(true)
    const v = m.version
    const image = m.image
    expect(m.update({ ...input, quiet: input.quiet.map((r) => ({ ...r })) })).toBe(false)
    // Sub-pixel jitter (scroll rounding) is not a change.
    expect(m.update({ ...input, quiet: [{ ...input.quiet[0]!, y: 10.4 }] })).toBe(false)
    expect(m.version).toBe(v)
    expect(m.image).toBe(image)
    expect(m.update({ ...input, quiet: [{ ...input.quiet[0]!, y: 40 }] })).toBe(true)
    expect(m.version).toBe(v + 1)
    expect(m.update({ ...input, quiet: [], dim: [{ x: 0, y: 0, width: 1, height: 0.2 }] })).toBe(
      true,
    )
    expect(
      m.update({ ...input, width: 500, quiet: [], dim: [{ x: 0, y: 0, width: 1, height: 0.2 }] }),
    ).toBe(true)
  })

  it('does not depend on the order the rects come in', () => {
    const a = { x: 0, y: 0, width: 10, height: 10, strength: 1 }
    const b = { x: 50, y: 50, width: 10, height: 10, strength: 1 }
    const m = new MaskSource()
    m.update({ ...input, quiet: [a, b] })
    expect(m.update({ ...input, quiet: [b, a] })).toBe(false)
  })
})

describe('QuietTween', () => {
  const el = {}
  const rect = { x: 0, y: 0, width: 100, height: 20 }

  it('fades a new zone in over QUIET_IN_MS and an old one out over QUIET_OUT_MS, in place', () => {
    const t = new QuietTween()
    expect(t.set([{ key: el, rect, strength: 1 }])).toBe(true)
    expect(t.rects()).toEqual([])
    t.step(QUIET_IN_MS / 2)
    expect(t.rects()[0]!.strength).toBeCloseTo(0.5, 5)
    expect(t.animating).toBe(true)
    t.step(QUIET_IN_MS)
    expect(t.rects()[0]!.strength).toBe(1)
    expect(t.animating).toBe(false)

    // Moving is not a membership change and follows at once.
    expect(t.set([{ key: el, rect: { ...rect, y: 50 }, strength: 1 }])).toBe(false)
    expect(t.rects()[0]!.y).toBe(50)

    expect(t.set([])).toBe(true)
    t.step(QUIET_OUT_MS / 2)
    expect(t.rects()[0]!.y).toBe(50)
    expect(t.rects()[0]!.strength).toBeCloseTo(0.5, 5)
    t.step(QUIET_OUT_MS)
    expect(t.rects()).toEqual([])
  })

  it('snaps on an infinite step (stills, reduced motion)', () => {
    const t = new QuietTween()
    t.set([{ key: el, rect, strength: 0.8 }])
    t.step(Infinity)
    expect(t.rects()[0]!.strength).toBeCloseTo(0.8, 9)
  })
})

describe('rasterizeMask against its per-texel definition (P3: the loop was optimized)', () => {
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  /** The mask's quiet channel as first written: hypot and smoothstep for every texel. */
  function reference(input: MaskInput): Uint8Array {
    const { cols, rows } = maskSize(input.width, input.height)
    const data = new Uint8Array(cols * rows * 2)
    const sx = input.width / cols
    const sy = input.height / rows
    for (const raw of mergeQuietRects(input.quiet)) {
      const r = padRect(raw, MASK_PAD)
      const s = Math.min(1, Math.max(0, raw.strength))
      for (let row = 0; row < rows; row++) {
        const dy = Math.abs((row + 0.5) * sy - (r.y + r.height / 2)) - r.height / 2
        for (let col = 0; col < cols; col++) {
          const dx = Math.abs((col + 0.5) * sx - (r.x + r.width / 2)) - r.width / 2
          const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0))
          const b = Math.round(s * (1 - smooth(0, MASK_FEATHER, d)) * 255)
          const i = (row * cols + col) * 2
          if (b > data[i]!) data[i] = b
        }
      }
    }
    return data
  }

  it('gives the same bytes on phone-sized frames with overlapping, merged and edge rects', () => {
    let seed = 42
    const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
    for (const [width, height] of [
      [390, 844],
      [412, 839],
      [1280, 720],
    ] as const) {
      const quiet = Array.from({ length: 14 }, () => ({
        x: rand() * width - 20,
        y: rand() * height - 20,
        width: 20 + rand() * width * 0.8,
        height: 10 + rand() * 120,
        strength: rand() < 0.3 ? 1 : 0.2 + rand() * 0.8,
      }))
      const input = { width, height, quiet, dim: [] }
      const got = rasterizeMask(input).data
      const want = reference(input)
      let off = 0
      for (let i = 0; i < want.length; i += 2) if (got[i] !== want[i]) off += 1
      expect(off).toBe(0)
    }
  })
})
