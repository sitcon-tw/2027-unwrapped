// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { afterAll, describe, expect, it } from 'vitest'

/**
 * The /story lab flags (?fixture=, ?story=, ?freeze=) live behind __LAB__:
 * a plain production build must not contain the lab harness, its share
 * template or the fixture data, so `?fixture=` does nothing there and
 * /story only reads the store. VITE_LAB=1 (the e2e build) keeps them.
 */
const root = fileURLToPath(new URL('../../../..', import.meta.url))
/** Strings that exist only in the lab harness and the fixture JSON. */
const MARKERS = ['__storyLab', 'Mei Lin']
const dirs: string[] = []

async function buildJs(lab: boolean): Promise<string> {
  const { build } = await import('vite')
  const outDir = mkdtempSync(join(tmpdir(), 'unwrapped-story-lab-'))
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

describe('/story lab flags', () => {
  it('are compiled out of a plain build (?fixture= is ignored)', async () => {
    const js = await buildJs(false)
    for (const marker of MARKERS) expect(js).not.toContain(marker)
  }, 120_000)

  it('are kept with VITE_LAB=1', async () => {
    const js = await buildJs(true)
    for (const marker of MARKERS) expect(js).toContain(marker)
  }, 120_000)
})
