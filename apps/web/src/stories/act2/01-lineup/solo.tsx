import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryProps } from '@unwrapped/model'

import { Reveal } from '@/motion'
import { Headline, StoryStage, useTextDim } from '@/stories/common'

import { T20 } from './model'

import { ACT2_DIM } from '../common'

/**
 * 2.0 今年你幾乎都自己來: one planet with no orbits, glowing on its own (the
 * universe draws it); the sentence comes after it has been seen.
 */
export function Solo({ active }: StoryProps) {
  useTextDim(active, [ACT2_DIM.z3])
  return (
    <StoryStage
      z3={
        <Reveal at={T20.sentence} variant="hero" className="origin-left">
          <Headline as="h2" size="text-4xl" className="font-black">
            {act2Copy.soloTitle.text}
          </Headline>
        </Reveal>
      }
    />
  )
}
