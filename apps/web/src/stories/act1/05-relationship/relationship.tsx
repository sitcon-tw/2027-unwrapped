import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { Reveal } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { useIllustrationSvg } from '@/stories/common/illustration'
import { useSceneBeat } from '@/stories/common/use-scene-beat'

import { CalmBadge } from './badge'
import { relationBadge, relationName, relationValue, relationWhy, T15 } from './model'
import { relationScene } from './scene'

export const RELATIONSHIP_MS = 8000

/** ON_AND_OFF relights its dark planet as the badge starts to land. */
export const RELIGHT_AT = T15.badge

/** 1.5 你和程式碼的感情狀態: one of six types, as a badge with a one-line reason. */
export function Relationship({ vm, progress, active }: StoryProps) {
  const r = relationValue(vm)
  const svg = useIllustrationSvg(r ? relationBadge(r) : null)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z3])

  // The in-story beat: the dark planet lights again (and darkens going back).
  useSceneBeat(
    progress,
    active && r?.code === 'ON_AND_OFF',
    RELIGHT_AT / RELATIONSHIP_MS,
    () => relationScene(vm, 'ON_AND_OFF', false),
    () => relationScene(vm, 'ON_AND_OFF', true),
  )

  if (!r) return null
  const name = relationName(r)
  return (
    <StoryStage
      centerHero
      z1={
        <Reveal at={T15.label} className="text-lg font-bold text-cream-muted">
          <h2>{act1Copy.relationLabel.text}</h2>
        </Reveal>
      }
      z2={
        <CalmBadge at={T15.badge} className="flex flex-col items-center gap-3">
          {svg ? (
            <div
              className="size-48 *:size-full"
              // Generated, trusted asset (tools/halftone): decorative, aria-hidden inside.
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : (
            <div className="size-48" aria-hidden="true" />
          )}
          <p className="text-5xl font-black text-celestial">{name}</p>
        </CalmBadge>
      }
      z3={
        <Reveal at={T15.why} className="text-2xl font-bold tabular-nums">
          <p>{relationWhy(r)}</p>
        </Reveal>
      }
    />
  )
}
