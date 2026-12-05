// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { afterAll, describe, expect, it } from 'vitest'

/**
 * /lab (and this demo) must never ship: a plain production build drops every
 * lab chunk, and only VITE_LAB=1 (Playwright's webServer build) keeps it.
 * Builds the app twice into temp folders and looks for a lab-only string.
 */
const root = fileURLToPath(new URL('../../../..', import.meta.url))
const MARKER = 'Three demo stories from the full fixture'
const dirs: string[] = []

async function buildJs(lab: boolean): Promise<string> {
  const { build } = await import('vite')
  const outDir = mkdtempSync(join(tmpdir(), 'unwrapped-lab-build-'))
  dirs.push(outDir)
  const previous = process.env.VITE_LAB
  if (lab) process.env.VITE_LAB = '1'
  else delete process.env.VITE_LAB
  try {
    await build({ root, logLevel: 'silent', build: { outDir, emptyOutDir: true } })
  } finally {
    if (previous === undefined) delete process.env.VITE_LAB
    else process.env.VITE_LAB = previous
  }
  const assets = join(outDir, 'assets')
  return readdirSync(assets)
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(join(assets, f), 'utf8'))
    .join('\n')
}

afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))

// Each case runs a real Vite build. Under a parallel full-repo test run on a busy machine a
// build can take minutes, so each case gets a generous timeout (cases in a file run in order).
describe('lab build gate', () => {
  it('drops /lab/stories from a plain build', async () => {
    expect(await buildJs(false)).not.toContain(MARKER)
  }, 300_000)

  it('keeps it with VITE_LAB=1', async () => {
    expect(await buildJs(true)).toContain(MARKER)
  }, 300_000)
})
