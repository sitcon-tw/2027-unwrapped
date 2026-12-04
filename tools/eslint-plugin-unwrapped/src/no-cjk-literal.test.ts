import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, it } from 'vitest'

import { noCjkLiteral } from './no-cjk-literal.js'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})

const error = { messageId: 'cjk' } as const

ruleTester.run('no-cjk-literal', noCjkLiteral, {
  valid: [
    { code: `const label = 'Start'` },
    { code: `const n = \`\${count} commits\`` },
    { code: `const el = <p className="text-cream">{copy.flow.start.text}</p>`, filename: 'a.tsx' },
    { code: `const el = <p>42</p>`, filename: 'a.tsx' },
    // Fullwidth-looking but plain ASCII punctuation is fine.
    { code: `const s = 'a, b. (c)'` },
  ],
  invalid: [
    { code: `const label = '開始'`, errors: [error] },
    { code: `const label = "提問"`, errors: [error] },
    { code: `const t = \`你好 \${name}\``, errors: [error] },
    { code: `const el = <button>開始</button>`, filename: 'a.tsx', errors: [error] },
    { code: `const el = <img alt="星球" />`, filename: 'a.tsx', errors: [error] },
    { code: `const el = <p>{'黑洞'}</p>`, filename: 'a.tsx', errors: [error] },
    // Bopomofo.
    { code: `const s = 'ㄅㄆㄇ'`, errors: [error] },
    // Fullwidth punctuation alone.
    { code: `const s = 'Hi！'`, errors: [error] },
    { code: `const s = 'a，b'`, errors: [error] },
    { code: `const s = '「x」'`, errors: [error] },
  ],
})
