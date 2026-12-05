// Synthetic volunteers for the control run. Each one starts from the A0 `full` fixture and
// redraws the fields calibration reads (git 0, 9-13 and agent 14, 18), then repairs the
// cross-field invariants the codec checks, so every result encodes to a valid SC42 string.
//
// The draws are centred on the provisional constants (calibration.ts, mbti.json), with a
// little shared variance between related inputs. A run on this data therefore shows that the
// pipeline works and what a population shaped like our guesses looks like; it is not evidence
// about real people.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { apportion, rng } from './stats.ts'
import { encodeSync, FIXTURES_DIR, ROOT, type Payload } from './workspace.ts'

type Json = Record<string, unknown>
type Obj = Record<string, Json>

const clampInt = (x: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Math.round(x)))

/** Base payload: the `full` fixture as parsed JSON (string keys, same shape the codec takes). */
export function loadFixture(role: string): Obj | null {
  return JSON.parse(
    readFileSync(join(ROOT, FIXTURES_DIR, role, 'payload.json'), 'utf8'),
  ) as Obj | null
}

function dropModule(p: Obj, key: number): void {
  delete p[String(key)]
  const meta = p['0']!
  meta['5'] = (meta['5'] as number[]).filter((m) => m !== key)
  meta['6'] = (meta['6'] as number[][]).filter((r) => r[0] !== key)
}

function redrawGit(g: Json, commits: number, draw: () => number): void {
  const baseCommits = g['0'] as number
  g['0'] = commits
  const hw = apportion(g['4'] as number[], commits)
  g['4'] = hw
  const half = g['21'] as number[]
  const nextHalf: number[] = []
  for (let h = 0; h < 24; h++) {
    let hour = 0
    for (let wd = 0; wd < 7; wd++) hour += hw[wd * 24 + h]!
    nextHalf.push(...apportion([half[2 * h]!, half[2 * h + 1]!], hour))
  }
  g['21'] = nextHalf
  g['17'] = apportion(g['17'] as number[], commits)
  g['1'] = Math.max(
    1,
    Math.min(commits, 365, Math.round((g['1'] as number) * Math.sqrt(commits / baseCommits))),
  )
  if (commits < 42) g['6'] = null
  g['19'] = (g['19'] as number[][]).map((r) => {
    const repoCommits = Math.max(1, Math.round((r[5]! * commits) / baseCommits))
    return [r[0]!, r[1]!, r[2]!, Math.min(r[3]!, repoCommits), r[4]!, repoCommits]
  })
  g['9'] = Math.max(0, Math.round(1500 + 700 * draw()))
  g['10'] = clampInt(120 + 120 * draw(), 0, 1000)
  g['11'] = clampInt(300 + 250 * draw(), -1000, 1000)
  const iterate = Math.min(0.6, Math.max(0, 0.12 + 0.08 * draw()))
  const revertShare = Math.min(0.5, Math.max(0, 0.15 + 0.1 * draw()))
  g['12'] = Math.round(commits * iterate * (1 - revertShare))
  g['13'] = Math.round(commits * iterate * revertShare)
}

function redrawAgent(a: Json, transcript: number, draw: () => number): void {
  a['18'] = Math.min(a['3'] as number, transcript)
  a['5'] = Math.min(a['5'] as number, a['18'] as number)
  const chatty = draw()
  const planner = draw()
  // `chatty` links the two ENERGY inputs, `planner` the three J/I inputs (roughly unit variance).
  const p = (mu: number, s: number, z: number): number => clampInt(mu + s * z, 0, 1000)
  a['14'] = {
    '0': Math.max(1, Math.round(10 ** (1.75 + 0.3 * (0.6 * chatty + 0.8 * draw())))),
    '1': Math.max(1, Math.round(10 ** (2.05 + 0.35 * (0.6 * chatty + 0.8 * draw())))),
    '2': p(300, 180, draw()),
    '3': p(150, 110, draw()),
    '4': p(140, 90, -0.5 * planner + 0.87 * draw()),
    '5': p(90, 70, draw()),
    '6': p(180, 150, 0.6 * planner + 0.8 * draw()),
    '7': p(130, 110, 0.6 * planner + 0.8 * draw()),
  }
}

/**
 * `n` synthetic SC42 strings, deterministic for a seed. 20% have no agent module; none has the
 * semantic module (D1 calibrates on data only, like the local sample).
 */
export function synthesize(n: number, seed: number): string[] {
  const base = loadFixture('full')!
  const { uniform, gauss } = rng(seed)
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const p = structuredClone(base)
    dropModule(p, 4)
    const commits = Math.max(5, Math.round(10 ** (2.3 + 0.5 * gauss()) - 1))
    redrawGit(p['1']!, commits, gauss)
    if (uniform() < 0.2) dropModule(p, 2)
    else redrawAgent(p['2']!, Math.max(5, Math.round(10 ** (2.6 + 0.45 * gauss()))), gauss)
    out.push(encodeSync(p as unknown as Payload))
  }
  return out
}

/** The A0 fixtures as SC42 strings; `quiz-only` has no payload and is listed as skipped. */
export function fixtureStrings(
  roles: readonly string[],
): { role: string; framed: string | null }[] {
  return roles.map((role) => {
    const p = loadFixture(role)
    return { role, framed: p ? encodeSync(p as unknown as Payload) : null }
  })
}
