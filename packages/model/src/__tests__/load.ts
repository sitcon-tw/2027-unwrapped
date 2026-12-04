// Test helper: load the five fixture roles.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Payload } from '@unwrapped/codec'

import type { GitHubSnapshot, QuizResult } from '../types'

export const ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
export type Role = (typeof ROLES)[number]

const dir = join(import.meta.dirname, '..', '..', 'fixtures')
const read = <T>(role: Role, file: string): T | null =>
  existsSync(join(dir, role, file))
    ? (JSON.parse(readFileSync(join(dir, role, file), 'utf8')) as T)
    : null

export interface Fixture {
  payload: Payload | null
  github: GitHubSnapshot | null
  quiz: QuizResult | null
}
export const load = (role: Role): Fixture => ({
  payload: read<Payload>(role, 'payload.json'),
  github: read<GitHubSnapshot>(role, 'github.json'),
  quiz: read<QuizResult>(role, 'quiz.json'),
})
/** Mutable deep copy for tests that tweak a payload. */
export const clone = <T>(x: T): T => structuredClone(x)
