/**
 * The five A0 fixture roles for the /cards lab flag (?fixture=…) and its e2e harness.
 * Reached only from code behind `__LAB__`, so production builds never bundle the JSON.
 */
import type { Payload } from '@unwrapped/codec'
import { act3Copy } from '@unwrapped/content/copy/act3'
import {
  buildViewModel,
  type GitHubSnapshot,
  type QuizResult,
  type SelectionsSlice,
  type ViewModel,
} from '@unwrapped/model'

import fullGithub from '../../../../../../packages/model/fixtures/full/github.json'
import fullPayload from '../../../../../../packages/model/fixtures/full/payload.json'
import fullQuiz from '../../../../../../packages/model/fixtures/full/quiz.json'
import noAgentGithub from '../../../../../../packages/model/fixtures/no-agent/github.json'
import noAgentPayload from '../../../../../../packages/model/fixtures/no-agent/payload.json'
import noGithubPayload from '../../../../../../packages/model/fixtures/no-github/payload.json'
import quizOnlyQuiz from '../../../../../../packages/model/fixtures/quiz-only/quiz.json'
import sparsePayload from '../../../../../../packages/model/fixtures/sparse/payload.json'

export const FIXTURE_ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
export type FixtureRole = (typeof FIXTURE_ROLES)[number]

interface Inputs {
  payload: Payload | null
  github: GitHubSnapshot | null
  quiz: QuizResult | null
}

const asPayload = (x: unknown) => x as Payload
const asQuiz = (x: unknown) => x as QuizResult

const FIXTURES: Record<FixtureRole, Inputs> = {
  full: { payload: asPayload(fullPayload), github: fullGithub, quiz: asQuiz(fullQuiz) },
  'no-agent': { payload: asPayload(noAgentPayload), github: noAgentGithub, quiz: null },
  'no-github': { payload: asPayload(noGithubPayload), github: null, quiz: null },
  'quiz-only': { payload: null, github: null, quiz: asQuiz(quizOnlyQuiz) },
  sparse: { payload: asPayload(sparsePayload), github: null, quiz: null },
}

/** A stand-in question (the input's placeholder) for C cards that show the user's question. */
export const LAB_QUESTION = act3Copy.questionPlaceholder.text

export function isFixtureRole(value: string | null): value is FixtureRole {
  return (FIXTURE_ROLES as readonly string[]).includes(value ?? '')
}

export function fixtureViewModel(
  role: FixtureRole,
  selections: Partial<SelectionsSlice> = {},
): ViewModel {
  const f = FIXTURES[role]
  return buildViewModel(f.payload, f.github, f.quiz, {
    now: Date.parse('2026-12-20T12:00:00+08:00'),
    nickname: role === 'no-github' || role === 'sparse' ? 'nat' : null,
    selections: { question: LAB_QUESTION, ...selections },
  })
}
