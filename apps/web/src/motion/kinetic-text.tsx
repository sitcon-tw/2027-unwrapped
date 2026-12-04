import { m } from 'motion/react'
import { useMemo } from 'react'

import { duration, stagger, timing } from '@/styles/motion'

import { useStoryTimeline } from './timeline-context'
import { useEnterExit } from './use-enter-exit'

export type KineticGranularity = 'line' | 'grapheme'

export interface KineticUnit {
  text: string
  /** Line the unit belongs to. */
  line: number
}

const graphemes = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
const words = new Intl.Segmenter('zh-Hant-TW', { granularity: 'word' })

function segment(text: string, segmenter: Intl.Segmenter): string[] {
  const out: string[] = []
  for (const { segment: s } of segmenter.segment(text)) {
    // Keep whitespace with the unit before it so it never animates alone.
    if (/^\s+$/.test(s) && out.length > 0) out[out.length - 1] += s
    else out.push(s)
  }
  return out
}

/**
 * Split text into animation units. Lines come from `\n`. In grapheme mode a
 * line whose grapheme stagger would exceed `stagger.graphemeLineMax` falls
 * back to words (motion-grammar §5); CJK is split with Intl.Segmenter.
 */
export function splitKinetic(text: string, granularity: KineticGranularity): KineticUnit[] {
  const lines = text.split('\n')
  if (granularity === 'line') return lines.map((t, line) => ({ text: t, line }))
  return lines.flatMap((t, line) => {
    const g = segment(t, graphemes)
    const units = g.length * stagger.grapheme > stagger.graphemeLineMax ? segment(t, words) : g
    return units.map((u) => ({ text: u, line }))
  })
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

  const lines = useMemo(() => {
    const grouped: { unit: KineticUnit; index: number }[][] = []
    units.forEach((unit, index) => (grouped[unit.line] ??= []).push({ unit, index }))
    return grouped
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
                {line.map(({ unit, index }) => (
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
            ))}
      </span>
    </span>
  )
}
