import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { inlineScriptSources } from './inline-scripts.mjs'

const PREPARE = join(import.meta.dirname, 'prepare.mjs')
const sha = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

// The two inline scripts the home shell puts into index.html (P3), as text, plus what a real
// build has around them: the external module, a modulepreload, a stylesheet, a data block.
const HEAD_SCRIPT = `if(location.pathname.replace(/\\/+$/,'')!=="")document.documentElement.setAttribute('data-no-shell','')`
const FIT_SCRIPT = `(function(){var h=document.querySelector('#home-shell h1');if(!h)return;h.setAttribute('data-fit','1')})()`
const INDEX_HTML = `<!doctype html>
<html lang="zh-Hant-TW">
  <head>
    <script>${HEAD_SCRIPT}</script>
    <meta charset="UTF-8" />
    <script type="module" crossorigin src="/assets/index-abc.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-abc.css">
    <script type="application/ld+json">{"@context":"https://schema.org"}</script>
  </head>
  <body>
    <div id="home-shell"><h1>Unwrapped</h1></div>
    <script>${FIT_SCRIPT}</script>
    <div id="root"></div>
  </body>
</html>
`

const dirs = []
function dist(html) {
  const dir = mkdtempSync(join(tmpdir(), 'prepare-'))
  dirs.push(dir)
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), html)
  return dir
}
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const run = (dir, env = {}) =>
  spawnSync('node', [PREPARE, dir], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, API_ORIGIN: 'https://api.example.org', ...env },
  })

/** The directive list of the _headers' Content-Security-Policy, by name. */
function directives(dir) {
  const line = readFileSync(join(dir, '_headers'), 'utf8')
    .split('\n')
    .find((l) => l.trim().startsWith('Content-Security-Policy:'))
  return new Map(
    line
      .replace(/^\s*Content-Security-Policy:\s*/, '')
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.split(' ')[0], d]),
  )
}

describe('prepare.mjs: CSP for the inline scripts of index.html', () => {
  it('lists the hash of each inline script in script-src, and nothing like unsafe-inline', () => {
    const dir = dist(INDEX_HTML)
    const result = run(dir)
    expect(result.status, result.stderr).toBe(0)
    const scriptSrc = directives(dir).get('script-src')
    expect(scriptSrc).toBe(`script-src 'self' ${sha(HEAD_SCRIPT)} ${sha(FIT_SCRIPT)}`)
    expect(scriptSrc).not.toMatch(/unsafe-inline|unsafe-eval|unsafe-hashes|\*|https?:/)
    // The data block and the external module add nothing.
    expect(scriptSrc.match(/sha256-/g)).toHaveLength(2)
    // default-src stays 'self', and the rest of the policy is still there.
    const csp = directives(dir)
    expect(csp.get('default-src')).toBe("default-src 'self'")
    expect(csp.get('object-src')).toBe("object-src 'none'")
    expect(result.stdout).toContain('2 script(s) allowed by hash')
  })

  it('keeps the GTM additions', () => {
    const dir = dist(INDEX_HTML)
    const result = run(dir, { GTM_ID: 'GTM-ABCD123' })
    expect(result.status, result.stderr).toBe(0)
    const scriptSrc = directives(dir).get('script-src')
    expect(scriptSrc).toBe(
      `script-src 'self' ${sha(HEAD_SCRIPT)} ${sha(FIT_SCRIPT)} https://www.googletagmanager.com`,
    )
  })

  it('adds the Meta Pixel hosts only with META_PIXEL=true and GTM', () => {
    const dir = dist(INDEX_HTML)
    const result = run(dir, { GTM_ID: 'GTM-ABCD123', META_PIXEL: 'true' })
    expect(result.status, result.stderr).toBe(0)
    const csp = directives(dir)
    expect(csp.get('script-src')).toBe(
      `script-src 'self' ${sha(HEAD_SCRIPT)} ${sha(FIT_SCRIPT)} https://www.googletagmanager.com https://connect.facebook.net`,
    )
    expect(csp.get('img-src')).toContain('https://www.facebook.com')
    expect(csp.get('connect-src')).toContain('https://www.facebook.com')
    expect(csp.get('script-src')).not.toMatch(/jsdelivr|unpkg/)

    const plain = dist(INDEX_HTML)
    expect(run(plain, { GTM_ID: 'GTM-ABCD123' }).status).toBe(0)
    expect([...directives(plain).values()].join(';')).not.toContain('facebook')

    const noGtm = run(dist(INDEX_HTML), { META_PIXEL: 'true' })
    expect(noGtm.status).not.toBe(0)
    expect(noGtm.stderr).toContain('META_PIXEL needs GTM_ID')
  })

  it('adds no hash when there is no inline script', () => {
    const dir = dist('<!doctype html><head><script type="module" src="/a.js"></script></head>')
    expect(run(dir).status).toBe(0)
    expect(directives(dir).get('script-src')).toBe("script-src 'self'")
  })

  it('fails the build when an inline script cannot be hashed', () => {
    for (const html of [
      '<!doctype html><head><script>never closed();</head><body></body>',
      '<!doctype html><head><script type="module"',
    ]) {
      const dir = dist(html)
      const result = run(dir)
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('cannot hash the inline scripts')
    }
  })

  it('is deterministic: the same dist gives the same _headers', () => {
    const dir = dist(INDEX_HTML)
    expect(run(dir).status).toBe(0)
    const first = readFileSync(join(dir, '_headers'), 'utf8')
    expect(run(dir).status).toBe(0)
    expect(readFileSync(join(dir, '_headers'), 'utf8')).toBe(first)
  })
})

describe('inlineScriptSources', () => {
  it('hashes the text exactly as served, and as the parser sees it (CRLF becomes LF)', () => {
    const text = '\n  var a = 1;\n  var b = "</sc" + "ript>";\n'
    expect(inlineScriptSources(`<script>${text}</script>`)).toEqual([sha(text)])
    expect(inlineScriptSources(`<script>${text.replaceAll('\n', '\r\n')}</script>`)).toEqual([
      sha(text),
    ])
    // One more space is another script: the hash is over every character.
    expect(inlineScriptSources(`<script>${text} </script>`)).toEqual([sha(text + ' ')])
  })

  it('skips external scripts and data blocks, handles case and attribute quirks, dedupes', () => {
    const html = [
      '<SCRIPT SRC="/a.js"></SCRIPT>',
      "<script src='/b.js' defer></script>",
      '<script type="importmap">{"imports":{}}</script>',
      '<script type="application/json">{}</script>',
      '<script type=module>run()</script>',
      '<script  nonce="x" >run()</script >',
      '<script>run()</script>',
    ].join('\n')
    expect(inlineScriptSources(html)).toEqual([sha('{"imports":{}}'), sha('run()')])
  })
})
