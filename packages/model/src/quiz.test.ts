import { describe, expect, it } from 'vitest'

import { load } from './__tests__/load'
import { callToAction, compareQuiz, letterFor, optionOrder, QUIZ_KEY, scoreQuiz } from './quiz'

const answer = (letters: string): Record<number, string> =>
  Object.fromEntries([...letters].map((l, i) => [i + 1, l]))

describe('quiz scoring', () => {
  it('maps options to letters per the PLAN table (q7-9 list M first)', () => {
    expect(letterFor(1, 'a')).toBe('H')
    expect(letterFor(4, 'd')).toBe('A')
    expect(letterFor(7, 'a')).toBe('M')
    expect(letterFor(9, 'c')).toBe('F')
    expect(letterFor(12, 'b')).toBe('J')
    expect(QUIZ_KEY).toHaveLength(12)
  })
  it('majority per axis, never a tie', () => {
    const r = scoreQuiz(answer('aacdcaccbadc'), null, 7)!
    // energy a,a,c -> H 2:1; detail d,c,a -> A 2:1; tone c,c,b -> F 2:1; process a,d,c -> I 2:1
    expect(r.type).toBe('HAFI')
    expect(r.votes).toEqual({ energy: [1, 2], detail: [2, 1], tone: [1, 2], process: [2, 1] })
    for (const [lo, hi] of Object.values(r.votes)) expect(lo + hi).toBe(3)
  })
  it('reproduces the quiz-only fixture type from its votes', () => {
    const q = load('quiz-only').quiz!
    // LAFJ: energy 3:0 low, detail 2:1 low, tone 1:2 high, process 1:2 high
    const r = scoreQuiz(answer('cccdcabcdadb'), q.question, q.seed)!
    expect(r.votes).toEqual(q.votes)
    expect(r.type).toBe(q.type)
  })
  it('is incomplete until all twelve are answered', () => {
    expect(scoreQuiz(answer('aacdcaccbad'), null, 1)).toBeNull()
  })
  it('seeded option order is stable and varies by question', () => {
    expect(optionOrder(4213, 1)).toEqual(optionOrder(4213, 1))
    expect([...optionOrder(4213, 1)].sort()).toEqual(['a', 'b', 'c', 'd'])
    const orders = new Set(Array.from({ length: 12 }, (_, i) => optionOrder(4213, i + 1).join('')))
    expect(orders.size).toBeGreaterThan(3)
  })
})

describe('quiz vs data', () => {
  it('counts and names differing letters', () => {
    expect(compareQuiz('LDMJ', 'HDMI')).toEqual({ count: 2, differing: ['energy', 'process'] })
    expect(compareQuiz('LDMJ', 'HDFI')).toEqual({
      count: 3,
      differing: ['energy', 'tone', 'process'],
    })
    expect(compareQuiz('HDMI', 'HDMI').count).toBe(0)
  })
})

describe('call to action', () => {
  it('CFP through 2027-01-15 23:59 Taipei, tickets after', () => {
    expect(callToAction(Date.parse('2026-12-01T00:00:00Z'))).toBe('cfp')
    expect(callToAction(new Date('2027-01-15T23:59:59+08:00'))).toBe('cfp')
    expect(callToAction(new Date('2027-01-16T00:00:00+08:00'))).toBe('tickets')
    expect(callToAction(Date.parse('2027-01-15T16:00:00Z'))).toBe('tickets')
  })
})
