import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { m, useTransform } from 'motion/react'
import { type RefObject, useEffect, useRef, useState } from 'react'

import { CountUp, countUpEnds, Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { type ScreenRect, useStoryUniverse } from '@/stories/universe-context'
import { duration, scale, spring, springEase, stagger } from '@/styles/motion'

import { compositionValue, drawnPlanets, loadBabelFish, T13, topLabelText } from './model'

export const UNIVERSE_MS = 8000

const calm = springEase(spring.calm)

/** Planet boxes in the stage's own coordinates; null without a universe. */
function usePlanetRects(
  stage: RefObject<HTMLDivElement | null>,
  count: number,
  active: boolean,
): { rects: (ScreenRect | null)[]; width: number } | null {
  const universe = useStoryUniverse()
  const [rects, setRects] = useState<{ rects: (ScreenRect | null)[]; width: number } | null>(null)
  useEffect(() => {
    if (!active || !universe) return
    const measure = () => {
      const box = stage.current?.getBoundingClientRect()
      if (!box) return
      setRects({
        width: box.width,
        rects: Array.from({ length: count }, (_, index) => {
          const r = universe.bodyScreenRect({ kind: 'planet', index })
          return r ? { ...r, x: r.x - box.left, y: r.y - box.top } : null
        }),
      })
    }
    // The player sets this story's scene in its own effect, which runs after
    // ours: measure on the next frame, when the target scene is in place.
    const raf = requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', measure)
    }
  }, [active, universe, stage, count])
  return rects
}

/** Labels near a side edge anchor toward the inside so they never leave the stage. */
const LABEL_ANCHOR = {
  left: 'absolute top-0 left-0',
  center: 'absolute top-0 left-0 -translate-x-1/2',
  right: 'absolute top-0 left-0 -translate-x-full',
} as const

export function labelAnchor(rect: ScreenRect, stageWidth: number): keyof typeof LABEL_ANCHOR {
  const cx = rect.x + rect.width / 2
  if (cx < stageWidth * 0.3) return 'left'
  if (cx > stageWidth * 0.7) return 'right'
  return 'center'
}

/** A label pinned under its planet; enters like any text. */
function PlanetLabel({
  rect,
  stageWidth,
  at,
  children,
}: {
  rect: ScreenRect
  stageWidth: number
  at: number
  children: string
}) {
  const anchor = labelAnchor(rect, stageWidth)
  const x =
    anchor === 'left' ? rect.x : anchor === 'right' ? rect.x + rect.width : rect.x + rect.width / 2
  return (
    <m.div
      className={LABEL_ANCHOR[anchor]}
      style={{ x, y: rect.y + rect.height + 6 }}
      data-planet-label
    >
      <Reveal at={at} className="whitespace-nowrap">
        {children}
      </Reveal>
    </m.div>
  )
}

/** The badge settles on spring.calm (no overshoot), from scale.heroFrom. */
function BabelFish({ svg }: { svg: string | null }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(T13.badge, reducedMotion ? duration.crossfade : duration.enterHero)
  const opacity = useTransform(t, (v) => (reducedMotion ? v : Math.min(1, calm(v))))
  const s = useTransform(t, (v) =>
    reducedMotion ? 1 : scale.heroFrom + (1 - scale.heroFrom) * calm(v),
  )
  return (
    <m.div className="flex flex-col items-center gap-1 self-end" style={{ opacity, scale: s }}>
      {svg ? (
        <div
          className="size-24 *:size-full"
          // Generated, trusted asset (tools/halftone): decorative, aria-hidden inside.
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : null}
      <span className="text-base font-bold text-celestial">{act1Copy.babelFish.text}</span>
    </m.div>
  )
}

/** 1.3 你的宇宙組成: the page's picture is the universe itself; the DOM only labels it. */
export function UniverseComposition({ vm, active }: StoryProps) {
  const c = compositionValue(vm)
  const stage = useRef<HTMLDivElement>(null)
  const planets = c ? drawnPlanets(c) : []
  const measured = usePlanetRects(stage, planets.length, active)
  const rects = measured?.rects ?? null
  const stageWidth = measured?.width ?? 0
  // The universe is this page's picture: only the count's band dims.
  useTextDim(active, [ZONE_DIM.z1])
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    if (!c?.babelFish) return
    let live = true
    loadBabelFish()
      .then((markup) => live && setSvg(markup))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [c?.babelFish])

  if (!c) return null
  const count = countUpEnds(c.languageCount, T13.count)
  const labelAt = (i: number) => (i === 0 ? T13.topLabel : T13.otherLabels + (i - 1) * stagger.item)
  const labelText = (i: number) => (i === 0 ? topLabelText(planets[0]!) : planets[i]!.name)

  return (
    <StoryStage
      stageRef={stage}
      z1={
        <h2 className="flex items-baseline gap-2">
          <Reveal inline at={T13.count} variant="hero" className="origin-left text-6xl font-black">
            <CountUp value={c.languageCount} at={T13.count} />
          </Reveal>
          <Reveal inline at={count.label} className="text-2xl font-bold">
            {act1Copy.planetsUnit.text}
          </Reveal>
        </h2>
      }
      z2={
        rects ? null : (
          // No universe to pin to (lab, tests): the names stack in Z2 instead.
          <ul className="flex flex-col gap-1">
            {planets.map((p, i) => (
              <li key={p.languageId} className={i === 0 ? 'text-3xl font-black' : 'text-lg'}>
                <Reveal at={labelAt(i)}>{labelText(i)}</Reveal>
              </li>
            ))}
          </ul>
        )
      }
      z3={c.babelFish ? <BabelFish svg={svg} /> : null}
    >
      {rects
        ? planets.map((p, i) => {
            const rect = rects[i]
            if (!rect) return null
            return (
              <div
                key={p.languageId}
                className={i === 0 ? 'text-xl font-black' : 'text-sm font-bold text-cream-muted'}
              >
                <PlanetLabel rect={rect} stageWidth={stageWidth} at={labelAt(i)}>
                  {labelText(i)}
                </PlanetLabel>
              </div>
            )
          })
        : null}
    </StoryStage>
  )
}
