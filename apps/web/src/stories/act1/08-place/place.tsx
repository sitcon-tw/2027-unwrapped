import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { cubicBezier } from 'motion/react'
import { useEffect, useRef } from 'react'

import { Reveal, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { useIllustrationSvg } from '@/stories/common/illustration'
import { duration, ease, offset } from '@/styles/motion'

import { LAYERS, placeIllustration, placeName, placeValue, placeWhy, T18 } from './model'

export const PLACE_MS = 8000

const easeEnter = cubicBezier(...ease.enter)

/** Opacity and fall (px, from above) of layer `i` at `ms`. */
export function layerAt(i: number, ms: number, reduced: boolean): { opacity: number; y: number } {
  const len = reduced ? duration.crossfade : duration.enter
  const start = T18.art + i * T18.layerGap
  const t = Math.min(1, Math.max(0, (ms - start) / len))
  if (reduced) return { opacity: t, y: 0 }
  const e = easeEnter(t)
  return { opacity: e, y: e >= 1 ? 0 : (e - 1) * offset.enterY }
}

/**
 * The inline illustration, its data-layer groups entering far to near, each
 * 300ms apart, the dots falling into place. Bound to progress like every other
 * element (rendering only, so no `active` guard).
 */
function LayeredArt({ svg }: { svg: string }) {
  const { progress, reducedMotion } = useStoryTimeline()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = box.current
    if (!root) return
    const layers = LAYERS.map((name) =>
      Array.from(root.querySelectorAll<SVGGElement>(`[data-layer="${name}"]`)),
    )
    const paint = (p: number) => {
      layers.forEach((groups, i) => {
        const { opacity, y } = layerAt(i, p * PLACE_MS, reducedMotion)
        for (const g of groups) {
          g.style.opacity = String(opacity)
          g.style.transform = `translateY(${y}px)`
        }
      })
    }
    paint(progress.get())
    return progress.on('change', paint)
  }, [svg, progress, reducedMotion])
  return (
    <div
      ref={box}
      className="aspect-square h-full *:size-full"
      // Generated, trusted asset (tools/halftone): decorative, aria-hidden inside.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

/** 1.8 你的寫 code 地點: one illustration says where you write code. */
export function Place({ vm, active }: StoryProps) {
  const p = placeValue(vm)
  const svg = useIllustrationSvg(p ? placeIllustration(p) : null)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z3])
  if (!p) return null
  return (
    <StoryStage
      centerHero
      z1={
        <Reveal at={T18.label} className="text-lg font-bold text-cream-muted">
          <h2>{act1Copy.placeLabel.text}</h2>
        </Reveal>
      }
      z2={svg ? <LayeredArt svg={svg} /> : <div className="aspect-square h-full" />}
      z3={
        <div className="flex flex-col gap-2">
          <Reveal at={T18.name} className="text-4xl font-black text-celestial">
            <p>{placeName(p)}</p>
          </Reveal>
          <Reveal at={T18.why} className="text-xl font-bold tabular-nums">
            <p>{placeWhy(p)}</p>
          </Reveal>
        </div>
      }
    />
  )
}
