import { flowCopy } from '@unwrapped/content/copy/flow'
import type { ComponentType, ReactNode } from 'react'

import { FlowSteps } from '@/flow/flow-steps'
import type { EnterProps } from '@/flow/ui'
import { Button } from '@/ui'

import { Wordmark } from './wordmark'

/** The privacy link's look, shared by the router Link and the pre-rendered shell's anchor. */
export const PRIVACY_LINK_CLASS =
  'inline-flex min-h-11 items-center text-xs text-cream-muted underline underline-offset-4 focus-ring'

/**
 * The storyboard time of every enter on the page in ms, in page order (the wordmark, second, is
 * the hero). The pre-rendered shell (shell.tsx) and the page's hand-over from it use them.
 */
export const HOME_ENTERS = [0, 120, 360, 640, 600, 720, 760, 800] as const

export interface HomeViewProps {
  /** The timed enter: flow/ui's Enter on the page, a CSS-animated stand-in in the shell. */
  Enter: ComponentType<Pick<EnterProps, 'at' | 'hero' | 'className' | 'children'>>
  onStart: () => void
  onNoAgent: () => void
  onQuiz: () => void
  /** The privacy link (a router Link on the page). */
  privacy: ReactNode
}

/**
 * F1 首頁 (storyboard §F1): the wordmark, one way in, two side doors and the privacy promise.
 * Rendered by the page and, at build time, into index.html as the shell that paints before the
 * app's JavaScript has loaded (P3, home LCP).
 */
export function HomeView({ Enter, onStart, onNoAgent, onQuiz, privacy }: HomeViewProps) {
  return (
    <div className="flex flex-1 flex-col">
      <Enter at={HOME_ENTERS[0]} className="mt-4">
        <p className="text-sm font-bold tracking-wide text-cream-muted">
          {flowCopy.homeKicker.text}
        </p>
      </Enter>
      <Enter at={HOME_ENTERS[1]} hero className="mt-6">
        <Wordmark>{flowCopy.homeTitle.text}</Wordmark>
      </Enter>
      <Enter at={HOME_ENTERS[2]} className="mt-3">
        <p className="text-lg text-cream-muted">{flowCopy.homeSubtitle.text}</p>
      </Enter>

      <div className="flex-1" />

      <Enter at={HOME_ENTERS[3]}>
        <p className="mb-2 text-sm text-cream-muted">{flowCopy.homeDuration.text}</p>
      </Enter>
      <Enter at={HOME_ENTERS[4]} className="grid">
        <Button variant="accent" size="lg" onClick={onStart}>
          {flowCopy.homeStart.text}
        </Button>
      </Enter>
      {/* One column (V1-2 follow-up): everything starts at the column's left edge, like the
          kicker and wordmark. The ghost buttons have a visible surface (U1a), so their edge,
          not their text, lines up with it. */}
      <Enter at={HOME_ENTERS[5]} className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" onClick={onNoAgent}>
          {flowCopy.homeNoAgent.text}
        </Button>
        <Button variant="ghost" onClick={onQuiz}>
          {flowCopy.homeQuizOnly.text}
        </Button>
      </Enter>
      {/* The deal in three steps, before anyone has to ask (U1b, storyboard §F1). */}
      <Enter at={HOME_ENTERS[6]} className="mt-6">
        <FlowSteps variant="home" />
      </Enter>
      <Enter at={HOME_ENTERS[7]} className="mt-4">
        {privacy}
      </Enter>
    </div>
  )
}
