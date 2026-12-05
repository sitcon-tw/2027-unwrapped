import { act2Copy } from '@unwrapped/content/copy/act2'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import { type AxisKey, OPTION_LETTERS, type OptionLetter, optionOrder } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import {
  axisRow,
  CLAIMED_TOTAL,
  complete,
  nextStep,
  personaView,
  phraseBreaks,
  previousStep,
  progressLabel,
  progressOf,
  questionCopy,
  quizScene,
  result,
  shuffledOptions,
  TOTAL,
} from './model'

/** Question numbers per axis and the letter options a/b and c/d vote for (PLAN.md table). */
const AXES: { axis: AxisKey; questions: number[]; ab: string; cd: string; index: number }[] = [
  { axis: 'energy', questions: [1, 2, 3], ab: 'H', cd: 'L', index: 0 },
  { axis: 'detail', questions: [4, 5, 6], ab: 'D', cd: 'A', index: 1 },
  { axis: 'tone', questions: [7, 8, 9], ab: 'M', cd: 'F', index: 2 },
  { axis: 'process', questions: [10, 11, 12], ab: 'J', cd: 'I', index: 3 },
]

const all = (letter: OptionLetter): Record<number, string> =>
  Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, letter]))

function* triples(): Generator<[OptionLetter, OptionLetter, OptionLetter]> {
  for (const x of OPTION_LETTERS)
    for (const y of OPTION_LETTERS) for (const z of OPTION_LETTERS) yield [x, y, z]
}

describe('scoring (B3 scoreQuiz, answers keyed 1..12 → a..d)', () => {
  it('each axis is the majority of its three answers, for all 64 combinations', () => {
    for (const { questions, ab, cd, index } of AXES) {
      for (const triple of triples()) {
        const answers = { ...all('a') }
        questions.forEach((q, i) => (answers[q] = triple[i]!))
        const abVotes = triple.filter((o) => o === 'a' || o === 'b').length
        const r = result(answers, null, 1)
        expect(r).not.toBeNull()
        expect(r!.type[index]).toBe(abVotes >= 2 ? ab : cd)
      }
    }
  })

  it('votes sum to three per axis, never a tie', () => {
    for (const triple of triples()) {
      const answers: Record<number, string> = {}
      for (let n = 1; n <= 12; n++) answers[n] = triple[n % 3]!
      const r = result(answers, null, 1)!
      for (const { axis } of AXES) {
        const [lo, hi] = r.votes[axis]
        expect(lo + hi).toBe(3)
        expect(lo).not.toBe(hi)
      }
    }
  })

  it('all a/b is HDMJ, all c/d is LAFI', () => {
    expect(result(all('a'), null, 1)!.type).toBe('HDMJ')
    expect(result(all('b'), null, 1)!.type).toBe('HDMJ')
    expect(result(all('c'), null, 1)!.type).toBe('LAFI')
    expect(result(all('d'), null, 1)!.type).toBe('LAFI')
  })

  it('no result until all twelve are answered with a letter a..d', () => {
    const answers = all('a')
    delete answers[12]
    expect(complete(answers)).toBe(false)
    expect(result(answers, null, 1)).toBeNull()
    expect(result({ ...answers, 12: 'e' }, null, 1)).toBeNull()
    expect(complete(all('c'))).toBe(true)
  })

  it('keeps question 13 and the seed on the result', () => {
    expect(result(all('a'), 'Why?', 42)).toMatchObject({ question: 'Why?', seed: 42 })
  })
})

describe('option order is random per quiz (seeded)', () => {
  const seeds = Array.from({ length: 400 }, (_, i) => (i * 2654435761) >>> 1)

  it('is always a permutation of a..d, the same for the same seed', () => {
    for (const seed of seeds.slice(0, 50))
      for (let n = 1; n <= 12; n++) {
        const order = shuffledOptions(seed, n).map((o) => o.letter)
        expect([...order].sort()).toEqual(['a', 'b', 'c', 'd'])
        expect(order).toEqual(optionOrder(seed, n))
        expect(shuffledOptions(seed, n)).toEqual(shuffledOptions(seed, n))
      }
  })

  it('the text follows its letter', () => {
    const q = questionCopy(7)
    for (const o of shuffledOptions(123, 7)) expect(o.text).toBe(q.options[o.letter])
  })

  it('every letter leads about a quarter of the time on every question', () => {
    for (let n = 1; n <= 12; n++) {
      const first: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 }
      for (const seed of seeds) first[shuffledOptions(seed, n)[0]!.letter]!++
      for (const count of Object.values(first)) {
        expect(count).toBeGreaterThan(seeds.length * 0.15)
        expect(count).toBeLessThan(seeds.length * 0.35)
      }
    }
  })

  it('"the first two are the same side" is no pattern (about 1 in 3)', () => {
    let same = 0
    let total = 0
    for (const seed of seeds)
      for (let n = 1; n <= 12; n++) {
        const [x, y] = shuffledOptions(seed, n).map((o) => o.letter)
        const side = (l: string | undefined) => (l === 'a' || l === 'b' ? 0 : 1)
        if (side(x) === side(y)) same++
        total++
      }
    expect(same / total).toBeGreaterThan(0.25)
    expect(same / total).toBeLessThan(0.42)
  })

  it('questions of one quiz are not all in the same order', () => {
    for (const seed of seeds.slice(0, 50)) {
      const orders = new Set(
        Array.from({ length: 12 }, (_, i) =>
          shuffledOptions(seed, i + 1)
            .map((o) => o.letter)
            .join(''),
        ),
      )
      expect(orders.size).toBeGreaterThan(1)
    }
  })
})

describe('the "42 questions" joke', () => {
  it('question 1 claims 42 and has no note', () => {
    expect(progressOf(1, false)).toEqual({ index: 1, total: CLAIMED_TOTAL, joke: false })
    expect(progressLabel(1, 42)).toBe('1 / 42')
  })

  it('question 2 tells the truth (13) with the note', () => {
    expect(progressOf(2, true)).toEqual({ index: 2, total: TOTAL, joke: true })
    expect(progressOf(2, false).total).toBe(13)
  })

  it('from question 3 on: 13, no note', () => {
    for (let n = 3; n <= 12; n++)
      expect(progressOf(n, true)).toEqual({ index: n, total: 13, joke: false })
  })

  it('back on question 1 after the reveal the bar stays at 13', () => {
    expect(progressOf(1, true)).toEqual({ index: 1, total: 13, joke: false })
  })

  it('the copy is the one PLAN.md wrote', () => {
    expect(quizCopy.introCount.text).toContain('42')
    expect(quizCopy.jokeNote.text).toContain('6 + 7 = 13')
  })
})

describe('title break opportunities', () => {
  it('adds a zero-width space after CJK punctuation, never at the end', () => {
    expect(phraseBreaks(questionCopy(1).prompt)).toBe('你打開 agent，\u200b第一句話通常是……')
    expect(phraseBreaks(questionCopy(2).prompt)).toBe('agent 問你：\u200b「要用哪個資料庫？」')
    expect(phraseBreaks('最後一題沒有標準答案。你最想問的問題是什麼？')).toBe(
      '最後一題沒有標準答案。\u200b你最想問的問題是什麼？',
    )
  })
})

describe('steps', () => {
  it('walks 1..12, then question 13; back from 1 is the intro', () => {
    expect(nextStep(1)).toEqual({ kind: 'question', n: 2 })
    expect(nextStep(12)).toEqual({ kind: 'final' })
    expect(previousStep(5)).toEqual({ kind: 'question', n: 4 })
    expect(previousStep(1)).toEqual({ kind: 'intro' })
  })
})

describe('result view', () => {
  it('is the quiz edition persona with four-step axes', () => {
    const answers = { ...all('a'), 1: 'c', 4: 'd', 5: 'c', 7: 'c' }
    const r = result(answers, null, 7)!
    expect(r.type).toBe('HAMJ')
    const view = personaView(r)!
    expect(view.code).toBe('HAMJ')
    expect(view.name).toBe(act2Copy.typeHAMJName.text)
    expect(view.line).toBe(act2Copy.typeHAMJLine.text)
    expect(view.axes.map((a) => axisRow(a).step)).toEqual([2, 1, 1, 3])
    expect(axisRow(view.axes[0]!)).toMatchObject({
      low: act2Copy.axisLurker.text,
      high: act2Copy.axisHyper.text,
    })
  })
})

describe('universe', () => {
  it('leans the orbits by the answers and forms them on the result', () => {
    const none = quizScene({}, false)
    const high = quizScene({ 1: 'a', 2: 'b' }, false)
    const low = quizScene({ 1: 'c', 2: 'd' }, false)
    expect(high.orbits.tilt).toBeGreaterThan(none.orbits.tilt)
    expect(low.orbits.tilt).toBeLessThan(none.orbits.tilt)
    expect(none.palette.primary).toBe('lavender')
    expect(none.litRatio).toBe(0)
    expect(quizScene(all('a'), true).orbits.count).toBe(4)
  })
})
