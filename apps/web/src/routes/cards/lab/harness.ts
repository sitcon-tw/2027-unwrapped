/**
 * What e2e reaches through `window.__cardTemplates` on /cards?fixture=… (lab builds only):
 * every card of every fixture as a PNG, plus stress data for overflow checks.
 */
import { act1Copy } from '@unwrapped/content/copy/act1'
import {
  CARD_PIXELS,
  type CardSize,
  type CardSpec,
  type CardTemplate,
  type ViColor,
} from '@unwrapped/model'

import { VI_RGB } from '@/universe'

import {
  canvasToPng,
  type LayoutNode,
  type LayoutTemplate,
  type PillNode,
  renderCard,
} from '@/cards/compositor'
import {
  cardEntries,
  cardGroupTemplate,
  type CardGroupData,
  groupCardSpec,
  storyFrameTemplate,
} from '@/cards/templates'
import { PRESETS } from '@/universe'
import { takeFitReport } from '@/cards/templates/fit'

import { FIXTURE_ROLES, type FixtureRole, fixtureViewModel } from './fixtures'

export type Patch = Record<string, string | number | boolean | null | (string | number)[]>

export interface CardTemplatesHandle {
  roles: readonly FixtureRole[]
  /** Card ids the fixture produces, in carousel order. */
  cards(role: FixtureRole): string[]
  /** PNG data URL; `patch` overrides card data fields (overflow tests). */
  renderPng(
    role: FixtureRole,
    id: string,
    size: CardSize,
    opts?: { debug?: boolean; patch?: Patch },
  ): Promise<string>
  /** Group card or a story share frame with sample data. */
  renderExtra(
    kind: 'group' | 'story',
    size: CardSize,
    opts?: { debug?: boolean; patch?: Patch },
  ): Promise<string>
  /**
   * Renders a card (role + id, or role 'extra' + 'group' / 'story') and reports what the
   * text fit did and the contrast of every outline pill against the rendered pixels.
   */
  inspect(
    role: FixtureRole | 'extra',
    id: string,
    size: CardSize,
    patch?: Patch,
  ): Promise<Inspection>
}

export interface Inspection {
  fits: { text: string; size: number; lines: number; maxLines: number; truncated: boolean }[]
  /** Label/background contrast per outline pill: worst (brightest) background pixel. */
  pills: { text: string; ratio: number }[]
}

declare global {
  interface Window {
    __cardTemplates?: CardTemplatesHandle
  }
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

async function png(
  template: CardTemplate,
  spec: CardSpec,
  size: CardSize,
  opts: { debug?: boolean; patch?: Patch } = {},
): Promise<string> {
  const patched = opts.patch ? { ...spec, data: { ...spec.data, ...opts.patch } } : spec
  const canvas = await renderCard(template, patched, size, { debug: opts.debug ?? false })
  return toDataUrl(await canvasToPng(canvas))
}

const SAMPLE_GROUP: CardGroupData = {
  name: 'SITCON',
  members: 42,
  types: ['HDMI', 'LDMJ', 'HAFI', 'LAFJ', 'HDFJ', 'LDFI', 'HAMJ'],
  typeCounts: [12, 9, 7, 5, 4, 3, 2],
  commits: 48213,
  topQuestion: 'Why',
}

// ---------------------------------------------------------------------------
// Contrast (WCAG 2): relative luminance of sRGB 0..1 channels.

function luminance([r, g, b]: readonly number[]): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!)
}

const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

function outlinePills(nodes: readonly LayoutNode[]): PillNode[] {
  return nodes.flatMap((n): PillNode[] =>
    n.type === 'pill' && !n.filled && n.text
      ? [n]
      : n.type === 'stack'
        ? outlinePills(n.children)
        : [],
  )
}

/**
 * Worst-case contrast of a pill's label: the brightest rendered pixel in the pill's padding
 * (inside the border, beside the label) against the label colour.
 */
function pillContrast(ctx: CanvasRenderingContext2D, p: PillNode): number {
  const h = p.height ?? p.size * 2
  const pad = p.paddingX ?? p.size * 0.9
  const x0 = p.align === 'right' ? p.x - pad + 4 : p.x + 9
  const x1 = p.align === 'right' ? p.x - 9 : p.x + pad - 4
  const y0 = p.y + h * 0.25
  const data = ctx.getImageData(
    Math.round(x0),
    Math.round(y0),
    Math.round(x1 - x0),
    Math.round(h * 0.5),
  ).data
  let brightest = 0
  for (let i = 0; i < data.length; i += 4)
    brightest = Math.max(
      brightest,
      luminance([data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255]),
    )
  const color: ViColor = typeof p.color === 'object' ? p.color.color : (p.color ?? 'cream')
  return ratio(luminance(VI_RGB[color]), brightest)
}

function sampleStory(): CardSpec<'story'> {
  return {
    kind: 'story',
    storyId: 'year-in-answers',
    scene: { ...PRESETS.A, litRatio: 1 },
    data: {
      act: 1,
      kicker: act1Copy.actName.text,
      hero: '1,337',
      heroUnit: 'commits',
      support: ['214', '+98,213 / -41,377'],
      clue: '2026-02-03 01:42',
      badge: act1Copy.actName.text,
      meter: null,
    },
    utmContent: 'story-year-in-answers',
  }
}

function target(
  role: FixtureRole | 'extra',
  id: string,
  size: CardSize,
): { template: CardTemplate; spec: CardSpec } {
  if (role === 'extra') {
    return id === 'group'
      ? { template: cardGroupTemplate, spec: groupCardSpec(SAMPLE_GROUP, { seed: 42 }, size) }
      : { template: storyFrameTemplate, spec: sampleStory() }
  }
  const e = cardEntries(fixtureViewModel(role)).find((x) => x.id === id)
  if (!e) throw new Error(`no card ${id} for ${role}`)
  return { template: e.template, spec: e.specs[size] }
}

export function installHarness(): () => void {
  window.__cardTemplates = {
    roles: FIXTURE_ROLES,
    cards: (role) => cardEntries(fixtureViewModel(role)).map((e) => e.id),
    async renderPng(role, id, size, opts) {
      const t = target(role, id, size)
      return png(t.template, t.spec, size, opts)
    },
    async renderExtra(kind, size, opts) {
      const t = target('extra', kind, size)
      return png(t.template, t.spec, size, opts)
    },
    async inspect(role, id, size, patch) {
      const t = target(role, id, size)
      const spec = patch ? { ...t.spec, data: { ...t.spec.data, ...patch } } : t.spec
      takeFitReport()
      const canvas = await renderCard(t.template, spec, size)
      // The page renders its own cards in the background: keep only this card's text.
      const own = Object.values(spec.data).filter((v): v is string => typeof v === 'string' && !!v)
      const fits = takeFitReport()
        .filter(({ text }) => own.some((v) => text.includes(v)))
        .map(({ text, fit }) => ({
          text,
          size: fit.size,
          lines: fit.lines,
          maxLines: fit.maxLines,
          truncated: fit.truncated,
        }))
      const ctx = canvas.getContext('2d')!
      const layout = (t.template as LayoutTemplate).layout(spec, size, CARD_PIXELS[size])
      const pills = outlinePills(layout.nodes).map((p) => ({
        text: p.text,
        ratio: pillContrast(ctx, p),
      }))
      return { fits, pills }
    },
  }
  return () => {
    delete window.__cardTemplates
  }
}
