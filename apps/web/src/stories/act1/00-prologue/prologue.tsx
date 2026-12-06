import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import { useState } from 'react'

import { Reveal, useLocalProgress } from '@/motion'
import { StoryStage, useProgressEffect, useTextDim, ZONE_DIM } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration, ease, spring, springEase, springSettleMs } from '@/styles/motion'

import { etaDoneText, prologueSeconds } from './copy'

export const PROLOGUE_MS = 5000
/** Storyboard P0 timeline (ms). */
export const P0 = {
  bar: 120,
  eta: 240,
  /** The bar jumps to 100%, the ETA leaves, particles start lighting. */
  jump: 2000,
  done: 2120,
  /** The slow climb before the jump only reaches 3%. */
  climb: 0.03,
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

/** P0 你的 Agent 們運算中: a 7.5-million-year ETA, then done in a few real seconds. */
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

  useProgressEffect(progress, active, (p) => {
    const ms = p * PROLOGUE_MS
    universe?.setLitRatio(prologueLit(ms, reducedMotion))
    setAnnounced(ms >= P0.jump)
  })

  return (
    <StoryStage
      z2={
        <div className="flex flex-col gap-5">
          <Reveal at={P0.bar} className="text-lg font-bold text-cream-muted">
            <p>{act1Copy.etaLead.text}</p>
          </Reveal>
          <Reveal at={P0.bar} variant="hero" className="w-7/10">
            <div className="h-3 overflow-hidden rounded-full bg-cream-line" data-eta-bar>
              <m.div className="h-full origin-left bg-cream" style={{ scaleX: fill }} />
            </div>
          </Reveal>
          <div className="grid text-xl font-bold">
            <Reveal at={P0.eta} exitAt={P0.jump} className="col-start-1 row-start-1">
              <p>{act1Copy.etaLong.text}</p>
            </Reveal>
            <Reveal at={P0.done} className="col-start-1 row-start-1">
              <p aria-hidden="true" data-eta-done>
                {doneText}
              </p>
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
