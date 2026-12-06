import { act1Copy } from '@unwrapped/content/copy/act1'
import type { LocalMoment, StoryProps } from '@unwrapped/model'

import { CountUp, Reveal } from '@/motion'
import { AgentMark, pad2, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'

import {
  dateTimeText,
  datePartOfDateTime,
  daysAside,
  daysText,
  firstAnswerLayout,
  questionText,
} from './model'

export const FIRST_ANSWER_MS = 11000
/**
 * 1.1 timeline (ms): the question you asked, then your first commit, then the days between,
 * then the agent that was there.
 */
export const T11 = {
  label1: 120,
  hero: 360,
  when: 1400,
  label2: 3600,
  date2: 3840,
  days: 6000,
  aside: 7000,
  agent: 8400,
} as const

const kicker = 'text-lg font-bold text-cream-muted'

/** Date on one line, the time below it with its minutes counting up. */
function MomentHero({ moment, at }: { moment: LocalMoment; at: number }) {
  return (
    <Reveal at={at} variant="hero" className="flex origin-left flex-col">
      <span className="text-3xl font-black">{datePartOfDateTime(moment)}</span>
      <span className="text-7xl font-black text-celestial tabular-nums">
        {pad2(moment.hour)}:
        <CountUp value={moment.minute} at={at} format={pad2} />
      </span>
    </Reveal>
  )
}

/** The question itself, or the date when the text is unknown. */
function Question({ moment, quote }: { moment: LocalMoment; quote: string | null }) {
  if (!quote) {
    return (
      <div className="flex flex-col gap-2">
        <Reveal at={T11.label1} className={kicker}>
          <h2>{act1Copy.firstAskNoText.text}</h2>
        </Reveal>
        <MomentHero moment={moment} at={T11.hero} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <Reveal at={T11.label1} className={kicker}>
        <h2>{act1Copy.firstAskLabel.text}</h2>
      </Reveal>
      <Reveal at={T11.hero} variant="hero" className="origin-left">
        <blockquote className="text-2xl leading-snug font-black text-celestial" data-first-ask>
          {quote}
        </blockquote>
      </Reveal>
      <Reveal at={T11.when} className="text-base text-cream-muted tabular-nums">
        <p>{dateTimeText(moment)}</p>
      </Reveal>
    </div>
  )
}

/** 1.1 第一個答案: your first question to an agent, your first commit, and the days between. */
export function FirstAnswer({ vm, active }: StoryProps) {
  const layout = firstAnswerLayout(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])

  if (!layout) return null
  const v = layout.v

  if (layout.kind === 'commit') {
    return (
      <StoryStage
        z1={
          <Reveal at={T11.label1} className={kicker}>
            <h2>{act1Copy.firstCommitLabel.text}</h2>
          </Reveal>
        }
        z2={<MomentHero moment={layout.commit} at={T11.hero} />}
      />
    )
  }

  const quote = questionText(v)
  const days = daysText(v)
  const aside = daysAside(v)
  const agent = v.firstAgent
  return (
    <StoryStage
      z2={<Question moment={layout.agent} quote={quote} />}
      z3={
        <div className="flex flex-col gap-1">
          {layout.kind === 'both' ? (
            <>
              <Reveal at={T11.label2} className={kicker}>
                <h3>{act1Copy.firstCommitThen.text}</h3>
              </Reveal>
              <Reveal at={T11.date2}>
                <p className="text-3xl font-black tabular-nums">{dateTimeText(layout.commit)}</p>
              </Reveal>
            </>
          ) : null}
          {days ? (
            <Reveal at={T11.days} className="mt-3">
              <p className="text-xl font-black text-celestial">{days}</p>
            </Reveal>
          ) : null}
          {aside ? (
            <Reveal at={T11.aside}>
              <p className="text-base font-bold text-cream-muted" data-days-aside>
                {aside}
              </p>
            </Reveal>
          ) : null}
        </div>
      }
      z4={
        agent ? (
          <Reveal at={T11.agent} className="flex items-center gap-3" data-first-agent>
            <AgentMark id={agent.id} name={agent.name} className="size-8 shrink-0 text-cream" />
            <p className="flex flex-col">
              <span className="text-sm text-cream-muted">{act1Copy.firstAgentWith.text}</span>
              <span className="text-lg font-black">{agent.name}</span>
            </p>
          </Reveal>
        ) : null
      }
    />
  )
}
