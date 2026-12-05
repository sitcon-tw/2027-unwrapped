import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'calibrate',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
