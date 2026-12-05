import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ALL_ON, initialSelection } from './modules'
import {
  buildPrompt,
  buildPromptLines,
  collectCommand,
  COLLECTOR_SPEC,
  hasLocalModules,
  newNonce,
  normalizeEmails,
} from './prompt'

/** The final step-2 text from B5's PROMPT.md (authoritative for the agent instructions). */
function promptMdStep(): string {
  const path = join(import.meta.dirname, '../../../../packages/collector/src/semantic/PROMPT.md')
  const block = /```text\n([^\n]+)\n```/.exec(readFileSync(path, 'utf8'))
  if (!block?.[1]) throw new Error('PROMPT.md has no text block')
  return block[1]
}

const base = { modules: ALL_ON, emails: ['you@example.com'], nonce: 42130613, noAgent: false }

describe('prompt', () => {
  it('matches the PLAN template with everything on', () => {
    const lines = buildPromptLines(base)
    expect(lines).toHaveLength(5)
    expect(lines[1]).toBe(
      `1. 執行：npx ${COLLECTOR_SPEC} collect --modules git,agent,shell,semantic,leaks --emails you@example.com --nonce 42130613`,
    )
    expect(lines[2]).toMatch(/^2\. /)
    expect(lines[3]).toBe(`3. 執行：npx ${COLLECTOR_SPEC} finalize`)
    expect(lines[4]).toMatch(/^4\. /)
  })

  it('carries the PROMPT.md labelling step word for word', () => {
    const step = promptMdStep()
    expect(step).toMatch(/^2\. /)
    expect(buildPromptLines(base)[2]).toBe(step)
    expect(buildPrompt(base)).toContain(step)
  })

  it('drops the labelling step and renumbers when semantic is off', () => {
    const lines = buildPromptLines({ ...base, modules: { ...ALL_ON, semantic: false } })
    expect(lines).toHaveLength(4)
    expect(lines[1]).toContain('--modules git,agent,shell,leaks ')
    expect(lines[2]).toBe(`2. 執行：npx ${COLLECTOR_SPEC} finalize`)
    expect(lines[3]).toMatch(/^3\. /)
  })

  it('leaves switched-off modules out of --modules and GitHub never appears there', () => {
    const cmd = collectCommand({ ...base, modules: { ...ALL_ON, shell: false, leaks: false } })
    expect(cmd).toContain('--modules git,agent,semantic ')
    expect(cmd).not.toContain('github')
  })

  it('omits --emails without git, and without any address', () => {
    expect(collectCommand({ ...base, modules: { ...ALL_ON, git: false } })).not.toContain(
      '--emails',
    )
    expect(collectCommand({ ...base, emails: [' '] })).not.toContain('--emails')
  })

  it('merges GitHub and typed addresses, lower-cased and de-duplicated', () => {
    expect(normalizeEmails(['A@x.io', 'a@x.io', 'bad', '1+me@users.noreply.github.com'])).toEqual([
      'a@x.io',
      '1+me@users.noreply.github.com',
    ])
  })

  it('gives people without an agent one terminal line', () => {
    const lines = buildPromptLines({ ...base, noAgent: true, modules: initialSelection(true) })
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(
      /^npx .* collect --modules git,agent,shell,leaks .*&& npx .* finalize$/,
    )
    expect(buildPrompt({ ...base, noAgent: true })).not.toContain('\n')
  })

  it('issues nonces of at least 8 digits within the schema range', () => {
    expect(newNonce(() => 0)).toBe(10_000_000)
    expect(newNonce(() => 0xffffffff)).toBeLessThanOrEqual(4_294_967_295)
    for (let i = 0; i < 200; i++) {
      const n = newNonce()
      expect(String(n).length).toBeGreaterThanOrEqual(8)
      expect(n).toBeLessThanOrEqual(4_294_967_295)
    }
  })

  it('needs at least one local module', () => {
    expect(
      hasLocalModules({
        ...ALL_ON,
        git: false,
        agent: false,
        shell: false,
        semantic: false,
        leaks: false,
      }),
    ).toBe(false)
    expect(hasLocalModules(ALL_ON)).toBe(true)
  })
})
