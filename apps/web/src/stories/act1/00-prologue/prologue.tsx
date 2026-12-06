import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import { useState } from 'react'

import { Reveal, useLocalProgress } from '@/motion'
import { StoryStage, useProgressEffect, useTextDim, ZONE_DIM } from '@/stories/common'
import { useSceneBeat } from '@/stories/common/use-scene-beat'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration, ease, spring, springEase, springSettleMs } from '@/styles/motion'

import { etaDoneText, prologueSeconds } from './copy'
import { prologueDiveScene, prologueScene } from './scene'

export const PROLOGUE_MS = 5000
/** Storyboard P0 timeline (ms), choreographed to the track's 3.815s intro into EXPLORE. */
export const P0 = {
  bar: 120,
  eta: 240,
  log1: 340,
  log2: 960,
  log3: 1580,
  /** The bar jumps to 100%, the ETA leaves, particles start lighting. */
  jump: 2200,
  done: 2320,
  /** Universe camera dives toward Act 1 as the track's riser builds. */
  dive: 3500,
  /** Progress bar and joke clear out to hand off to the launch cue. */
  clear: 3680,
  /** Final launch beat before the 5000ms drop into EXPLORE. */
  launch: 3920,
  launchExit: 4780,
  /** The slow climb before the jump only reaches 3.5%. */
  climb: 0.035,
} as const

const calm = springEase(spring.calm)
const calmMs = springSettleMs(spring.calm)
const move = cubicBezier(...ease.move)

/** Lit particles: none until the jump, then 0 → 1 from the centre over 900ms. */
export function prologueLit(ms: number, reduced: boolean): number {
  if (ms < P0.jump) return 0
  if (reduced) return 1
  return move(Math.min(1, (ms - P0.jump) / duration.scene))
}

/** P0 你的 Agent 們運算中: 7.5M-year ETA joke, particle light-up, then camera dive into EXPLORE. */
export function Prologue({ vm, progress, active, reducedMotion }: StoryProps) {
  const universe = useStoryUniverse()
  const doneText = etaDoneText(prologueSeconds(vm))
  const [announced, setAnnounced] = useState(false)
  useTextDim(active, [ZONE_DIM.z2])

  const climb = useLocalProgress(P0.bar, P0.jump - P0.bar)
  const jump = useLocalProgress(P0.jump, reducedMotion ? 1 : calmMs)
  const fill = useTransform(() => {
    const c = climb.get()
    const j = jump.get()
    return P0.climb * c + (1 - P0.climb) * (reducedMotion ? (j > 0 ? 1 : 0) : calm(j))
  })

  useSceneBeat(
    progress,
    active && !reducedMotion,
    P0.dive / PROLOGUE_MS,
    () => prologueScene(vm),
    () => prologueDiveScene(vm),
    duration.actScene,
  )

  useProgressEffect(progress, active, (p) => {
    const ms = p * PROLOGUE_MS
    universe?.setLitRatio(prologueLit(ms, reducedMotion))
    setAnnounced(ms >= P0.jump)
  })

  return (
    <StoryStage
      z2={
        <div className="grid items-center">
          <div className="col-start-1 row-start-1 flex flex-col gap-5">
            <Reveal at={P0.bar} exitAt={P0.clear} className="text-lg font-bold text-cream-muted">
              <p>{act1Copy.etaLead.text}</p>
            </Reveal>
            <Reveal at={P0.bar} exitAt={P0.clear} variant="hero" className="w-7/10">
              <div className="h-3 overflow-hidden rounded-full bg-cream-line" data-eta-bar>
                <m.div className="h-full origin-left bg-cream" style={{ scaleX: fill }} />
              </div>
            </Reveal>
            <div className="grid text-xl font-bold">
              <Reveal at={P0.eta} exitAt={P0.jump} className="col-start-1 row-start-1">
                <p>{act1Copy.etaLong.text}</p>
              </Reveal>
              <Reveal at={P0.done} exitAt={P0.clear} className="col-start-1 row-start-1">
                <p aria-hidden="true" data-eta-done>
                  {doneText}
                </p>
              </Reveal>
            </div>
            <div className="grid min-h-6 text-sm font-medium text-cream-faint" aria-hidden="true">
              <Reveal at={P0.log1} exitAt={P0.log2 - 20} className="col-start-1 row-start-1">
                <p>{act1Copy.etaLog1.text}</p>
              </Reveal>
              <Reveal at={P0.log2} exitAt={P0.log3 - 20} className="col-start-1 row-start-1">
                <p>{act1Copy.etaLog2.text}</p>
              </Reveal>
              <Reveal at={P0.log3} exitAt={P0.jump} className="col-start-1 row-start-1">
                <p>{act1Copy.etaLog3.text}</p>
              </Reveal>
            </div>
          </div>

          <div className="col-start-1 row-start-1 flex flex-col gap-3">
            <Reveal
              at={P0.launch}
              exitAt={P0.launchExit}
              className="text-xs font-bold tracking-display text-celestial"
            >
              <p aria-hidden="true">042° · 2026</p>
            </Reveal>
            <Reveal
              at={P0.launch + 80}
              exitAt={P0.launchExit}
              variant="hero"
              className="text-3xl font-black text-cream"
            >
              <p data-eta-launch>{act1Copy.etaLaunch.text}</p>
            </Reveal>
          </div>

          {/* Storyboard P0: announce the done line once it shows (the player announced etaLong). */}
          <p aria-live="polite" className="sr-only">
            {active && announced ? doneText : ''}
          </p>
        </div>
      }
    />
  )
}
