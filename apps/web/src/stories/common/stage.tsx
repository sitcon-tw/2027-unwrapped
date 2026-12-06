import type { ReactNode, Ref } from 'react'

/**
 * The storyboard's 9:16 zones (§0.1) as absolutely placed bands, so every
 * story puts its elements at the same heights on screen and in the share
 * frame. Text is left-aligned with 8% side margins; a zone may centre its
 * content (graphic heroes). Every zone balances its lines (text-wrap is
 * inherited), so headlines never strand a word or character on a last line;
 * `Headline` adds a one-token step-down for tails balancing cannot fix.
 *
 * | zone | height  | use                         |
 * | ---- | ------- | --------------------------- |
 * | z1   | 13–24%  | kicker / label              |
 * | z2   | 24–60%  | the one hero                |
 * | z3   | 60–78%  | supporting numbers, lists   |
 * | z4   | 78–86%  | small clue line             |
 */
export interface StoryStageProps {
  z1?: ReactNode
  z2?: ReactNode
  z3?: ReactNode
  z4?: ReactNode
  /** Free overlay above the zones (e.g. labels pinned to universe bodies). */
  children?: ReactNode
  stageRef?: Ref<HTMLDivElement>
  /** Centre the hero zone horizontally (graphic heroes). */
  centerHero?: boolean
}

export function StoryStage({ z1, z2, z3, z4, children, stageRef, centerHero }: StoryStageProps) {
  return (
    // Every word on the stage gets a quiet floor (data-legible-text, universe/legible.ts) and an
    // ink halo (text-halo): readable over any part of the universe.
    <div ref={stageRef} className="relative h-full w-full text-halo" data-stage data-legible-text>
      {z1 ? (
        <div
          className="absolute inset-x-8 top-13/100 flex h-11/100 flex-col justify-end text-balance"
          data-zone="z1"
        >
          {z1}
        </div>
      ) : null}
      {z2 ? (
        <div
          className={
            centerHero
              ? 'absolute inset-x-8 top-24/100 flex h-36/100 flex-col items-center justify-center text-balance'
              : 'absolute inset-x-8 top-24/100 flex h-36/100 flex-col justify-center text-balance'
          }
          data-zone="z2"
        >
          {z2}
        </div>
      ) : null}
      {z3 ? (
        <div
          className="absolute inset-x-8 top-60/100 flex h-18/100 flex-col justify-start text-balance"
          data-zone="z3"
        >
          {z3}
        </div>
      ) : null}
      {z4 ? (
        <div
          className="absolute inset-x-8 top-78/100 flex h-8/100 flex-col justify-center text-balance"
          data-zone="z4"
        >
          {z4}
        </div>
      ) : null}
      {children}
    </div>
  )
}
