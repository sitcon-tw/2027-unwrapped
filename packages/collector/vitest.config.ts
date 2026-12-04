import { readFileSync } from 'node:fs'

import { defineProject } from 'vitest/config'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

export default defineProject({
  define: { __COLLECTOR_VERSION__: JSON.stringify(pkg.version) },
  test: {
    name: 'collector',
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    env: { TZ: 'Asia/Taipei' },
    testTimeout: 60_000,
  },
})
