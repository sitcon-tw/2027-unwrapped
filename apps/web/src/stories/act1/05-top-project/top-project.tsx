import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'

import { Reveal } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'

import { nameParts, shareText, sinceText, statAt, stats, T15, topProjectValue } from './model'

export const TOP_PROJECT_MS = 8000

/** 1.5 你花最多心力的專案: the repo that got the most of your year, by name. */
export function TopProject({ vm, active }: StoryProps) {
  const t = topProjectValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  if (!t) return null
  const { owner, repo } = nameParts(t)
  return (
    <StoryStage
      z1={
        <Reveal at={T15.label} className="text-lg font-bold text-cream-muted">
          <h2>{act1Copy.topProjectLabel.text}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col gap-2">
          <Reveal at={T15.name} variant="hero" className="flex origin-left flex-col">
            {owner ? <span className="text-lg font-bold text-cream-muted">{owner} /</span> : null}
            <span
              className="text-5xl leading-tight font-black break-all text-celestial"
              data-top-project
            >
              {repo}
            </span>
          </Reveal>
          {t.language ? (
            <Reveal at={T15.name + 400}>
              <span className="inline-block rounded-full border border-celestial px-3 py-0.5 text-sm font-bold">
                {t.language}
              </span>
            </Reveal>
          ) : null}
          <Reveal at={T15.share}>
            <p className="text-2xl font-black">{shareText(t)}</p>
          </Reveal>
        </div>
      }
      z3={
        <div className="grid grid-cols-2 gap-4">
          {stats(t).map((s, i) => (
            <Reveal key={s.unit} at={statAt(i)} className="flex flex-col">
              <span className="text-3xl font-black tabular-nums">{s.value}</span>
              <span className="text-base font-bold text-cream-muted">{s.unit}</span>
            </Reveal>
          ))}
        </div>
      }
      z4={
        <Reveal at={T15.since} className="text-sm text-cream-muted tabular-nums">
          <p>{sinceText(t)}</p>
        </Reveal>
      }
    />
  )
}
