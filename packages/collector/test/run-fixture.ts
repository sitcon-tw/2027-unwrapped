import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { runCollect, type CollectOutcome } from '../src/collect'
import { runFinalize, type FinalizeResult } from '../src/finalize'
import { FIXTURE_EMAILS, FIXTURE_NONCE, makeFixtureHome } from './fixtures/make-home'

/** OS account and host names the fixture pretends to run under. */
export const FIXTURE_IDENTITY = { users: ['canaryacct'], hosts: ['canary-laptop.local'] }

/** 2026-12-04T13:00:00Z; collect starts 30 s earlier. */
export const FINALIZE_AT = 1796389200
export const COLLECT_AT = FINALIZE_AT - 30

export interface FixtureRun {
  base: string
  home: string
  collected: CollectOutcome
  result: FinalizeResult
}

/** Build the fixture home and run collect + finalize on it with a fixed clock and no clipboard. */
export async function runFixture(): Promise<FixtureRun> {
  const base = mkdtempSync(join(tmpdir(), 'sc42-fixture-'))
  const fx = makeFixtureHome(base)
  const collected = await runCollect({
    modules: ['git', 'agent', 'shell'],
    emails: FIXTURE_EMAILS,
    nonce: FIXTURE_NONCE,
    year: 2026,
    roots: [fx.root],
    excludes: [fx.exclude],
    home: fx.home,
    env: {},
    pathDirs: [],
    identity: FIXTURE_IDENTITY,
    now: () => COLLECT_AT,
  })
  const result = await runFinalize({
    home: fx.home,
    env: {},
    now: () => FINALIZE_AT,
    clipboard: false,
  })
  return { base, home: fx.home, collected, result }
}
