import { act3Copy } from '@unwrapped/content/copy/act3'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { CtaKind, ViewModel } from '@unwrapped/model'

import { withUtm } from '@/analytics'
import { ctaUrl } from '@/api/backend'

/** Storyboard 3.3 timeline (ms), all inside the interactive main phase (2s). */
export const T33 = {
  title: 120,
  input: 900,
  starters: 1100,
  skip: 1100,
  place: 1400,
  cta: 1600,
  cards: 1700,
} as const

export function ctaKind(vm: ViewModel): CtaKind | null {
  const s = vm['bring-your-question']
  return s.ok ? s.value.cta : null
}

/** The CTA link: sitcon.org from config.json, tagged so sitcon.org can count it (no GTM here). */
export function ctaHref(kind: CtaKind): string {
  return withUtm(ctaUrl(kind), { source: 'unwrapped', medium: 'card', content: 'cta' })
}

export const STARTERS = [
  act3Copy.starterWhy.text,
  act3Copy.starterWhatIf.text,
  act3Copy.starterShould.text,
] as const

/** Where the starter text puts the caret: before its ellipsis, so the user types the middle. */
export function starterCaret(starter: string): number {
  const i = starter.indexOf('……')
  return i < 0 ? starter.length : i
}

export function placeLines(): readonly [string, string] {
  return [cardsCopy.footerDateFull.text, cardsCopy.footerVenue.text]
}

export function questionAnnounce(vm: ViewModel): string {
  return vm['bring-your-question'].ok ? act3Copy.bringQuestion.text : ''
}
