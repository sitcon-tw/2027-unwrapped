#!/usr/bin/env node
// Bundle size budget for the web build (CI). No dependencies: node:zlib gzip level 9.
//
//   node .github/scripts/bundle-budget.mjs <dist dir> <budget json>
//
// The budget file lists gzip ceilings in KiB:
//   entryJs   the JS index.html loads up front (entry script + modulepreloads)
//   entryCss  the CSS index.html links
//   totalJs   every .js file in dist
//   totalCss  every .css file in dist
//   chunkJs   the largest single .js file
// Fonts and images are not counted: they load on demand.
// Writes a Markdown table to $GITHUB_STEP_SUMMARY when it is set. Exits 1 over budget.

import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const [distDir, budgetPath] = process.argv.slice(2)
if (!distDir || !budgetPath) {
  console.error('usage: bundle-budget.mjs <dist dir> <budget json>')
  process.exit(2)
}

const budget = JSON.parse(readFileSync(budgetPath, 'utf8'))

/** @returns {string[]} */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length
const kib = (bytes) => bytes / 1024

const files = walk(distDir)
const js = files.filter((f) => f.endsWith('.js'))
const css = files.filter((f) => f.endsWith('.css'))

// Assets index.html pulls in before first paint: script src, modulepreload and stylesheets.
const html = readFileSync(join(distDir, 'index.html'), 'utf8')
const refs = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1])
const resolveRef = (ref) => {
  const path = ref.replace(/^https?:\/\/[^/]+/, '')
  const hit = files.find((f) => path.endsWith('/' + relative(distDir, f).replaceAll('\\', '/')))
  if (!hit) throw new Error(`index.html references ${ref}, not found in ${distDir}`)
  return hit
}
const entry = [...new Set(refs.map(resolveRef))]
const sum = (list) => list.reduce((n, f) => n + gz(f), 0)

const largest = js.map((f) => ({ f, n: gz(f) })).sort((a, b) => b.n - a.n)[0]
const measured = {
  entryJs: sum(entry.filter((f) => f.endsWith('.js'))),
  entryCss: sum(entry.filter((f) => f.endsWith('.css'))),
  totalJs: sum(js),
  totalCss: sum(css),
  chunkJs: largest?.n ?? 0,
}

let failed = false
const rows = []
for (const [key, limitKiB] of Object.entries(budget.gzipKiB)) {
  if (!(key in measured)) throw new Error(`unknown budget key ${key}`)
  const actual = kib(measured[key])
  const ok = actual <= limitKiB
  failed ||= !ok
  const note = key === 'chunkJs' && largest ? ` (${relative(distDir, largest.f)})` : ''
  rows.push(`| ${key}${note} | ${actual.toFixed(1)} | ${limitKiB} | ${ok ? 'ok' : 'OVER'} |`)
  if (!ok) console.log(`::error::Bundle budget ${key}: ${actual.toFixed(1)} KiB > ${limitKiB} KiB`)
}

const table = [
  '### Bundle budget (gzip KiB)',
  '',
  '| Metric | Actual | Budget | |',
  '| --- | ---: | ---: | --- |',
  ...rows,
  '',
].join('\n')
console.log(table)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, table)
process.exit(failed ? 1 : 0)
