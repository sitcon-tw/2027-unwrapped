// End-to-end: fixture home -> collect (all modules) -> fake agent labels by the rubrics ->
// finalize -> SC42 string. Set B5_EVIDENCE=<dir> to keep task files, labels and output there.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { decodeSync, LeaksKey, MetaKey, SemanticKey, type Payload } from '@unwrapped/codec/node'
import { beforeAll, describe, expect, it } from 'vitest'

import { runCollect } from '../collect'
import { runFinalize, type FinalizeResult } from '../finalize'
import { maskSecret } from '../leaks'
import { LEAK_SOURCE, LEAK_TYPE } from '../leaks/types'
import { runFakeAgent } from './fake-agent'
import { B5_EMAIL, B5_NONCE, CANARY, makeB5Home } from './fixture-home'
import { KEY_FILE } from './tasks'

const COLLECT_AT = 1796389170
const FINALIZE_AT = 1796389200
const EVIDENCE = process.env.B5_EVIDENCE

let home: string
let taskText: string
let stateText: string
let result: FinalizeResult
let payload: Payload
let framedJson: string

/** Every canary that must stay out of task files and the payload. */
const NEVER = [
  CANARY.path,
  'canary-secret-dir',
  CANARY.codeToken,
  CANARY.logToken,
  CANARY.toolText,
  CANARY.email,
  CANARY.pasted,
  CANARY.read,
  CANARY.readCodex,
  CANARY.shell,
  CANARY.repo,
  CANARY.owner,
]

async function collect(h: string) {
  return runCollect({
    modules: ['git', 'agent', 'shell', 'semantic', 'leaks'],
    emails: [B5_EMAIL],
    nonce: B5_NONCE,
    year: 2026,
    roots: [],
    excludes: [],
    home: h,
    env: {},
    pathDirs: [],
    now: () => COLLECT_AT,
  })
}

beforeAll(async () => {
  home = makeB5Home().home
  const collected = await collect(home)
  expect(collected.unavailable).toEqual([])
  const out = join(home, '.sitcon-unwrapped')
  taskText = readdirSync(join(out, 'tasks'))
    .map((f) => readFileSync(join(out, 'tasks', f), 'utf8'))
    .join('\n')
  stateText = readFileSync(join(out, 'state.json'), 'utf8')
  if (EVIDENCE) {
    mkdirSync(EVIDENCE, { recursive: true })
    cpSync(join(out, 'tasks'), join(EVIDENCE, 'tasks'), { recursive: true })
  }
  runFakeAgent(home)
  if (EVIDENCE) cpSync(join(out, 'labels'), join(EVIDENCE, 'labels'), { recursive: true })
  result = await runFinalize({
    home,
    env: { CLAUDECODE: '1' },
    now: () => FINALIZE_AT,
    clipboard: false,
  })
  if (!result.ok) throw new Error(`finalize failed: ${result.issues.join('; ')}`)
  const d = decodeSync(result.framed)
  if (!d.ok) throw new Error(`decode failed: ${d.error.kind}`)
  payload = d.payload
  framedJson = JSON.stringify(payload)
  if (EVIDENCE) {
    writeFileSync(join(EVIDENCE, 'sc42.txt'), result.framed + '\n')
    writeFileSync(join(EVIDENCE, 'payload.json'), JSON.stringify(payload, null, 2) + '\n')
    writeFileSync(
      join(EVIDENCE, 'finalize-preview.txt'),
      result.preview
        .map((p) => [`[${p.module}]`, ...p.lines.map((l) => `  ${l.label}: ${l.value}`)].join('\n'))
        .join('\n') + '\n',
    )
  }
})

describe('B5 end to end', () => {
  it('collect writes the four task files with rubric paths that exist', () => {
    const out = join(home, '.sitcon-unwrapped')
    expect(existsSync(join(out, KEY_FILE))).toBe(false) // deleted by finalize
    for (const t of ['anger', 'sessions', 'questions', 'verdict'])
      expect(taskText).toContain(`"task": "${t}"`)
    for (const m of taskText.matchAll(/"(?:rubric|axesRubric)": "([^"]+)"/g))
      expect(existsSync(m[1]!), m[1]).toBe(true)
  })

  it('task files contain no canary secret, path, code, log, email, repo name or tool output', () => {
    for (const c of NEVER) expect(taskText, c).not.toContain(c)
    expect(taskText).toContain('⟦secret⟧')
    expect(taskText).toContain('⟦path⟧')
    expect(taskText).toContain('⟦code⟧')
    expect(taskText).toContain('⟦log⟧')
  })

  it('state.json holds no canary text or secret (repo names stay for the verdict check)', () => {
    for (const c of NEVER.filter((x) => x !== CANARY.repo && x !== CANARY.owner))
      expect(stateText, c).not.toContain(c)
    expect(stateText).toContain(maskSecret(CANARY.shell))
  })

  it('finalize produces a valid string with semantic and leaks, and cleans up', () => {
    if (!result.ok) throw new Error()
    expect(payload[0][MetaKey.modules]).toEqual([1, 2, 3, 4, 5])
    expect(payload[0][MetaKey.agent]).toBe(1)
    const out = join(home, '.sitcon-unwrapped')
    expect(existsSync(join(out, 'tasks'))).toBe(false)
    expect(existsSync(join(out, 'labels'))).toBe(false)
    expect(existsSync(join(out, KEY_FILE))).toBe(false)
    expect(existsSync(join(out, 'state.json'))).toBe(false)
  })

  it('semantic module follows the labels', () => {
    const s = payload[4]!
    const [na, ns, nq] = s[SemanticKey.samples]
    expect(na).toBeGreaterThan(5)
    expect(ns).toBe(5) // 4 Claude Code sessions + 1 Codex session
    expect(nq).toBeGreaterThan(5)
    expect(s[SemanticKey.canary]).toBe(1000)
    expect(s[SemanticKey.verdicts]).toHaveLength(3)
    expect(s[SemanticKey.axes]).toEqual([700, 500])
    expect(s[SemanticKey.anger].reduce((a, c) => a + c[1], 0)).toBe(na)
  })

  it('leaks module counts by source; example keys only set the flag', () => {
    const l = payload[5]!
    const items = l[LeaksKey.items]
    const has = (type: number, source: number) =>
      items.some((i) => i[0] === type && i[1] === source)
    expect(has(LEAK_TYPE.GITHUB, LEAK_SOURCE.PASTED)).toBe(true)
    expect(has(LEAK_TYPE.OPENAI, LEAK_SOURCE.AGENT_READ)).toBe(true)
    expect(has(LEAK_TYPE.ANTHROPIC, LEAK_SOURCE.AGENT_READ)).toBe(true)
    expect(has(LEAK_TYPE.AWS, LEAK_SOURCE.SHELL)).toBe(true)
    expect(l[LeaksKey.exampleKey]).toBe(true)
    expect(l[LeaksKey.total]).toBe(4)
  })

  it('the most dangerous leak is only in the terminal preview, masked', () => {
    if (!result.ok) throw new Error()
    const leaks = result.preview.find((p) => p.module === 'leaks')!
    const worst = leaks.lines.find((l) => l.label.startsWith('most dangerous'))!
    expect(worst.value).toContain(maskSecret(CANARY.shell))
    for (const s of [result.framed, framedJson]) {
      expect(s).not.toContain(maskSecret(CANARY.shell))
      for (const c of NEVER) expect(s, c).not.toContain(c)
      expect(s).not.toContain(CANARY.shell.slice(4, -2))
    }
  })
})
