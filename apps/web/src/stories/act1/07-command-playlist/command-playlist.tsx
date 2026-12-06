import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CommandVM, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import { type ReactNode, useState } from 'react'

import { GuessThenReveal, Reveal, useEnterExit, useLocalProgress, useStoryTimeline } from '@/motion'
import {
  fill,
  formatNumber,
  StoryStage,
  useProgressEffect,
  useTextDim,
  ZONE_DIM,
} from '@/stories/common'
import { useSceneBeat } from '@/stories/common/use-scene-beat'
import { progressWindow } from '@/stories/engine/timeline'
import { duration, ease } from '@/styles/motion'

import {
  barScale,
  commandKey,
  playlistValue,
  revealAnnounce,
  rowAt,
  T17,
  T17_SPEC,
  typoText,
} from './model'
import { guessScene, revealScene } from './scene'

const easeEnter = cubicBezier(...ease.enter)

/** Progress at which the playlist starts (after the hold): the universe beat and the read-out. */
export const REVEAL_AT = progressWindow(T17_SPEC, T17.label, 0, 'reveal')[0]

/** The quiz (question and options) leaves after the hold, in the reveal phase. */
function QuizLayer({ children }: { children: ReactNode }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(
    T17.quizExit,
    reducedMotion ? duration.crossfade : duration.exit,
    'reveal',
  )
  const opacity = useTransform(t, (v) => 1 - v)
  return (
    <m.div className="col-start-1 row-start-1" style={{ opacity }}>
      {children}
    </m.div>
  )
}

/** One ranked row: rank, command, and a bar scaled to #1's count. */
function Row({ c, rank, top, rows }: { c: CommandVM; rank: number; top: CommandVM; rows: number }) {
  const { reducedMotion } = useStoryTimeline()
  const at = rowAt(rank, rows)
  const first = rank === 0
  const enter = useEnterExit({ at, phase: 'reveal', variant: first ? 'hero' : 'rise' })
  const grow = useLocalProgress(at, reducedMotion ? 0 : duration.enter, 'reveal')
  const target = barScale(c, top)
  const scaleX = useTransform(grow, (v) => (reducedMotion ? target : target * easeEnter(v)))
  return (
    <m.li
      className={
        first
          ? 'grid origin-left grid-cols-8 items-center gap-2 text-2xl font-black text-cream'
          : 'grid origin-left grid-cols-8 items-center gap-2 text-base font-bold text-cream-muted'
      }
      style={{ opacity: enter.opacity, y: enter.y, scale: enter.scale }}
    >
      <span className="col-span-1 text-right tabular-nums">{rank + 1}</span>
      <span className="col-span-3 truncate">{c.name}</span>
      <span className="col-span-4 flex items-center gap-2">
        <m.span
          aria-hidden="true"
          className={
            first
              ? 'h-3 flex-1 origin-left rounded-full bg-celestial'
              : 'h-2 flex-1 origin-left rounded-full bg-orbit'
          }
          style={{ scaleX }}
        />
        <span className="shrink-0 text-right text-xs font-bold text-cream-muted tabular-nums">
          {fill(act1Copy.cmdCount.text, { count: formatNumber(c.count) })}
        </span>
      </span>
    </m.li>
  )
}

/** 1.7 年度指令歌單: guess your most-typed command, then the top 10 and your favourite typo. */
export function CommandPlaylist(props: StoryProps) {
  const { vm, progress, active } = props
  const p = playlistValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])

  // From the hold on, the universe ranks the top commands as stars.
  useSceneBeat(
    progress,
    active && p !== null,
    REVEAL_AT,
    () => guessScene(vm),
    () => revealScene(vm),
  )
  // Read the top three once the playlist is up (the player announced the question).
  const [revealed, setRevealed] = useState(false)
  useProgressEffect(progress, active && p !== null, (v) => setRevealed(v >= REVEAL_AT))

  if (!p) return null
  const top = p.top[0]!
  const typo = typoText(p)
  const answer = commandKey(top)
  return (
    <StoryStage
      z1={
        <div className="grid">
          <QuizLayer>
            <Reveal at={T17.question} className="text-2xl font-black">
              <h2>{act1Copy.cmdGuessQuestion.text}</h2>
            </Reveal>
          </QuizLayer>
          <div className="col-start-1 row-start-1">
            <Reveal at={T17.label} phase="reveal" className="text-lg font-bold text-cream-muted">
              <h2>{act1Copy.cmdPlaylistLabel.text}</h2>
            </Reveal>
          </div>
        </div>
      }
      z2={
        <QuizLayer>
          <GuessThenReveal
            label={act1Copy.cmdGuessQuestion.text}
            options={p.guessOptions.map((c) => ({
              id: commandKey(c),
              label: c.name,
            }))}
            answerId={answer}
            at={T17.options}
            onDone={() => props.onInteractiveDone()}
            className="*:grid *:grid-cols-2"
          />
        </QuizLayer>
      }
      z4={
        typo ? (
          <Reveal at={T17.typo} phase="reveal" className="text-base font-bold">
            <p>{typo}</p>
          </Reveal>
        ) : null
      }
    >
      {/* Z2–Z3: the ranked list, over the quiz's place once it has left. */}
      <ol
        className="pointer-events-none absolute inset-x-8 top-24/100 flex h-54/100 flex-col justify-center gap-2"
        aria-label={act1Copy.cmdPlaylistLabel.text}
        aria-hidden={!revealed}
      >
        {p.top.map((c, i) => (
          <Row key={commandKey(c)} c={c} rank={i} top={top} rows={p.top.length} />
        ))}
      </ol>
      <div aria-live="polite" className="sr-only">
        {active && revealed ? revealAnnounce(p) : ''}
      </div>
    </StoryStage>
  )
}
