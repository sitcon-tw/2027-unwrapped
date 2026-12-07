import { memoryCopy } from '@unwrapped/content/copy/memory'
import {
  MEMORY_AXES,
  type MemoryAxisKey,
  type MemoryRecall,
  PEAK_SLOTS,
  type PeakSlot,
  type StoryProps,
} from '@unwrapped/model'
import { cubicBezier, m, type MotionValue, useTransform } from 'motion/react'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { CountUp, KineticText, Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import {
  fill,
  Headline,
  type HeadlineSize,
  StoryStage,
  useProgressEffect,
  useTextDim,
} from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration, ease, stagger } from '@/styles/motion'
import { cn } from '@/ui'

import { AXIS_ENDS } from '../05-persona/model'
import { ACT2_DIM } from '../common'
import {
  afterLabel,
  aiSays,
  arcTimes,
  blindspotTimes,
  chatMembers,
  chatMs,
  chatTimes,
  closingTimes,
  MEMORY_PERSONA_AXES_MS,
  MEMORY_PERSONA_MS,
  memoryValue,
  momentTimes,
  personaLine,
  personaName,
  portraitTimes,
  RECALL_LABEL,
  ritualTimes,
  SLOT_LABEL,
  TM,
  topicFractions,
  topicTimes,
  withAi,
} from './model'
import { ARC_LIT } from './scene'
import { memoryBlindspotShareFrame } from './share'

// The nine memory pages: the year a web AI remembers, in its own words. Each page has its own
// layout, set by what it holds (a ranking, a time of day, two scenes, a contrast, a line through
// the year, a chat, a type, a letter); what they share is the kicker with the AI's name and the
// clue line. Hierarchy is carried by size, colour and place, not by extra labels. Every string
// the AI wrote is rendered as a text node only.

const DIM = [ACT2_DIM.z1, ACT2_DIM.z2, ACT2_DIM.z3, ACT2_DIM.z4]
const easeEnter = cubicBezier(...ease.enter)
const easeCount = cubicBezier(...ease.count)

/** The column between the kicker and the clue (24–78% of the stage), for pages that fill it. */
const COLUMN = 'absolute inset-x-8 top-24/100 bottom-22/100 flex flex-col justify-center'

/** The largest size whose budget the text fits (graphemes), else the last. */
export function sizeFor<S extends string = HeadlineSize>(text: string, ladder: readonly [number, S][]): S {
  const n = [...text].length
  return (ladder.find(([max]) => n <= max) ?? ladder.at(-1)!)[1]
}

function Kicker({ children }: { children: ReactNode }) {
  return (
    <Reveal at={TM.kicker} className="text-lg font-bold text-cream-muted">
      <h2>{children}</h2>
    </Reveal>
  )
}

/** How much it remembers, as one to three lit dots and a short label (page 1). */
const RECALL_DOTS: Record<MemoryRecall, number> = { thin: 1, some: 2, rich: 3 }

function RecallClue({ recall }: { recall: MemoryRecall }) {
  return (
    <Reveal at={TM.clue} className="text-sm text-cream-muted">
      <p data-memory-clue className="flex items-center gap-2">
        <svg viewBox="0 0 40 10" className="h-2 w-8 shrink-0" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={5 + i * 15}
              cy={5}
              r={4}
              className={i < RECALL_DOTS[recall] ? 'fill-lavender' : 'fill-cream-line'}
            />
          ))}
        </svg>
        <span>{RECALL_LABEL[recall]}</span>
      </p>
    </Reveal>
  )
}

/** Opacity that steps down to `to` from `at`: an earlier part gives way to the next one. */
function useGiveWay(at: number | null, to = 0.6): MotionValue<number> {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at ?? Number.POSITIVE_INFINITY, reducedMotion ? duration.crossfade : duration.enter)
  return useTransform(t, (v) => 1 - (1 - to) * v)
}

// ── 1 · It remembers you as ───────────────────────────────────────────────

export function MemoryPortrait({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-portrait')
  useTextDim(active, DIM)
  if (!v) return null
  const t = portraitTimes(v)
  return (
    <StoryStage
      z1={<Kicker>{withAi(memoryCopy.portraitKicker.text, v.aiName)}</Kicker>}
      z4={v.recall ? <RecallClue recall={v.recall} /> : undefined}
    >
      <div className={cn(COLUMN, 'gap-5')} data-hero>
        <div className="flex flex-col gap-1">
          <Reveal at={t.lead} className="text-lg font-bold text-cream-muted">
            <p>{memoryCopy.portraitLead.text}</p>
          </Reveal>
          <Reveal at={t.title} variant="celebrate" className="origin-bottom-left">
            <Headline
              size={sizeFor(v.title, [
                [5, 'text-6xl'],
                [9, 'text-5xl'],
                [16, 'text-4xl'],
              ])}
              className="font-black text-lavender"
            >
              {v.title}
            </Headline>
          </Reveal>
        </div>
        {v.tags.length > 0 ? (
          // Fragments it kept: they drop in one by one, as if pulled out of its memory.
          <ul className="flex flex-wrap gap-2" data-memory-tags>
            {v.tags.map((tag, i) => (
              <li key={i}>
                <Reveal at={t.tags + i * 3 * stagger.item} variant="hero">
                  <span className="inline-block rounded-full border border-hairline px-3 py-1 text-sm font-bold text-cream">
                    {tag}
                  </span>
                </Reveal>
              </li>
            ))}
          </ul>
        ) : null}
        <Reveal at={t.line} className="text-lg text-pretty text-cream">
          <p>{v.line}</p>
        </Reveal>
      </div>
    </StoryStage>
  )
}

// ── 2 · What you kept bringing to it ───────────────────────────────────────

function ShareBar({ fraction, at, lead }: { fraction: number; at: number; lead: boolean }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : duration.countUpMax)
  const scaleX = useTransform(t, (v) => (reducedMotion ? fraction : fraction * easeCount(v)))
  const opacity = useTransform(t, (v) => (v > 0 ? 1 : 0))
  return (
    <div className="relative h-2 flex-1 rounded-full bg-cream-line" aria-hidden="true">
      <m.div
        className={cn('absolute inset-0 origin-left rounded-full', lead ? 'bg-lavender' : 'bg-cream-muted')}
        style={{ scaleX, opacity }}
      />
    </div>
  )
}

export function MemoryTopics({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-topics')
  useTextDim(active, DIM)
  if (!v) return null
  const { rows } = topicTimes(v)
  const fractions = topicFractions(v.topics.map((t) => t.share))
  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.topicsKicker.text, v.aiName)}</Kicker>}>
      {/* A podium more than a list: the first thread is set large, the others step down. */}
      <ol className={cn(COLUMN, 'gap-6')} data-hero data-memory-topics>
        {v.topics.map((topic, i) => {
          const at = rows[i]!
          const first = i === 0
          return (
            <li key={i} className="flex items-start gap-x-4">
              <Reveal
                at={at}
                variant="hero"
                className={cn(
                  'w-10 shrink-0 origin-left leading-none font-black tabular-nums',
                  first ? 'text-5xl text-lavender' : 'text-3xl text-cream-muted',
                )}
              >
                <span aria-hidden="true">{i + 1}</span>
              </Reveal>
              <div className="flex min-w-0 flex-col gap-1.5">
                <Reveal at={at + 120}>
                  <p className={cn('font-black text-balance', first ? 'text-2xl' : 'text-lg')}>
                    {topic.name}
                  </p>
                </Reveal>
                <div className="flex items-center gap-3">
                  <ShareBar fraction={fractions[i]!} at={at + 300} lead={first} />
                  {topic.share !== null ? (
                    <Reveal inline at={at + 300} className="w-12 text-right text-sm font-bold tabular-nums">
                      <CountUp
                        value={topic.share}
                        at={at + 300}
                        format={(n) => fill(memoryCopy.topicsShare.text, { share: Math.round(n) })}
                      />
                    </Reveal>
                  ) : null}
                </div>
                {topic.detail ? (
                  <Reveal at={at + 800} className="text-sm text-pretty text-cream-muted">
                    <p>{topic.detail}</p>
                  </Reveal>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
    </StoryStage>
  )
}

// ── 3 · When you call it, and what you say first ────────────────────────────

/** The day as six segments, dawn to late night; the one you come in is lit. */
function DayStrip({ slot, at }: { slot: PeakSlot; at: number }) {
  const W = 100
  const GAP = 10
  return (
    <svg viewBox={`0 0 ${6 * W + 5 * GAP} 24`} className="h-3 w-full" aria-hidden="true" data-day-strip>
      {PEAK_SLOTS.map((s, i) => {
        const lit = s === slot
        return (
          <DayCell key={s} at={at + i * stagger.item}>
            <rect
              x={i * (W + GAP)}
              y={lit ? 0 : 9}
              width={W}
              height={lit ? 24 : 6}
              rx={lit ? 12 : 3}
              className={lit ? 'fill-lavender' : 'fill-cream-line'}
            />
          </DayCell>
        )
      })}
    </svg>
  )
}

function DayCell({ at, children }: { at: number; children: ReactNode }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : duration.enter)
  const opacity = useTransform(t, (v) => (reducedMotion ? v : easeEnter(v)))
  return <m.g style={{ opacity }}>{children}</m.g>
}

/** What the person types: their own bubble, on the right, as in any chat. */
function YouSaid({ text, size, at }: { text: string; size: string; at: number }) {
  return (
    <div className="flex justify-end">
      <Reveal at={at} variant="hero" className="max-w-5/6 origin-bottom-right">
        {/* The stage's ink halo would smear dark text on the light bubble. */}
        <p
          className={cn(
            'rounded-lg rounded-br-sm bg-cream px-4 py-2 font-black text-pretty text-ink text-shadow-none',
            size,
          )}
          data-memory-catchphrase
        >
          {text}
        </p>
      </Reveal>
    </div>
  )
}

export function MemoryRitual({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-ritual')
  useTextDim(active, DIM)
  if (!v) return null
  const t = ritualTimes(v)
  const kicker = v.slot ? memoryCopy.ritualKicker.text : memoryCopy.ritualCatchphraseOnlyKicker.text
  const note = v.catchphraseNote ? (
    <Reveal at={t.note} className="text-base text-pretty text-cream">
      <p data-memory-reply>{aiSays(v.aiName, v.catchphraseNote)}</p>
    </Reveal>
  ) : null

  return (
    <StoryStage z1={<Kicker>{withAi(kicker, v.aiName)}</Kicker>}>
      {v.slot ? (
        <div className={cn(COLUMN, 'gap-5')} data-hero>
          <div className="flex flex-col gap-3">
            <Reveal at={t.slot} variant="hero" className="origin-bottom-left">
              <p className="flex flex-wrap items-baseline gap-x-4">
                <span className="text-6xl font-black text-lavender">{SLOT_LABEL[v.slot]}</span>
                {v.hourHint ? (
                  <span className="text-lg font-bold text-cream-muted tabular-nums">{v.hourHint}</span>
                ) : null}
              </p>
            </Reveal>
            <DayStrip slot={v.slot} at={t.slot + 300} />
          </div>
          {v.scene ? (
            <Reveal at={t.scene} className="text-lg text-pretty text-cream">
              <p>{v.scene}</p>
            </Reveal>
          ) : null}
          {v.catchphrase ? (
            <div className="flex flex-col gap-2">
              <YouSaid
                text={v.catchphrase}
                at={t.bubble}
                size={v.catchphrase.length > 14 ? 'text-lg' : 'text-xl'}
              />
              {note}
            </div>
          ) : null}
        </div>
      ) : v.catchphrase ? (
        // Only the catchphrase: it is the page.
        <div className={cn(COLUMN, 'gap-6')} data-hero>
          <YouSaid
            text={v.catchphrase}
            at={t.bubble}
            size={v.catchphrase.length > 12 ? 'text-2xl' : 'text-4xl'}
          />
          {note}
        </div>
      ) : null}
    </StoryStage>
  )
}

// ── 4 · The year's scenes ───────────────────────────────────────────────────

function Moment({
  tag,
  context,
  quote,
  comment,
  ai,
  at,
  tone,
  solo,
}: {
  tag: string
  context?: string
  quote: string
  comment: string
  ai: string
  at: number
  tone: 'lavender' | 'signal'
  solo: boolean
}) {
  const quoted = fill(memoryCopy.momentsQuote.text, { text: quote })
  const size = solo
    ? sizeFor<string>(quoted, [
        [18, 'text-4xl'],
        [36, 'text-3xl'],
        [90, 'text-2xl'],
      ])
    : sizeFor<string>(quoted, [
        [24, 'text-2xl'],
        [90, 'text-xl'],
      ])
  return (
    <div className="flex flex-col gap-1.5">
      <Reveal at={at} className={cn('text-sm font-black', tone === 'signal' ? 'text-signal' : 'text-lavender')}>
        <p>{tag}</p>
      </Reveal>
      {context ? (
        <Reveal at={at + 200} className="text-sm text-pretty text-cream-muted">
          <p>{context}</p>
        </Reveal>
      ) : null}
      <Reveal at={at + 400} variant="hero" className="origin-left">
        <p className={cn('font-black text-balance', size, tone === 'signal' ? 'text-signal' : 'text-cream')}>
          {quoted}
        </p>
      </Reveal>
      <Reveal at={at + 1300} className={cn('text-pretty text-cream', solo ? 'text-lg' : 'text-base')}>
        <p data-memory-reply>{aiSays(ai, comment)}</p>
      </Reveal>
    </div>
  )
}

export function MemoryMoments({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-moments')
  useTextDim(active, DIM)
  const t = v ? momentTimes(v) : null
  const both = Boolean(v?.dumbest && v?.harshest)
  // The first scene steps back when the second arrives, so only one holds the eye.
  const firstOpacity = useGiveWay(both && t ? t.second : null)
  if (!v || !t) return null
  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.momentsKicker.text, v.aiName)}</Kicker>}>
      <div className={cn(COLUMN, both ? 'gap-8' : 'gap-0')} data-hero>
        {v.dumbest ? (
          <m.div style={{ opacity: firstOpacity }} data-memory-moment="dumbest">
            <Moment
              tag={memoryCopy.momentsDumbestTag.text}
              quote={v.dumbest.question}
              comment={v.dumbest.comment}
              ai={v.aiName}
              at={t.first}
              tone="lavender"
              solo={!both}
            />
          </m.div>
        ) : null}
        {v.harshest ? (
          // The second scene sits in from the left edge: a cut, not a continuation.
          <div className={both ? 'pl-6' : undefined} data-memory-moment="harshest">
            <Moment
              tag={memoryCopy.momentsHarshestTag.text}
              context={v.harshest.context}
              quote={v.harshest.quote}
              comment={v.harshest.comment}
              ai={v.aiName}
              at={t.second}
              tone="signal"
              solo={!both}
            />
          </div>
        ) : null}
      </div>
    </StoryStage>
  )
}

// ── 5 · What only it sees ───────────────────────────────────────────────────

/**
 * The line it held back: a button until tapped, then the line in its place. The tap never
 * moves the story (`data-no-tap`), the page keeps playing, and the line fades in on the story's
 * own clock (under a paused clock it is shown at once).
 */
function SecretLine({
  ai,
  secret,
  at,
  paused,
  onOpen,
}: {
  ai: string
  secret: string
  at: number
  paused: boolean
  onOpen: () => void
}) {
  const { progress, spec, reducedMotion } = useStoryTimeline()
  const [openAt, setOpenAt] = useState<number | null>(null)
  const len = reducedMotion ? duration.crossfade : duration.enterHero
  const t = useLocalProgress(openAt ?? Number.POSITIVE_INFINITY, len)
  const lineOpacity = useTransform(t, (v) => (reducedMotion ? v : easeEnter(v)))
  const lineY = useTransform(t, (v) => (reducedMotion ? 0 : (1 - easeEnter(v)) * 12))
  const buttonOpacity = useTransform(t, (v) => 1 - v)

  const open = () => {
    if (openAt !== null) return
    const now = spec.kind === 'timed' ? progress.get() * spec.durationMs : 0
    setOpenAt(paused ? now - len : now)
    onOpen()
  }

  return (
    // The whole control is `data-no-tap`: a tap on it (or a near miss) never turns the page.
    <div data-no-tap>
    <Reveal at={at} className="grid">
      {openAt === null ? (
        <m.button
          type="button"
          onClick={open}
          aria-expanded={false}
          className="col-start-1 row-start-1 min-h-11 justify-self-start rounded-full border border-lavender bg-surface px-4 py-2 text-left text-sm font-bold text-lavender focus-ring"
          style={{ opacity: buttonOpacity }}
          data-memory-secret-button
        >
          {withAi(memoryCopy.blindspotRevealBtn.text, ai)}
        </m.button>
      ) : null}
      <m.p
        className="col-start-1 row-start-1 text-xl font-black text-pretty text-lavender"
        style={{ opacity: lineOpacity, y: lineY }}
        aria-hidden={openAt === null}
        aria-live="polite"
        data-memory-secret
        data-open={openAt !== null}
      >
        {openAt !== null ? secret : null}
      </m.p>
    </Reveal>
    </div>
  )
}

export function MemoryBlindspot({ vm, active, paused, setShareFrame }: StoryProps) {
  const v = memoryValue(vm, 'memory-blindspot')
  useTextDim(active, DIM)
  const t = v ? blindspotTimes(v) : null
  // What shows steps back once what is underneath lands.
  const surfaceOpacity = useGiveWay(t ? t.underneath : null, 0.55)
  if (!v || !t) return null
  const surfaceLabel = memoryCopy.blindspotSurfaceLabel.text
  const underLabel = memoryCopy.blindspotUnderneathLabel.text
  const underneath = afterLabel(underLabel, v.underneath)
  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.blindspotKicker.text, v.aiName)}</Kicker>}>
      <div className={cn(COLUMN, 'gap-5')} data-hero>
        <div className="flex flex-col gap-3">
          <m.div style={{ opacity: surfaceOpacity }}>
            <Reveal at={t.surface} className="text-xl text-pretty text-cream-muted">
              <p data-memory-surface>
                <span className="mr-2 text-base font-bold">{surfaceLabel}</span>
                {afterLabel(surfaceLabel, v.surface)}
              </p>
            </Reveal>
          </m.div>
          <Reveal at={t.underneath} variant="hero" className="origin-left">
            <p
              className={cn(
                'font-black text-pretty text-cream',
                [...underneath].length > 24 ? 'text-2xl' : 'text-3xl',
              )}
              data-memory-underneath
            >
              <span className="mr-2 align-middle text-lg text-lavender">{underLabel}</span>
              {underneath}
            </p>
          </Reveal>
        </div>
        <Reveal
          at={t.analysis}
          className={cn('text-pretty text-cream', [...v.analysis].length > 90 ? 'text-base' : 'text-lg')}
        >
          <p>{v.analysis}</p>
        </Reveal>
        {v.secretLine ? (
          <SecretLine
            ai={v.aiName}
            secret={v.secretLine}
            at={t.reveal}
            paused={paused}
            onOpen={() => setShareFrame?.(memoryBlindspotShareFrame(vm, true))}
          />
        ) : null}
      </div>
    </StoryStage>
  )
}

// ── 6 · How you changed ─────────────────────────────────────────────────────

/** The year as a line down the left edge, drawn as the page plays (transform only). */
function YearLine({ at, length }: { at: number; length: number }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : length)
  const scaleY = useTransform(t, (v) => (reducedMotion ? 1 : v))
  const opacity = useTransform(t, (v) => (v > 0 ? 1 : 0))
  return (
    <m.div
      className="absolute top-3 bottom-3 left-1.25 w-0.5 origin-top rounded-full bg-linear-to-b from-cream-faint to-lavender"
      style={{ scaleY, opacity }}
      aria-hidden="true"
    />
  )
}

function Stop({
  at,
  lit,
  children,
}: {
  at: number
  lit: boolean
  children: ReactNode
}) {
  return (
    <div className="relative pl-7">
      <Reveal at={at} variant="hero" className="absolute top-2 left-0">
        <span
          className={cn('block size-3 rounded-full', lit ? 'bg-lavender' : 'border-2 border-cream-faint bg-ink')}
          aria-hidden="true"
        />
      </Reveal>
      {children}
    </div>
  )
}

export function MemoryArc({ vm, active, progress, reducedMotion }: StoryProps) {
  const v = memoryValue(vm, 'memory-arc')
  const universe = useStoryUniverse()
  useTextDim(active, DIM)
  const t = v ? arcTimes(v) : null
  // The planet lights up as the line reaches the end of the year.
  useProgressEffect(progress, active && t !== null, (p) => {
    if (!t) return
    const k = reducedMotion ? 1 : Math.min(Math.max((p * t.total - t.before) / (t.after - t.before + 600), 0), 1)
    universe?.setLitRatio(ARC_LIT.from + (ARC_LIT.to - ARC_LIT.from) * easeEnter(k))
  })
  if (!v || !t) return null
  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.arcKicker.text, v.aiName)}</Kicker>}>
      <div className={cn(COLUMN, 'gap-6')} data-hero>
        <div className="relative flex flex-col gap-5">
          <YearLine at={t.before + 200} length={t.after - t.before} />
          <Stop at={t.before} lit={false}>
            <Reveal at={t.before} className="flex flex-col">
              <p className="text-sm font-bold text-cream-muted">{memoryCopy.arcEarlyLabel.text}</p>
              <p className="text-lg text-pretty text-cream-muted" data-memory-before>
                {afterLabel(memoryCopy.arcEarlyLabel.text, v.before)}
              </p>
            </Reveal>
          </Stop>
          {v.turningPoint ? (
            // Between the two ends, set in the line itself: the turn needs no label.
            <Reveal at={t.turn} className="pl-7 text-base font-bold text-pretty text-lavender">
              <p data-memory-turn>{v.turningPoint}</p>
            </Reveal>
          ) : null}
          <Stop at={t.after} lit>
            <Reveal at={t.after} className="flex flex-col">
              <p className="text-sm font-bold text-lavender">{memoryCopy.arcLateLabel.text}</p>
              <p
                className={cn('font-black text-pretty text-cream', [...v.after].length > 40 ? 'text-xl' : 'text-2xl')}
                data-memory-after
              >
                {afterLabel(memoryCopy.arcLateLabel.text, v.after)}
              </p>
            </Reveal>
          </Stop>
        </div>
        {v.applause ? (
          <Reveal at={t.applause} variant="hero" className="origin-left">
            <div className="flex flex-col gap-0.5" data-memory-applause>
              <p className="text-sm font-black text-signal">{memoryCopy.arcApplauseLabel.text}</p>
              <p className="text-lg font-bold text-pretty text-cream">{v.applause}</p>
            </div>
          </Reveal>
        ) : null}
      </div>
    </StoryStage>
  )
}

// ── 7 · The group chat about you ────────────────────────────────────────────

/** Easing for the chat's scroll to the newest message. */
const SCROLL_MS = 320
const easeOut = (k: number) => 1 - (1 - k) ** 3

/**
 * Where the chat list sits (px, <= 0) at `ms`: the newest shown message rests at the bottom of
 * the window. `times` are when each message appears. Measured offsets only; the motion follows
 * the story's progress, so pausing freezes it.
 */
export function chatScroll(
  ms: number,
  layout: { window: number; bottoms: readonly number[] } | null,
  times: readonly number[],
  reduced: boolean,
): number {
  if (!layout || layout.bottoms.length === 0) return 0
  const target = (i: number) => Math.min(0, layout.window - layout.bottoms[i]!)
  const last = layout.bottoms.length - 1
  if (reduced) return target(last)
  let shown = -1
  for (let i = 0; i <= last; i++) if ((times[i] ?? Number.POSITIVE_INFINITY) <= ms) shown = i
  if (shown < 0) return 0
  const from = shown === 0 ? 0 : target(shown - 1)
  const k = Math.min(Math.max((ms - times[shown]!) / SCROLL_MS, 0), 1)
  return from + (target(shown) - from) * easeOut(k)
}

/** Name colours for the other members, in order of first message; the narrator is Lavender. */
const MEMBER_TONES = ['text-celestial', 'text-signal', 'text-cream'] as const
const MEMBER_DOTS = ['bg-celestial', 'bg-signal', 'bg-cream'] as const

export function MemoryGroupChat({ vm, active, progress, reducedMotion }: StoryProps) {
  const v = memoryValue(vm, 'memory-group-chat')
  useTextDim(active, DIM)
  const windowRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const layout = useRef<{ window: number; bottoms: number[] } | null>(null)
  const times = v ? chatTimes(v.messages) : []
  const total = v ? chatMs(v.messages) : 1
  // Layout does not change with opacity: measure once, before the first frame.
  useLayoutEffect(() => {
    const win = windowRef.current
    const list = listRef.current
    if (!win || !list) return
    layout.current = {
      window: win.clientHeight,
      bottoms: Array.from(list.children, (el) => {
        const node = el as HTMLElement
        return node.offsetTop + node.offsetHeight
      }),
    }
  }, [v])
  const y = useTransform(progress, (p) => chatScroll(p * total, layout.current, times, reducedMotion))
  if (!v) return null
  const members = chatMembers(v.messages)
  const others = members.filter((name) => name !== v.aiName)
  const tone = (from: string) => Math.max(others.indexOf(from), 0) % MEMBER_TONES.length

  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.chatKicker.text, v.aiName)}</Kicker>}>
      <div className="absolute inset-x-8 top-24/100 flex h-53/100 flex-col" data-hero>
        <Reveal at={TM.hero} className="flex items-center gap-3 border-b border-hairline pb-2">
          {/* One dot per member, in their colours: who is in the room, at a glance. */}
          <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
            {members.map((name) => (
              <span
                key={name}
                className={cn(
                  'size-4 rounded-full ring-2 ring-ink',
                  name === v.aiName ? 'bg-lavender' : MEMBER_DOTS[tone(name)],
                )}
              />
            ))}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-lg font-black text-balance text-cream">{v.name}</span>
            <span className="text-xs text-cream-muted">
              {fill(memoryCopy.chatMembers.text, { count: members.length })}
            </span>
          </span>
        </Reveal>
        {/* Older messages scroll up and fade out under the group's name. */}
        <div ref={windowRef} className="relative mt-2 min-h-0 flex-1 overflow-hidden mask-t-from-90%">
          <m.ol ref={listRef} className="flex flex-col gap-2" style={{ y }} data-chat>
            {v.messages.map((msg, i) => {
              const own = msg.from === v.aiName
              const prev = v.messages[i - 1]
              const sameSpeaker = prev?.from === msg.from
              return (
                <li key={i} className={cn('flex flex-col', own ? 'items-end' : 'items-start')}>
                  <Reveal at={times[i] ?? 0} className="max-w-4/5">
                    {!own && !sameSpeaker ? (
                      <p className={cn('mb-0.5 text-xs font-bold', MEMBER_TONES[tone(msg.from)])}>
                        {msg.from}
                      </p>
                    ) : null}
                    <p
                      className={cn(
                        'rounded-lg px-3 py-2 text-base text-pretty',
                        // The stage's ink halo would smear dark text on the light bubble.
                        own
                          ? 'rounded-br-sm bg-lavender text-ink text-shadow-none'
                          : 'rounded-bl-sm border border-hairline bg-surface text-cream',
                      )}
                    >
                      {msg.text}
                    </p>
                  </Reveal>
                </li>
              )
            })}
          </m.ol>
        </div>
      </div>
    </StoryStage>
  )
}

// ── 8 · What type it thinks you are ────────────────────────────────────────

/** Persona beats (ms), as 2.5: the letters land one by one, the name, the line, then the axes. */
const T8 = { code: 480, axes: 2800 } as const
function codeTimes() {
  const settled = T8.code + 3 * stagger.item + duration.enterHero
  return { letter: (i: number) => T8.code + i * stagger.item, settled, name: settled + 200, line: settled + 400 }
}

/** An end label with its first letter (the code letter) in Lavender, as in 2.5. */
function End({ text, chosen }: { text: string; chosen: boolean }) {
  return (
    <span className={chosen ? 'font-black text-cream' : 'text-cream-muted'}>
      <span className="text-lavender">{text.slice(0, 1)}</span>
      {text.slice(1)}
    </span>
  )
}

const TRACK = 1000

/** One axis as in 2.5: both ends, a dot sliding from the middle to the AI's guess, its reason. */
function MemoryAxis({
  axis,
  score,
  evidence,
  at,
}: {
  axis: MemoryAxisKey
  score: number
  evidence: string | null
  at: number
}) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : duration.enterHero)
  const target = (score / 100) * TRACK
  const x = useTransform(t, (v) => (reducedMotion ? target : TRACK / 2 + (target - TRACK / 2) * easeEnter(v)))
  const opacity = useTransform(t, (v) => (v > 0 ? 1 : 0))
  const ends = AXIS_ENDS[axis]
  const high = score >= 50
  return (
    <div className="flex flex-col" data-axis={axis}>
      <Reveal at={at} className="flex justify-between text-sm">
        <End text={ends.low} chosen={!high} />
        <End text={ends.high} chosen={high} />
      </Reveal>
      <svg viewBox={`-20 -14 ${TRACK + 40} 28`} className="w-full" aria-hidden="true">
        <m.line x1={0} x2={TRACK} y1={0} y2={0} className="stroke-cream-line" strokeWidth={4} style={{ opacity }} />
        <m.circle cx={0} cy={0} r={12} className="fill-lavender" style={{ x, opacity }} />
      </svg>
      {evidence ? (
        <Reveal at={at + 300} className="text-xs text-pretty text-cream-muted">
          <p data-axis-evidence>{evidence}</p>
        </Reveal>
      ) : null}
    </div>
  )
}

/** Particles at rest, and the flash when the type lands (as in 2.5). */
const LIT_REST = 0.6
const FLASH_MS = 600

export function MemoryPersona({ vm, active, progress, reducedMotion }: StoryProps) {
  const v = memoryValue(vm, 'memory-persona')
  const universe = useStoryUniverse()
  useTextDim(active, DIM)
  const times = codeTimes()
  const total = v?.axes ? MEMORY_PERSONA_AXES_MS : MEMORY_PERSONA_MS
  useProgressEffect(progress, active && v !== null, (p) => {
    const ms = p * total
    universe?.setLitRatio(
      reducedMotion || (ms >= times.settled && ms < times.settled + FLASH_MS) ? 1 : LIT_REST,
    )
  })
  if (!v) return null
  const axes = v.axes
  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.personaKicker.text, v.aiName)}</Kicker>}>
      <div
        className={cn(
          'absolute inset-x-8 flex flex-col',
          axes ? 'top-24/100 h-21/100 justify-end' : 'top-24/100 h-36/100 justify-center',
        )}
        data-hero
      >
        <p className={cn('flex font-black text-lavender', axes ? 'text-5xl' : 'text-6xl')} aria-label={v.code}>
          {[...v.code].map((letter, i) => (
            <Reveal key={i} inline at={times.letter(i)} variant="celebrate" className="inline-block origin-bottom">
              <span aria-hidden="true">{letter}</span>
            </Reveal>
          ))}
        </p>
        <Reveal at={times.name} className={cn('font-black', axes ? 'text-3xl' : 'text-4xl')}>
          <p>{personaName(v.code)}</p>
        </Reveal>
        <Reveal at={times.line} className="text-base font-bold text-cream-muted">
          <p>{personaLine(v.code)}</p>
        </Reveal>
      </div>
      {axes ? (
        <div className="absolute inset-x-8 top-47/100 bottom-22/100 flex flex-col justify-center gap-2" data-memory-axes>
          {MEMORY_AXES.map((k, i) => (
            <MemoryAxis key={k} axis={k} score={axes[k].score} evidence={axes[k].evidence} at={T8.axes + i * 3 * stagger.item} />
          ))}
        </div>
      ) : (
        <div className="absolute inset-x-8 top-60/100 h-18/100">
          <Reveal at={TM.support + 600} className="text-lg text-pretty text-cream">
            <p data-memory-reply>{aiSays(v.aiName, v.why)}</p>
          </Reveal>
        </div>
      )}
    </StoryStage>
  )
}

// ── 9 · A letter, and the question you have not asked ─────────────────────

export function MemoryUnasked({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-unasked')
  useTextDim(active, DIM)
  const t = v ? closingTimes(v) : null
  // The letter steps back when the question surfaces.
  const letterOpacity = useGiveWay(v?.letter && t ? t.question : null, 0.6)
  if (!v || !t) return null
  const kicker = v.letter ? memoryCopy.closingKicker.text : memoryCopy.closingUnaskedOnlyKicker.text
  const question = fill(memoryCopy.closingQuote.text, { question: v.unasked })
  const qSize = v.letter
    ? sizeFor(question, [
        [20, 'text-3xl'],
        [44, 'text-2xl'],
        [90, 'text-2xl'],
      ])
    : sizeFor(question, [
        [16, 'text-4xl'],
        [40, 'text-3xl'],
        [90, 'text-2xl'],
      ])
  return (
    <StoryStage z1={<Kicker>{withAi(kicker, v.aiName)}</Kicker>}>
      <div className={cn(COLUMN, 'gap-7')} data-hero>
        {v.letter ? (
          <m.div style={{ opacity: letterOpacity }}>
            <p className="text-lg text-pretty text-cream" data-memory-letter>
              <KineticText text={v.letter} at={t.letter} />
            </p>
          </m.div>
        ) : null}
        <div className="flex flex-col gap-2">
          {v.letter ? (
            // A short rule: the letter ends here, the question is its own thing.
            <Reveal at={t.question - 200}>
              <span className="block h-px w-12 bg-hairline" aria-hidden="true" />
            </Reveal>
          ) : null}
          {v.letter ? (
            <Reveal at={t.question} className="pt-3 text-sm font-bold text-cream-muted">
              <p>{memoryCopy.closingUnaskedLabel.text}</p>
            </Reveal>
          ) : null}
          <Reveal at={t.question + 150} variant="hero" className="origin-left">
            <div data-memory-unasked>
              <Headline size={qSize} className="font-black text-cream">
                {question}
              </Headline>
            </div>
          </Reveal>
        </div>
        <Reveal at={t.bridge} className="text-lg font-bold text-lavender">
          <p>{memoryCopy.closingBridge.text}</p>
        </Reveal>
      </div>
    </StoryStage>
  )
}
