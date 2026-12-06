// The five A0 fixtures (packages/model/fixtures/<role>/payload.json), read as test data.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Payload } from '../src/schema'

export const ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
export type Role = (typeof ROLES)[number]

const FIXTURES = join(import.meta.dirname, '../../model/fixtures')
export const VECTORS = join(import.meta.dirname, 'vectors')

/** `null` for github-only, which has no payload. */
export function loadFixture(role: Role): Payload | null {
  return JSON.parse(readFileSync(join(FIXTURES, role, 'payload.json'), 'utf8')) as Payload | null
}

/** A golden vector: a fixed payload and the fixed string the Node encoder makes from it. */
export interface Vector {
  role: Role
  /** null when the fixture has no payload (github-only): there is no string to make. */
  string: string | null
  length: number | null
  cborBytes: number | null
  deflatedBytes: number | null
  payload: Payload | null
}
