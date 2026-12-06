import { act1Copy } from '@unwrapped/content/copy/act1'
import type { PlanetVM, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'

import { Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { fill, percent, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { duration, ease, scale, spring, springEase } from '@/styles/motion'

import {
  compositionValue,
  heroText,
  languageText,
  loadBabelFish,
  newLanguagesText,
  quipText,
  rowAt,
  rows,
  T13,
} from './model'

export const UNIVERSE_MS = 9000

const calm = springEase(spring.calm)
const easeEnter = cubicBezier(...ease.enter)

/** One language: name, a bar scaled to its share of all changed lines, and the percent. */
function Row({ p, i }: { p: PlanetVM; i: number }) {
  const { reducedMotion } = useStoryTimeline()
  const grow = useLocalProgress(rowAt(i), reducedMotion ? 0 : duration.enter)
  const target = p.share / 1000
  const scaleX = useTransform(grow, (v) => (reducedMotion ? target : target * easeEnter(v)))
  const first = i === 0
  return (
    <li className="grid grid-cols-8 items-center gap-2" data-language-row>
      <Reveal at={rowAt(i)} className="col-span-3 truncate">
        <span className={first ? 'text-base font-black' : 'text-sm font-bold text-cream-muted'}>
          {p.name}
        </span>
      </Reveal>
      <span className="col-span-4 flex items-center">
        <m.span
          aria-hidden="true"
          className={
            first
              ? 'h-2.5 w-full origin-left rounded-full bg-celestial'
              : 'h-2 w-full origin-left rounded-full bg-orbit'
          }
          style={{ scaleX }}
        />
      </span>
      <Reveal at={rowAt(i)} className="col-span-1 text-right text-sm tabular-nums">
        {`${percent(p.share)}%`}
      </Reveal>
    </li>
  )
}

/** The badge settles on spring.calm (no overshoot), from scale.heroFrom. */
function BabelFish({ svg, count }: { svg: string | null; count: number }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(T13.badge, reducedMotion ? duration.crossfade : duration.enterHero)
  const opacity = useTransform(t, (v) => (reducedMotion ? v : Math.min(1, calm(v))))
  const s = useTransform(t, (v) =>
    reducedMotion ? 1 : scale.heroFrom + (1 - scale.heroFrom) * calm(v),
  )
  return (
    <m.div className="flex items-center gap-2" style={{ opacity, scale: s }}>
      {svg ? (
        <div
          className="size-10 *:size-full"
          // Generated, trusted asset (tools/halftone): decorative, aria-hidden inside.
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : null}
      <span className="text-sm font-bold text-celestial">
        {`${act1Copy.babelFish.text}・${fill(act1Copy.babelFishWhy.text, { count })}`}
      </span>
    </m.div>
  )
}

/** 1.3 你的語言: what share of your code is your top language, what that says, and the rest. */
export function UniverseComposition({ vm, active }: StoryProps) {
  const c = compositionValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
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
  const top = c.planets[0]!
  const fresh = newLanguagesText(c)
  return (
    <StoryStage
      z1={
        <Reveal at={T13.lead} className="text-lg font-bold text-cream-muted">
          <h2>{act1Copy.langLead.text}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col gap-2">
          <Reveal at={T13.hero} variant="hero" className="origin-left">
            <p className="text-7xl leading-none font-black text-celestial tabular-nums">
              {heroText(top)}
            </p>
          </Reveal>
          <Reveal at={T13.language}>
            <p className="text-3xl font-black">{languageText(top)}</p>
          </Reveal>
          <Reveal at={T13.quip}>
            <p className="text-lg font-bold text-cream-muted" data-language-quip>
              {quipText(top)}
            </p>
          </Reveal>
        </div>
      }
      z3={
        <ol className="flex flex-col gap-1.5" aria-label={act1Copy.langLead.text}>
          {rows(c).map((p, i) => (
            <Row key={p.languageId} p={p} i={i} />
          ))}
        </ol>
      }
      z4={
        fresh || c.babelFish ? (
          <div className="flex flex-col gap-1">
            {fresh ? (
              <Reveal at={T13.fresh}>
                <p className="text-base font-black text-celestial" data-new-languages>
                  {fresh}
                </p>
              </Reveal>
            ) : null}
            {c.babelFish ? <BabelFish svg={svg} count={c.languageCount} /> : null}
          </div>
        ) : null
      }
    />
  )
}
