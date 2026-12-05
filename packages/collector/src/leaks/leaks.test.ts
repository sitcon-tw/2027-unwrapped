import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LeaksKey } from '@unwrapped/codec/node'
import { describe, expect, it } from 'vitest'

import { convert, generate, translate, Unsupported } from '../../vendor/gitleaks/convert'
import { SAMPLE_KEYS } from './fixtures'
import { LeakTally, maskSecret } from './index'
import { GITLEAKS, hasSecret, isExampleKey, redactSecrets, scan } from './rules'
import { LEAK_LEVEL, LEAK_SOURCE, LEAK_TYPE, leakLevel, leakType } from './types'

const DIR = import.meta.dirname

describe('gitleaks conversion', () => {
  it('vendors the upstream file with its MIT license and version', () => {
    const lic = readFileSync(join(DIR, '../../vendor/gitleaks/LICENSE'), 'utf8')
    expect(lic).toMatch(/^MIT License/)
    expect(GITLEAKS.version).toMatch(/^v8\.\d+\.\d+$/)
    expect(GITLEAKS.license).toContain('MIT')
  })

  it('generated JSON and report are up to date (run `pnpm --filter @sitcon/unwrapped gitleaks`)', () => {
    const g = generate()
    // compared after parsing / whitespace normalisation, since prettier formats both files
    const md = (t: string) => t.replace(/ +/g, ' ').replace(/-{3,}/g, '---').trim()
    expect(JSON.parse(readFileSync(join(DIR, 'rules.generated.json'), 'utf8'))).toEqual(
      JSON.parse(g.json),
    )
    expect(md(readFileSync(join(DIR, '../../vendor/gitleaks/REPORT.md'), 'utf8'))).toBe(
      md(g.report),
    )
  })

  it('reports enabled and disabled rules with reasons', () => {
    const g = generate()
    const r = JSON.parse(g.json) as ReturnType<typeof convert>
    expect(r.rules.length).toBeGreaterThan(200)
    for (const d of r.disabled) expect(d.reason.length).toBeGreaterThan(0)
    expect(g.report).toContain(`- Enabled: ${r.rules.length}`)
    expect(g.report).toContain(`- Disabled: ${r.disabled.length}`)
  })

  it('turns a leading (?i) into the i flag', () => {
    expect(translate('(?i)abc[a-z]')).toEqual({ source: 'abc[a-z]', flags: 'i' })
  })

  it('expands inline case flags by hand', () => {
    const t = translate('\\b(LTAI(?i)[a-z0-9]{2})x')
    expect(t.flags).toBe('')
    const re = new RegExp(t.source, t.flags)
    expect(re.test('LTAIaBx')).toBe(true)
    expect(re.test('LTAIaBX')).toBe(false)
    expect(re.test('ltaiab')).toBe(false)
    const off = translate('(?i)foo(?-i:BAR)')
    const re2 = new RegExp(off.source, off.flags)
    expect(re2.test('FOOBAR')).toBe(true)
    expect(re2.test('fooBAR')).toBe(true)
    expect(re2.test('foobar')).toBe(false)
    const grp = new RegExp(translate('hf_(?i:[a-z]{3})').source)
    expect(grp.test('hf_aBc')).toBe(true)
    expect(grp.test('HF_abc')).toBe(false)
  })

  it('translates \\z, POSIX classes, (?s), (?P<name>) and a leading ] in a class', () => {
    expect(new RegExp(translate('a\\z').source).test('xa')).toBe(true)
    expect(new RegExp(translate('^[[:alnum:]]+$').source).test('aZ9')).toBe(true)
    expect(new RegExp(translate('a(?s:.)b').source).test('a\nb')).toBe(true)
    expect(translate('(?P<x>a)').source).toBe('(?<x>a)')
    expect(new RegExp(translate('\\[[^]]+]').source).test('[abc]')).toBe(true)
  })

  it('refuses what JS cannot express', () => {
    expect(() => translate('\\p{L}+')).toThrow(Unsupported)
    expect(() => translate('(?m)^a')).toThrow(Unsupported)
  })
})

describe('detection', () => {
  it.each([
    ['aws', LEAK_TYPE.AWS, LEAK_LEVEL.DONT_PANIC],
    ['github', LEAK_TYPE.GITHUB, LEAK_LEVEL.DANGEROUS],
    ['openai', LEAK_TYPE.OPENAI, LEAK_LEVEL.DANGEROUS],
    ['anthropic', LEAK_TYPE.ANTHROPIC, LEAK_LEVEL.DANGEROUS],
    ['slack', LEAK_TYPE.SLACK, LEAK_LEVEL.MILD],
    ['privateKey', LEAK_TYPE.PRIVATE_KEY, LEAK_LEVEL.DONT_PANIC],
  ] as const)('%s', (name, type, level) => {
    const secret = SAMPLE_KEYS[name]
    const hits = scan(`here you go:\n${secret}\nthanks`)
    expect(hits).toHaveLength(1)
    const h = hits[0]!
    expect(h.example).toBe(false)
    expect(leakType(h.rule)).toBe(type)
    expect(leakLevel(leakType(h.rule), h.secret)).toBe(level)
  })

  it('finds database URLs with a password (local rule) but not placeholders', () => {
    const hits = scan('DATABASE_URL=postgres://app:Xk29fLq0pZ7w@db.internal:5432/app')
    expect(hits.map((h) => leakType(h.rule))).toEqual([LEAK_TYPE.DB_URL])
    expect(scan('postgres://user:password@localhost/db')).toEqual([])
  })

  it('recognises the Stripe docs keys, kept only as digests in rules.ts', () => {
    // Built from parts so this file holds no literal a secret scanner would match.
    const stripeDocs = [
      ['sk', 'test', '4eC39HqLyjWDarjtT1zdp7dc'],
      ['pk', 'test', 'TYooMQauvdEDq54NiTphI7jx'],
      ['sk', 'test', 'BQokikJOvBiI2HlWgH4olfQ2'],
    ].map((parts) => parts.join('_'))
    for (const key of stripeDocs) expect(isExampleKey(key)).toBe(true)
    expect(isExampleKey(['sk', 'test', '4eC39HqLyjWDarjtT1zdp7dd'].join('_'))).toBe(false)
    expect(isExampleKey('AKIAIOSFODNN7EXAMPLE')).toBe(true)
    expect(readFileSync(join(import.meta.dirname, 'rules.ts'), 'utf8')).not.toMatch(
      /[sp]k_test_[A-Za-z0-9]{8}/,
    )
  })

  it('flags official example keys instead of counting them', () => {
    const hits = scan('AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE')
    expect(hits.map((h) => h.example)).toEqual([true])
    const t = new LeakTally()
    t.add(LEAK_SOURCE.PASTED, { text: 'AKIAIOSFODNN7EXAMPLE', at: 1790000000, offset: 480 }, 2026)
    const m = t.module()
    expect(m[LeaksKey.exampleKey]).toBe(true)
    expect(m[LeaksKey.total]).toBe(0)
    expect(m[LeaksKey.items]).toEqual([])
  })

  it('keyword prefilter skips texts without keywords', () => {
    expect(scan('nothing to see here, just words and numbers 12345')).toEqual([])
  })

  it('redacts only the secret part of a match', () => {
    const out = redactSecrets(`token: ${SAMPLE_KEYS.github} ok`, '⟦secret⟧')
    expect(out).toBe('token: ⟦secret⟧ ok')
    expect(hasSecret(out)).toBe(false)
  })

  it('stays fast on large adversarial text', () => {
    const big = `curl ${'a'.repeat(200_000)} -H "Authorization: Bearer ${'b'.repeat(400_000)}`
    const t = Date.now()
    scan(big)
    expect(Date.now() - t).toBeLessThan(5000)
  })
})

describe('tally', () => {
  const at = (month: number) => Date.UTC(2026, month - 1, 10) / 1000

  it('counts distinct secrets per source in their first month and keeps the worst masked', () => {
    const t = new LeakTally()
    const gh = SAMPLE_KEYS.github
    t.add(LEAK_SOURCE.AGENT_READ, { text: gh, at: at(5), offset: 0 }, 2026)
    t.add(LEAK_SOURCE.AGENT_READ, { text: gh, at: at(3), offset: 0 }, 2026)
    t.add(LEAK_SOURCE.PASTED, { text: gh, at: at(4), offset: 0 }, 2026)
    t.add(LEAK_SOURCE.SHELL, { text: SAMPLE_KEYS.aws, at: at(6), offset: 0 }, 2026)
    t.add(
      LEAK_SOURCE.SHELL,
      { text: SAMPLE_KEYS.aws, at: Date.UTC(2025, 5, 1) / 1000, offset: 0 },
      2026,
    )
    const m = t.module()
    expect(m[LeaksKey.items]).toEqual([
      [LEAK_TYPE.AWS, LEAK_SOURCE.SHELL, 6, LEAK_LEVEL.DONT_PANIC, 1],
      [LEAK_TYPE.GITHUB, LEAK_SOURCE.PASTED, 4, LEAK_LEVEL.DANGEROUS, 1],
      [LEAK_TYPE.GITHUB, LEAK_SOURCE.AGENT_READ, 3, LEAK_LEVEL.DANGEROUS, 1],
    ])
    expect(m[LeaksKey.total]).toBe(3)
    const p = t.preview(2026)
    const worst = p.find((l) => l.label.startsWith('most dangerous'))!.value
    expect(worst).toContain(maskSecret(SAMPLE_KEYS.aws))
    expect(worst).not.toContain(SAMPLE_KEYS.aws)
    expect(JSON.stringify(m)).not.toContain(SAMPLE_KEYS.aws.slice(0, 4))
  })

  it('masks to the first 4 and last 2 characters', () => {
    expect(maskSecret(SAMPLE_KEYS.aws)).toBe('AKIA…NE')
    expect(maskSecret('abcdefg')).toBe('ab…')
    expect(maskSecret('abc')).toBe('…')
  })
})
