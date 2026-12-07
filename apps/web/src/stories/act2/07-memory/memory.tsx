import { memoryCopy } from '@unwrapped/content/copy/memory'
import type { StoryProps } from '@unwrapped/model'
import { m, useTransform } from 'motion/react'
import { type ReactNode, useLayoutEffect, useRef } from 'react'

import { Reveal } from '@/motion'
import { fill, Headline, StoryStage, useTextDim } from '@/stories/common'
import { stagger } from '@/styles/motion'
import { cn } from '@/ui'

import { ACT2_DIM } from '../common'
import {
  CHAT_FIRST,
  CHAT_STEP,
  chatMembers,
  chatMs,
  clueText,
  memoryValue,
  personaLine,
  personaName,
  SLOT_LABEL,
  TM,
  withAi,
} from './model'

// The memory stories' pages. Each is one thing the web AI remembered, in its own words: a
// kicker with its name, the thing itself as the hero, its comment as a reply, and the clue line
// that says this is memory, not statistics. All report text renders as text nodes.

const DIM = [ACT2_DIM.z1, ACT2_DIM.z2, ACT2_DIM.z3, ACT2_DIM.z4]

function Kicker({ children }: { children: string }) {
  return (
    <Reveal at={TM.kicker} className="text-lg font-bold text-cream-muted">
      <h2>{children}</h2>
    </Reveal>
  )
}

function Clue({ children }: { children: string }) {
  return (
    <Reveal at={TM.clue} className="text-sm text-cream-muted">
      <p data-memory-clue>{children}</p>
    </Reveal>
  )
}

/** The AI's own comment, set as its reply ("ChatGPT：…"). */
function Reply({ ai, comment, at = TM.support }: { ai: string; comment: string; at?: number }) {
  return (
    <Reveal at={at} className="text-lg text-pretty text-cream">
      <p data-memory-reply>{withAi(memoryCopy.aiSays.text, ai, { comment })}</p>
    </Reveal>
  )
}

/** The common layout: kicker, hero, support, clue. */
function MemoryPage({
  active,
  kicker,
  hero,
  support,
  clue,
  centerHero,
}: {
  active: boolean
  kicker: string
  hero: ReactNode
  support?: ReactNode
  clue: string
  centerHero?: boolean
}) {
  useTextDim(active, DIM)
  return (
    <StoryStage
      centerHero={centerHero}
      z1={<Kicker>{kicker}</Kicker>}
      z2={hero}
      z3={support ? <div className="flex flex-col gap-2">{support}</div> : undefined}
      z4={<Clue>{clue}</Clue>}
    />
  )
}

export function MemoryPortrait({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-portrait')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.portraitKicker.text, v.aiName)}
      hero={
        <div className="flex flex-col gap-2" data-hero>
          <Reveal at={TM.hero} className="text-lg font-bold text-cream-muted">
            <p>{memoryCopy.portraitLead.text}</p>
          </Reveal>
          <Reveal at={TM.hero + 400} variant="celebrate" className="origin-bottom-left">
            <Headline size="text-6xl" className="font-black text-lavender">
              {v.title}
            </Headline>
          </Reveal>
        </div>
      }
      support={
        <Reveal at={TM.support} className="text-lg text-pretty text-cream">
          <p>{v.line}</p>
        </Reveal>
      }
      clue={clueText(v.aiName, v.recall === 'thin')}
    />
  )
}

export function MemoryTopics({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-topics')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.topicsKicker.text, v.aiName)}
      hero={
        <ol className="flex flex-col gap-3" data-hero>
          {v.topics.map((topic, i) => (
            <Reveal key={i} at={TM.hero + i * 3 * stagger.item} variant="hero">
              <li className="flex items-baseline gap-3 text-4xl font-black text-cream">
                <span className="text-2xl text-lavender tabular-nums">{i + 1}</span>
                <span className="text-balance">{topic}</span>
              </li>
            </Reveal>
          ))}
        </ol>
      }
      clue={clueText(v.aiName)}
    />
  )
}

export function MemoryPeakTime({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-peak-time')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.peakKicker.text, v.aiName)}
      hero={
        <Reveal at={TM.hero} variant="celebrate" className="origin-bottom-left">
          <p className="text-7xl font-black text-lavender" data-hero>
            {SLOT_LABEL[v.slot]}
          </p>
        </Reveal>
      }
      support={<Reply ai={v.aiName} comment={v.comment} />}
      clue={clueText(v.aiName)}
    />
  )
}

export function MemoryDumbest({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-dumbest')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.dumbestKicker.text, v.aiName)}
      hero={
        <Reveal at={TM.hero} variant="hero">
          <Headline size="text-4xl" className="font-black text-cream">
            {fill(memoryCopy.dumbestQuote.text, { question: v.question })}
          </Headline>
        </Reveal>
      }
      support={<Reply ai={v.aiName} comment={v.comment} />}
      clue={clueText(v.aiName)}
    />
  )
}

export function MemoryHarshest({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-harshest')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.harshestKicker.text, v.aiName)}
      hero={
        <div className="flex flex-col gap-3" data-hero>
          <Reveal at={TM.hero} variant="hero">
            <Headline size="text-4xl" className="font-black text-signal">
              {fill(memoryCopy.harshestQuote.text, { quote: v.quote })}
            </Headline>
          </Reveal>
          <Reveal at={TM.hero + 700} className="text-base text-cream-muted">
            <p>{v.context}</p>
          </Reveal>
        </div>
      }
      support={<Reply ai={v.aiName} comment={v.comment} />}
      clue={clueText(v.aiName)}
    />
  )
}

export function MemoryCatchphrase({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-catchphrase')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.catchphraseKicker.text, v.aiName)}
      hero={
        <Reveal at={TM.hero} variant="celebrate" className="origin-bottom-left">
          <Headline size="text-6xl" className="font-black text-lavender">
            {fill(memoryCopy.catchphraseQuote.text, { phrase: v.phrase })}
          </Headline>
        </Reveal>
      }
      support={<Reply ai={v.aiName} comment={v.comment} />}
      clue={clueText(v.aiName)}
    />
  )
}

/** Easing for the chat's scroll to the newest message. */
const SCROLL_MS = 320
const easeOut = (k: number) => 1 - (1 - k) ** 3

/**
 * Where the chat list sits (px, <= 0) at `ms`: the newest shown message rests at the bottom of
 * the window. Measured offsets only; the motion follows the story's progress, so pausing freezes it.
 */
export function chatScroll(
  ms: number,
  layout: { window: number; bottoms: readonly number[] } | null,
  reduced: boolean,
): number {
  if (!layout || layout.bottoms.length === 0) return 0
  const target = (i: number) => Math.min(0, layout.window - layout.bottoms[i]!)
  const last = layout.bottoms.length - 1
  if (reduced) return target(last)
  const shown = Math.min(Math.floor((ms - CHAT_FIRST) / CHAT_STEP), last)
  if (shown < 0) return 0
  const from = shown === 0 ? 0 : target(shown - 1)
  const k = Math.min(Math.max((ms - CHAT_FIRST - shown * CHAT_STEP) / SCROLL_MS, 0), 1)
  return from + (target(shown) - from) * easeOut(k)
}

export function MemoryGroupChat({ vm, active, progress, reducedMotion }: StoryProps) {
  const v = memoryValue(vm, 'memory-group-chat')
  useTextDim(active, DIM)
  const windowRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const layout = useRef<{ window: number; bottoms: number[] } | null>(null)
  const total = v ? chatMs(v.messages.length) : 1
  // Layout does not change with opacity: measure once, before the first frame.
  useLayoutEffect(() => {
    const win = windowRef.current
    const list = listRef.current
    if (!win || !list) return
    layout.current = {
      window: win.clientHeight,
      bottoms: Array.from(list.children, (el) => {
        const node = el as HTMLElement
        return node.offsetTop + node.offsetHeight
      }),
    }
  }, [v])
  const y = useTransform(progress, (p) => chatScroll(p * total, layout.current, reducedMotion))
  if (!v) return null
  const members = chatMembers(v.messages)

  return (
    <StoryStage z1={<Kicker>{withAi(memoryCopy.chatKicker.text, v.aiName)}</Kicker>}>
      <div className="absolute inset-x-8 top-24/100 flex h-52/100 flex-col" data-hero>
        <Reveal at={TM.hero} className="border-b border-hairline pb-2">
          <p className="text-lg font-black text-cream">{v.name}</p>
          <p className="text-xs text-cream-muted">
            {fill(memoryCopy.chatMembers.text, { count: members.length })}
          </p>
        </Reveal>
        {/* Older messages scroll up and fade out under the group's name. */}
        <div
          ref={windowRef}
          className="relative mt-2 min-h-0 flex-1 overflow-hidden mask-t-from-90%"
        >
          <m.ol ref={listRef} className="flex flex-col gap-2" style={{ y }} data-chat>
            {v.messages.map((msg, i) => {
              const own = msg.from === v.aiName
              return (
                <li key={i} className={cn('flex flex-col', own ? 'items-end' : 'items-start')}>
                  <Reveal at={CHAT_FIRST + i * CHAT_STEP} className="max-w-4/5">
                    {!own && (
                      <p className="mb-0.5 text-xs font-bold text-cream-muted">{msg.from}</p>
                    )}
                    <p
                      className={cn(
                        'rounded-lg px-3 py-2 text-base text-pretty',
                        // The stage's ink halo would smear dark text on the light bubble.
                        own
                          ? 'bg-lavender text-ink text-shadow-none'
                          : 'border border-hairline bg-surface text-cream',
                      )}
                    >
                      {msg.text}
                    </p>
                  </Reveal>
                </li>
              )
            })}
          </m.ol>
        </div>
      </div>
      <div className="absolute inset-x-8 top-79/100 h-7/100" data-zone="z4">
        <Clue>{clueText(v.aiName)}</Clue>
      </div>
    </StoryStage>
  )
}

export function MemoryPersona({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-persona')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.personaKicker.text, v.aiName)}
      hero={
        <div className="flex flex-col" data-hero>
          <p className="flex text-6xl font-black text-lavender" aria-label={v.code}>
            {[...v.code].map((letter, i) => (
              <Reveal
                key={i}
                inline
                at={TM.hero + i * stagger.item}
                variant="celebrate"
                className="inline-block origin-bottom"
              >
                <span aria-hidden="true">{letter}</span>
              </Reveal>
            ))}
          </p>
          <Reveal at={TM.hero + 900} className="text-4xl font-black">
            <p>{personaName(v.code)}</p>
          </Reveal>
          <Reveal at={TM.hero + 1100} className="text-lg font-bold text-cream-muted">
            <p>{personaLine(v.code)}</p>
          </Reveal>
        </div>
      }
      support={
        <>
          <Reply ai={v.aiName} comment={v.why} at={TM.support + 600} />
          <Reveal at={TM.support + 900} className="text-xs text-cream-muted">
            <p>{memoryCopy.personaGuess.text}</p>
          </Reveal>
        </>
      }
      clue={clueText(v.aiName)}
    />
  )
}

export function MemoryUnasked({ vm, active }: StoryProps) {
  const v = memoryValue(vm, 'memory-unasked')
  if (!v) return null
  return (
    <MemoryPage
      active={active}
      kicker={withAi(memoryCopy.unaskedKicker.text, v.aiName)}
      hero={
        <Reveal at={TM.hero} variant="hero">
          <Headline size="text-4xl" className="font-black text-cream">
            {fill(memoryCopy.unaskedQuote.text, { question: v.question })}
          </Headline>
        </Reveal>
      }
      support={
        <Reveal at={TM.support + 400} className="text-lg font-bold text-lavender">
          <p>{memoryCopy.unaskedBridge.text}</p>
        </Reveal>
      }
      clue={clueText(v.aiName)}
    />
  )
}
