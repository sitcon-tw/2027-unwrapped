import { describe, expect, it } from 'vitest'

import {
  cleanCode,
  cleanName,
  type GroupIntent,
  intentHash,
  parseIntentHash,
  takeIntent,
} from './intent'

const FIELDS = { persona: 'HDMI', commits: 812, question: 1 }

describe('intent hash', () => {
  it('round-trips join and create intents', () => {
    const intents: GroupIntent[] = [
      { action: 'join', code: 'orbit-lavender-42', fields: FIELDS },
      { action: 'join', code: 'orbit-lavender-42', fields: { ...FIELDS, question: null } },
      { action: 'create', name: '中原資訊社 & friends', fields: FIELDS },
      { action: 'create', name: 'SITCON Camp', fields: null },
    ]
    for (const intent of intents) expect(parseIntentHash(intentHash(intent))).toEqual(intent)
  })

  it('carries nothing but the action and the three fields', () => {
    const hash = intentHash({ action: 'join', code: 'orbit-lavender-42', fields: FIELDS })
    expect([...new URLSearchParams(hash.slice(1)).keys()]).toEqual(['join', 'p', 'c', 'q'])
  })

  it('rejects invalid or unexpected values', () => {
    for (const bad of [
      '',
      '#',
      '#join=orbit-lavender-42',
      '#join=Orbit-Lavender-42&p=HDMI&c=1&q=',
      '#join=../../x&p=HDMI&c=1&q=',
      '#join=orbit-lavender-42&p=XXXX&c=1&q=',
      '#join=orbit-lavender-42&p=HDMI&c=-1&q=',
      '#join=orbit-lavender-42&p=HDMI&c=99999999&q=',
      '#join=orbit-lavender-42&p=HDMI&c=1.5&q=',
      '#join=orbit-lavender-42&p=HDMI&c=1&q=70000',
      '#join=orbit-lavender-42&p=HDMI&c=1&q=x',
      '#join=orbit-lavender-42&p=HDMI&c=1&q=&token=abc',
      '#join=orbit-lavender-42&join=other-code-11&p=HDMI&c=1&q=',
      '#join=orbit-lavender-42&create=x&p=HDMI&c=1&q=',
      `#create=${'x'.repeat(41)}`,
      '#create=%00evil',
      '#create=%20padded%20',
      '#del=abc.def',
    ]) {
      expect(parseIntentHash(bad), bad).toBeNull()
    }
  })

  it('takeIntent reads the hash once and scrubs it, valid or not', () => {
    history.replaceState(null, '', `/groups?code=a#${'join=orbit-lavender-42&p=HDMI&c=3&q='}`)
    expect(takeIntent()).toEqual({
      action: 'join',
      code: 'orbit-lavender-42',
      fields: { persona: 'HDMI', commits: 3, question: null },
    })
    expect(location.hash).toBe('')
    expect(location.pathname + location.search).toBe('/groups?code=a')
    expect(takeIntent()).toBeNull()

    history.replaceState(null, '', '/groups#join=bad&p=HDMI&c=1&q=')
    expect(takeIntent()).toBeNull()
    expect(location.hash).toBe('')
  })
})

describe('typed values', () => {
  it('cleans group names and codes', () => {
    expect(cleanName('  SITCON   Camp ')).toBe('SITCON Camp')
    expect(cleanName('')).toBeNull()
    expect(cleanName('a\u0007b')).toBeNull()
    expect(cleanName('社'.repeat(40))).toBe('社'.repeat(40))
    expect(cleanName('社'.repeat(41))).toBeNull()
    expect(cleanCode(' Orbit-Lavender-42 ')).toBe('orbit-lavender-42')
    expect(cleanCode('orbit lavender 42')).toBeNull()
  })
})
