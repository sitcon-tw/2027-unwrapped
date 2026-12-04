// @ts-check

/**
 * Han, Bopomofo, CJK symbols and punctuation, CJK compatibility and vertical
 * forms, and halfwidth/fullwidth forms (fullwidth punctuation).
 */
export const CJK_PATTERN =
  /[\p{Script=Han}\p{Script=Bopomofo}\u3000-\u303F\uFE10-\uFE1F\uFE30-\uFE4F\uFF00-\uFFEF]/u

/** @type {import('eslint').Rule.RuleModule} */
export const noCjkLiteral = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow CJK text in component code; put copy in packages/content/copy/*.ts instead.',
    },
    schema: [],
    messages: {
      cjk: 'CJK text is not allowed here. Move it to a copy deck in packages/content/copy/*.ts and import it.',
    },
  },
  create(context) {
    /** @param {import('estree').Node} node @param {string} text */
    const check = (node, text) => {
      if (CJK_PATTERN.test(text)) context.report({ node, messageId: 'cjk' })
    }
    return {
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value)
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? node.value.raw)
      },
      /** @param {import('estree').Node & { value: string }} node */
      JSXText(node) {
        check(node, node.value)
      },
    }
  },
}
