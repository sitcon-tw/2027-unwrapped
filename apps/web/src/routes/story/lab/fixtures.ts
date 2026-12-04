/**
 * The five A0 fixture roles, for the /story lab flags and tests only. This
 * module is reached only from code behind `__LAB__`, so a production build
 * never bundles the fixture JSON.
 */
import type { Payload } from '@unwrapped/codec'
import {
  buildViewModel,
  type GitHubSnapshot,
  type QuizResult,
  type ViewModel,
} from '@unwrapped/model'

import fullGithub from '../../../../../../packages/model/fixtures/full/github.json'
import fullPayload from '../../../../../../packages/model/fixtures/full/payload.json'
import fullQuiz from '../../../../../../packages/model/fixtures/full/quiz.json'
import noAgentGithub from '../../../../../../packages/model/fixtures/no-agent/github.json'
import noAgentPayload from '../../../../../../packages/model/fixtures/no-agent/payload.json'
import noGithubPayload from '../../../../../../packages/model/fixtures/no-github/payload.json'
import quizOnlyPayload from '../../../../../../packages/model/fixtures/quiz-only/payload.json'
import quizOnlyQuiz from '../../../../../../packages/model/fixtures/quiz-only/quiz.json'
import sparsePayload from '../../../../../../packages/model/fixtures/sparse/payload.json'

export const FIXTURE_ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
export type FixtureRole = (typeof FIXTURE_ROLES)[number]

export interface FixtureInputs {
  payload: Payload | null
  github: GitHubSnapshot | null
  quiz: QuizResult | null
}

const asPayload = (x: unknown) => x as Payload | null

export const FIXTURES: Record<FixtureRole, FixtureInputs> = {
  full: {
    payload: asPayload(fullPayload),
    github: fullGithub as unknown as GitHubSnapshot,
    quiz: fullQuiz as unknown as QuizResult,
  },
  'no-agent': {
    payload: asPayload(noAgentPayload),
    github: noAgentGithub as unknown as GitHubSnapshot,
    quiz: null,
  },
  'no-github': { payload: asPayload(noGithubPayload), github: null, quiz: null },
  'quiz-only': {
    payload: asPayload(quizOnlyPayload),
    github: null,
    quiz: quizOnlyQuiz as unknown as QuizResult,
  },
  sparse: { payload: asPayload(sparsePayload), github: null, quiz: null },
}

export function isFixtureRole(value: string | null): value is FixtureRole {
  return (FIXTURE_ROLES as readonly string[]).includes(value ?? '')
}

export function fixtureViewModel(role: FixtureRole): ViewModel {
  const f = FIXTURES[role]
  return buildViewModel(f.payload, f.github, f.quiz)
}
