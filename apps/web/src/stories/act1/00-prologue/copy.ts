import { act1Copy } from '@unwrapped/content/copy/act1'
import type { ViewModel } from '@unwrapped/model'

import { fill } from '@/stories/common'

/** Collector time shown in minutes from this many seconds (storyboard P0). */
export const MINUTES_FROM = 600

/** The done line: real seconds, minutes from 10 min, or the no-number fallback. */
export function etaDoneText(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return act1Copy.etaDoneFallback.text
  if (seconds < MINUTES_FROM) return fill(act1Copy.etaDone.text, { seconds: Math.round(seconds) })
  return fill(act1Copy.etaDoneMinutes.text, { minutes: Math.round(seconds / 60) })
}

export function prologueSeconds(vm: ViewModel): number | null {
  const section = vm['prologue-computing']
  return section.ok ? section.value.seconds : null
}
