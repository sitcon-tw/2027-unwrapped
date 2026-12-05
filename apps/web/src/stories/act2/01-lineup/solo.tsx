import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryProps } from '@unwrapped/model'

import { KineticText } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'

import { T20 } from './model'

/**
 * 2.0 今年你幾乎都自己來: one planet with no orbits, glowing on its own (the
 * universe draws it); the sentence comes after it has been seen.
 */
export function Solo({ active }: StoryProps) {
  useTextDim(active, [ZONE_DIM.z3])
  return (
    <StoryStage
      z3={
        <h2 className="text-4xl font-black">
          <KineticText text={act2Copy.soloTitle.text} at={T20.sentence} granularity="grapheme" />
        </h2>
      }
    />
  )
}
