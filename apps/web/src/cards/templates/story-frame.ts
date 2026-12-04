import type { Act } from '@unwrapped/model'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fitSize } from './format'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx } from './frame'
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
}

const ACT_COLOR = { 1: 'orbit', 2: 'lavender', 3: 'signal' } as const

export const storyFrameTemplate = defineLayoutTemplate<'story'>({
  kind: 'story',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const raw = readData<Partial<StoryFrameData>>(spec)
    const d: StoryFrameData = {
      act: raw.act ?? 0,
      kicker: raw.kicker ?? null,
      hero: raw.hero ?? '',
      heroUnit: raw.heroUnit ?? null,
      support: raw.support ?? [],
      clue: raw.clue ?? null,
      badge: raw.badge ?? null,
      meter: raw.meter ?? null,
    }
    const g = geometry(size)
    const tag = actName(d.act)
    const color = d.act === 0 ? 'cream' : ACT_COLOR[d.act]
    // Zones on 1920 (storyboard §0.1); 4:5 keeps Z1-Z3 and drops Z4.
    const z1 = by(g, 0.13 * 1920 + 40, 150)
    const z2 = by(g, 0.24 * 1920, 250)
    const z2h = by(g, 0.36 * 1920, 560)
    const z3 = by(g, 0.6 * 1920 + 20, 840)
    const heroSize = fitSize(
      d.hero + (d.heroUnit ? ` ${d.heroUnit}` : ''),
      INNER,
      by(g, 180, 150),
      56,
    )
    const heroTop = z2 + z2h / 2 - heroSize * 0.6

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
    if (d.badge)
      nodes.push({
        type: 'pill',
        x: MX,
        y,
        text: d.badge,
        size: 30,
        height: 64,
        color,
      })
    const supportStep = by(g, 58, 52)
    const support = d.support.slice(0, by(g, 4, 3))
    support.forEach((line, i) =>
      nodes.push({
        type: 'text',
        x: MX,
        y: z3 + i * supportStep,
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
    nodes.push(...footer(g, 'short'))
    return {
      scrims: [
        scrimPx(g, z1 - 30, z3 + support.length * supportStep + 30 - (z1 - 30), 0.45),
        footerScrim(g),
      ],
      nodes,
    }
  },
})
