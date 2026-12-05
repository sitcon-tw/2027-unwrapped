// The 13-question quiz (storyboard §Q, PLAN.md 〈心理測驗版〉): which page shows what, the
// "42 questions" joke, seeded option order and the universe while answering. Scoring is B3's
// (`scoreQuiz`); answers are keyed by question number 1..12 with option letters a..d.

import { act2Copy } from '@unwrapped/content/copy/act2'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import {
  type AxisKey,
  type AxisVM,
  buildViewModel,
  letterFor,
  type OptionLetter,
  optionOrder,
  type PersonaCode,
  QUIZ_KEY,
  type QuizResult,
  scoreQuiz,
  type UniverseScene,
} from '@unwrapped/model'

import { HOST_FIRST_SCENE } from '@/universe/host'

/** Scored questions (1..12); question 13 is the free-text one. */
export const SCORED = QUIZ_KEY.length
/** The real number of questions. */
export const TOTAL = 13
/** The number the intro claims (and question 1's progress still shows). */
export const CLAIMED_TOTAL = 42

export type Answers = Readonly<Record<number, string>>

export type Step =
  { kind: 'intro' } | { kind: 'question'; n: number } | { kind: 'final' } | { kind: 'result' }

/** Storyboard Q1–Q12 / Q13 / Q14 times (ms after the page appears). */
export const T = {
  prompt: 120,
  options: 240,
  back: 400,
  input: 360,
  starters: 480,
  submit: 480,
  label: 120,
  code: 480,
  /** Name, then line, each +200ms after the code letters settle. */
  name: 880,
  line: 1080,
  axes: 2000,
  cards: 2800,
  compare: 2900,
} as const

type CopyKey = keyof typeof quizCopy
const pad = (n: number): string => String(n).padStart(2, '0')

export interface QuestionCopy {
  n: number
  prompt: string
  options: Readonly<Record<OptionLetter, string>>
}

/** Prompt and options of scored question `n` (1..12), from the copy deck. */
export function questionCopy(n: number): QuestionCopy {
  const key = (suffix: string) => quizCopy[`q${pad(n)}${suffix}` as CopyKey].text
  return {
    n,
    prompt: key(''),
    options: { a: key('a'), b: key('b'), c: key('c'), d: key('d') },
  }
}

/** The four options of question `n` in this quiz's (seeded) display order. */
export function shuffledOptions(seed: number, n: number): { letter: OptionLetter; text: string }[] {
  const { options } = questionCopy(n)
  return optionOrder(seed, n).map((letter) => ({ letter, text: options[letter] }))
}

/**
 * Progress for a page: question 1 still claims 42 until the user has moved past it; from then
 * on (question 2 onwards, and back on 1) the bar is out of 13. The joke note shows on question
 * 2 only, the first page that tells the truth.
 */
export function progressOf(
  n: number,
  revealed: boolean,
): { index: number; total: number; joke: boolean } {
  const truth = revealed || n > 1
  return { index: n, total: truth ? TOTAL : CLAIMED_TOTAL, joke: n === 2 }
}

export function progressLabel(index: number, total: number): string {
  return quizCopy.progress.text.replace('{index}', String(index)).replace('{total}', String(total))
}

/**
 * CJK punctuation after which a title may break: 、。，：；？！ and a closing 」』）. Written
 * as escapes so no CJK literal sits in source.
 */
const PUNCT = '\\u3001\\u3002\\uff0c\\uff1a\\uff1b\\uff1f\\uff01\\u300d\\u300f\\uff09'
/** After a mark, unless another mark follows (no break inside 「？」」). */
const BREAK_AFTER = new RegExp(`([${PUNCT}])(?=[^${PUNCT}])`, 'gu')

/**
 * A title with a zero-width break opportunity after each CJK punctuation mark. Titles use
 * word-break: keep-all so a phrase never splits (「要 / 用哪個」); WebKit then also refuses to
 * break after full-width punctuation, so without these marks 「agent，第一句話通常是……」 is one
 * unbreakable run that overflows on an iPhone.
 */
export function phraseBreaks(text: string): string {
  return text.replace(BREAK_AFTER, '$1\u200b')
}

/** Next page after answering scored question `n`. */
export function nextStep(n: number): Step {
  return n >= SCORED ? { kind: 'final' } : { kind: 'question', n: n + 1 }
}

/** Page behind question `n` (the back button). */
export function previousStep(n: number): Step {
  return n <= 1 ? { kind: 'intro' } : { kind: 'question', n: n - 1 }
}

/** All twelve answered with a valid letter. */
export function complete(answers: Answers): boolean {
  return scoreQuiz(answers, null, 0) !== null
}

/** B3's majority vote; null until every scored question has an answer. */
export function result(answers: Answers, question: string | null, seed: number): QuizResult | null {
  return scoreQuiz(answers, question, seed)
}

// ---------------------------------------------------------------------------------- result page

export interface PersonaView {
  code: PersonaCode
  name: string
  line: string
  axes: readonly AxisVM[]
}

/** The quiz edition persona, through the same builder the cards use (B card, basis 'quiz'). */
export function personaView(r: QuizResult): PersonaView | null {
  const b = buildViewModel(null, null, r).cards.B
  if (!b.ok) return null
  return {
    code: b.value.code,
    name: act2Copy[`type${b.value.code}Name`].text,
    line: act2Copy[`type${b.value.code}Line`].text,
    axes: b.value.axes,
  }
}

const POLES: Record<AxisKey, { low: string; high: string }> = {
  energy: { low: act2Copy.axisLurker.text, high: act2Copy.axisHyper.text },
  detail: { low: act2Copy.axisAbstract.text, high: act2Copy.axisDetailed.text },
  tone: { low: act2Copy.axisMechanical.text, high: act2Copy.axisFeeling.text },
  process: { low: act2Copy.axisIterative.text, high: act2Copy.axisJudging.text },
}

/** Axis ends (low left, high right) and the dot's step: 0..3 high votes. */
export function axisRow(a: AxisVM): { low: string; high: string; step: 0 | 1 | 2 | 3 } {
  const step = a.position.kind === 'quiz' ? a.position.highVotes : 0
  return { ...POLES[a.axis], step }
}

// ------------------------------------------------------------------------------------- universe

/** Lean of the orbits per answer, in degrees. */
const LEAN = 2.5

/**
 * Storyboard §Q: the camera stays outside the galaxy (no data, nothing lit), Lavender. Every
 * answer leans the orbits a little towards the side picked (the renderer has one orbit plane,
 * so all four lean together) and every third adds one; the result forms all four and the
 * camera comes a little closer. Commit particles stay dark: a quiz has no commits.
 */
export function quizScene(answers: Answers, formed: boolean): UniverseScene {
  let lean = 0
  let answered = 0
  for (let n = 1; n <= SCORED; n++) {
    const opt = answers[n] as OptionLetter | undefined
    if (!opt) continue
    answered++
    const letter = letterFor(n, opt)
    lean += letter === QUIZ_KEY[n - 1]!.ab ? LEAN : -LEAN
  }
  const base = HOST_FIRST_SCENE
  return {
    ...base,
    nebula: base.nebula.map((b, i) => (i === 1 ? { ...b, intensity: 0.5 } : b)),
    palette: { base: 'navy', primary: 'lavender', secondary: 'celestial', accent: 'cream' },
    orbits: { count: formed ? 4 : 1 + Math.min(3, Math.floor(answered / 3)), tilt: 64 + lean },
    camera: formed ? { ...base.camera, zoom: 0.78, center: { x: 0, y: 0.35 } } : base.camera,
    litRatio: 0,
    vortexSpeed: formed ? 1 : base.vortexSpeed,
  }
}
