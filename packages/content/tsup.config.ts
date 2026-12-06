import { defineConfig } from 'tsup'

const decks = ['flow', 'act1', 'act2', 'act3', 'cards', 'quiz', 'optin', 'privacy'] as const

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    ...Object.fromEntries(decks.map((deck) => [`copy/${deck}`, `copy/${deck}.ts`])),
  },
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'es2023',
})
