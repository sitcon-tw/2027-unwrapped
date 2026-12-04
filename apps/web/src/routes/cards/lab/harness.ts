/**
 * What e2e reaches through `window.__cardTemplates` on /cards?fixture=… (lab builds only):
 * every card of every fixture as a PNG, plus stress data for overflow checks.
 */
import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CardSize, CardSpec, CardTemplate } from '@unwrapped/model'

import { canvasToPng, renderCard } from '@/cards/compositor'
import {
  cardEntries,
  cardGroupTemplate,
  type CardGroupData,
  groupCardSpec,
  storyFrameTemplate,
} from '@/cards/templates'
import { PRESETS } from '@/universe'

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

export function installHarness(): () => void {
  window.__cardTemplates = {
    roles: FIXTURE_ROLES,
    cards: (role) => cardEntries(fixtureViewModel(role)).map((e) => e.id),
    async renderPng(role, id, size, opts) {
      const e = cardEntries(fixtureViewModel(role)).find((x) => x.id === id)
      if (!e) throw new Error(`no card ${id} for ${role}`)
      return png(e.template, e.specs[size], size, opts)
    },
    async renderExtra(kind, size, opts) {
      if (kind === 'group') {
        const spec = groupCardSpec(SAMPLE_GROUP, { seed: 42 }, size)
        return png(cardGroupTemplate, spec, size, opts)
      }
      const spec: CardSpec<'story'> = {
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
          badge: null,
          meter: null,
        },
        utmContent: 'story-year-in-answers',
      }
      return png(storyFrameTemplate, spec, size, opts)
    },
  }
  return () => {
    delete window.__cardTemplates
  }
}
