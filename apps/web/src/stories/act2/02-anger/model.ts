import { act2Copy } from '@unwrapped/content/copy/act2'
import type { AngerReasonsVM, ViewModel } from '@unwrapped/model'

import { angerText } from '@/cards/templates/labels'
import { fill, formatNumber, momentVars, percent } from '@/stories/common'
import { duration } from '@/styles/motion'

import { spoken } from '../common'

export const ANGER_MS = 9000

/** Storyboard 2.2 timeline (ms). */
export const T22 = {
  label: 120,
  quote: 360,
  ring: 3200,
  ringDraw: 1200,
  peakAfterRing: 200,
  loop: 6000,
} as const

export function angerValue(vm: ViewModel): AngerReasonsVM | null {
  const s = vm['anger-reasons']
  return s.ok && vm.meta.has.agent ? s.value : null
}

/** The top reason that has a sentence (OTHER and unknown codes are never shown). */
export function topReason(a: AngerReasonsVM): { text: string; pct: number } | null {
  for (const r of a.reasons) {
    const text = angerText(r.code)
    if (text) return { text, pct: percent(r.share) }
  }
  return null
}

export function angerAvailable(vm: ViewModel): boolean {
  const a = angerValue(vm)
  return a !== null && topReason(a) !== null
}

export function quoteText(a: AngerReasonsVM): string {
  const top = topReason(a)
  return top ? fill(act2Copy.angerQuote.text, { reason: top.text }) : ''
}

/**
 * When the quote has entered, so the percentage can follow. The quote enters
 * whole, as the hero, through Headline (balanced lines, no orphaned 」).
 */
export const QUOTE_END = T22.quote + duration.enterHero

/** "1 到 3 點，機率是白天的 3.2 倍"; null when the ring is not shown (ratio < 1.5). */
export function peakText(a: AngerReasonsVM): string | null {
  if (!a.peak) return null
  return fill(act2Copy.angerPeak.text, {
    from: a.peak.fromHour,
    to: a.peak.toHour,
    ratio: a.peak.ratio.toFixed(1),
  })
}

export function loopText(a: AngerReasonsVM): string | null {
  if (a.longestLoop === null) return null
  return a.loopAt
    ? fill(act2Copy.angerLoopAt.text, { ...momentVars(a.loopAt), rounds: a.longestLoop })
    : fill(act2Copy.angerLoop.text, { rounds: a.longestLoop })
}

/** 「the message you actually sent」 for the top reason; null when the string has none. */
export function saidText(a: AngerReasonsVM): string | null {
  return a.quote ? fill(act2Copy.angerSaidQuote.text, { text: a.quote.text }) : null
}

/** The other side of you: thanks (and swears, when there were any). */
export function warmthText(a: AngerReasonsVM): string | null {
  const w = a.warmth
  if (!w || w.thanks === 0) return null
  const thanks = formatNumber(w.thanks)
  return w.swears > 0
    ? fill(act2Copy.angerWarmthSwear.text, { swears: formatNumber(w.swears), thanks })
    : fill(act2Copy.angerWarmth.text, { thanks })
}

/** Angry messages per hour 0..23 from the six 4-hour buckets, as 0..1 of the busiest. */
export function hourDensity(a: AngerReasonsVM): number[] {
  const buckets = Array.from({ length: 6 }, (_, b) =>
    a.cross.reduce((sum, row) => sum + (row.buckets[b] ?? 0), 0),
  )
  const max = Math.max(...buckets, 1)
  return Array.from({ length: 24 }, (_, h) => buckets[Math.floor(h / 4)]! / max)
}

/** True for hours inside the peak window. */
export function inPeak(a: AngerReasonsVM, hour: number): boolean {
  if (!a.peak) return false
  const { fromHour, toHour } = a.peak
  return fromHour < toHour ? hour >= fromHour && hour < toHour : hour >= fromHour || hour < toHour
}

export function angerAnnounce(vm: ViewModel): string {
  const a = angerValue(vm)
  const top = a ? topReason(a) : null
  if (!a || !top) return ''
  return spoken(act2Copy.angerLabel.text, top.text, `${top.pct}%`, peakText(a))
}
