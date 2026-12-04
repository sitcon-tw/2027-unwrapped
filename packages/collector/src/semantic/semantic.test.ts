import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeAll, describe, expect, it } from 'vitest'

import { runCollect } from '../collect'
import { runFinalize } from '../finalize'
import { SAMPLE_KEYS } from '../leaks/fixtures'
import { AXIS_CODES, AXIS_LEVELS } from './axes'
import { generate as generateCanaries } from './build-canaries'
import canaries from './canaries.generated.json' with { type: 'json' }
import { runFakeAgent } from './fake-agent'
import { B5_EMAIL, B5_NONCE, CANARY, makeB5Home } from './fixture-home'
import { CODE, LOG, maskMessage, PATH, repoMatcher, SECRET } from './mask'
import { angerScore, skeleton, toolKind } from './select'
import { repoTerms, verdictProblem } from './validate'

describe('masking', () => {
  it('replaces code, logs, secrets, paths, URLs, emails and repo names', () => {
    const raw = [
      `看一下 ${CANARY.path} 和 src/app/main.ts`,
      '```ts',
      `const ${CANARY.codeToken} = 1`,
      '```',
      'Traceback (most recent call last):',
      '  File "a.py", line 3, in <module>',
      `ValueError: ${CANARY.logToken}`,
      `token ${SAMPLE_KEYS.github} 和 ${SAMPLE_KEYS.openai}`,
      `寄給 ${CANARY.email}，文件在 https://docs.example.com/x?y=1`,
      `${CANARY.repo} 壞了`,
    ].join('\n')
    const out = maskMessage(raw, repoMatcher([`${CANARY.owner}/${CANARY.repo}`]))
    for (const c of [
      CANARY.path,
      'src/app/main.ts',
      CANARY.codeToken,
      CANARY.logToken,
      SAMPLE_KEYS.github,
      SAMPLE_KEYS.openai,
      CANARY.email,
      'docs.example.com',
      CANARY.repo,
    ])
      expect(out).not.toContain(c)
    for (const p of [CODE, LOG, SECRET, PATH]) expect(out).toContain(p)
    expect(out).toContain('壞了')
  })

  it('keeps ordinary Chinese and short inline code', () => {
    expect(maskMessage('我說過不要用 `any`，你又用了')).toBe('我說過不要用 `any`，你又用了')
    expect(maskMessage('上一輪說要用 A，現在又說 B 比較好？')).toBe(
      '上一輪說要用 A，現在又說 B 比較好？',
    )
  })

  it('truncates to about 300 graphemes', () => {
    const out = maskMessage('好'.repeat(500))
    expect([...out].length).toBe(300)
    expect(out.endsWith('…')).toBe(true)
  })
})

describe('sampling helpers', () => {
  it('scores frustrated messages', () => {
    expect(angerScore('不對，我沒叫你改那個')).toBeGreaterThanOrEqual(2)
    expect(angerScore('幫我加一個按鈕')).toBe(0)
  })

  it('builds skeletons in the rubric format', () => {
    const at = 1790000000
    const sk = skeleton({
      agent: 1,
      id: 's',
      human: true,
      plan: true,
      events: [
        { kind: 'human', at, offset: 480, text: 'a' },
        { kind: 'tool', at, offset: 480, name: 'Read' },
        { kind: 'tool', at, offset: 480, name: 'Read' },
        { kind: 'tool', at, offset: 480, name: 'mcp__x__y' },
        { kind: 'interrupt', at, offset: 480 },
        { kind: 'tool', at, offset: 480, name: 'exec_command' },
      ],
    })
    expect(sk).toEqual({
      turns: 1,
      interrupts: 1,
      planMode: true,
      tools: ['read×2', 'mcp×1', 'bash×1'],
    })
    for (const t of sk.tools) expect(t).toMatch(/^[a-z]+×\d+$/)
    expect(toolKind('WeirdTool2')).toBe('weirdtool')
  })
})

describe('canaries', () => {
  it('canaries.generated.json is up to date (run `pnpm --filter @sitcon/unwrapped canaries`)', () => {
    expect(
      JSON.parse(readFileSync(join(import.meta.dirname, 'canaries.generated.json'), 'utf8')),
    ).toEqual(JSON.parse(generateCanaries()))
  })

  it('persona-axes.md has at least 3 canaries per level, valid ids and short texts', () => {
    const ids = new Set<string>()
    for (const c of canaries.axes) {
      expect(c.id).toMatch(/^[a-z]+-c\d{2}$/)
      expect([...c.text].length).toBeLessThanOrEqual(300)
      ids.add(c.id)
    }
    expect(ids.size).toBe(canaries.axes.length)
    for (const code of [...AXIS_CODES.feeling, ...AXIS_CODES.judging])
      expect(canaries.axes.filter((c) => c.code === code).length, code).toBeGreaterThanOrEqual(3)
    for (const c of canaries.axes)
      expect([...AXIS_CODES.feeling, ...AXIS_CODES.judging]).toContain(c.code)
  })

  it('axis permille table is monotonic and inside 0..1000', () => {
    for (const levels of Object.values(AXIS_LEVELS)) {
      const v = Object.values(levels)
      expect([...v].sort((a, b) => a - b)).toEqual(v)
      for (const x of v) expect(x).toBeGreaterThan(0)
      for (const x of v) expect(x).toBeLessThan(1000)
    }
  })
})

describe('verdict checks', () => {
  const repos = repoTerms([`${CANARY.owner}/${CANARY.repo}`, CANARY.repo, 'code', 'sitcon-website'])

  it('verdict.md canaries: OK pass; TOO_LONG and LINK fail; NAMES fail when the name is a repo', () => {
    for (const c of canaries.verdict) {
      const p = verdictProblem(c.text, repos)
      if (c.reason === 'OK') expect(p, c.id).toBeUndefined()
      if (c.reason === 'TOO_LONG' || c.reason === 'LINK') expect(p, c.id).toBeDefined()
    }
    expect(verdictProblem('你在 sitcon-website 上花的時間最多。', repos)).toBeDefined()
    expect(verdictProblem('你跟 @octocat 一樣愛在半夜 push。', repos)).toBeDefined()
  })

  it('generic directory names are not treated as repo names', () => {
    expect(repos).not.toContain('code')
    expect(verdictProblem('你寫 code 的時間總在深夜。', repos)).toBeUndefined()
  })

  it('rejects secrets and multi-sentence verdicts', () => {
    expect(verdictProblem(`key ${SAMPLE_KEYS.aws}`, repos)).toBeDefined()
    expect(verdictProblem('你很認真。你也很晚睡。', repos)).toBe('is more than one sentence')
  })
})

describe('finalize refuses bad labels', () => {
  let home: string
  let labelsDir: string
  let original: Record<string, Record<string, unknown>>

  beforeAll(async () => {
    home = makeB5Home().home
    await runCollect({
      modules: ['git', 'agent', 'shell', 'semantic', 'leaks'],
      emails: [B5_EMAIL],
      nonce: B5_NONCE,
      year: 2026,
      roots: [],
      excludes: [],
      home,
      env: {},
      pathDirs: [],
      now: () => 1796389170,
    })
    original = runFakeAgent(home)
    labelsDir = join(home, '.sitcon-unwrapped', 'labels')
  })

  const write = (task: string, labels: unknown) =>
    writeFileSync(join(labelsDir, `${task}.json`), JSON.stringify(labels))
  const restore = () => {
    for (const [t, l] of Object.entries(original)) write(t, l)
  }
  const finalize = () =>
    runFinalize({ home, env: { CLAUDECODE: '1' }, now: () => 1796389200, clipboard: false })

  async function refused(mutate: () => void): Promise<string[]> {
    restore()
    mutate()
    const r = await finalize()
    expect(r.ok).toBe(false)
    return r.ok ? [] : r.issues
  }

  it('code out of range', async () => {
    const issues = await refused(() => {
      const l = { ...original.anger! }
      l[Object.keys(l)[0]!] = 'ANGRY_AT_LIFE'
      write('anger', l)
    })
    expect(issues.join('\n')).toMatch(/anger: 1 label\(s\) are not codes from codes\.json anger/)
  })

  it('missing id', async () => {
    const issues = await refused(() => {
      const l = { ...original.questions! }
      delete l[Object.keys(l)[0]!]
      write('questions', l)
    })
    expect(issues.join('\n')).toMatch(/questions: 1 id\(s\) have no label/)
  })

  it('canaries judged wrong', async () => {
    const issues = await refused(() => runFakeAgent(home, { wrongCanaries: true }))
    expect(issues.join('\n')).toContain('判讀品質不足，請重跑')
  })

  it('verdict too long', async () => {
    const issues = await refused(() =>
      write('verdict', {
        ...original.verdict,
        verdicts: ['你'.repeat(41), '你很常問為什麼。', '明年也繼續問吧。'],
      }),
    )
    expect(issues.join('\n')).toMatch(/sentence 1 is longer than 40 graphemes/)
  })

  it('verdict with a URL', async () => {
    const issues = await refused(() =>
      write('verdict', {
        ...original.verdict,
        verdicts: ['有問題就去 https://example.com 問吧。', '你很常問為什麼。', '明年也繼續問吧。'],
      }),
    )
    expect(issues.join('\n')).toMatch(/sentence 1 contains a URL/)
  })

  it('verdict with a repo name', async () => {
    const issues = await refused(() =>
      write('verdict', {
        ...original.verdict,
        verdicts: ['你很常問為什麼。', `你在 ${CANARY.repo} 花了最多時間。`, '明年也繼續問吧。'],
      }),
    )
    expect(issues.join('\n')).toMatch(/sentence 2 names a repo or project/)
  })

  it('not exactly three verdicts', async () => {
    const issues = await refused(() =>
      write('verdict', { ...original.verdict, verdicts: ['你很常問為什麼。'] }),
    )
    expect(issues.join('\n')).toMatch(/exactly 3 strings/)
  })

  it('accepts the original labels afterwards', async () => {
    restore()
    const r = await finalize()
    expect(r.ok).toBe(true)
  })
})
