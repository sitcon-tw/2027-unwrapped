// The text the person pastes into their web AI (ChatGPT, Claude.ai…) for the memory path. It
// asks for one JSON object in the shape packages/model/src/memory.ts reads; the field names in
// the template must match that parser.

import { webaiCopy } from '@unwrapped/content/copy/webai'
import { MEMORY_MARKER, stringLeaves } from '@unwrapped/model'

export function buildMemoryPrompt(): string {
  const c = webaiCopy
  return [
    c.memoryPromptIntro.text,
    c.memoryPromptRules.text,
    c.memoryPromptGuide.text,
    `\`\`\`json\n${c.memoryPromptTemplate.text}\n\`\`\``,
  ].join('\n\n')
}

/** The template's placeholder texts (all but the marker): an echoed field counts as empty. */
export function memoryPlaceholders(): string[] {
  try {
    const parsed = JSON.parse(webaiCopy.memoryPromptTemplate.text) as unknown
    return stringLeaves(parsed).filter((s) => s !== MEMORY_MARKER)
  } catch {
    return []
  }
}
