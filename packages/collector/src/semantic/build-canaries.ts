// Extracts the ```json canaries blocks from the rubrics in @unwrapped/content into
// src/semantic/canaries.generated.json, so the bundle carries them without reading markdown.
//
//   node src/semantic/build-canaries.ts
//
// A test fails when the generated file is stale.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const RUBRIC_DIR = join(HERE, '..', '..', '..', 'content', 'data', 'rubrics')
const OUT = join(HERE, 'canaries.generated.json')

export const RUBRIC_FILES = {
  anger: 'anger.md',
  sessions: 'collab.md',
  questions: 'questions.md',
  verdict: 'verdict.md',
  axes: 'persona-axes.md',
} as const

function block(md: string): unknown {
  const m = /```json canaries\n([\s\S]*?)\n```/.exec(md)
  if (!m?.[1]) throw new Error('no canaries block')
  return JSON.parse(m[1])
}

export function generate(): string {
  const out: Record<string, unknown> = {}
  for (const [task, file] of Object.entries(RUBRIC_FILES))
    out[task] = block(readFileSync(join(RUBRIC_DIR, file), 'utf8'))
  return JSON.stringify(out, null, 1) + '\n'
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(OUT, generate())
  process.stdout.write(`wrote ${OUT}\n`)
}
