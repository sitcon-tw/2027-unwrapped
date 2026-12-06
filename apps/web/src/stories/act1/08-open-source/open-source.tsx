import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'

import { CountUp, Reveal } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { stagger } from '@/styles/motion'

import {
  clueText,
  heroCount,
  labelText,
  openSourceValue,
  repoRows,
  secondaryStats,
  subText,
  T18,
  unitText,
} from './model'

export const OPEN_SOURCE_MS = 9000

/** 1.8 開源足跡: external merged PRs, public repos contributed to, and community activity. */
export function OpenSource({ vm, active }: StoryProps) {
  const o = openSourceValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  if (!o) return null

  const count = heroCount(o)
  const sub = subText(o)
  const repos = repoRows(o)
  const stats = secondaryStats(o)
  const clue = clueText(o)

  return (
    <StoryStage
      z1={
        <Reveal at={T18.label} className="text-lg font-bold text-cream-muted">
          <h2>{labelText(o)}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline gap-3">
            <Reveal
              inline
              at={T18.hero}
              variant="hero"
              className="inline-block origin-left text-7xl font-black text-celestial tabular-nums"
              data-open-source-count
            >
              <CountUp at={T18.hero} value={count} />
            </Reveal>
            <Reveal
              inline
              at={T18.hero + 240}
              className="text-xl font-black text-cream"
            >
              {unitText(o)}
            </Reveal>
          </div>
          {sub ? (
            <Reveal at={T18.sub} className="text-xl font-bold text-cream-muted break-words">
              <p>{sub}</p>
            </Reveal>
          ) : null}
        </div>
      }
      z3={
        <div className="flex flex-col gap-3">
          {repos.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <Reveal at={T18.repos - 120} className="text-xs font-bold text-cream-muted">
                <p>{act1Copy.ossReposHeading.text}</p>
              </Reveal>
              <ul className="flex flex-col gap-1.5" data-open-source-repos>
                {repos.map((r, i) => (
                  <li key={r.nameWithOwner}>
                    <Reveal
                      at={T18.repos + i * stagger.item}
                      className="flex items-center justify-between gap-2 rounded-lg border border-celestial/40 bg-navy/60 px-3 py-1.5 text-sm font-bold"
                    >
                      <span className="truncate font-mono text-cream">{r.nameWithOwner}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-celestial tabular-nums">
                        {r.starsLabel ? <span>{r.starsLabel}</span> : null}
                        {r.prsLabel ? <span className="text-cream-muted">{r.prsLabel}</span> : null}
                      </span>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {stats.length > 0 ? (
            <Reveal
              at={T18.stats}
              className="flex flex-wrap gap-2 text-sm font-bold text-cream-muted tabular-nums"
            >
              {stats.map((s) => (
                <span
                  key={s}
                  className="rounded-full border border-cream/25 px-3 py-0.5 text-cream"
                >
                  {s}
                </span>
              ))}
            </Reveal>
          ) : null}
        </div>
      }
      z4={
        clue ? (
          <Reveal at={T18.clue} className="text-sm text-cream-muted">
            <p>{clue}</p>
          </Reveal>
        ) : null
      }
    />
  )
}
