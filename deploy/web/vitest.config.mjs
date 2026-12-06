import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'deploy-web',
    environment: 'node',
    include: ['*.test.mjs'],
  },
})
