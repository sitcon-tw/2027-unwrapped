import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { parseArgs } from '../src/args'
import { runCollect, type CollectOutcome } from '../src/collect'
import { collectLinesAgent, TEMP_FILES_NOTE } from '../src/output/messages'
import { runClean } from '../src/paths'
import { readState } from '../src/state'

function homeWithLeftovers(): { home: string; out: string } {
  const home = mkdtempSync(join(tmpdir(), 'sc42-clean-'))
  const out = join(home, '.sitcon-unwrapped')
  mkdirSync(join(out, 'tasks'), { recursive: true })
  mkdirSync(join(out, 'labels'), { recursive: true })
  writeFileSync(join(out, 'state.json'), '{"v":1,"stale":true}')
  writeFileSync(join(out, 'tasks', 'anger.json'), '{}')
  writeFileSync(join(out, 'labels', 'anger.json'), '{}')
  writeFileSync(join(out, 'semantic-key.json'), '{"v":1,"anger":{"x":{"quote":"stale"}}}')
  writeFileSync(join(out, 'sc42.txt'), 'SC42.1.x.y\n')
  return { home, out }
}

const collectIn = (home: string) =>
  runCollect({
    modules: ['shell'],
    emails: [],
    nonce: 1,
    year: 2026,
    roots: [],
    excludes: [],
    home,
    env: {},
    pathDirs: [],
    now: () => 1796389200,
  })

describe('stale files from an unfinished run', () => {
  it('collect removes the old state.json, tasks/, labels/ and semantic-key.json before running', async () => {
    const { home, out } = homeWithLeftovers()
    await collectIn(home) // shell only: semantic writes no new key
    expect(existsSync(join(out, 'tasks'))).toBe(false)
    expect(existsSync(join(out, 'labels'))).toBe(false)
    expect(existsSync(join(out, 'semantic-key.json'))).toBe(false)
    const state = await readState(join(out, 'state.json'))
    expect(state?.startedAt).toBe(1796389200)
    expect(JSON.stringify(state)).not.toContain('stale')
    expect(existsSync(join(out, 'sc42.txt'))).toBe(true)
  })

  it('collect output ends with the temporary-files note', async () => {
    const { home } = homeWithLeftovers()
    const lines = collectLinesAgent(await collectIn(home))
    expect(lines.at(-1)).toBe(TEMP_FILES_NOTE)
    expect(TEMP_FILES_NOTE).toMatch(/^finalize will delete the temporary files/)
  })

  it('collectLinesAgent does not depend on module results', () => {
    const r = { state: { results: {} }, seconds: 0, unavailable: [] } as unknown as CollectOutcome
    expect(collectLinesAgent(r).at(-1)).toBe(TEMP_FILES_NOTE)
  })
})

describe('unwrapped clean', () => {
  it('parses clean and clean --all', () => {
    expect(parseArgs(['clean'])).toEqual({ kind: 'clean', all: false })
    expect(parseArgs(['clean', '--all'])).toEqual({ kind: 'clean', all: true })
  })

  it('removes state.json, tasks, labels and semantic-key.json but keeps sc42.txt', async () => {
    const { home, out } = homeWithLeftovers()
    const r = await runClean(home, false)
    const temporary = ['state.json', 'tasks', 'labels', 'semantic-key.json']
    expect(r).toEqual({ removed: temporary, keptString: true })
    for (const n of temporary) expect(existsSync(join(out, n))).toBe(false)
    expect(existsSync(join(out, 'sc42.txt'))).toBe(true)
  })

  it('--all also removes sc42.txt and the empty folder', async () => {
    const { home, out } = homeWithLeftovers()
    const r = await runClean(home, true)
    expect(r.removed).toEqual(['state.json', 'tasks', 'labels', 'semantic-key.json', 'sc42.txt'])
    expect(existsSync(out)).toBe(false)
  })

  it('is a no-op when nothing exists', async () => {
    const home = mkdtempSync(join(tmpdir(), 'sc42-clean-empty-'))
    expect(await runClean(home, true)).toEqual({ removed: [], keptString: false })
  })
})
