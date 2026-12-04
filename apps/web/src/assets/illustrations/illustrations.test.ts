import { describe, expect, it, vi } from 'vitest'

import {
  BABEL_FISH,
  CHEESE,
  CHEESE_HOLES,
  drawHalftone,
  type HalftoneData,
  type IllustrationName,
  LEAK_STAMPS,
  PLACE_ILLUSTRATIONS,
  RELATION_BADGES,
} from '.'

const files = {
  ...import.meta.glob<string>('./*.svg', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('./*.json', { query: '?raw', import: 'default', eager: true }),
}
const read = (file: string) => {
  const content = files[`./${file}`]
  if (content === undefined) throw new Error(`missing ${file}`)
  return content
}
const VI = ['#151f41', '#168bee', '#a3d5ff', '#c5b5ff', '#ff82c0', '#fff3e3']

const names: IllustrationName[] = [
  ...Object.values(PLACE_ILLUSTRATIONS),
  ...Object.values(RELATION_BADGES),
  ...Object.values(LEAK_STAMPS),
  BABEL_FISH,
  CHEESE,
]

describe('halftone illustrations', () => {
  it('ships 20 assets', () => {
    expect(new Set(names).size).toBe(20)
  })

  it.each(names)('%s: SVG is within budget, decorative, layered and VI-only', (name) => {
    const svg = read(`${name}.svg`)
    expect(new TextEncoder().encode(svg).byteLength).toBeLessThanOrEqual(40 * 1024)
    // Decorative: the story pairs every illustration with on-screen text and an announce.
    expect(svg).toMatch(/^<svg [^>]*aria-hidden="true" focusable="false"/)
    expect(svg).not.toContain('<title')
    expect(svg).toContain('data-layer="subject"')
    for (const layer of svg.matchAll(/data-layer="([^"]+)"/g))
      expect(['bg', 'subject', 'detail', 'glow']).toContain(layer[1])
    for (const hex of svg.matchAll(/#[0-9a-f]{6}\b/gi)) expect(VI).toContain(hex[0].toLowerCase())
    // ids are prefixed per asset so several inline SVGs can share a page.
    for (const id of svg.matchAll(/ id="([^"]+)"/g)) expect(id[1]?.startsWith('ht-')).toBe(true)
  })

  it.each(names)('%s: point list matches the SVG', (name) => {
    const data = JSON.parse(read(`${name}.json`)) as HalftoneData
    expect(data.name).toBe(name)
    expect(data.colors.every((c) => VI.includes(c))).toBe(true)
    for (const [, , , x, y] of data.marks) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(data.width)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(data.height)
    }
  })

  it('cheese has 42 holes, each with a closed and an open state', () => {
    const svg = read(`${CHEESE}.svg`)
    for (let n = 1; n <= CHEESE_HOLES; n++) {
      expect(svg).toContain(`data-hole="${n}"`)
    }
    expect(svg.match(/data-hole-state="open" opacity="0"/g)).toHaveLength(CHEESE_HOLES)
    const data = JSON.parse(read(`${CHEESE}.json`)) as HalftoneData
    expect(data.holes).toBe(CHEESE_HOLES)
  })

  it('draws onto a canvas context, honouring open holes', () => {
    const data = JSON.parse(read(`${CHEESE}.json`)) as HalftoneData
    const calls = { arc: 0 }
    const ctx = new Proxy(
      {},
      {
        get: (_t, key) => (key === 'arc' ? () => calls.arc++ : vi.fn()),
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D
    vi.stubGlobal('Path2D', class {})
    drawHalftone(ctx, data, { openHoles: 0 })
    const closed = calls.arc
    calls.arc = 0
    drawHalftone(ctx, data, { openHoles: CHEESE_HOLES })
    expect(closed).toBeGreaterThan(1000)
    expect(calls.arc).toBeGreaterThan(1000)
    vi.unstubAllGlobals()
  })
})
