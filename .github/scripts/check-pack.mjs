#!/usr/bin/env node
// Checks the file list of the @sitcon/unwrapped tarball before it is published.
//
//   node check-pack.mjs <npm pack --dry-run --json output>
//   node check-pack.mjs --list <file with one path per line, relative to the package root>
//
// Allowed: package.json, README/LICENSE, dist/cli.js and dist/rubrics/*.md|json. Anything
// else (sources, tests, fixtures, source maps, env files, vendored rule sources) fails, and
// so does a missing dist/cli.js or a tarball over the size ceiling.

import { readFileSync } from 'node:fs'

const ALLOWED = [
  /^package\.json$/,
  /^README(\.md)?$/i,
  /^LICEN[CS]E(\.md|\.txt)?$/i,
  /^dist\/cli\.js$/,
  /^dist\/rubrics\/[a-z0-9-]+\.(md|json)$/,
]
const REQUIRED = ['package.json', 'dist/cli.js']
// Unpacked size ceiling. The CLI is a single bundle with zero runtime dependencies.
const MAX_UNPACKED_BYTES = 5 * 1024 * 1024

const args = process.argv.slice(2)
let files
let unpackedSize = null
if (args[0] === '--list') {
  files = readFileSync(args[1], 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.endsWith('/'))
} else if (args[0]) {
  const [report] = JSON.parse(readFileSync(args[0], 'utf8'))
  files = report.files.map((f) => f.path)
  unpackedSize = report.unpackedSize
  console.log(
    `${report.name}@${report.version}: ${report.entryCount} files, ${report.unpackedSize} bytes unpacked`,
  )
} else {
  console.error('usage: check-pack.mjs <pack.json> | --list <files.txt>')
  process.exit(2)
}

const problems = []
for (const f of files) if (!ALLOWED.some((re) => re.test(f))) problems.push(`unexpected file: ${f}`)
for (const f of REQUIRED) if (!files.includes(f)) problems.push(`missing file: ${f}`)
if (unpackedSize !== null && unpackedSize > MAX_UNPACKED_BYTES)
  problems.push(`unpacked size ${unpackedSize} > ${MAX_UNPACKED_BYTES}`)

console.log(files.map((f) => `  ${f}`).join('\n'))
if (problems.length) {
  for (const p of problems) console.log(`::error::${p}`)
  process.exit(1)
}
console.log(`ok: ${files.length} files`)
