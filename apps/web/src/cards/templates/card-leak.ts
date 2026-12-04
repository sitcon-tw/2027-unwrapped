import { cardsCopy } from '@unwrapped/content/copy/cards'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx } from './frame'

/** Leak Receipts mini card (storyboard K-L): only secret types and counts. */
export interface CardLeakData {
  /** "我今年把 1 把 AWS access key、3 把 OpenAI key 交給了 AI" (at most three types). */
  line: string
  /** Level stamp (act2.leakLevel*); null when unknown. */
  level: string | null
  /** True for the harmless level: the stamp is Celestial instead of Signal Pink. */
  harmless: boolean
}

export const cardLeakTemplate = defineLayoutTemplate<'LEAK'>({
  kind: 'LEAK',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardLeakData>(spec)
    const g = geometry(size)
    const top = by(g, 620, 360)
    const nodes: LayoutNode[] = [
      ...header(g, cardsCopy.tagLeak.text, 'signal'),
      {
        type: 'text',
        x: MX,
        y: top,
        width: INNER,
        text: d.line,
        size: by(g, 64, 58),
        weight: 900,
        lineHeight: 1.45,
        maxLines: 5,
        clauseBreak: 0.4,
      },
      ...(d.level
        ? [
            {
              type: 'pill',
              x: MX,
              y: top + by(g, 520, 470),
              text: d.level,
              size: 34,
              height: 72,
              color: d.harmless ? 'celestial' : 'signal',
            } satisfies LayoutNode,
          ]
        : []),
      ...footer(g, 'short'),
    ]
    return {
      scrims: [scrimPx(g, top - 60, by(g, 680, 620), 0.55), footerScrim(g)],
      nodes,
    }
  },
})
