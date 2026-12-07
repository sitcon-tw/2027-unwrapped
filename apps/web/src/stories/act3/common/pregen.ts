/**
 * The three cards' PNGs, made ahead of time while the last stories play (3.3, 3.4) so the
 * cards page opens with them ready (C6a's compositor cache). Runs only while `active`, in
 * idle slots, and stops when the story stops being active.
 */
import { buildViewModel, type CardSize } from '@unwrapped/model'
import { useEffect } from 'react'

import { type PregenJob, pregenerate } from '@/cards/compositor'
import { cardEntries } from '@/cards/templates'
import { currentYearInputs, store } from '@/data/store'

/** What the cards page will show first: the story-sized PNGs (its default size). */
const FIRST_SIZE: CardSize = '9x16'

/** Card jobs from the store, built exactly as the cards route builds its ViewModel. */
export function cardJobs(): PregenJob[] {
  const s = store.getState()
  const year = currentYearInputs(s)
  if (!year) return []
  const vm = buildViewModel(year.payload, year.github, {
    memory: year.memory,
    webExport: year.webExport,
    nickname: s.payload.nickname,
    selections: s.selections,
  })
  return cardEntries(vm).map((e) => ({
    template: e.template,
    spec: e.specs[FIRST_SIZE],
    size: FIRST_SIZE,
  }))
}

export function usePregenerateCards(active: boolean): void {
  useEffect(() => {
    if (!active) return
    // The cards page's chunk too, so the end of the stories never waits on the network (D2).
    void import('@/routes/cards/view').catch(() => undefined)
    const ctrl = new AbortController()
    let jobs: PregenJob[] = []
    try {
      jobs = cardJobs()
    } catch (error) {
      console.error('[act3] card pregeneration skipped', error)
    }
    void pregenerate(jobs, { signal: ctrl.signal }).catch(() => undefined)
    return () => ctrl.abort()
  }, [active])
}
