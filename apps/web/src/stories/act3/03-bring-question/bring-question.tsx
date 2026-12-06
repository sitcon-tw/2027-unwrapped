import { act3Copy } from '@unwrapped/content/copy/act3'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { StoryProps } from '@unwrapped/model'
import { AnimatePresence, m, type TargetAndTransition, type Transition } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'

import { trackCta } from '@/analytics'
import { store, updateSlice } from '@/data/store'
import { KineticText, Reveal } from '@/motion'
import { commitParticles, fill, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { progressBar, seconds, stagger, transition } from '@/styles/motion'
import { Button, buttonVariants, Checkbox, cn, Input, useToast } from '@/ui'

import { usePregenerateCards } from '../common/pregen'
import { clipGraphemes, graphemeCount } from '../common/text'
import { ctaHref, ctaKind, placeLines, STARTERS, starterCaret, T33 } from './model'
import { QUESTION_MAX, type SubmitResult, submitQuestion } from './submit'

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'failed'; detail: string | null }
  | { kind: 'done' }

/** The question as typed, starting from the store (a replay) or the quiz's question 13. */
function initialQuestion(draft: string | null): string {
  return store.getState().selections.question ?? draft ?? ''
}

/**
 * While the question is being sent, the take-cards button breathes like an unanswered story's
 * progress segment (`progressBar` tokens): it is working, not stuck. Reduced motion: held dim.
 */
const SENDING: { animate: TargetAndTransition; transition: Transition } = {
  animate: { opacity: [progressBar.breatheMax, progressBar.breatheMin, progressBar.breatheMax] },
  transition: { duration: seconds(progressBar.breathePeriod), repeat: Infinity },
}

/**
 * 3.3 那麼，就由你帶著問題來吧: write the question you would bring to SITCON; tick the box to put
 * it on the 3/13 wall (B6b; nothing is sent otherwise). Date, venue, the dated CTA (CFP, then
 * tickets) and the way to your cards.
 *
 * Nothing is left to reveal once the user has decided, so skip and take-cards go straight to the
 * credits (`advanceNow`). A ticked question is sent first: the button breathes while it is on
 * its way, and the sent toast is the app's, so it stays on screen over the credits.
 */
export function BringQuestion(props: StoryProps) {
  const { vm, active, services, reducedMotion } = props
  const section = vm['bring-your-question']
  const kind = ctaKind(vm)
  const [question, setQuestion] = useState(() =>
    initialQuestion(section.ok ? section.value.draft : null),
  )
  const [toWall, setToWall] = useState(() => store.getState().selections.questionToWall)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const input = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const universe = useStoryUniverse()
  const particles = commitParticles(vm)
  const wallOpen = services.features.questions
  const typed = question.trim().length > 0
  const finished = status.kind === 'sent' || status.kind === 'done'

  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  usePregenerateCards(active)

  // Each typed character is one particle taken in by the black hole (lit from the outside in).
  const typedCount = graphemeCount(question)
  useEffect(() => {
    if (!active || !universe || particles <= 0) return
    universe.setLitRatio(Math.max(0, 1 - typedCount / particles))
  }, [active, universe, particles, typedCount])

  // The app's toast outlives this page: it stays `timing.toast` over the credits, then leaves.
  const toasts = useToast()

  if (!section.ok || !kind) return null

  const change = (value: string) => {
    const next = graphemeCount(value) > QUESTION_MAX ? clipGraphemes(value, QUESTION_MAX) : value
    setQuestion(next)
    updateSlice('selections', { question: next.trim() ? next : null })
  }

  const tick = (on: boolean) => {
    setToWall(on)
    updateSlice('selections', { questionToWall: on })
  }

  const insertStarter = (starter: string) => {
    if (finished) return
    const next = question ? `${question}${starter}` : starter
    change(next)
    const caret = (question ? question.length : 0) + starterCaret(starter)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(caret, caret)
    })
  }

  /** Decided: nothing left to show here, so go straight to the next story. */
  const advance = () => (props.advanceNow ?? props.onInteractiveDone)()

  const finish = () => {
    if (!active || finished) return
    setStatus({ kind: 'done' })
    advance()
  }

  const takeCards = async () => {
    if (!active || status.kind === 'sending' || finished) return
    if (!(toWall && typed && wallOpen)) return finish()
    setStatus({ kind: 'sending' })
    const result: SubmitResult = await submitQuestion(question)
    if (result.kind === 'sent' || result.kind === 'duplicate') {
      setStatus({ kind: 'sent' })
      // The toast's text: `optin.wallSent`, or the server's detail on a 409 (untrusted text,
      // rendered as a text node).
      toasts.add({
        title:
          result.kind === 'duplicate' && result.detail ? result.detail : optinCopy.wallSent.text,
      })
      advance()
    } else if (result.kind === 'off') finish()
    else setStatus({ kind: 'failed', detail: result.detail })
  }

  const [date, venue] = placeLines()
  return (
    <StoryStage
      z1={
        <h2 className="text-3xl font-black text-signal">
          <KineticText text={act3Copy.bringQuestion.text} granularity="grapheme" at={T33.title} />
        </h2>
      }
      z3={
        <Reveal at={T33.place} className="flex flex-col">
          <p className="text-xl font-black">{date}</p>
          <p className="text-base font-bold text-cream-muted">{venue}</p>
        </Reveal>
      }
    >
      {/* Z2: the question. */}
      <div className="absolute inset-x-8 top-24/100 flex h-36/100 flex-col justify-center gap-3">
        <Reveal at={T33.input} className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor={inputId} className="sr-only">
              {act3Copy.questionPlaceholder.text}
            </label>
            <Reveal at={T33.skip} className="ml-auto">
              <Button variant="ghost" size="md" disabled={finished} onClick={finish}>
                {act3Copy.questionSkip.text}
              </Button>
            </Reveal>
          </div>
          <Input
            ref={input}
            id={inputId}
            value={question}
            placeholder={act3Copy.questionPlaceholder.text}
            disabled={finished || status.kind === 'sending'}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => change(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </Reveal>
        <m.div
          className="flex flex-wrap gap-2"
          animate={{ opacity: typed ? 0 : 1 }}
          transition={typed ? transition.exitFast : transition.ui}
          inert={typed || finished}
          aria-hidden={typed}
        >
          {STARTERS.map((starter, i) => (
            <Reveal key={starter} inline at={T33.starters + i * stagger.item}>
              <Button variant="secondary" size="md" onClick={() => insertStarter(starter)}>
                {starter}
              </Button>
            </Reveal>
          ))}
        </m.div>
        <AnimatePresence>
          {typed && wallOpen ? (
            <m.div
              key="wall"
              className="flex flex-col gap-1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: transition.exitFast }}
              transition={transition.ui}
            >
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-bold">
                <Checkbox checked={toWall} disabled={finished} onCheckedChange={(on) => tick(on)} />
                {act3Copy.wallOptIn.text}
              </label>
              {toWall ? (
                <p className="text-sm text-cream-muted">
                  {fill(optinCopy.uploads.text, { fields: optinCopy.wallFields.text })}
                  {' · '}
                  {optinCopy.wallReviewed.text}
                  {' · '}
                  {optinCopy.keepUntilEvent.text}
                </p>
              ) : null}
            </m.div>
          ) : null}
        </AnimatePresence>
        {status.kind === 'failed' && status.detail ? (
          <p role="alert" className="text-sm font-bold text-signal" data-problem>
            {status.detail}
          </p>
        ) : null}
      </div>

      {/* Z4: the one SITCON call to action, then the way to the cards. */}
      <div className="absolute inset-x-8 top-78/100 flex flex-col gap-2">
        <Reveal at={T33.cta}>
          <a
            href={ctaHref(kind)}
            target="_blank"
            rel="noopener"
            className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}
            onClick={() => {
              if (active) trackCta(kind)
            }}
            data-cta={kind}
          >
            {kind === 'cfp' ? (
              <>
                {act3Copy.ctaSubmit.text}
                <span className="text-sm">{act3Copy.ctaSubmitDeadline.text}</span>
              </>
            ) : (
              act3Copy.ctaTicket.text
            )}
          </a>
        </Reveal>
        <Reveal at={T33.cards}>
          <m.button
            type="button"
            className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
            disabled={finished || status.kind === 'sending'}
            aria-busy={status.kind === 'sending'}
            onClick={() => void takeCards()}
            animate={
              status.kind !== 'sending'
                ? { opacity: 1 }
                : reducedMotion
                  ? { opacity: progressBar.reducedOpacity }
                  : SENDING.animate
            }
            transition={
              status.kind === 'sending' && !reducedMotion ? SENDING.transition : transition.ui
            }
            data-sending={status.kind === 'sending' || undefined}
          >
            {act3Copy.ctaCards.text}
          </m.button>
        </Reveal>
      </div>
    </StoryStage>
  )
}
