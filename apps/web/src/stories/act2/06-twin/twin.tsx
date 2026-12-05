import { act2Copy } from '@unwrapped/content/copy/act2'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { StoryProps, TwinState } from '@unwrapped/model'
import { m, useTransform } from 'motion/react'
import { type RefObject, useEffect, useId, useRef, useState } from 'react'

import { Reveal, useLocalProgress } from '@/motion'
import { Headline, StoryStage, useTextDim } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration } from '@/styles/motion'
import { Button, Checkbox } from '@/ui'

import { ACT2_DIM, DrawnPath, Fade } from '../common'
import {
  canJoin,
  CITIES,
  commandName,
  fromText,
  T26,
  twinStateAnnounce,
  twinValue,
  twinView,
  uploadNotes,
  WAITING_END,
} from './model'
import { twinShareFrame } from './share'

/** Stage user space: the stage is always 9:16. */
const W = 900
const H = 1600
/** Where the bodies sit without a universe (lab freeze, tests): the scene's intended spots. */
const FALLBACK = { you: [540, 992], twin: [279, 688] } as const

type Point = readonly [number, number]

/** Centres of your planet and the twin's star in stage units, pinned to the universe when there is one. */
function useBodies(stage: RefObject<HTMLDivElement | null>, active: boolean) {
  const universe = useStoryUniverse()
  const [points, setPoints] = useState<{ you: Point; twin: Point }>(FALLBACK)
  useEffect(() => {
    if (!active || !universe) return
    const measure = () => {
      const box = stage.current?.getBoundingClientRect()
      if (!box || box.width === 0) return
      const centre = (index: number): Point | null => {
        const r = universe.bodyScreenRect({ kind: 'planet', index })
        if (!r) return null
        return [
          ((r.x - box.left + r.width / 2) / box.width) * W,
          ((r.y - box.top + r.height / 2) / box.height) * H,
        ]
      }
      const you = centre(0)
      const twin = centre(1)
      if (you && twin) setPoints({ you, twin })
    }
    const raf = requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', measure)
    }
  }, [active, universe, stage])
  return points
}

/** The invitation leaves fast once the user has answered (reveal phase starts). */
function useInviteExit() {
  const t = useLocalProgress(0, duration.exit, 'reveal')
  return useTransform(t, (v) => 1 - v)
}

function Invite({
  active,
  joining,
  onJoin,
  onDecline,
}: {
  active: boolean
  joining: boolean
  onJoin: (city: string) => void
  onDecline: () => void
}) {
  const [adult, setAdult] = useState(false)
  const [city, setCity] = useState('')
  const opacity = useInviteExit()
  const adultId = useId()
  const cityId = useId()
  const ready = canJoin(adult, city) && !joining
  const off = active ? undefined : -1
  return (
    <m.div className="absolute inset-0" style={{ opacity }} data-twin-invite>
      <StoryStage
        z2={
          <Reveal at={T26.invite} className="font-black">
            <Headline size="text-3xl">{optinCopy.twinInvite.text}</Headline>
          </Reveal>
        }
        z3={
          <div className="flex flex-col gap-2" data-no-tap>
            <Reveal at={T26.controls} className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label
                htmlFor={adultId}
                className="flex min-h-11 items-center gap-3 text-base font-bold"
              >
                <Checkbox
                  id={adultId}
                  checked={adult}
                  onCheckedChange={(v) => setAdult(v === true)}
                  disabled={joining}
                  tabIndex={off}
                  data-twin-adult
                />
                {optinCopy.twinAdult.text}
              </label>
              <label
                htmlFor={cityId}
                className="flex min-h-11 items-center gap-3 text-base font-bold"
              >
                {optinCopy.twinCityLabel.text}
                <select
                  id={cityId}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={joining}
                  tabIndex={off}
                  data-twin-city
                  className="min-h-11 rounded-full border border-cream-line bg-navy px-4 text-base text-cream focus-ring"
                >
                  <option value="" disabled>
                    —
                  </option>
                  {CITIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </Reveal>
            <Reveal at={T26.notes} className="flex flex-col text-xs text-cream-muted">
              {uploadNotes().map((line) => (
                <p key={line}>{line}</p>
              ))}
            </Reveal>
          </div>
        }
        z4={
          <Reveal at={T26.buttons} className="flex items-center gap-3" data-no-tap>
            {/* Joining the twin match is not a SITCON call to action: accent (V1-10). */}
            <Button
              variant="accent"
              disabled={!ready}
              onClick={() => onJoin(city)}
              tabIndex={off}
              data-twin-join
            >
              {optinCopy.twinJoin.text}
            </Button>
            <Button
              variant="ghost"
              disabled={joining}
              onClick={onDecline}
              tabIndex={off}
              data-twin-decline
            >
              {optinCopy.decline.text}
            </Button>
          </Reveal>
        }
      />
    </m.div>
  )
}

/** B: a hollow ring where the twin will be, breathing on the story's own clock. */
function LoneStar({ at }: { at: Point }) {
  const t = useLocalProgress(T26.star, 4000, 'reveal')
  const pulse = useTransform(t, (v) => 0.55 + 0.45 * Math.cos(v * 6 * Math.PI))
  return (
    <Fade at={T26.star} phase="reveal">
      <m.circle
        cx={at[0]}
        cy={at[1]}
        r={34}
        className="fill-none stroke-cream"
        strokeWidth={4}
        strokeDasharray="8 10"
        style={{ opacity: pulse }}
      />
    </Fade>
  )
}

function Matched({
  state,
  bodies,
}: {
  state: Extract<TwinState, { status: 'matched' }>
  bodies: { you: Point; twin: Point }
}) {
  const cityAt = T26.line + T26.lineDraw + T26.cityAfterLine
  const giftAt = cityAt + T26.giftAfterCity
  const cmd = commandName(state.match.giftCommand)
  const [tx, ty] = bodies.twin
  return (
    <>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="pointer-events-none absolute inset-0 size-full"
        aria-hidden="true"
      >
        <DrawnPath
          d={`M${bodies.you[0].toFixed(0)} ${bodies.you[1].toFixed(0)}L${tx.toFixed(0)} ${ty.toFixed(0)}`}
          at={T26.line}
          length={T26.lineDraw}
          className="stroke-lavender"
          strokeWidth={4}
          phase="reveal"
        />
        <Fade at={cityAt} phase="reveal">
          <text x={tx + 48} y={ty + 14} className="fill-cream text-4xl font-black">
            {fromText(state.match.city)}
          </text>
        </Fade>
      </svg>
      <div className="absolute inset-0">
        <StoryStage
          z3={
            <Reveal
              at={giftAt}
              phase="reveal"
              className="mt-auto flex flex-wrap items-baseline gap-3"
            >
              <span className="text-xl font-bold">{act2Copy.twinGift.text}</span>
              {cmd ? (
                // Noto Sans like everything else (PLAN), not the UA's monospace for <code>.
                <code
                  className="rounded-full border border-lavender px-4 py-1 font-sans text-2xl font-black text-lavender"
                  data-twin-gift
                >
                  {cmd}
                </code>
              ) : null}
            </Reveal>
          }
        />
      </div>
    </>
  )
}

/** 2.6 你的宇宙雙胞胎: invite (18+, city), then waiting or matched. */
export function UniverseTwin(props: StoryProps) {
  const { vm, active, services } = props
  const stage = useRef<HTMLDivElement>(null)
  const bodies = useBodies(stage, active)
  const t = twinValue(vm)
  const view = twinView(services.twin)
  // The view this visit started in: waiting/matched play straight through.
  const [entry] = useState(view)
  const [answered, setAnswered] = useState(false)
  const done = useRef(false)
  const finish = useRef(() => props.onInteractiveDone())
  /** Nothing (more) to show: straight on to the next story, no reveal. */
  const advance = useRef(() => (props.advanceNow ?? props.onInteractiveDone)())
  useEffect(() => {
    finish.current = () => props.onInteractiveDone()
    advance.current = () => (props.advanceNow ?? props.onInteractiveDone)()
  })
  useTextDim(active, [ACT2_DIM.z1, ACT2_DIM.z2, ACT2_DIM.z3, ACT2_DIM.z4])

  const complete = () => {
    if (done.current) return
    done.current = true
    setAnswered(true)
    finish.current()
  }

  // Already joined: nothing to ask. Re-check a waiting twin while on screen.
  useEffect(() => {
    if (active && entry === 'waiting') void services.refreshTwin()
  }, [active, entry, services])

  // ...and play the page through. Not from a mount effect: the player loads
  // this story (current key, clock) in its own effect, which runs after ours,
  // and would drop the call. The first tick of this story's progress comes
  // after that load, so answer then.
  useEffect(() => {
    if (!active || entry === 'invite') return
    return props.progress.on('change', (p) => {
      if (p > 0 && !done.current) {
        done.current = true
        finish.current()
      }
    })
  }, [active, entry, props.progress])

  // Share only once matched (storyboard 2.6: A and B have no share button). A match made during
  // this visit offers its frame now; the definition's `shareable` covers a visit that starts so.
  const { setShareFrame } = props
  const twinState = services.twin
  useEffect(() => {
    if (!active) return
    setShareFrame?.(twinShareFrame(vm, twinState))
  }, [active, vm, twinState, setShareFrame])

  // B (waiting) shows for 5s of the reveal, not the 7s C needs: end it there, on the clock.
  const waiting = (entry !== 'invite' || answered) && view === 'waiting'
  useEffect(() => {
    if (!active || !waiting) return
    let ended = false
    const check = (p: number) => {
      if (ended || p < WAITING_END) return
      ended = true
      advance.current()
    }
    check(props.progress.get())
    return props.progress.on('change', check)
  }, [active, waiting, props.progress])

  if (!t) return null

  /** Answered with nothing to reveal: go straight on. */
  const moveOn = () => {
    if (done.current) return
    done.current = true
    setAnswered(true)
    advance.current()
  }
  const join = (city: string) => {
    if (!canJoin(true, city)) return
    // Waiting or matched: reveal it. Anything else (a failed join) has nothing to reveal, so
    // move on at once instead of showing an empty page.
    const settled = (state: TwinState | null) => {
      const next = state ? twinView(state) : 'none'
      if (next === 'waiting' || next === 'matched') complete()
      else moveOn()
    }
    void services
      .joinTwin({ vector: t.vector, ageConfirmed: true, city, giftCommand: t.giftCommand })
      .then(settled, () => settled(null))
  }
  // Declined: there is nothing to reveal, so go straight on (storyboard 2.6, V1-5).
  const decline = () => {
    if (done.current) return
    services.declineTwin()
    moveOn()
  }

  const showInvite = entry === 'invite'
  const result = entry !== 'invite' || answered ? view : null

  return (
    <div ref={stage} className="relative h-full w-full" data-twin-view={result ?? 'invite'}>
      <div className="absolute inset-0">
        <StoryStage
          z1={
            <Reveal at={T26.label} className="text-lg font-bold text-cream-muted">
              <h2>{act2Copy.twinLabel.text}</h2>
            </Reveal>
          }
        />
      </div>
      {showInvite ? (
        <Invite
          active={active && !answered}
          joining={services.twin.status === 'joining'}
          onJoin={join}
          onDecline={decline}
        />
      ) : null}
      {result === 'waiting' ? (
        <>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="pointer-events-none absolute inset-0 size-full"
            aria-hidden="true"
          >
            <LoneStar at={bodies.twin} />
          </svg>
          <div className="absolute inset-0">
            <StoryStage
              z3={
                <Reveal at={T26.waiting} phase="reveal" className="text-2xl font-bold">
                  <p>{optinCopy.twinWaiting.text}</p>
                </Reveal>
              }
            />
          </div>
        </>
      ) : null}
      {result === 'matched' && services.twin.status === 'matched' ? (
        <Matched state={services.twin} bodies={bodies} />
      ) : null}
      <p className="sr-only" aria-live="polite">
        {active && result ? twinStateAnnounce(services.twin) : ''}
      </p>
    </div>
  )
}
