import { act3Copy } from '@unwrapped/content/copy/act3'
import type { StoryProps } from '@unwrapped/model'
import { m, useTransform } from 'motion/react'
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react'

import { updateSlice } from '@/data/store'
import { KineticText, Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { duration, spring, springEase, stagger } from '@/styles/motion'

import { answersText, fromText, quote, T32, type VerdictSource, verdictsValue } from './model'
import { verdictShareFrame } from './share'

const settleEase = springEase(spring.calm)
/** The pick grows a little as it settles: a verdict is not a celebration (no overshoot). */
const PICK_SCALE = 1.08
/** Where the pick settles: the centre of Z2 (24–60% of the stage). */
const Z2_CENTRE = 0.42

interface Pick {
  index: number
  /** Offset from the card's place to Z2's centre, px. */
  dx: number
  dy: number
}

/** Leaves (exit, at once) when the reveal phase starts: lines the pick replaces. */
function LeaveOnPick({ children, className }: { children: ReactNode; className?: string }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(0, reducedMotion ? duration.crossfade : duration.exit, 'reveal')
  const opacity = useTransform(t, (v) => 1 - v)
  return (
    <m.div className={className} style={{ opacity }}>
      {children}
    </m.div>
  )
}

function VerdictCard({
  text,
  order,
  pick,
  isPicked,
  focusable,
  onPick,
  onKey,
  cardRef,
}: {
  text: string
  order: number
  pick: Pick | null
  isPicked: boolean
  focusable: boolean
  onPick: () => void
  onKey: (e: KeyboardEvent<HTMLButtonElement>) => void
  cardRef: (el: HTMLButtonElement | null) => void
}) {
  const { reducedMotion } = useStoryTimeline()
  const at = T32.verdicts + order * stagger.line
  // After the pick: the chosen card settles in the centre, the others leave fast.
  const settle = useLocalProgress(0, reducedMotion ? 0 : T32.settle, 'reveal')
  const leave = useLocalProgress(0, reducedMotion ? duration.crossfade : duration.exit, 'reveal')
  const x = useTransform(settle, (t) => (isPicked && pick ? pick.dx * settleEase(t) : 0))
  const y = useTransform(settle, (t) => (isPicked && pick ? pick.dy * settleEase(t) : 0))
  const scale = useTransform(settle, (t) => (isPicked ? 1 + (PICK_SCALE - 1) * settleEase(t) : 1))
  const opacity = useTransform(leave, (t) => (pick && !isPicked ? 1 - t : 1))
  return (
    <m.button
      ref={cardRef}
      type="button"
      role="radio"
      aria-checked={isPicked}
      tabIndex={focusable ? 0 : -1}
      disabled={pick !== null && !isPicked}
      onClick={onPick}
      onKeyDown={onKey}
      className={
        isPicked
          ? 'flex min-h-40 w-10/12 shrink-0 snap-center items-center rounded-lg border-2 border-signal bg-navy-veil p-6 text-left text-2xl font-black text-cream focus-ring'
          : 'flex min-h-40 w-10/12 shrink-0 cursor-pointer snap-center items-center rounded-lg border-2 border-cream-line bg-navy-veil p-6 text-left text-2xl font-black text-cream focus-ring'
      }
      style={{ x, y, scale, opacity }}
      data-verdict={order}
    >
      <KineticText text={quote(text)} granularity="grapheme" at={at} />
    </m.button>
  )
}

/**
 * 2.8 Agent 給你的評語: after a year of judging its answers, the agent judges you. Up to three
 * verdicts, swiped through left and right; the one you pick goes on card C (selections).
 * Verdicts are untrusted text: only ever React text nodes.
 */
export function Verdict(props: StoryProps) {
  return <VerdictPage {...props} source="agent" />
}

/**
 * M9 the web AI's verdict: the same page at the end of the memory stories; the pick goes on
 * the Chat card.
 */
export function MemoryVerdict(props: StoryProps) {
  return <VerdictPage {...props} source="memory" />
}

function VerdictPage(props: StoryProps & { source: VerdictSource }) {
  const { vm, active, source } = props
  const v = verdictsValue(vm, source)
  const [pick, setPick] = useState<Pick | null>(null)
  const [focus, setFocus] = useState(0)
  const stage = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  if (!v) return null

  const choose = (order: number) => {
    if (pick || !active) return
    const item = v.items[order]
    const card = cards.current[order]
    const box = stage.current?.getBoundingClientRect()
    const rect = card?.getBoundingClientRect()
    const rail = card?.parentElement?.getBoundingClientRect()
    let dx = 0
    let dy = 0
    if (box && rect && rail) {
      dx = box.left + box.width / 2 - (rect.left + rect.width / 2)
      // Up to Z2's centre, but never out of the rail, which clips its overflow: the card grows
      // by PICK_SCALE about its centre, so its scaled top must stay inside too (a short frame,
      // 320 × 568, cut the picked card's top edge off).
      dy = Math.max(
        box.top + box.height * Z2_CENTRE - (rect.top + rect.height / 2),
        rail.top - rect.top + (rect.height * (PICK_SCALE - 1)) / 2,
      )
    }
    setPick({ index: order, dx, dy })
    if (item) {
      updateSlice(
        'selections',
        source === 'memory' ? { memoryVerdictIndex: item.index } : { verdictIndex: item.index },
      )
    }
    // The share frame was made when the page opened; it now carries the pick.
    props.setShareFrame?.(verdictShareFrame(vm, source))
    props.onInteractiveDone()
  }

  const onKey = (order: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0 || pick) return
    e.preventDefault()
    const next = (order + step + v.items.length) % v.items.length
    setFocus(next)
    const el = cards.current[next]
    el?.focus()
    // Keep the focused card in view (jsdom has no scrollIntoView).
    if (typeof el?.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
  }

  const answers = answersText(v)
  const from = fromText(v)
  return (
    <StoryStage
      stageRef={stage}
      z1={
        <div className="grid text-2xl font-black">
          {answers ? (
            <Reveal at={T32.answers} exitAt={T32.listen} className="col-start-1 row-start-1">
              <p>{answers}</p>
            </Reveal>
          ) : null}
          <LeaveOnPick className="col-start-1 row-start-1">
            <Reveal at={T32.listen}>
              <h2>{act3Copy.verdictListen.text}</h2>
            </Reveal>
          </LeaveOnPick>
        </div>
      }
      z4={
        <LeaveOnPick>
          <Reveal at={T32.hint} className="text-base font-bold text-cream-muted">
            <p aria-hidden="true">{act3Copy.verdictPick.text}</p>
          </Reveal>
        </LeaveOnPick>
      }
    >
      {from ? (
        <Reveal
          at={T32.from}
          className="absolute inset-x-8 top-24/100 text-base font-bold text-signal"
        >
          <p>{from}</p>
        </Reveal>
      ) : null}
      <div
        role="radiogroup"
        aria-label={act3Copy.verdictPick.text}
        data-no-tap
        className="absolute inset-x-0 top-30/100 flex h-48/100 touch-pan-x snap-x snap-mandatory scroll-px-8 items-center gap-4 overflow-x-auto px-8"
      >
        {v.items.map((item, order) => (
          <VerdictCard
            key={item.index}
            text={item.text}
            order={order}
            pick={pick}
            isPicked={pick?.index === order}
            focusable={pick ? pick.index === order : focus === order}
            onPick={() => choose(order)}
            onKey={onKey(order)}
            cardRef={(el) => {
              cards.current[order] = el
            }}
          />
        ))}
      </div>
    </StoryStage>
  )
}
