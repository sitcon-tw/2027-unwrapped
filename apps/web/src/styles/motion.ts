/**
 * Motion tokens: the single source of truth for every duration, easing,
 * spring, stagger, offset and scale in the app.
 *
 * Every value here comes from docs/design/motion-grammar.md (approved by G1),
 * with the token names used there. Section numbers below (§n) point into
 * that document. Components and stories reference these names, never raw
 * numbers.
 *
 * CSS gets the same numbers through `motion.css`, generated from this file by
 * `UPDATE_MOTION_CSS=1 pnpm --filter web test -- motion`. The test in
 * `motion.test.ts` fails when the two drift apart.
 */
import { spring as springGenerator } from 'motion/react'

/** Cubic-bezier control points, as Motion's `ease` arrays. */
export type Bezier = readonly [number, number, number, number]

/** §1 Durations in milliseconds. Use `seconds()` when handing them to Motion. */
export const duration = {
  /** Press feedback on buttons and options (scale 0.97). */
  press: 120,
  /** Component exits: Dialog, Toast, Popover closing. */
  exitFast: 180,
  /** Story elements and whole-page exits. */
  exit: 220,
  /** General UI enters: Dialog, Collapsible, Toast appearing. */
  ui: 240,
  /** The only transition under reduced motion. */
  crossfade: 300,
  /** One line of text or one element entering inside a story. */
  enter: 480,
  /** The hero element of each page entering. */
  enterHero: 720,
  /** Count-up lower bound (1 digit). See `countUpDuration()`. */
  countUpMin: 800,
  /** Count-up upper bound (≈4 digits). */
  countUpMax: 1500,
  /** Universe scene tween between stories. */
  scene: 900,
  /** Universe palette and camera tween on an act change. */
  actScene: 1400,
  /** Data page → first story, last story → cards page morph. */
  morph: 1200,
  /** Act card total: enter 400, hold 980, exit 220. */
  actCard: 1600,
  /** Act 3 card, with the extra theme line (G1 decision 1: 3.2s). */
  actCardLong: 3200,
  /** Celebrity card and share card flip (rotateY 180°). */
  flip: 560,
  /** Pause after answering an interactive card, before the reveal. */
  holdBeforeAdvance: 400,
} as const

/** §2 Easing curves. */
export const ease = {
  /** Enters: expo-out, arrives at once with a long tail. */
  enter: [0.16, 1, 0.3, 1],
  /** Exits: ease-in, accelerates away. */
  exit: [0.55, 0, 1, 0.45],
  /** Universe scene, act change, morph: soft at both ends. */
  move: [0.65, 0, 0.35, 1],
  /** Count-up: ease-out, the last digits slow down to be read. */
  count: [0.22, 1, 0.36, 1],
  /** Press feedback. */
  press: [0.3, 0, 0.5, 1],
  /** Progress bar fill only. Emitted as CSS `linear`. */
  linear: [0, 0, 1, 1],
} as const satisfies Record<string, Bezier>

export type SpringToken = {
  readonly type: 'spring'
  readonly stiffness: number
  readonly damping: number
  readonly mass: number
}

/**
 * §3 Springs (stiffness / damping / mass). Only `celebrate` overshoots
 * (ζ ≈ 0.61, ≈9%), and only for identity reveals: the type code and the
 * first-place celebrity card.
 */
export const spring = {
  /** Default: cards, badges, list items settling. ζ 0.99. */
  calm: { type: 'spring', stiffness: 260, damping: 32, mass: 1 },
  /** Large surfaces: card carousel, Sheet. ζ 1.00. */
  soft: { type: 'spring', stiffness: 170, damping: 26, mass: 1 },
  /** Follows the finger: swipe-to-close, drag release. ζ 1.01. */
  gesture: { type: 'spring', stiffness: 500, damping: 45, mass: 1 },
  /** Celebratory reveals only. ζ 0.61, ≈9% overshoot. */
  celebrate: { type: 'spring', stiffness: 320, damping: 22, mass: 1 },
} as const satisfies Record<string, SpringToken>

/** Damping ratio ζ = damping / (2·√(stiffness·mass)). */
export function dampingRatio(token: SpringToken): number {
  return token.damping / (2 * Math.sqrt(token.stiffness * token.mass))
}

/** §5 Stagger in milliseconds. */
export const stagger = {
  /** KineticText, line by line. */
  line: 50,
  /** Grapheme by grapheme (CJK via Intl.Segmenter). */
  grapheme: 18,
  /** A line's grapheme stagger may total at most this; beyond it, go word by word. */
  graphemeLineMax: 600,
  /** Lists, command playlist, legends. */
  item: 60,
  /** Celebrity cards flipping one after another. */
  card: 1200,
  /** Paragraph "beats" inside one page: 3000–4000ms. */
  beatMin: 3000,
  beatMax: 4000,
} as const

/** §6 Offsets in px. */
export const offset = {
  /** Text and elements rise in: y 24 → 0. */
  enterY: 24,
  /** Exit travel: 0 → -12 going forward, 0 → +12 going back. Use `exitY()`. */
  exitY: 12,
} as const

/** Exit y for a page-turn direction (1 = forward, -1 = back). */
export function exitY(direction: 1 | -1): number {
  return -direction * offset.exitY
}

/** §6 Scales. */
export const scale = {
  /** Hero element enters from 0.96 (with opacity). */
  heroFrom: 0.96,
  /** Pressed state. */
  press: 0.97,
  /** Celebratory reveal start, with spring.celebrate. */
  celebrateFrom: 0.6,
  /** Swipe-to-close: the player shrinks 1 → 0.92 while following the finger (§12). */
  dismissTo: 0.92,
} as const

/** §3, §4, §7 Relative timings in ms. */
export const timing = {
  /** A label enters this long after its number settles (§3, §4). */
  labelAfterSettle: 120,
  /** Earliest a new page's first element may start entering (§7.3). */
  firstEnter: 120,
  /** Old-page exit and new-page enter overlap: exit 220 − first enter 120 (§7.3). */
  overlap: 100,
  /** Long press hides the UI after this long (§12). */
  longPressHideUi: 600,
  /** Copy-success toast stays this long before its exitFast exit (§12). */
  toast: 2000,
} as const

/** [start, end] in ms inside an act card. */
export type Span = readonly [number, number]

/**
 * §8 Act card timeline. The 1600ms card is specified in full. The 3200ms
 * act-3 card keeps the same enter and exit and spends the extra 1600ms holding
 * (the grammar gives only its total; the hold split is derived).
 */
export const actCardTimeline = {
  standard: {
    total: duration.actCard,
    keyword: [0, 400],
    title: [120, 520],
    hold: [400, 1380],
    exit: [1380, 1600],
  },
  long: {
    total: duration.actCardLong,
    keyword: [0, 400],
    title: [120, 520],
    hold: [400, 2980],
    exit: [2980, 3200],
  },
} as const satisfies Record<
  string,
  { total: number; keyword: Span; title: Span; hold: Span; exit: Span }
>

/** §9 Universe tween per situation. Reduced motion: no tween, crossfade stills. */
export const universe = {
  story: { duration: duration.scene, ease: ease.move },
  act: { duration: duration.actScene, ease: ease.move },
  flowPage: { duration: duration.scene, ease: ease.move },
  morph: { duration: duration.morph, ease: ease.move },
  reduced: { duration: duration.crossfade, ease: ease.linear },
} as const

/** §10 Story progress bar. */
export const progressBar = {
  /** Gap between segments in px. */
  gap: 2,
  /** Opacity of unplayed segments' base colour. */
  unplayedOpacity: 0.2,
  /** Waiting-for-answer breathing: period and opacity range. */
  breathePeriod: 1600,
  breatheMin: 0.5,
  breatheMax: 1,
  /** Reduced motion: no breathing, fixed opacity. */
  reducedOpacity: 0.75,
} as const

/** §4 Count-up length for a number: clamp(800, 800 + 175·log10(max(n, 1)), 1500). */
export function countUpDuration(n: number): number {
  const raw = duration.countUpMin + 175 * Math.log10(Math.max(Math.abs(n), 1))
  return Math.min(Math.max(raw, duration.countUpMin), duration.countUpMax)
}

/** Milliseconds → seconds, for Motion transitions. */
export function seconds(ms: number): number {
  return ms / 1000
}

/** CSS `cubic-bezier()` string for a curve (`linear` for the linear curve). */
export function cssBezier(curve: Bezier): string {
  if (curve.join() === ease.linear.join()) return 'linear'
  return `cubic-bezier(${curve.join(', ')})`
}

const SPRING_SAMPLES = 60
const SETTLE_STEP_MS = 5
const SETTLE_CAP_MS = 10_000

/** Time in ms for a 0 → 1 spring to come to rest. */
export function springSettleMs(token: SpringToken): number {
  const generator = springGenerator({ keyframes: [0, 1], ...token })
  for (let t = 0; t <= SETTLE_CAP_MS; t += SETTLE_STEP_MS) {
    if (generator.next(t).done) return t
  }
  return SETTLE_CAP_MS
}

/** The spring sampled at 61 evenly spaced points over its settle time (0 → 1). */
export function springSamples(token: SpringToken): number[] {
  const generator = springGenerator({ keyframes: [0, 1], ...token })
  const total = springSettleMs(token)
  const samples: number[] = []
  for (let i = 0; i <= SPRING_SAMPLES; i++) {
    samples.push(i === SPRING_SAMPLES ? 1 : generator.next((i / SPRING_SAMPLES) * total).value)
  }
  return samples
}

/**
 * §3 A spring as a 0 → 1 easing function, for animations bound to the story
 * engine's `progress` (a real-time spring would not freeze on pause). Pair
 * with `useTransform(progress, [t0, t1], [from, to], { ease: springEase(spring.calm) })`.
 * 60 samples, linearly interpolated; overshoot is kept.
 */
export function springEase(token: SpringToken): (t: number) => number {
  const samples = springSamples(token)
  return (t: number) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    const x = t * SPRING_SAMPLES
    const i = Math.floor(x)
    const a = samples[i] ?? 1
    const b = samples[i + 1] ?? 1
    return a + (b - a) * (x - i)
  }
}

/** CSS `linear()` easing that reproduces a spring, for CSS transitions. */
export function cssSpring(token: SpringToken): string {
  return `linear(${springSamples(token)
    .map((v) => Number(v.toFixed(4)))
    .join(', ')})`
}

/** Ready-made Motion transitions built from the tokens above. */
export const transition = {
  /** Story element enter. */
  enter: { duration: seconds(duration.enter), ease: ease.enter },
  /** Story hero enter. */
  enterHero: { duration: seconds(duration.enterHero), ease: ease.enter },
  /** Story element / page exit. */
  exit: { duration: seconds(duration.exit), ease: ease.exit },
  /** UI enter (dialogs, toasts, collapsibles). */
  ui: { duration: seconds(duration.ui), ease: ease.enter },
  /** UI exit. */
  exitFast: { duration: seconds(duration.exitFast), ease: ease.exit },
  /** Press feedback. */
  press: { duration: seconds(duration.press), ease: ease.press },
  /** Universe scene tween. */
  scene: { duration: seconds(duration.scene), ease: ease.move },
  /** Reduced motion: opacity crossfade only. */
  crossfade: { duration: seconds(duration.crossfade), ease: 'linear' },
} as const

/** Count-up transition for a given final value (§4). */
export function countUpTransition(n: number) {
  return { duration: seconds(countUpDuration(n)), ease: ease.count }
}
