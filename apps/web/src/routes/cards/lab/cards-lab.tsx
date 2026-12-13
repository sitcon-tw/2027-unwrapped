import { useEffect, useMemo } from 'react'

import { CardsPage } from '../cards-page'
import { type FixtureRole, fixtureViewModel, isFixtureRole } from './fixtures'
import { installHarness } from './harness'

/**
 * /cards?fixture=<role>: the real page on a fixture, plus `window.__cardTemplates`.
 * `memory=1` adds a web AI's look back; `fixture=web-memory` is that look back alone.
 */
export function CardsLab() {
  const query = new URLSearchParams(window.location.search)
  const param = query.get('fixture')
  const role: FixtureRole | null =
    param === 'web-memory' ? null : isFixtureRole(param) ? param : 'full'
  const memory = query.get('memory') === '1'
  const vm = useMemo(() => fixtureViewModel(role, {}, memory), [role, memory])
  useEffect(() => installHarness(), [])
  return <CardsPage vm={vm} />
}
