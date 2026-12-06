import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryProps } from '@unwrapped/model'
import type { ReactNode } from 'react'

import { CountUp, countUpEnds, Reveal, Stagger } from '@/motion'
import { formatNumber, Headline, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { useIllustrationSvg } from '@/stories/common/illustration'
import { stagger } from '@/styles/motion'

import {
  exampleLine,
  hasFindings,
  leakTimes,
  leakValue,
  ROTATE_URL,
  stampIllustration,
  stampLevel,
  stampText,
  T24,
  typeRows,
  worstText,
} from './model'

/** One receipt line: label, dotted leader, right-aligned number. */
function Row({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <span className={strong ? 'flex items-baseline gap-2 font-bold' : 'flex items-baseline gap-2'}>
      <span className="whitespace-nowrap">{label}</span>
      <span className="min-w-4 flex-1 border-b border-dotted border-cream-faint" />
      <span className="tabular-nums">{value}</span>
    </span>
  )
}

/** 2.4 Mostly Harmless?: a receipt that prints line by line, stamped with the danger level. */
export function MostlyHarmless({ vm, active }: StoryProps) {
  const l = leakValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  const level = l ? stampLevel(l) : 'MOSTLY_HARMLESS'
  const svg = useIllustrationSvg(l ? stampIllustration(level) : null)
  if (!l) return null
  const found = hasFindings(l)
  const count = countUpEnds(l.total, T24.total)
  const times = leakTimes(found ? count.settle : T24.total)
  const rows = typeRows(l)
  const example = exampleLine(l)
  const exampleAt = times.types + rows.length * stagger.line
  const worst = worstText(l)

  return (
    <StoryStage
      z1={
        <Reveal at={T24.label} className="border-b border-dashed border-cream-line pb-2">
          <h2 className="text-3xl font-black">{act2Copy.leakLabel.text}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col gap-3 self-stretch" data-hero>
          {found ? (
            <p className="flex flex-col">
              <Reveal
                inline
                at={T24.total}
                variant="hero"
                className="origin-left text-6xl font-black text-lavender"
              >
                <CountUp value={l.total} at={T24.total} />
              </Reveal>
              <Reveal inline at={count.label} className="text-lg font-bold">
                {act2Copy.leakTotalUnit.text}
              </Reveal>
            </p>
          ) : (
            <Reveal at={T24.total} variant="hero" className="origin-left">
              <Headline size="text-5xl" className="font-black text-lavender">
                {act2Copy.leakZero.text}
              </Headline>
            </Reveal>
          )}
          {found ? (
            <Stagger
              at={times.sources}
              step={stagger.line}
              className="flex flex-col gap-1 border-y border-dashed border-cream-line py-2 text-lg"
            >
              <Row
                label={act2Copy.leakPasted.text}
                value={formatNumber(l.bySource.pasted)}
                strong
              />
              <Row
                label={act2Copy.leakRead.text}
                value={formatNumber(l.bySource.agentRead)}
                strong
              />
            </Stagger>
          ) : null}
        </div>
      }
      z3={
        <div className="relative flex flex-col gap-1 text-sm">
          <Stagger at={times.types} step={stagger.line} className="flex flex-col gap-0.5 pr-28">
            {rows.map((r) => (
              <Row key={r.label} label={r.label} value={formatNumber(r.count)} />
            ))}
          </Stagger>
          <Reveal
            at={T24.stamp}
            variant="hero"
            className="absolute top-0 right-0 flex w-28 -rotate-12 flex-col items-center"
          >
            {svg ? (
              <div
                className="size-24 *:size-full"
                data-stamp={level}
                // Generated, trusted asset (tools/halftone): decorative, aria-hidden inside.
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            ) : null}
            <span
              className={
                level === 'MOSTLY_HARMLESS'
                  ? 'text-center text-sm font-black text-lavender'
                  : 'text-center text-sm font-black text-signal'
              }
            >
              {stampText(l)}
            </span>
          </Reveal>
        </div>
      }
      z4={
        <div className="flex flex-col border-t border-dashed border-cream-line">
          {worst ? (
            <Reveal at={exampleAt} className="pt-1 text-sm font-bold">
              <p data-leak-worst>{worst}</p>
            </Reveal>
          ) : null}
          {example ? (
            <Reveal at={exampleAt} className="text-xs text-cream-muted">
              <p>{example}</p>
            </Reveal>
          ) : null}
          <Reveal at={T24.link}>
            <a
              href={ROTATE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-base font-bold text-celestial underline underline-offset-4 focus-ring"
              tabIndex={active ? undefined : -1}
            >
              {act2Copy.leakRotateLink.text}
            </a>
          </Reveal>
        </div>
      }
    />
  )
}
