import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'codec',
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    exclude: ['**/*.browser.test.ts'],
  },
})
