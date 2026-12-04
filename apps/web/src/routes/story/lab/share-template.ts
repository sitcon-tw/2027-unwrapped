/**
 * LAB ONLY: a minimal story share-frame template so C2a can export its
 * `shareFrame()` specs as PNGs for evidence. It is reached only behind
 * `__LAB__` and never ships. The real template is C6a's (cards/templates).
 *
 * It follows storyboard §0.4: the page's zones at the same heights as on
 * screen (§0.1), plus the shared brand row, act pill, footer and URL.
 */
import { act1Copy } from '@unwrapped/content/copy/act1'
import { act2Copy } from '@unwrapped/content/copy/act2'
import { act3Copy } from '@unwrapped/content/copy/act3'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { ViColor } from '@unwrapped/model'

import { defineLayoutTemplate } from '@/cards/compositor'
import type { LayoutNode } from '@/cards/compositor'

const W = 1080
const MX = 87
const INNER = W - MX * 2

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

const ACT_TAG: Record<number, { name: string; color: ViColor } | null> = {
  0: null,
  1: { name: act1Copy.actName.text, color: 'orbit' },
  2: { name: act2Copy.actName.text, color: 'lavender' },
  3: { name: act3Copy.actName.text, color: 'signal' },
}

export const labStoryTemplate = defineLayoutTemplate<'story'>({
  kind: 'story',
  sizes: ['9x16', '4x5'],
  layout(spec, size, px) {
    const d = spec.data
    const H = px.height
    const tall = size === '9x16'
    const act = typeof d.act === 'number' ? d.act : 1
    const tag = ACT_TAG[act] ?? null
    const accent: ViColor = tag?.color ?? 'cream'
    // 4:5 drops everything below Z4 and puts the brand in the top 6%.
    const y = (fraction: number) => Math.round(H * fraction)
    const brandY = tall ? y(0.09) : y(0.03)
    const z1 = tall ? y(0.15) : y(0.1)
    const z2 = tall ? y(0.27) : y(0.24)
    const z3 = tall ? y(0.6) : y(0.68)
    const z4 = y(0.8)

    const nodes: LayoutNode[] = [
      { type: 'safeAreaGuide', top: 250, bottom: 250, label: 'IG safe area' },
      { type: 'logo', x: MX, y: brandY, text: cardsCopy.brand.text, size: 32 },
    ]
    if (tag) {
      nodes.push({
        type: 'pill',
        x: W - MX,
        y: brandY - 14,
        align: 'right',
        text: tag.name,
        size: 30,
        height: 62,
        color: tag.color,
      })
    }
    const kicker = str(d.kicker)
    if (kicker) {
      nodes.push({
        type: 'text',
        x: MX,
        y: z1,
        width: INNER,
        text: kicker,
        size: 44,
        weight: 700,
        color: { color: 'cream', alpha: 0.72 },
      })
    }
    const hero = str(d.hero)
    if (hero) {
      nodes.push({
        type: 'bigNumber',
        x: MX,
        y: z2,
        width: INNER,
        value: hero,
        size: hero.length > 8 ? 110 : 200,
        weight: 900,
        color: accent,
        unit: str(d.heroUnit)
          ? { text: str(d.heroUnit)!, size: 64, weight: 900, color: 'cream', placement: 'below' }
          : undefined,
      })
    }
    if (typeof d.meter === 'number') {
      nodes.push({
        type: 'divider',
        x: MX,
        y: z2 - 60,
        width: Math.round(INNER * 0.7 * d.meter),
        thickness: 20,
        color: 'cream',
      })
    }
    const support = list(d.support)
    if (support.length > 0) {
      nodes.push({
        type: 'stack',
        x: MX,
        y: z3,
        children: support.map((text, i) => ({
          type: 'text' as const,
          x: 0,
          y: i === 0 ? 0 : 14,
          width: INNER,
          text,
          size: 48,
          weight: 700,
        })),
      })
    }
    const badge = str(d.badge)
    if (badge) {
      nodes.push({
        type: 'pill',
        x: W - MX,
        y: z3 + 200,
        align: 'right',
        text: badge,
        size: 40,
        height: 80,
        color: 'celestial',
        filled: true,
      })
    }
    const clue = str(d.clue)
    if (clue && tall) {
      nodes.push({
        type: 'text',
        x: MX,
        y: z4,
        width: INNER,
        text: clue,
        size: 34,
        color: { color: 'cream', alpha: 0.4 },
      })
    }
    if (tall) {
      nodes.push(
        {
          type: 'text',
          x: MX,
          y: y(0.9),
          width: INNER / 2,
          text: `${cardsCopy.footerDate.text}\n${cardsCopy.footerInvite.text}`,
          size: 32,
          weight: 700,
        },
        {
          type: 'text',
          x: W - MX - INNER / 2,
          y: y(0.9),
          width: INNER / 2,
          align: 'right',
          text: `${cardsCopy.url.text}\n${cardsCopy.hashtag.text}`,
          size: 32,
          weight: 700,
        },
      )
    }
    return {
      scrims: [
        { x: 0, y: tall ? 0.12 : 0.08, width: 1, height: tall ? 0.48 : 0.55, strength: 0.45 },
        { x: 0, y: tall ? 0.86 : 0.9, width: 1, height: 0.14, strength: 0.7 },
      ],
      nodes,
    }
  },
})
