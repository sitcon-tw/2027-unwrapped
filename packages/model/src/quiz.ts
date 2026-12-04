// The 13-question quiz (PLAN.md 〈心理測驗版〉): scoring, seeded option order, comparison
// with the data-derived persona, and the call-to-action switch for story 3.3.

import { CFP_DEADLINE_MS } from './calibration'
import { compareCodes } from './act2'
import type { AxisKey, PersonaCode, QuizResult } from './types'
import { mulberry32, seededShuffle } from './util'

export type OptionLetter = 'a' | 'b' | 'c' | 'd'
export const OPTION_LETTERS: readonly OptionLetter[] = ['a', 'b', 'c', 'd']

/**
 * Questions 1..12 in order: the axis each one measures and the persona letter of options a/b
 * and of options c/d (PLAN.md table; question 7-9 list the low letter M first).
 */
export const QUIZ_KEY: readonly { axis: AxisKey; ab: string; cd: string }[] = [
  { axis: 'energy', ab: 'H', cd: 'L' },
  { axis: 'energy', ab: 'H', cd: 'L' },
  { axis: 'energy', ab: 'H', cd: 'L' },
  { axis: 'detail', ab: 'D', cd: 'A' },
  { axis: 'detail', ab: 'D', cd: 'A' },
  { axis: 'detail', ab: 'D', cd: 'A' },
  { axis: 'tone', ab: 'M', cd: 'F' },
  { axis: 'tone', ab: 'M', cd: 'F' },
  { axis: 'tone', ab: 'M', cd: 'F' },
  { axis: 'process', ab: 'J', cd: 'I' },
  { axis: 'process', ab: 'J', cd: 'I' },
  { axis: 'process', ab: 'J', cd: 'I' },
]

const AXES: readonly { axis: AxisKey; low: string; high: string }[] = [
  { axis: 'energy', low: 'L', high: 'H' },
  { axis: 'detail', low: 'A', high: 'D' },
  { axis: 'tone', low: 'M', high: 'F' },
  { axis: 'process', low: 'I', high: 'J' },
]

/** Persona letter chosen on question `n` (1..12) by option `opt`. */
export function letterFor(n: number, opt: OptionLetter): string {
  const k = QUIZ_KEY[n - 1]
  if (!k) throw new RangeError(`question ${n} is not scored`)
  return opt === 'a' || opt === 'b' ? k.ab : k.cd
}

/**
 * Score the quiz: three questions per axis, majority wins (3 answers never tie).
 * `answers` maps question number 1..12 to the option letter picked. Returns null until all
 * twelve are answered.
 */
export function scoreQuiz(
  answers: Readonly<Record<number, string>>,
  question: string | null,
  seed: number,
): QuizResult | null {
  const votes = {} as QuizResult['votes']
  let type = ''
  for (const { axis, low, high } of AXES) {
    let lo = 0
    let hi = 0
    QUIZ_KEY.forEach((k, i) => {
      if (k.axis !== axis) return
      const opt = answers[i + 1]
      if (!opt || !OPTION_LETTERS.includes(opt as OptionLetter)) return
      const letter = letterFor(i + 1, opt as OptionLetter)
      if (letter === high) hi++
      else lo++
    })
    if (lo + hi !== 3) return null
    votes[axis] = [lo, hi]
    type += hi > lo ? high : low
  }
  return { votes, type: type as PersonaCode, question, seed }
}

/**
 * Display order of the four options of question `n` for this quiz seed: a seeded shuffle, so
 * a reload shows the same order but "the first two are the same side" is not a pattern.
 */
export function optionOrder(seed: number, n: number): OptionLetter[] {
  return seededShuffle(OPTION_LETTERS, (seed ^ Math.imul(n, 0x9e3779b1)) >>> 0)
}

/** A fresh quiz seed from a random source (defaults to Math.random). */
export function newQuizSeed(random: () => number = Math.random): number {
  return Math.floor(random() * 2 ** 31)
}

/** Deterministic seed helper for tests and replays. */
export const seededRandom = mulberry32

/**
 * Quiz versus data: how many of the four letters differ and on which axes
 * (act2.personaDiff {count}).
 */
export function compareQuiz(
  quizCode: PersonaCode,
  dataCode: PersonaCode,
): { count: number; differing: AxisKey[] } {
  return compareCodes(quizCode, dataCode)
}

/** Story 3.3 call to action: CFP until 2027-01-15 23:59 Asia/Taipei (inclusive), then tickets. */
export function callToAction(now: Date | number): 'cfp' | 'tickets' {
  const t = typeof now === 'number' ? now : now.getTime()
  return t < CFP_DEADLINE_MS ? 'cfp' : 'tickets'
}
