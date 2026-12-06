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
  isPlainEmail,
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

/** F3's defaults (U2a): every module on, the login from F2, no extra addresses. */
const base = {
  modules: ALL_ON,
  github: 'octo-cat',
  emails: [] as string[],
  nonce: 42130613,
  noAgent: false,
}

/**
 * The whole clipboard text with the defaults. U2a replaced `--emails` by `--github`: the
 * collector finds the addresses itself. The agent picker never changes this.
 */
const GOLDEN_FULL = [
  '請幫我跑 Unwrapped（SITCON 的 2026 程式人年度回顧）。',
  '1. 執行：npx @sitcon/unwrapped@latest collect --modules git,agent,shell,semantic,leaks --github octo-cat --nonce 42130613 --agent',
  '2. 打開 ~/.sitcon-unwrapped/tasks/ 裡的每個任務檔，先讀檔案裡 rubric 指向的判讀規則，再照任務檔的 output 格式把結果寫進 ~/.sitcon-unwrapped/labels/<任務>.json。只輸出規定的代碼與 3 句評語，不要引用原文，也不要寫進任何密鑰、路徑、repo 名稱或個資。',
  '3. 執行：npx @sitcon/unwrapped@latest finalize --agent',
  '4. 把最後拿到的字串原封不動放進一個程式碼區塊給我，讓我直接複製；再告訴我它有沒有複製到剪貼簿，並提醒我它也存在 sc42.txt（給我完整路徑）。結果先別看也別跟我說，我想自己在網站上拆。',
  '如果指令被拒絕或在等我確認，請告訴我要按同意（Allow／核准）才能繼續，並一步一步教我在目前的 agent 裡怎麼做。遇到其他問題（Node 版本、網路、權限、找不到檔案等），請自己想辦法解決、盡量幫我處理好，真的需要我動手時再告訴我具體該做什麼。',
].join('\n')

const GOLDEN_TERMINAL =
  'npx @sitcon/unwrapped@latest collect --modules git,agent,shell,leaks --github octo-cat --nonce 42130613 && npx @sitcon/unwrapped@latest finalize'

describe('prompt', () => {
  it('is byte-for-byte the golden prompt', () => {
    expect(buildPrompt(base)).toBe(GOLDEN_FULL)
    expect(buildPrompt({ ...base, noAgent: true, modules: { ...ALL_ON, semantic: false } })).toBe(
      GOLDEN_TERMINAL,
    )
  })

  it('matches the PLAN template with everything on', () => {
    const lines = buildPromptLines(base)
    expect(lines).toHaveLength(6)
    expect(lines[1]).toBe(
      `1. 執行：npx ${COLLECTOR_SPEC} collect --modules git,agent,shell,semantic,leaks --github octo-cat --nonce 42130613 --agent`,
    )
    expect(lines[2]).toMatch(/^2\. /)
    expect(lines[3]).toBe(`3. 執行：npx ${COLLECTOR_SPEC} finalize --agent`)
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
    expect(lines).toHaveLength(5)
    expect(lines[1]).toContain('--modules git,agent,shell,leaks ')
    expect(lines[2]).toBe(`2. 執行：npx ${COLLECTOR_SPEC} finalize --agent`)
    expect(lines[3]).toMatch(/^3\. /)
  })

  it('leaves switched-off modules out of --modules and GitHub never appears there', () => {
    const cmd = collectCommand({ ...base, modules: { ...ALL_ON, shell: false, leaks: false } })
    expect(cmd).toContain('--modules git,agent,semantic ')
    expect(/--modules (\S+)/.exec(cmd)?.[1]).not.toContain('github')
  })

  it('carries no --emails by default and the login only when there is a valid one', () => {
    expect(collectCommand(base)).not.toContain('--emails')
    expect(collectCommand({ ...base, github: null })).not.toContain('--github')
    expect(collectCommand({ ...base, github: null })).toBe(
      `npx ${COLLECTOR_SPEC} collect --modules git,agent,shell,semantic,leaks --nonce 42130613 --agent`,
    )
  })

  it('never puts an unvalidated login into the command', () => {
    for (const bad of ['octo cat', '-octo', 'a;rm -rf ~', '$(id)', 'x'.repeat(40), 'a--b', '']) {
      const cmd = collectCommand({ ...base, github: bad })
      expect(cmd, bad).not.toContain('--github')
    }
  })

  it('adds extra addresses after the login, and both only while git is read', () => {
    const extra = { ...base, emails: ['Work@Corp.example', 'school@uni.example'] }
    expect(collectCommand(extra)).toContain(
      '--github octo-cat --emails work@corp.example,school@uni.example --nonce',
    )
    const noGit = collectCommand({ ...extra, modules: { ...ALL_ON, git: false } })
    expect(noGit).not.toContain('--emails')
    expect(noGit).not.toContain('--github')
    expect(collectCommand({ ...base, emails: [' ', ''] })).not.toContain('--emails')
  })

  it('lower-cases and de-duplicates addresses, dropping anything not plain', () => {
    expect(normalizeEmails(['A@x.io', 'a@x.io', 'bad', '1+me@users.noreply.github.com'])).toEqual([
      'a@x.io',
      '1+me@users.noreply.github.com',
    ])
  })

  it('never lets a shell-active address into the command', () => {
    for (const bad of [
      'a$(id)@x.io',
      'a`id`@x.io',
      "a'b@x.io",
      'a;b@x.io',
      'a b@x.io',
      'a,b@x.io',
      'a@x',
      'a@x.io;rm',
      'a|b@x.io',
      'a&b@x.io',
      'a>b@x.io',
      '"a"@x.io',
    ]) {
      expect(isPlainEmail(bad), bad).toBe(false)
      expect(collectCommand({ ...base, emails: [bad] }), bad).not.toContain('--emails')
    }
    expect(isPlainEmail(' Me+tag@Mail.Example.org ')).toBe(true)
  })

  it('gives people without an agent one terminal line', () => {
    const lines = buildPromptLines({ ...base, noAgent: true, modules: initialSelection(true) })
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(
      /^npx .* collect --modules git,agent,shell,leaks .*&& npx .* finalize$/,
    )
    expect(buildPrompt({ ...base, noAgent: true })).not.toContain('\n')
  })

  it('asks agents for plain output and gives people the decorated terminal screen', () => {
    const agentLines = buildPromptLines(base).filter((l) => l.includes('npx '))
    expect(agentLines).toHaveLength(2)
    for (const l of agentLines) expect(l).toMatch(/ --agent$/)
    expect(buildPrompt({ ...base, noAgent: true })).not.toContain('--agent')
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
    ...buildPromptLines({ ...base, github: null }),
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
      '--github',
      'octo-cat',
      '@sitcon/unwrapped@latest',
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
