/**
 * Story timelines: how elapsed milliseconds map onto a story's `progress`
 * (0..1). Pure functions, shared by the clock, the motion primitives and the
 * tests.
 *
 * A timed story runs progress 0 → 1 over its duration.
 *
 * An interactive story (`duration: 'interactive'`) has two phases:
 * - `main`: progress runs 0 → `split` over `introMs` and then holds there for
 *   as long as the user takes to answer.
 * - `reveal`: once `onInteractiveDone()` is called, progress runs
 *   `split` → 1 over `revealMs` (the `duration.holdBeforeAdvance` pause plus a
 *   4s reveal), and the player advances at 1.
 *
 * A story may set its own `introMs` / `revealMs` (`StoryDefinition.interactive`);
 * the spec then carries them and every function here uses them.
 */
import { duration } from '@/styles/motion'

const SHOW_MS = 4000

export const interactiveTimeline = {
  /** Progress value the main phase stops at while waiting for an answer. */
  split: 0.5,
  /** Main phase length: room for the question to enter. */
  introMs: 2000,
  /** Pause after answering before the reveal starts (motion-grammar §1). */
  holdMs: duration.holdBeforeAdvance,
  /** The reveal itself (B2 spec: about 4 seconds). */
  showMs: SHOW_MS,
  /** Whole reveal phase: hold + show. */
  revealMs: duration.holdBeforeAdvance + SHOW_MS,
  /**
   * Unanswered this long (JS clock, from the story's start), the progress bar
   * starts breathing. Before that it holds still while the question is read
   * (storyboard 1.7).
   */
  breatheAfterMs: 8000,
} as const

export type TimelineSpec =
  | { kind: 'timed'; durationMs: number }
  | { kind: 'interactive'; introMs?: number; revealMs?: number }

/** Main and reveal lengths of an interactive spec, defaults filled in (at least 1ms each). */
export function interactiveLengths(spec: Extract<TimelineSpec, { kind: 'interactive' }>): {
  introMs: number
  revealMs: number
} {
  return {
    introMs: Math.max(spec.introMs ?? interactiveTimeline.introMs, 1),
    revealMs: Math.max(spec.revealMs ?? interactiveTimeline.revealMs, 1),
  }
}

export type Phase = 'main' | 'reveal'

export interface TimelineState {
  progress: number
  complete: boolean
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

/**
 * Progress for `elapsedMs` of play. `doneAtMs` is the elapsed time at which an
 * interactive story reported done (null while waiting).
 */
export function timelineAt(
  spec: TimelineSpec,
  elapsedMs: number,
  doneAtMs: number | null = null,
): TimelineState {
  if (spec.kind === 'timed') {
    const d = Math.max(spec.durationMs, 1)
    return { progress: clamp01(elapsedMs / d), complete: elapsedMs >= d }
  }
  const { split } = interactiveTimeline
  const { introMs, revealMs } = interactiveLengths(spec)
  if (doneAtMs === null) {
    return { progress: clamp01(elapsedMs / introMs) * split, complete: false }
  }
  const r = elapsedMs - doneAtMs
  return {
    progress: split + clamp01(r / revealMs) * (1 - split),
    complete: r >= revealMs,
  }
}

/**
 * The progress window [from, to] covering `lenMs` starting at `startMs` of a
 * phase. Motion primitives turn it into a local 0..1 value.
 */
export function progressWindow(
  spec: TimelineSpec,
  startMs: number,
  lenMs: number,
  phase: Phase = 'main',
): [number, number] {
  const end = startMs + Math.max(lenMs, 0)
  if (spec.kind === 'timed') {
    const d = Math.max(spec.durationMs, 1)
    return [clamp01(startMs / d), clamp01(end / d)]
  }
  const { split } = interactiveTimeline
  const { introMs, revealMs } = interactiveLengths(spec)
  if (phase === 'main') {
    return [clamp01(startMs / introMs) * split, clamp01(end / introMs) * split]
  }
  return [
    split + clamp01(startMs / revealMs) * (1 - split),
    split + clamp01(end / revealMs) * (1 - split),
  ]
}
