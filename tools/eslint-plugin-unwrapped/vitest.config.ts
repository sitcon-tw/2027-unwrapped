import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'eslint-plugin-unwrapped',
    environment: 'node',
    include: ['src/**/*.test.{js,ts}'],
  },
})
