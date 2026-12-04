import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'tsup'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

/** Rubrics shipped with the package: task files point at dist/rubrics/<file>.md. */
const RUBRICS = fileURLToPath(new URL('../content/data/rubrics/', import.meta.url))
const OUT_RUBRICS = fileURLToPath(new URL('./dist/rubrics/', import.meta.url))

function copyRubrics(): void {
  mkdirSync(OUT_RUBRICS, { recursive: true })
  for (const f of readdirSync(RUBRICS))
    if (f.endsWith('.md')) copyFileSync(RUBRICS + f, OUT_RUBRICS + f)
}

// Single-file bundle with zero runtime dependencies: everything (including
// workspace packages such as @unwrapped/codec) is inlined into dist/cli.js.
export default defineConfig({
  entry: { cli: 'src/cli.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  bundle: true,
  noExternal: [/.*/],
  splitting: false,
  dts: false,
  clean: true,
  minify: false,
  define: { __COLLECTOR_VERSION__: JSON.stringify(pkg.version) },
  banner: { js: '#!/usr/bin/env node' },
  onSuccess: () => Promise.resolve(copyRubrics()),
})
