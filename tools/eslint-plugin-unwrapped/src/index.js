// @ts-check
import { noCjkLiteral } from './no-cjk-literal.js'

/** @type {import('eslint').ESLint.Plugin} */
const plugin = {
  meta: { name: 'eslint-plugin-unwrapped', version: '0.0.0' },
  rules: {
    'no-cjk-literal': noCjkLiteral,
  },
}

export default plugin
