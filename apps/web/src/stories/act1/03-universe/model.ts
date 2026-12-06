import { act1Copy, languageQuips } from '@unwrapped/content/copy/act1'
import type { PlanetVM, UniverseCompositionVM, ViewModel } from '@unwrapped/model'

import { BABEL_FISH, loadIllustrationSvg } from '@/assets/illustrations'
import { fill, percent } from '@/stories/common'
import { stagger } from '@/styles/motion'

/** 1.3 timeline (ms): lead, the share, the language, its quip, the other bars, new languages. */
export const T13 = {
  lead: 120,
  hero: 360,
  language: 1200,
  quip: 2200,
  bars: 3400,
  fresh: 5600,
  badge: 6400,
} as const

/** Bars under the hero: the top language and the next ones, at most five rows. */
export const MAX_ROWS = 5

export function compositionValue(vm: ViewModel): UniverseCompositionVM | null {
  const section = vm['universe-composition']
  return section.ok && section.value.planets.length >= 1 ? section.value : null
}

export function rows(c: UniverseCompositionVM): PlanetVM[] {
  return c.planets.slice(0, MAX_ROWS)
}

export const rowAt = (i: number) => T13.bars + i * stagger.item

export const topLabelText = (p: PlanetVM) =>
  fill(act1Copy.planetLabel.text, { language: p.name, pct: percent(p.share) })

export const heroText = (p: PlanetVM) => fill(act1Copy.langHero.text, { pct: percent(p.share) })

export const languageText = (p: PlanetVM) => fill(act1Copy.langIs.text, { language: p.name })

/** The language's own one-liner, or the default one. */
export function quipText(p: PlanetVM): string {
  const quips: Readonly<Record<string, { text: string }>> = languageQuips
  return quips[p.key]?.text ?? act1Copy.langQuipDefault.text
}

/** "今年新學會：Rust、Zig"; null when GitHub knows of none. */
export function newLanguagesText(c: UniverseCompositionVM): string | null {
  return c.newLanguages.length
    ? fill(act1Copy.langNew.text, { languages: c.newLanguages.join(act1Copy.langJoin.text) })
    : null
}

export function compositionAnnounce(vm: ViewModel): string {
  const c = compositionValue(vm)
  const top = c?.planets[0]
  if (!c || !top) return ''
  return [
    `${act1Copy.langLead.text} ${heroText(top)} ${languageText(top)}`,
    quipText(top),
    newLanguagesText(c),
  ]
    .filter(Boolean)
    .join('. ')
}

let babelSvg: Promise<string> | null = null
/** The badge markup (generated, trusted asset), loaded once. */
export function loadBabelFish(): Promise<string> {
  babelSvg ??= loadIllustrationSvg(BABEL_FISH).catch((error: unknown) => {
    babelSvg = null
    throw error
  })
  return babelSvg
}
