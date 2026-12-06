import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { CardSize, ViewModel } from '@unwrapped/model'
import { Link } from '@tanstack/react-router'
import {
  AnimatePresence,
  m,
  type MotionValue,
  useMotionValue,
  useScroll,
  useTransform,
} from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { track } from '@/analytics'
import { useReducedMotion } from '@/app'
import { storyMusic } from '@/audio/story-music'
import { shareNow } from '@/cards/compositor'
import { ReadmeOptIn } from '@/cards/optin'
import { type CardEntry, cardEntries } from '@/cards/templates'
import { duration, ease, seconds } from '@/styles/motion'
import { Button, cn, Toggle } from '@/ui'

import { useMorphTarget } from './morph'
import { useCardImages } from './use-card-images'

/** Real MBTI types for the optional "真人 MBTI" on card B (G1 decision 3). */
export const MBTI_TYPES = ['E', 'I'].flatMap((a) =>
  ['S', 'N'].flatMap((b) => ['T', 'F'].flatMap((c) => ['J', 'P'].map((d) => a + b + c + d))),
)

export interface CardsPageProps {
  vm: ViewModel
  selfMbti: string | null
  onSelfMbti: (mbti: string | null) => void
}

/** Enter after `delay` ms (storyboard K timings); reduced motion only fades. */
function enter(delay: number, reduced: boolean) {
  return {
    initial: reduced ? { opacity: 0 } : { opacity: 0, y: 12 },
    animate: reduced ? { opacity: 1 } : { opacity: 1, y: 0 },
    transition: {
      duration: seconds(reduced ? duration.crossfade : duration.enter),
      delay: delay / 1000,
      ease: ease.enter,
    },
  }
}

/** One slide: scales and dims with its distance from the centre (card-collection feel). */
function Slide({
  index,
  step,
  scrollX,
  reduced,
  children,
  morph,
  label,
}: {
  index: number
  step: number
  scrollX: MotionValue<number>
  reduced: boolean
  children: React.ReactNode
  morph: boolean
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useMorphTarget(ref, morph)
  const distance = useTransform(scrollX, (x) =>
    step > 0 ? Math.min(1, Math.abs(x / step - index)) : 0,
  )
  const scale = useTransform(distance, [0, 1], [1, 0.88])
  const opacity = useTransform(distance, [0, 1], [1, 0.55])
  return (
    <m.div
      ref={ref}
      role="group"
      aria-roledescription="slide"
      aria-label={label}
      className="w-(--slide) shrink-0 snap-center"
      data-slide
      style={reduced ? undefined : { scale, opacity }}
    >
      {children}
    </m.div>
  )
}

/**
 * Room the page keeps for everything but the card (format toggle, dots, share buttons, opt-in,
 * links, gaps and padding), so the card, its buttons and links fit in one screen.
 */
const CHROME = '22rem + env(safe-area-inset-top) + env(safe-area-inset-bottom)'

/** Card width: 80% of the screen, unless the screen is too short for a card that wide. */
function slideWidth(size: CardSize): string {
  const ratio = size === '9x16' ? '9 / 16' : '4 / 5'
  return `min(80vw, max(12rem, calc((100dvh - (${CHROME})) * ${ratio})))`
}

const SPACER = 'w-[calc((100%-var(--slide))/2-0.75rem)] shrink-0'

/** /cards: the three cards (plus the optional Leak card) to share or download. */
export function CardsPage({ vm, selfMbti, onSelfMbti }: CardsPageProps) {
  const reduced = useReducedMotion()
  const entries = useMemo(() => cardEntries(vm), [vm])
  const [size, setSize] = useState<CardSize>('9x16')
  const [active, setActive] = useState(0)
  const [shown, setShown] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const image = useCardImages(entries, size)
  const trackRef = useRef<HTMLDivElement>(null)
  const fallbackX = useMotionValue(0)
  const { scrollX } = useScroll({ container: trackRef })
  const current: CardEntry | undefined = entries[Math.min(active, entries.length - 1)]

  // Slide pitch (width + gap) for the scroll-linked scale, and the active index.
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const measure = () => {
      const slides = el.querySelectorAll<HTMLElement>('[data-slide]')
      const first = slides[0]
      const second = slides[1]
      setStep(first && second ? second.offsetLeft - first.offsetLeft : (first?.offsetWidth ?? 0))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [entries.length, size])

  useEffect(
    () =>
      scrollX.on('change', (x) => {
        if (step > 0) setActive(Math.max(0, Math.min(entries.length - 1, Math.round(x / step))))
      }),
    [scrollX, step, entries.length],
  )

  const goTo = useCallback(
    (i: number) => {
      const el = trackRef.current
      if (!el || step <= 0) return
      const target = Math.max(0, Math.min(entries.length - 1, i))
      el.scrollTo({ left: target * step, behavior: reduced ? 'auto' : 'smooth' })
    },
    [step, entries.length, reduced],
  )

  // ←→ flip cards (storyboard K accessibility), unless a form control has focus.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowRight') goTo(active + 1)
      else if (e.key === 'ArrowLeft') goTo(active - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo, active])

  const img = current ? image(current.id) : undefined
  const card = current?.template.kind ?? 'C'

  const onShare = () => {
    // Synchronous in the click handler: the PNG was prepared before the click.
    if (!img) return
    track({ name: 'share_click', card })
    void shareNow(img.prepared).then((out) => {
      if (out.kind === 'show-image') setShown(out.url)
    })
  }
  const onDownload = () => {
    if (!img) return
    track({ name: 'card_download', card })
    const a = document.createElement('a')
    a.href = img.prepared.url
    a.download = img.prepared.file.name
    a.rel = 'noopener'
    document.body.append(a)
    a.click()
    a.remove()
  }

  return (
    <main
      data-route="cards"
      className="flex min-h-dvh flex-col items-center gap-4 pt-safe-4 pb-safe-6"
      style={
        {
          '--slide': slideWidth(size),
          // The controls keep one width whatever the format, close to the 9:16 card's.
          '--col': 'min(80vw, 24rem)',
        } as React.CSSProperties
      }
    >
      <m.div
        {...enter(400, reduced)}
        className="flex gap-2"
        role="radiogroup"
        aria-label={`${cardsCopy.formatStory.text} / ${cardsCopy.formatPost.text}`}
      >
        {(['9x16', '4x5'] as const).map((s) => (
          <Toggle
            key={s}
            pressed={size === s}
            onPressedChange={() => setSize(s)}
            data-testid={`format-${s}`}
          >
            {s === '9x16' ? cardsCopy.formatStory.text : cardsCopy.formatPost.text}
          </Toggle>
        ))}
      </m.div>

      <div
        ref={trackRef}
        // A scrollable region must be reachable by keyboard (axe scrollable-region-focusable).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-roledescription="carousel"
        data-testid="cards-carousel"
        className="flex w-full snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] focus-ring [&::-webkit-scrollbar]:hidden"
      >
        {/* Spacers let the first and last card snap to the centre (less the gap-3 beside them). */}
        <div className={SPACER} aria-hidden="true" />
        {entries.map((e, i) => {
          const im = image(e.id)
          return (
            <Slide
              key={e.id}
              index={i}
              step={step}
              scrollX={step > 0 ? scrollX : fallbackX}
              reduced={reduced}
              morph={i === 0}
              label={e.alt}
            >
              <div
                className={cn(
                  'w-full overflow-hidden rounded-xl bg-navy-deep',
                  size === '9x16' ? 'aspect-9/16' : 'aspect-4/5',
                )}
                data-testid={`card-${e.id}`}
                data-ready={im ? 'true' : 'false'}
              >
                {im ? (
                  <img
                    src={im.src}
                    alt={e.alt}
                    width={1080}
                    height={size === '9x16' ? 1920 : 1350}
                    className="h-full w-full"
                    draggable={false}
                  />
                ) : null}
              </div>
            </Slide>
          )
        })}
        <div className={SPACER} aria-hidden="true" />
      </div>

      <div className="flex gap-2" aria-hidden="true">
        {entries.map((e, i) => (
          <span
            key={e.id}
            className={cn(
              'size-2 rounded-full motion-state',
              i === active ? 'bg-cream' : 'bg-cream-line',
            )}
          />
        ))}
      </div>

      <AnimatePresence initial={false}>
        {current?.id === 'B' ? (
          <m.label
            key="mbti"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: seconds(duration.ui) } }}
            exit={{ opacity: 0, transition: { duration: seconds(duration.exitFast) } }}
            className="flex min-h-11 items-center gap-3 text-sm text-cream-muted"
          >
            {cardsCopy.mbtiLabel.text}
            <select
              value={selfMbti ?? ''}
              onChange={(ev) => onSelfMbti(ev.target.value || null)}
              data-testid="mbti-select"
              className="min-h-11 rounded-full border border-cream-line bg-navy px-4 text-base text-cream focus-ring"
            >
              <option value="">{cardsCopy.mbtiNone.text}</option>
              {MBTI_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </m.label>
        ) : null}
      </AnimatePresence>

      <m.div {...enter(600, reduced)} className="grid w-(--col) grid-cols-2 gap-3">
        {shown ? (
          <p className="col-span-2 text-center text-sm text-cream-muted">
            {cardsCopy.savedHint.text}
          </p>
        ) : (
          <>
            {/* Not a SITCON call to action: Orbit Blue, not Signal Pink (V1-10). */}
            <Button variant="accent" disabled={!img} onClick={onShare} data-testid="share">
              {cardsCopy.share.text}
            </Button>
            <Button variant="accent" disabled={!img} onClick={onDownload} data-testid="download">
              {cardsCopy.download.text}
            </Button>
          </>
        )}
      </m.div>

      {shown ? (
        <figure className="flex w-(--col) flex-col items-center gap-2">
          <img src={shown} alt={current?.alt ?? ''} className="h-auto w-full rounded-xl" />
        </figure>
      ) : null}

      <ReadmeOptIn vm={vm} card={current?.id} />

      <m.nav {...enter(1000, reduced)} className="flex gap-6 text-sm">
        <Link
          to="/groups"
          className="min-h-11 content-center text-cream-muted underline focus-ring"
        >
          {cardsCopy.toGroups.text}
        </Link>
        <Link
          to="/story"
          // Inside the tap: iOS only lets a gesture start the stories' music.
          onClick={() => storyMusic.unlock()}
          className="min-h-11 content-center text-cream-muted underline focus-ring"
        >
          {cardsCopy.replay.text}
        </Link>
      </m.nav>
    </main>
  )
}
