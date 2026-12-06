import { defineConfig } from 'vitest/config'

// One Vitest run for the whole workspace; each package keeps its own project config.
export default defineConfig({
  test: {
    projects: [
      'apps/*/vitest.config.ts',
      'packages/*/vitest.config.ts',
      'packages/codec/vitest.browser.config.ts',
      'tools/*/vitest.config.ts',
      'deploy/web/vitest.config.mjs',
    ],
  },
})
