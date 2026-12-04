#!/usr/bin/env node
// Regenerate every illustration: node tools/halftone/generate.mjs [--check] [--only name]
// Writes <name>.svg (inline / <img>) and <name>.json (canvas point list) into
// apps/web/src/assets/illustrations/. Output is deterministic: same input, same bytes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, toJSON, toSVG } from './lib/halftone.mjs'
import { objects } from './scenes/objects.mjs'
import { places } from './scenes/places.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT = join(ROOT, 'apps/web/src/assets/illustrations')
const LIMIT = 40 * 1024

const args = process.argv.slice(2)
const check = args.includes('--check')
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null

/** Title keys must name an entry in the copy deck (packages/content/copy/actN.ts). */
function copyKeyExists(/** @type {string} */ key) {
  const [file, name] = key.split('.')
  try {
    return new RegExp(`^\\s*${name}:`, 'm').test(
      readFileSync(join(ROOT, 'packages/content/copy', `${file}.ts`), 'utf8'),
    )
  } catch {
    return false
  }
}

mkdirSync(OUT, { recursive: true })
let failed = false
const rows = []
for (const scene of [...places, ...objects]) {
  if (only && scene.name !== only) continue
  const r = render(scene)
  const svg = toSVG(scene, r)
  const json = JSON.stringify(toJSON(scene, r)) + '\n'
  const files = [
    [join(OUT, `${scene.name}.svg`), svg],
    [join(OUT, `${scene.name}.json`), json],
  ]
  for (const [path, content] of files) {
    if (check) {
      let prev = ''
      try {
        prev = readFileSync(path, 'utf8')
      } catch {
        /* missing */
      }
      if (prev !== content) {
        console.error(`stale: ${path}`)
        failed = true
      }
    } else writeFileSync(path, content)
  }
  if (!copyKeyExists(scene.titleKey))
    console.warn(`warning: ${scene.name} title key ${scene.titleKey} is not in the copy deck`)
  const bytes = Buffer.byteLength(svg)
  if (bytes > LIMIT) failed = true
  rows.push(
    `${scene.name.padEnd(30)} ${String(r.marks.length).padStart(5)} marks  ${(bytes / 1024).toFixed(1).padStart(5)} KB${bytes > LIMIT ? '  OVER 40 KB' : ''}`,
  )
}
console.log(rows.join('\n'))
if (failed) {
  console.error(
    check ? 'halftone: output is stale or over budget' : 'halftone: an SVG is over 40 KB',
  )
  process.exit(1)
}
