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
  lineSegments,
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

/**
 * The whole clipboard text, frozen before U1b redesigned F3 around it. The agent picker only
 * changes the steps shown around the prompt; this must not move.
 */
const GOLDEN_FULL = [
  '請幫我跑 Unwrapped（SITCON 的 2026 程式人年度回顧）。',
  '1. 執行：npx @sitcon/unwrapped@1.0.0 collect --modules git,agent,shell,semantic,leaks --emails you@example.com --nonce 42130613',
  '2. 打開 ~/.sitcon-unwrapped/tasks/ 裡的每個任務檔，先讀檔案裡 rubric 指向的判讀規則，再照任務檔的 output 格式把結果寫進 ~/.sitcon-unwrapped/labels/<任務>.json。只輸出規定的代碼與 3 句評語，不要引用原文，也不要寫進任何密鑰、路徑、repo 名稱或個資。',
  '3. 執行：npx @sitcon/unwrapped@1.0.0 finalize',
  '4. 把印出的預覽給我看，並告訴我字串有沒有複製到剪貼簿；沒有的話，給我 sc42.txt 的完整路徑。',
].join('\n')

const GOLDEN_TERMINAL =
  'npx @sitcon/unwrapped@1.0.0 collect --modules git,agent,shell,leaks --emails you@example.com --nonce 42130613 && npx @sitcon/unwrapped@1.0.0 finalize'

describe('prompt', () => {
  it('is byte-for-byte the golden prompt', () => {
    expect(buildPrompt(base)).toBe(GOLDEN_FULL)
    expect(buildPrompt({ ...base, noAgent: true, modules: { ...ALL_ON, semantic: false } })).toBe(
      GOLDEN_TERMINAL,
    )
  })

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

describe('lineSegments', () => {
  const lines = [
    ...buildPromptLines(base),
    ...buildPromptLines({ ...base, noAgent: true }),
    ...buildPromptLines({
      ...base,
      emails: ['a.very.long.name@example.com', '1+me@users.noreply.github.com'],
    }),
  ]

  it('gives every line back unchanged', () => {
    for (const line of lines)
      expect(
        lineSegments(line)
          .map((s) => s.text)
          .join(''),
      ).toBe(line)
  })

  it('keeps every space-free ASCII token in one code run', () => {
    for (const line of lines) {
      const code = lineSegments(line)
        .filter((s) => s.code)
        .map((s) => s.text)
      for (const word of line.split(' ')) {
        // Pure ASCII words (commands, flags, paths) must each be exactly one run.
        if (/^[!-~]+$/.test(word)) expect(code, word).toContain(word)
      }
      for (const run of code) expect(run).not.toMatch(/\s/)
    }
  })

  it('never splits the words the old renderer broke, nor a path with a placeholder', () => {
    const code = lines.flatMap((l) =>
      lineSegments(l)
        .filter((s) => s.code)
        .map((s) => s.text),
    )
    for (const token of [
      'collect',
      'finalize',
      '--modules',
      'git,agent,shell,semantic,leaks',
      '@sitcon/unwrapped@1.0.0',
      '~/.sitcon-unwrapped/tasks/',
      '~/.sitcon-unwrapped/labels/<任務>.json',
      'a.very.long.name@example.com,1+me@users.noreply.github.com',
    ]) {
      expect(code).toContain(token)
    }
  })

  it('leaves CJK prose and spaces outside code runs, so they wrap normally', () => {
    const segs = lineSegments('2. 打開 ~/.sitcon-unwrapped/tasks/ 裡的每個任務檔。')
    expect(segs).toEqual([
      { text: '2.', code: true },
      { text: ' 打開 ', code: false },
      { text: '~/.sitcon-unwrapped/tasks/', code: true },
      { text: ' 裡的每個任務檔。', code: false },
    ])
  })
})
