/**
 * Act 2 framing (storyboard §0.5): the camera flies to one planet, you, and
 * its orbits. Every act 2 story keeps that planet at the same spot (the middle
 * of Z2), so moving between them only changes a few fields.
 */
import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene, type SceneOptions } from '@/stories/common'

/**
 * Your planet at the origin. The camera looks up-left of it, so on a 9:16
 * stage it sits right of centre at the Z2/Z3 seam (about 60% across, 56%
 * down), leaving Z2's upper left to the page's hero text.
 */
export const YOU = { center: { x: 0, y: 0 }, radius: 0.26 } as const
const LOOK_AT = { x: -0.17, y: 0.19 }

export interface Act2SceneOptions extends Omit<SceneOptions, 'act' | 'planets'> {
  /** Halftone density of your planet; the solo page glows denser. */
  halftone?: number
  /** A second, distant star (2.6 twin). */
  twin?: boolean
}

/** The twin's star (2.6): up-left of you, so it lands in Z2 with the link crossing it. */
export const TWIN_STAR = { center: { x: -0.5, y: 0.9 }, radius: 0.06 } as const

export function act2Scene(vm: ViewModel, opts: Act2SceneOptions = {}): UniverseScene {
  const { halftone = 0.8, twin = false, ...rest } = opts
  return actScene(vm, {
    camera: { center: LOOK_AT, zoom: 1.15, ...rest.camera },
    orbits: 0,
    ...rest,
    act: 2,
    planets: [
      { ...YOU, center: { ...YOU.center }, halftone, color: 'lavender' },
      ...(twin
        ? [
            {
              ...TWIN_STAR,
              center: { ...TWIN_STAR.center },
              halftone: 0.9,
              color: 'cream' as const,
            },
          ]
        : []),
    ],
  })
}
