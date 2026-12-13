/**
 * The five A0 fixture roles for the /cards lab flag (?fixture=…) and its e2e harness.
 * Reached only from code behind `__LAB__`, so production builds never bundle the JSON.
 */
import type { Payload } from '@unwrapped/codec'
import { act3Copy } from '@unwrapped/content/copy/act3'
import {
  buildViewModel,
  type GitHubSnapshot,
  type MemoryReport,
  type SelectionsSlice,
  type ViewModel,
} from '@unwrapped/model'

import fullGithub from '../../../../../../packages/model/fixtures/full/github.json'
import fullPayload from '../../../../../../packages/model/fixtures/full/payload.json'
import noAgentGithub from '../../../../../../packages/model/fixtures/no-agent/github.json'
import noAgentPayload from '../../../../../../packages/model/fixtures/no-agent/payload.json'
import noGithubPayload from '../../../../../../packages/model/fixtures/no-github/payload.json'
import githubOnlyGithub from '../../../../../../packages/model/fixtures/github-only/github.json'
import sparsePayload from '../../../../../../packages/model/fixtures/sparse/payload.json'
import labMemory from '../../story/lab/memory-report.json'

export const FIXTURE_ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
export type FixtureRole = (typeof FIXTURE_ROLES)[number]

interface Inputs {
  payload: Payload | null
  github: GitHubSnapshot | null
}

const asPayload = (x: unknown) => x as Payload

const FIXTURES: Record<FixtureRole, Inputs> = {
  full: { payload: asPayload(fullPayload), github: fullGithub },
  'no-agent': { payload: asPayload(noAgentPayload), github: noAgentGithub },
  'no-github': { payload: asPayload(noGithubPayload), github: null },
  'github-only': { payload: null, github: githubOnlyGithub },
  sparse: { payload: asPayload(sparsePayload), github: null },
}

/** A stand-in question (the input's placeholder) for C cards that show the user's question. */
export const LAB_QUESTION = act3Copy.questionPlaceholder.text

export function isFixtureRole(value: string | null): value is FixtureRole {
  return (FIXTURE_ROLES as readonly string[]).includes(value ?? '')
}

/**
 * The cards for a fixture role. `memory` adds the story lab's web AI look back (the Chat card,
 * and B from its view when the role has no agent data); role `null` is that look back alone.
 */
export function fixtureViewModel(
  role: FixtureRole | null,
  selections: Partial<SelectionsSlice> = {},
  memory = false,
): ViewModel {
  const f = role ? FIXTURES[role] : { payload: null, github: null }
  return buildViewModel(f.payload, f.github, {
    now: Date.parse('2026-12-20T12:00:00+08:00'),
    nickname: role === 'no-github' || role === 'sparse' ? 'nat' : null,
    selections: { question: LAB_QUESTION, ...selections },
    memory: memory || role === null ? (labMemory as MemoryReport) : null,
  })
}
