import { act1Copy } from '@unwrapped/content/copy/act1'
import type { PlanetVM, UniverseCompositionVM, ViewModel } from '@unwrapped/model'

import { BABEL_FISH, loadIllustrationSvg } from '@/assets/illustrations'
import { fill, LANGUAGE_PLANET_SLOTS, percent } from '@/stories/common'

/** Storyboard 1.3 timeline (ms). */
export const T13 = { count: 120, topLabel: 1400, otherLabels: 1600, badge: 3600 } as const

export function compositionValue(vm: ViewModel): UniverseCompositionVM | null {
  const section = vm['universe-composition']
  return section.ok && section.value.planets.length >= 1 ? section.value : null
}

/** Planets the universe draws (and labels): the largest few, by share. */
export function drawnPlanets(c: UniverseCompositionVM): PlanetVM[] {
  return c.planets.slice(0, LANGUAGE_PLANET_SLOTS.length)
}

export const topLabelText = (p: PlanetVM) =>
  fill(act1Copy.planetLabel.text, { language: p.name, pct: percent(p.share) })

export function compositionAnnounce(vm: ViewModel): string {
  const c = compositionValue(vm)
  const top = c?.planets[0]
  if (!c || !top) return ''
  return fill(act1Copy.planetsAnnounce.text, {
    count: c.languageCount,
    language: top.name,
    pct: percent(top.share),
  })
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
