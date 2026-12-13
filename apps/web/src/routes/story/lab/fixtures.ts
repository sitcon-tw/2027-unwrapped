/**
 * The five A0 fixture roles, for the /story lab flags and tests only. This
 * module is reached only from code behind `__LAB__`, so a production build
 * never bundles the fixture JSON.
 */
import {
  buildViewModel,
  type GitHubSnapshot,
  type MemoryReport,
  type Payload,
  type ViewModel,
} from '@unwrapped/model'

import fullGithub from '../../../../../../packages/model/fixtures/full/github.json'
import fullPayload from '../../../../../../packages/model/fixtures/full/payload.json'
import noAgentGithub from '../../../../../../packages/model/fixtures/no-agent/github.json'
import noAgentPayload from '../../../../../../packages/model/fixtures/no-agent/payload.json'
import noGithubPayload from '../../../../../../packages/model/fixtures/no-github/payload.json'
import githubOnlyGithub from '../../../../../../packages/model/fixtures/github-only/github.json'
import githubOnlyPayload from '../../../../../../packages/model/fixtures/github-only/payload.json'
import sparsePayload from '../../../../../../packages/model/fixtures/sparse/payload.json'

import labMemory from './memory-report.json'

export const FIXTURE_ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
export type FixtureRole = (typeof FIXTURE_ROLES)[number]

export interface FixtureInputs {
  payload: Payload | null
  github: GitHubSnapshot | null
}

const asPayload = (x: unknown) => x as Payload | null

export const FIXTURES: Record<FixtureRole, FixtureInputs> = {
  full: { payload: asPayload(fullPayload), github: fullGithub },
  'no-agent': { payload: asPayload(noAgentPayload), github: noAgentGithub },
  'no-github': { payload: asPayload(noGithubPayload), github: null },
  'github-only': { payload: asPayload(githubOnlyPayload), github: githubOnlyGithub },
  sparse: { payload: asPayload(sparsePayload), github: null },
}

export function isFixtureRole(value: string | null): value is FixtureRole {
  return (FIXTURE_ROLES as readonly string[]).includes(value ?? '')
}

const built = new Map<FixtureRole, ViewModel>()

/** Built once per role (pure input → treat as read-only); tests spread to vary it. */
export function fixtureViewModel(role: FixtureRole): ViewModel {
  let vm = built.get(role)
  if (!vm) {
    const f = FIXTURES[role]
    vm = buildViewModel(f.payload, f.github)
    built.set(role, vm)
  }
  return vm
}

/**
 * A web AI's look back from memory, for the memory part of act 2 (M1–M10) in the lab: `?memory=1` adds it
 * to any role, `?fixture=web-memory` plays it alone (the person brought only that).
 */
export const LAB_MEMORY = labMemory as MemoryReport

/** A role's view-model with the lab memory report added (`?memory=1`); not cached. */
export function fixtureWithMemory(role: FixtureRole | 'web-memory'): ViewModel {
  if (role === 'web-memory') return buildViewModel(null, null, { memory: LAB_MEMORY })
  const f = FIXTURES[role]
  return buildViewModel(f.payload, f.github, { memory: LAB_MEMORY })
}
