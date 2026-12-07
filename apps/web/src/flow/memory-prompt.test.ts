import { MEMORY_MARKER, parseMemoryReport } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { buildMemoryPrompt, memoryPlaceholders } from './memory-prompt'

describe('buildMemoryPrompt', () => {
  const prompt = buildMemoryPrompt()

  it('asks for the marker and every field the parser reads', () => {
    expect(prompt).toContain(MEMORY_MARKER)
    for (const key of [
      'ai',
      'recall',
      'portrait',
      'topics',
      'peak',
      'dumbest',
      'harshest',
      'catchphrase',
      'groupChat',
      'persona',
      'verdicts',
      'unasked',
    ])
      expect(prompt).toContain(`"${key}"`)
  })

  it('has a template that is itself valid JSON', () => {
    const template = /```json\n([\s\S]*?)\n```/.exec(prompt)?.[1]
    expect(template).toBeDefined()
    expect((): unknown => JSON.parse(template!)).not.toThrow()
  })

  it('an AI that echoes the template back gives nothing, not a fake year', () => {
    const r = parseMemoryReport(prompt, { fallbackName: 'AI', placeholders: memoryPlaceholders() })
    expect(r).toEqual({ ok: false, error: 'empty' })
  })
})
