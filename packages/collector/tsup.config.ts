import { defineConfig } from 'tsup'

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
  banner: { js: '#!/usr/bin/env node' },
})
