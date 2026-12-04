// @ts-check
import js from '@eslint/js'
import { plugin as shadcn } from '@shadcn/lint'
import { defineConfig, globalIgnores } from 'eslint/config'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import unwrapped from 'eslint-plugin-unwrapped'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const WEB_SRC = 'apps/web/src/**/*.{ts,tsx}'

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/target/**',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
    'evidence/**',
    'assets/**',
  ]),

  js.configs.recommended,

  // Type-aware TypeScript everywhere.
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.config.ts', 'vitest.config.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },

  // React app.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], jsxA11y.flatConfigs.recommended],
    languageOptions: { globals: globals.browser },
  },

  // Design-system rules (@shadcn/lint), all errors. Theme: apps/web/src/styles/theme.css.
  {
    files: [WEB_SRC],
    plugins: { shadcn },
    settings: {
      shadcn: {
        componentImports: ['^@/ui(/|$)'],
        note: 'Use tokens from apps/web/src/styles/theme.css and components from @/ui only.',
      },
    },
    rules: {
      'shadcn/no-restyle': 'error',
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': 'error',
      // Motion binds MotionValues through `style`; only compositor-friendly
      // properties and CSS custom properties are allowed. Colors and layout
      // values must still come from @theme tokens.
      'shadcn/no-inline-styles': [
        'error',
        {
          allow: [
            'opacity',
            'transform',
            'transform-origin',
            'x',
            'y',
            'scale',
            'scaleX',
            'scaleY',
            'rotate',
            'pathLength',
            '--*',
          ],
        },
      ],
      'shadcn/no-unknown-classes': 'error',
      'shadcn/require-static-classes': 'error',
    },
  },
  {
    files: ['apps/web/src/ui/**/*.{ts,tsx}'],
    rules: { 'shadcn/no-restyle': 'off' },
  },

  // Copy lives in packages/content/copy; no CJK literals in the app.
  {
    files: [WEB_SRC],
    ignores: ['**/*.test.*'],
    plugins: { unwrapped },
    rules: { 'unwrapped/no-cjk-literal': 'error' },
  },
])
