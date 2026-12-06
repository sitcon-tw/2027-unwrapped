import { act1Copy } from '@unwrapped/content/copy/act1'
import { act2Copy } from '@unwrapped/content/copy/act2'
import { act3Copy } from '@unwrapped/content/copy/act3'

import { KineticText, Reveal } from '@/motion'
import { actCardTimeline } from '@/styles/motion'

import type { CardAct } from './playlist'

/** Turn line of act 3 enters at 900ms, line by line (motion-grammar §8). */
const TURN_AT = 900

const actCopy = { 1: act1Copy, 2: act2Copy, 3: act3Copy } as const

const actKeywordClass: Record<CardAct, string> = {
  1: 'block type-display text-5xl text-celestial',
  2: 'block type-display text-5xl text-lavender',
  3: 'block type-display text-5xl text-signal',
}

const span = ([from, to]: readonly [number, number]) => to - from

/** The act 3 turn: the two theme lines joined by an ellipsis (storyboard X3). */
export function actTurnText(): string {
  return `${act3Copy.actTurnA.text}……\n${act3Copy.actTurnB.text}`
}

/** aria-live text for an act card (storyboard X1–X3 accessibility rows). */
export function actAnnouncement(act: CardAct): string {
  const name = actCopy[act].actName.text
  return act === 3 ? `${name} ${actTurnText().replace('\n', '')}` : name
}

/**
 * Act cards X1–X3: keyword (hero) and act name, plus the turn line on act 3.
 * Timings come from `actCardTimeline` and bind to the act card's progress.
 */
export function ActCard({ act }: { act: CardAct }) {
  const copy = actCopy[act]
  const timeline = act === 3 ? actCardTimeline.long : actCardTimeline.standard
  const exitAt = timeline.exit[0]
  return (
    <div className="flex h-full flex-col justify-center px-8" data-act-card={act}>
      <h2 className="flex flex-col gap-3">
        <Reveal
          inline
          className={actKeywordClass[act]}
          at={timeline.keyword[0]}
          length={span(timeline.keyword)}
          variant="hero"
          exitAt={exitAt}
        >
          {copy.actKeyword.text}
        </Reveal>
        <Reveal
          inline
          className="block text-2xl font-black text-cream"
          at={timeline.title[0]}
          length={span(timeline.title)}
          exitAt={exitAt}
        >
          {copy.actName.text}
        </Reveal>
      </h2>
      {act === 3 ? (
        <p className="mt-10 text-lg font-bold text-cream-muted">
          <KineticText text={actTurnText()} at={TURN_AT} exitAt={exitAt} />
        </p>
      ) : (
        <Reveal
          at={timeline.title[0] + 180}
          length={span(timeline.title)}
          exitAt={exitAt}
          className="mt-4 text-base font-bold text-cream-muted"
        >
          <p>{act === 1 ? act1Copy.actSubtitle.text : act2Copy.actSubtitle.text}</p>
        </Reveal>
      )}
    </div>
  )
}
