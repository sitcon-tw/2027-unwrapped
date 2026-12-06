// Story 3.3's call to action: the CFP until its deadline, then tickets.

import { CFP_DEADLINE_MS } from './calibration'

/** Story 3.3 call to action: CFP until 2027-01-15 23:59 Asia/Taipei (inclusive), then tickets. */
export function callToAction(now: Date | number): 'cfp' | 'tickets' {
  const t = typeof now === 'number' ? now : now.getTime()
  return t < CFP_DEADLINE_MS ? 'cfp' : 'tickets'
}
