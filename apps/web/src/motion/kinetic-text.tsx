import { m } from 'motion/react'
import { Fragment, useMemo } from 'react'

import { duration, stagger, timing } from '@/styles/motion'

import { useStoryTimeline } from './timeline-context'
import { useEnterExit } from './use-enter-exit'

export type KineticGranularity = 'line' | 'grapheme'

export interface KineticUnit {
  text: string
  /** Line the unit belongs to. */
  line: number
  /**
   * Word group the unit belongs to (grapheme mode; counted across the whole text). A line may
   * break only between groups, never inside one; in line mode every line is its own group.
   */
  group: number
}

const graphemes = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
const words = new Intl.Segmenter('zh-Hant-TW', { granularity: 'word' })

/** Scripts set one character at a time: a line may break between any two of them. */
const SOLO =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\p{Extended_Pictographic}\u3000-\u303f\uff00-\uffef]/u
/** Never at the start of a line (kinsoku): closing punctuation and marks. */
const NO_LINE_START = /^[、。，．：；！？）」』】〕〉》〗〙〛’”…‥・ー々ゝゞ,.:;!?)\]}%]+$/u
/** Never at the end of a line: opening brackets and quotes. */
const NO_LINE_END = /^[（「『【〔〈《〖〘〚‘“([{]+$/u
const SPACE = /^\s+$/

function segments(text: string, segmenter: Intl.Segmenter): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment)
}

/**
 * Grapheme units: each CJK character (and emoji) on its own, but a run of
 * Latin letters, digits or code characters stays one unit, so a word is never
 * split across lines.
 */
function graphemeUnits(text: string): string[] {
  const out: string[] = []
  let run = ''
  for (const g of segments(text, graphemes)) {
    if (SPACE.test(g) || SOLO.test(g)) {
      if (run) out.push(run)
      run = ''
      out.push(g)
    } else run += g
  }
  if (run) out.push(run)
  return out
}

/**
 * Units are inline-blocks, so the browser may break a line between any two of
 * them. Glue what must stay together: whitespace and closing punctuation go
 * with the unit before, opening brackets with the unit after.
 */
function glue(units: readonly string[]): string[] {
  const out: string[] = []
  let open = ''
  for (const u of units) {
    if (out.length > 0 && !open && (SPACE.test(u) || NO_LINE_START.test(u))) {
      out[out.length - 1] += u
    } else if (NO_LINE_END.test(u)) {
      open += u
    } else {
      out.push(open + u)
      open = ''
    }
  }
  if (open) {
    if (out.length > 0) out[out.length - 1] += open
    else out.push(open)
  }
  return out
}

/**
 * Word groups of a line: the places a line may break. Words come from
 * Intl.Segmenter (CJK by dictionary, so 為什麼 stays one word); adjacent Latin
 * pieces join (`v1.2.3`, `-m`); then the same kinsoku glue as units: closing
 * punctuation and a trailing space stay with the word before, opening brackets
 * with the word after.
 */
export function wordGroups(line: string): string[] {
  return glue(mergeLatin(segments(line, words)))
}

/**
 * Split text into animation units. Lines come from `\n`. Grapheme mode
 * animates CJK one character at a time and a Latin word (or number, or code
 * token) as one unit. Units are grouped by word (`wordGroups`) and the view
 * keeps each group on one line, so a line breaks between words only: never
 * inside 為什麼 or a Latin word, never before closing punctuation, never after
 * an opening bracket. A line whose stagger would exceed
 * `stagger.graphemeLineMax` falls back to one unit per word (motion-grammar §5).
 */
export function splitKinetic(text: string, granularity: KineticGranularity): KineticUnit[] {
  const lines = text.split('\n')
  if (granularity === 'line') return lines.map((t, line) => ({ text: t, line, group: line }))
  let group = 0
  return lines.flatMap((t, line) => {
    const groups = wordGroups(t).map((g) => glue(graphemeUnits(g)))
    const count = groups.reduce((n, g) => n + g.length, 0)
    const perWord = count * stagger.grapheme > stagger.graphemeLineMax
    return groups.flatMap((units) => {
      const g = group++
      return (perWord ? [units.join('')] : units).map((u) => ({ text: u, line, group: g }))
    })
  })
}

/** Word segments with adjacent non-CJK, non-space pieces joined (e.g. `v1.2`, `don't`). */
function mergeLatin(parts: readonly string[]): string[] {
  const out: string[] = []
  let prevLatin = false
  for (const p of parts) {
    const latin = !SPACE.test(p) && !SOLO.test(p) && !NO_LINE_START.test(p) && !NO_LINE_END.test(p)
    if (latin && prevLatin && out.length > 0) out[out.length - 1] += p
    else out.push(p)
    prevLatin = latin
  }
  return out
}

export interface KineticTextProps {
  text: string
  granularity?: KineticGranularity
  /** Enter start of the first unit, ms. */
  at?: number
  /** Exit start, ms (all units together). */
  exitAt?: number
  /** Override the player's direction: -1 reverses order and rises from above. */
  direction?: 1 | -1
  className?: string
  /** Class for each line. */
  lineClassName?: string
  phase?: 'main' | 'reveal'
}

function Unit({
  text,
  at,
  exitAt,
  direction,
  phase,
  inline,
  className,
}: {
  text: string
  at: number
  exitAt?: number
  direction?: 1 | -1
  phase?: 'main' | 'reveal'
  inline: boolean
  className?: string
}) {
  const style = useEnterExit({ at, exitAt, direction, phase, length: duration.enter })
  // Units are spans so lines stay phrasing content inside headings and paragraphs.
  return (
    <m.span
      className={inline ? 'inline-block whitespace-pre' : className}
      style={{ opacity: style.opacity, y: style.y, scale: style.scale }}
    >
      {text}
    </m.span>
  )
}

/**
 * Text that rises in line by line (`stagger.line`) or grapheme by grapheme
 * (`stagger.grapheme`). Bound to the story's progress. Screen readers get the
 * whole text once; the animated pieces are hidden from them. Under reduced
 * motion the text appears at once with a crossfade.
 */
export function KineticText({
  text,
  granularity = 'line',
  at = timing.firstEnter,
  exitAt,
  direction,
  className,
  lineClassName,
  phase,
}: KineticTextProps) {
  const timeline = useStoryTimeline()
  const dir = direction ?? timeline.direction
  const units = useMemo(() => splitKinetic(text, granularity), [text, granularity])
  const step = granularity === 'line' ? stagger.line : stagger.grapheme
  const n = units.length
  const startOf = (i: number) =>
    timeline.reducedMotion ? at : at + (dir === -1 ? n - 1 - i : i) * step

  /** Lines, each a list of word groups, each a list of units with their index. */
  const lines = useMemo(() => {
    const out: { unit: KineticUnit; index: number }[][][] = []
    let last = -1
    units.forEach((unit, index) => {
      const line = (out[unit.line] ??= [])
      if (unit.group !== last) line.push([])
      line[line.length - 1]!.push({ unit, index })
      last = unit.group
    })
    return out
  }, [units])

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {granularity === 'line'
          ? units.map((unit, i) => (
              <Unit
                key={i}
                text={unit.text}
                at={startOf(i)}
                exitAt={exitAt}
                direction={dir}
                phase={phase}
                inline={false}
                className={lineClassName ?? 'block'}
              />
            ))
          : lines.map((line, li) => (
              <span key={li} className={lineClassName ?? 'block'}>
                {line.map((group, gi) => (
                  // A word group never wraps inside; the line wraps between groups. The <wbr>
                  // makes that break explicit: with no text between the nowrap groups, an
                  // engine may find no place to break and set the whole line on one row.
                  <Fragment key={group[0]!.index}>
                    {gi > 0 ? <wbr /> : null}
                    <span className="whitespace-nowrap" data-kinetic-group>
                      {group.map(({ unit, index }) => (
                        <Unit
                          key={index}
                          text={unit.text}
                          at={startOf(index)}
                          exitAt={exitAt}
                          direction={dir}
                          phase={phase}
                          inline
                        />
                      ))}
                    </span>
                  </Fragment>
                ))}
              </span>
            ))}
      </span>
    </span>
  )
}
