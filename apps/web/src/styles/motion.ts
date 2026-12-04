/**
 * Motion tokens: the single source of truth for every duration, easing,
 * spring and stagger in the app.
 *
 * CSS gets the same numbers through `motion.css`, which is generated from this
 * file by `node src/styles/motion.gen.ts` (run from apps/web). The test in
 * `motion.test.ts` fails when the two drift apart.
 *
 * Values follow PLAN-impl §2.3. Values marked PROVISIONAL are A2's picks
 * inside (or next to) the ranges given there and should be aligned with
 * A5's docs/design/motion-grammar.md once it lands.
 */

/** Cubic-bezier control points, as Motion's `ease` arrays. */
export type Bezier = readonly [number, number, number, number]

/** Durations in milliseconds. Use `seconds()` when handing them to Motion. */
export const duration = {
  /** Hover, press, toggle state changes. PROVISIONAL. */
  micro: 120,
  /** Exits: 200–250ms per §2.3, faster than any enter. */
  exit: 220,
  /** UI enters: popups, toasts, sheets. PROVISIONAL. */
  enter: 420,
  /** Story line or word rising in (y 24 → 0). PROVISIONAL. */
  reveal: 640,
  /** Universe scene parameter tween between stories (~900ms per §2.3). */
  scene: 900,
  /** Default count-up for numbers (0.8–1.5s per §2.3). */
  count: 1200,
  /** Shortest count-up allowed. */
  countMin: 800,
  /** Longest count-up allowed. */
  countMax: 1500,
  /** Act card (EXPLORE / CONNECT / QUESTION) on screen (§2.3). */
  act: 1600,
} as const

/** Easing curves. Enter decelerates, exit accelerates. */
export const ease = {
  /** Enters and count-ups: fast start, long settle (ease-out expo-ish). PROVISIONAL. */
  enter: [0.16, 1, 0.3, 1],
  /** Exits: leave quickly without lingering. PROVISIONAL. */
  exit: [0.4, 0, 1, 1],
  /** Two-way moves that start and end at rest (scene tween, progress). PROVISIONAL. */
  inOut: [0.65, 0, 0.35, 1],
  /** Plain linear, for progress tied to a clock. */
  linear: [0, 0, 1, 1],
} as const satisfies Record<string, Bezier>

/**
 * Springs (Motion `type: 'spring'` with `visualDuration` + `bounce`).
 * `calm` never overshoots; `celebrate` overshoots and is only for the
 * celebratory reveals (type code, famous-person match) per §2.3.
 */
export const spring = {
  calm: { type: 'spring', visualDuration: 0.5, bounce: 0 },
  snappy: { type: 'spring', visualDuration: 0.3, bounce: 0 },
  celebrate: { type: 'spring', visualDuration: 0.7, bounce: 0.35 },
} as const

/** Stagger between lines / words on enter: 40–60ms per §2.3. */
export const stagger = {
  /** Default per-line stagger in ms. */
  line: 50,
  /** Per-word / per-character stagger for short CJK titles in ms. */
  word: 40,
  /** Upper bound from §2.3. */
  max: 60,
} as const

/** Distances in px. */
export const distance = {
  /** Lines rise from y = 24 to 0 (§2.3). */
  rise: 24,
  /** Small popups (tooltip, toast) travel less. PROVISIONAL. */
  nudge: 8,
} as const

/** Scale a popup starts from. PROVISIONAL. */
export const popScale = 0.96

/** Milliseconds → seconds, for Motion transitions. */
export function seconds(ms: number): number {
  return ms / 1000
}

/** Ready-made Motion transitions built from the tokens above. */
export const transition = {
  enter: { duration: seconds(duration.enter), ease: ease.enter },
  reveal: { duration: seconds(duration.reveal), ease: ease.enter },
  exit: { duration: seconds(duration.exit), ease: ease.exit },
  count: { duration: seconds(duration.count), ease: ease.enter },
  scene: { duration: seconds(duration.scene), ease: ease.inOut },
  /** Reduced motion: crossfade only. */
  fade: { duration: seconds(duration.enter), ease: ease.linear },
} as const

/** CSS `cubic-bezier()` string for a curve. */
export function cssBezier(curve: Bezier): string {
  return `cubic-bezier(${curve.join(', ')})`
}
