import { act2Copy } from '@unwrapped/content/copy/act2'
import { act3Copy } from '@unwrapped/content/copy/act3'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { CardSpec } from '@unwrapped/model'

import { PRESETS } from '@/universe'

import { defineLayoutTemplate } from '../compose'
import type { LayoutNode } from '../nodes'
import demoData from './demo-data.json'

// Lab-only templates. The production A, B and C cards are C6a's; these exist
// to exercise every primitive and to check the compositor against CONCEPT.jpg.

const W = 1080
/** 8% side margins (storyboard §0.1). */
const MX = 87
/** IG story safe lines: about 250 px top and bottom on 1920. */
const SAFE = 250

function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback)

/** Brand row + safe-area guide, shared by both lab templates. */
function frame(tag: string, color: 'signal' | 'lavender', height: number): LayoutNode[] {
  return [
    { type: 'safeAreaGuide', top: SAFE, bottom: SAFE, label: 'IG safe area' },
    { type: 'logo', x: MX, y: height === 1920 ? 107 : 59, text: cardsCopy.brandMark.text, size: 56, letterSpacing: 8 },
    {
      type: 'pill',
      x: W - MX,
      y: height === 1920 ? 103 : 55,
      align: 'right',
      text: tag,
      size: 30,
      height: 64,
      color,
    },
  ]
}

// ---------------------------------------------------------------------------
// C-like card (CONCEPT.jpg, card C)

export function cLikeSpec(overrides: Partial<CardSpec<'C'>['data']> = {}): CardSpec<'C'> {
  return {
    kind: 'C',
    scene: PRESETS.C,
    utmContent: 'card-c',
    data: {
      questions: 1208,
      whyPct: 6,
      doubt: 23,
      override: 58,
      agent: 'Claude Code',
      verdict: demoData.verdict,
      url: 'https://sitcon.org/2027?utm_source=unwrapped&utm_medium=card&utm_content=card-c',
      ...overrides,
    },
  }
}

export const cLikeTemplate = defineLayoutTemplate<'C'>({
  kind: 'C',
  sizes: ['9x16'],
  layout(spec, _size, px) {
    const d = spec.data
    const inner = W - MX * 2
    return {
      scrims: [
        // Kicker above the black hole.
        { x: 0.2, y: 0.145, width: 0.6, height: 0.05, strength: 0.35 },
        // Three whys, verdict and invite.
        { x: 0, y: 0.47, width: 1, height: 0.29, strength: 0.6 },
        // Footer.
        { x: 0, y: 0.76, width: 1, height: 0.12, strength: 0.7 },
      ],
      nodes: [
        ...frame(cardsCopy.tagC.text, 'signal', px.height),
        {
          type: 'text',
          x: MX,
          y: 300,
          width: inner,
          text: cardsCopy.cKicker.text,
          size: 36,
          align: 'center',
          color: { color: 'cream', alpha: 0.9 },
        },
        {
          type: 'bigNumber',
          x: MX,
          y: 452,
          width: inner,
          value: num(d.questions),
          size: 112,
          align: 'center',
          letterSpacing: -2,
          unit: { text: cardsCopy.cQuestionsUnit.text, size: 32, weight: 500 },
        },
        {
          type: 'statRow',
          x: 40,
          y: 918,
          width: W - 80,
          valueSize: 66,
          labelSize: 27,
          items: [
            { value: `${num(d.whyPct)}%`, label: act3Copy.whyAskLabel.text, color: 'signal' },
            {
              value: String(num(d.doubt)),
              unit: act3Copy.timesUnit.text,
              label: act3Copy.whyDoubtLabel.text,
            },
            {
              value: String(num(d.override)),
              unit: act3Copy.timesUnit.text,
              label: act3Copy.whyOverrideLabel.text,
            },
          ],
        },
        {
          type: 'stack',
          x: MX,
          y: 1125,
          children: [
            {
              type: 'text',
              x: 0,
              y: 0,
              width: inner,
              text: fill(cardsCopy.cFrom.text, { agent: str(d.agent) }),
              size: 30,
              weight: 700,
              letterSpacing: 2,
              align: 'center',
              color: 'signal',
            },
            {
              type: 'text',
              x: 0,
              y: 22,
              width: inner,
              text: fill(act3Copy.verdictQuote.text, { verdict: str(d.verdict) }),
              size: 54,
              weight: 900,
              lineHeight: 1.6,
              maxLines: 3,
              clauseBreak: 0.4,
              align: 'center',
            },
            {
              type: 'text',
              x: 0,
              y: 20,
              width: inner,
              text: cardsCopy.cInvite.text,
              size: 32,
              weight: 700,
              letterSpacing: 2,
              align: 'center',
              color: 'signal',
            },
          ],
        },
        { type: 'divider', x: MX, y: 1472, width: inner },
        {
          type: 'text',
          x: MX,
          y: 1518,
          width: 560,
          text: cardsCopy.footerDateFull.text,
          size: 32,
          weight: 700,
          lineHeight: 1.3,
        },
        {
          type: 'text',
          x: MX,
          y: 1570,
          width: 560,
          text: cardsCopy.footerVenue.text,
          size: 32,
          weight: 700,
          lineHeight: 1.3,
        },
        {
          type: 'text',
          x: MX + 360,
          y: 1522,
          width: 400,
          text: cardsCopy.url.text,
          size: 30,
          weight: 500,
          lineHeight: 1.3,
          align: 'right',
          color: { color: 'cream', alpha: 0.9 },
        },
        {
          type: 'text',
          x: MX + 360,
          y: 1570,
          width: 400,
          text: cardsCopy.hashtag.text,
          size: 30,
          weight: 700,
          lineHeight: 1.3,
          align: 'right',
        },
        { type: 'qr', x: W - MX - 108, y: 1504, size: 108, data: str(d.url), margin: 1.5 },
      ],
    }
  },
})

// ---------------------------------------------------------------------------
// Primitive sampler: one of each, in both sizes.

export function demoSpec(): CardSpec<'B'> {
  return {
    kind: 'B',
    scene: PRESETS.B,
    utmContent: 'card-b',
    data: {
      code: 'HDMI',
      longText: demoData.longVerdict,
      url: 'https://sitcon.org/2027?utm_source=unwrapped&utm_medium=card&utm_content=card-b',
    },
  }
}

export const demoTemplate = defineLayoutTemplate<'B'>({
  kind: 'B',
  sizes: ['9x16', '4x5'],
  layout(spec, _size, px) {
    const d = spec.data
    const inner = W - MX * 2
    const tall = px.height === 1920
    const top = tall ? 300 : 170
    return {
      scrims: [
        { x: 0, y: tall ? 0.14 : 0.1, width: 0.82, height: tall ? 0.74 : 0.82, strength: 0.6 },
      ],
      nodes: [
        ...frame(cardsCopy.tagB.text, 'lavender', px.height),
        {
          type: 'stack',
          x: MX,
          y: top,
          children: [
            {
              type: 'text',
              x: 0,
              y: 0,
              width: inner,
              text: cardsCopy.bKicker.text,
              size: 34,
              color: { color: 'cream', alpha: 0.85 },
            },
            {
              type: 'bigNumber',
              x: 0,
              y: 16,
              width: inner,
              value: str(d.code),
              size: tall ? 190 : 150,
              letterSpacing: 8,
              color: 'lavender',
              unit: {
                text: act2Copy.typeHDMIName.text,
                size: 48,
                weight: 700,
                color: 'cream',
                placement: 'after',
              },
            },
            {
              type: 'axisSliders',
              x: 0,
              y: tall ? 48 : 28,
              width: 640,
              labelSize: 26,
              color: 'lavender',
              rows: [
                { left: act2Copy.axisLurker.text, right: act2Copy.axisHyper.text, value: 0.78 },
                {
                  left: act2Copy.axisAbstract.text,
                  right: act2Copy.axisDetailed.text,
                  value: 0.64,
                },
                {
                  left: act2Copy.axisFeeling.text,
                  right: act2Copy.axisMechanical.text,
                  value: 0.3,
                },
                {
                  left: act2Copy.axisJudging.text,
                  right: act2Copy.axisIterative.text,
                  value: 0.55,
                },
              ],
            },
            {
              type: 'text',
              x: 0,
              y: tall ? 40 : 20,
              width: 720,
              // Longer than two lines on purpose: shows wrapping, 禁則 and the ellipsis.
              text: str(d.longText),
              size: 40,
              weight: 700,
              lineHeight: 1.6,
              maxLines: tall ? 3 : 2,
            },
            { type: 'divider', x: 0, y: tall ? 40 : 24, width: inner },
          ],
        },
        {
          type: 'text',
          x: MX,
          y: px.height - (tall ? 370 : 150),
          width: 560,
          text: `${cardsCopy.footerDate.text}\n${cardsCopy.footerInvite.text}`,
          size: 30,
          weight: 700,
          lineHeight: 1.6,
        },
        {
          type: 'text',
          x: MX + 260,
          y: px.height - (tall ? 370 : 150),
          width: 400,
          text: `${cardsCopy.url.text}\n${cardsCopy.hashtag.text}`,
          size: 30,
          weight: 500,
          lineHeight: 1.6,
          align: 'right',
        },
        {
          type: 'qr',
          x: W - MX - 96,
          y: px.height - (tall ? 370 : 150),
          size: 96,
          data: str(d.url),
        },
      ],
    }
  },
})
