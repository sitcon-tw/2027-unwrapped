import type { Act, CardSize } from '@unwrapped/model'

import {
  drawHalftone,
  type HalftoneData,
  type IllustrationName,
  loadIllustrationData,
} from '@/assets/illustrations'
import { defineLayoutTemplate, type LayoutNode, type LayoutTemplate } from '@/cards/compositor'

import { readData } from './data'
import { fitSize } from './format'
import { backedPill, by, footer, footerScrim, geometry, header, INNER, MX, scrimPx } from './frame'
import { actName } from './labels'

/**
 * The story share frame (storyboard §0.4): a story's last frame as `kicker` (Z1), `hero` (Z2),
 * `support` (Z3) and `clue` (Z4), inside the shared brand / footer frame. Stories build it
 * with `storyFrame()` in `stories/common/share.ts` and return it from `shareFrame`.
 */
export interface StoryFrameData {
  act: Act
  kicker: string | null
  hero: string
  heroUnit: string | null
  support: string[]
  clue: string | null
  badge: string | null
  /** 0..1 filled bar (the prologue at 100%); null for none. */
  meter: number | null
  /** The page's illustration (E1 halftone), drawn in the art slot; null for none. */
  illustration: IllustrationName | null
  /** Cheese only: holes 1..n open. */
  illustrationHoles: number | null
}

/**
 * The art slot per format: a square centred under the kicker (Z1 holds at most two kicker
 * lines and ends above it); the hero, badge and support move below it. Nothing else is ever
 * drawn inside it.
 */
export function artSlot(size: CardSize): { x: number; y: number; size: number } {
  const side = size === '9x16' ? 420 : 290
  return { x: (1080 - side) / 2, y: size === '9x16' ? 440 : 268, size: side }
}

const ART: Map<IllustrationName, HalftoneData> = new Map()

function readFrame(raw: Partial<StoryFrameData>): StoryFrameData {
  return {
    act: raw.act ?? 0,
    kicker: raw.kicker ?? null,
    hero: raw.hero ?? '',
    heroUnit: raw.heroUnit ?? null,
    support: raw.support ?? [],
    clue: raw.clue ?? null,
    badge: raw.badge ?? null,
    meter: raw.meter ?? null,
    illustration: raw.illustration ?? null,
    illustrationHoles: raw.illustrationHoles ?? null,
  }
}

const ACT_COLOR = { 1: 'orbit', 2: 'lavender', 3: 'signal' } as const

const layoutTemplate = defineLayoutTemplate<'story'>({
  kind: 'story',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readFrame(readData<Partial<StoryFrameData>>(spec))
    const g = geometry(size)
    const tag = actName(d.act)
    const color = d.act === 0 ? 'cream' : ACT_COLOR[d.act]
    // Zones on 1920 (storyboard §0.1); 4:5 keeps Z1-Z3 and drops Z4.
    const z1 = by(g, 0.13 * 1920 + 40, 150)
    const z2 = by(g, 0.24 * 1920, 250)
    const z2h = by(g, 0.36 * 1920, 560)
    const z3 = by(g, 0.6 * 1920 + 20, 840)
    const art = d.illustration ? artSlot(size) : null
    const heroSize = fitSize(
      d.hero + (d.heroUnit ? ` ${d.heroUnit}` : ''),
      INNER,
      art ? by(g, 150, 110) : by(g, 180, 150),
      56,
    )
    // With art the hero sits right under the slot; without, centred in Z2.
    const heroTop = art ? art.y + art.size + by(g, 30, 18) : z2 + z2h / 2 - heroSize * 0.6

    const nodes: LayoutNode[] = []
    if (tag) nodes.push(...header(g, tag, color))
    else nodes.push(...header(g, '', color).filter((n) => n.type !== 'pill'))
    if (d.kicker)
      nodes.push({
        type: 'text',
        x: MX,
        y: z1,
        width: INNER,
        text: d.kicker,
        size: by(g, 44, 40),
        weight: 700,
        lineHeight: 1.35,
        maxLines: 2,
      })
    nodes.push({
      type: 'bigNumber',
      x: MX,
      y: heroTop,
      width: INNER,
      value: d.hero,
      size: heroSize,
      letterSpacing: -2,
      color: d.act === 0 ? 'cream' : ACT_COLOR[d.act],
      unit: d.heroUnit
        ? {
            text: d.heroUnit,
            size: Math.round(heroSize * 0.32),
            weight: 700,
            color: 'cream',
            placement: 'after',
          }
        : undefined,
    })
    let y = heroTop + heroSize + 30
    if (d.meter !== null) {
      const v = Math.min(1, Math.max(0, d.meter))
      nodes.push(
        {
          type: 'divider',
          x: MX,
          y,
          width: INNER,
          thickness: 10,
          color: { color: 'cream', alpha: 0.2 },
        },
        { type: 'divider', x: MX, y, width: INNER * v, thickness: 10, color },
      )
      y += 50
    }
    if (d.badge) {
      nodes.push(...backedPill({ x: MX, y, text: d.badge, size: 30, height: 64, color }))
      y += 64 + 24
    }
    // Z3, or lower when the hero block (art, meter, badge) reaches into it.
    const z3Top = Math.max(z3, y)
    const supportStep = by(g, 58, 52)
    const support = d.support.slice(0, by(g, 4, 3))
    support.forEach((line, i) =>
      nodes.push({
        type: 'text',
        x: MX,
        y: z3Top + i * supportStep,
        width: INNER,
        text: line,
        size: by(g, 36, 32),
        weight: 500,
        maxLines: 1,
      }),
    )
    if (d.clue && g.tall)
      nodes.push({
        type: 'text',
        x: MX,
        y: 1452,
        width: INNER,
        text: d.clue,
        size: 26,
        maxLines: 1,
        color: { color: 'cream', alpha: 0.4 },
      })
    nodes.push(...footer(g, 'short', spec.utmContent))
    return {
      scrims: [
        scrimPx(g, z1 - 30, z3Top + support.length * supportStep + 30 - (z1 - 30), 0.45),
        footerScrim(g),
        // The art reads on its own patch of dark sky.
        ...(art ? [scrimPx(g, art.y - 40, art.size + 80, 0.55, art.x - 60, art.size + 120)] : []),
      ],
      nodes,
    }
  },
})

/**
 * The story frame template. `prepare` loads the illustration's point list before the
 * compositor draws; a failed load rejects the render (never a frame silently without its art).
 */
export const storyFrameTemplate: LayoutTemplate<'story'> = {
  ...layoutTemplate,
  async prepare(spec) {
    const name = readFrame(readData<Partial<StoryFrameData>>(spec)).illustration
    if (!name || ART.has(name)) return
    ART.set(name, await loadIllustrationData(name))
  },
  draw(ctx, spec, size, px) {
    const d = readFrame(readData<Partial<StoryFrameData>>(spec))
    if (d.illustration) {
      const data = ART.get(d.illustration)
      if (!data) throw new Error(`story frame: illustration ${d.illustration} not prepared`)
      const slot = artSlot(size)
      const scale = Math.min(slot.size / data.width, slot.size / data.height)
      drawHalftone(ctx, data, {
        x: slot.x + (slot.size - data.width * scale) / 2,
        y: slot.y + (slot.size - data.height * scale) / 2,
        scale,
        openHoles: d.illustrationHoles ?? 0,
      })
    }
    layoutTemplate.draw(ctx, spec, size, px)
  },
}
