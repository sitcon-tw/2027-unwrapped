import { act2Copy } from '@unwrapped/content/copy/act2'
import { act3Copy } from '@unwrapped/content/copy/act3'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import type {
  AxisVM,
  CardKind,
  CardSize,
  CardSpec,
  CardTemplate,
  CardsVM,
  ViewModel,
} from '@unwrapped/model'

import type { CardAData } from './card-a'
import { cardATemplate } from './card-a'
import type { CardBData } from './card-b'
import { cardBTemplate } from './card-b'
import type { CardCData } from './card-c'
import { cardCTemplate } from './card-c'
import type { CardLeakData } from './card-leak'
import { cardLeakTemplate } from './card-leak'
import { toData } from './data'
import { fill, formatCount, percent, rangeParts } from './format'
import { campaignUrl } from './frame'
import {
  angerText,
  collabText,
  leakTypeLabel,
  personaLine,
  personaName,
  relationEvidenceText,
  relationText,
} from './labels'
import { lockedCards, PREVIEW } from './preview'
import { cardScene, type SceneInputs, sceneInputs } from './scenes'

// ViewModel -> what each card draws. All text is resolved here so the
// templates only lay out; card data stays plain JSON (CardSpec.data).

type Ok<S> = S extends { ok: true; value: infer V } ? V : never

export { campaignUrl }

// ---------------------------------------------------------------------- A

/** Short names for languages too long for a legend; others are shown as is. */
const LANGUAGE_SHORT: Record<string, string> = {
  TypeScript: 'TS',
  JavaScript: 'JS',
  'Jupyter Notebook': 'Jupyter',
  'Objective-C': 'ObjC',
  PowerShell: 'PS',
}

const WEEKDAY_LABELS = [
  cardsCopy.aWeekdayMon.text,
  cardsCopy.aWeekdayTue.text,
  cardsCopy.aWeekdayWed.text,
  cardsCopy.aWeekdayThu.text,
  cardsCopy.aWeekdayFri.text,
  cardsCopy.aWeekdaySat.text,
  cardsCopy.aWeekdaySun.text,
] as const

function trimRepo(name: string, max = 26): string {
  return name.length <= max ? name : `${name.slice(0, max - 1)}…`
}

export function cardAData(a: Ok<CardsVM['A']>): CardAData {
  const title = a.displayName ? `${a.displayName} · 2026` : cardsCopy.aYearTitle.text
  const techAgePill = a.techAge
    ? fill(cardsCopy.aTechAgePill.text, { year: a.techAge.birthYear })
    : null

  const hasStreak = a.longestStreak !== null && a.longestStreak > 0
  const rightLabel = hasStreak ? cardsCopy.aStreak.text : cardsCopy.aActiveDays.text
  const rightValue = formatCount(hasStreak ? a.longestStreak! : a.activeDays)
  const rightUnit = cardsCopy.aStreakUnit.text
  const rightSub = hasStreak
    ? `${cardsCopy.aActiveDays.text} ${formatCount(a.activeDays)} ${cardsCopy.aStreakUnit.text}`
    : ''

  const os = a.openSource
  const osLabel = os
    ? os.tier === 'merged-pr'
      ? cardsCopy.aOpenSourcePrs.text
      : os.tier === 'community'
        ? cardsCopy.aOpenSourceActivity.text
        : cardsCopy.aOpenSourceRepos.text
    : null

  const row2Labels: string[] = []
  const row2Values: string[] = []
  if (a.peakMonth !== null) {
    row2Labels.push(cardsCopy.aBestMonth.text)
    row2Values.push(fill(cardsCopy.aMonthVal.text, { month: a.peakMonth }))
  }
  if (a.peakWeekday !== null) {
    row2Labels.push(cardsCopy.aBestDay.text)
    row2Values.push(WEEKDAY_LABELS[a.peakWeekday] ?? '')
  }
  row2Labels.push(cardsCopy.aAfterMidnight.text)
  row2Values.push(`${percent(a.lateNight)}%`)
  if (row2Labels.length < 3 && os && osLabel) {
    row2Labels.push(osLabel)
    row2Values.push(formatCount(os.count))
  }

  const langs = a.languages.slice(0, 5)
  const langNames = langs.map((l) => LANGUAGE_SHORT[l.name] ?? l.name)
  const langShares = langs.map((l) => percent(l.share))

  const badgeLabels: string[] = []
  const badgeValues: string[] = []
  const badgeColors: string[] = []

  if (a.relationship) {
    const label = relationText(a.relationship.code)
    const why = relationEvidenceText(a.relationship.evidence)
    badgeLabels.push(cardsCopy.aRelation.text)
    badgeValues.push(`${label} · ${why}`)
    badgeColors.push('orbit')
  }
  if (a.topTypo) {
    badgeLabels.push(cardsCopy.aTypoBadge.text)
    badgeValues.push(
      fill(cardsCopy.aTypoDetail.text, {
        intended: a.topTypo.intended,
        typed: a.topTypo.typed,
        count: formatCount(a.topTypo.count),
      }),
    )
    badgeColors.push('signal')
  }
  if (os && osLabel) {
    const osText = os.topRepo
      ? `${formatCount(os.count)} ${osLabel} · ${trimRepo(os.topRepo, 20)}`
      : `${formatCount(os.count)} ${osLabel}`
    badgeLabels.push(cardsCopy.aOpenSourcePill.text)
    badgeValues.push(osText)
    badgeColors.push('celestial')
  } else if (a.techAge && badgeLabels.length < 3) {
    badgeLabels.push(cardsCopy.aTechCulprits.text)
    badgeValues.push(
      fill(cardsCopy.aTechCulpritsDetail.text, {
        year: a.techAge.birthYear,
        a: a.techAge.culprits[0].name,
        b: a.techAge.culprits[1].name,
      }),
    )
    badgeColors.push('lavender')
  }

  return {
    title,
    techAgePill,
    commits: a.commits,
    monthly: a.monthly ?? [],
    peakMonthIdx: a.peakMonth !== null ? a.peakMonth - 1 : -1,
    rightLabel,
    rightValue,
    rightUnit,
    rightSub,
    row2Labels,
    row2Values,
    langNames,
    langShares,
    badgeLabels,
    badgeValues,
    badgeColors,
  }
}

// ---------------------------------------------------------------------- B

/** Low and high pole labels per axis (AxisVM: low L/A/M/I -> high H/D/F/J). */
const POLES: Record<AxisVM['axis'], { low: string; high: string; highLetter: string }> = {
  energy: { low: act2Copy.axisLurker.text, high: act2Copy.axisHyper.text, highLetter: 'H' },
  detail: { low: act2Copy.axisAbstract.text, high: act2Copy.axisDetailed.text, highLetter: 'D' },
  tone: { low: act2Copy.axisMechanical.text, high: act2Copy.axisFeeling.text, highLetter: 'F' },
  process: { low: act2Copy.axisIterative.text, high: act2Copy.axisJudging.text, highLetter: 'J' },
}

/** 0..1 from the low letter to the high letter. */
export function axisFraction(a: AxisVM): number {
  return Math.min(1, Math.max(0, a.position.permille / 1000))
}

export function cardBData(b: Ok<CardsVM['B']>): CardBData {
  const left: string[] = []
  const right: string[] = []
  const values: number[] = []
  for (const a of b.axes ?? []) {
    const poles = POLES[a.axis]
    const high = a.letter === poles.highLetter
    left.push(high ? poles.high : poles.low)
    right.push(high ? poles.low : poles.high)
    const f = axisFraction(a)
    values.push(high ? 1 - f : f)
  }

  let lineup: string | null = null
  if (b.primaryAgent) {
    if (b.charsTyped !== null && b.charsTyped > 0) {
      lineup = fill(cardsCopy.bLineup.text, {
        agent: b.primaryAgent,
        chars: formatCount(b.charsTyped),
      })
    } else if (b.sessions !== null && b.sessions > 0) {
      lineup = fill(cardsCopy.bLineupShort.text, {
        agent: b.primaryAgent,
        sessions: formatCount(b.sessions),
      })
    }
  }

  const anger = b.topAnger ? angerText(b.topAnger.code) : null
  const memory = b.basis === 'memory'
  const ai = b.aiName ?? 'AI'
  // From the web AI's memory: no counts to show, so the footnote says whose view it is.
  const footnote = memory
    ? fill(cardsCopy.bMemoryNote.text, { ai })
    : b.range
      ? fill(cardsCopy.bRange.text, rangeParts(b.range))
      : null
  return {
    tag: memory ? cardsCopy.tagBMemory.text : cardsCopy.tagB.text,
    kicker: memory ? fill(cardsCopy.bKickerMemory.text, { ai }) : cardsCopy.bKicker.text,
    code: b.code,
    name: personaName(b.code),
    line: personaLine(b.code),
    axisLabels: [...left, ...right],
    axisValues: values,
    lineup,
    anger:
      anger && b.topAnger
        ? fill(cardsCopy.bAnger.text, { reason: anger, pct: percent(b.topAnger.share) })
        : null,
    collab: b.topCollab
      ? fill(cardsCopy.bCollab.text, {
          type: collabText(b.topCollab.code),
          pct: percent(b.topCollab.share),
        })
      : null,
    footnote,
  }
}

// ---------------------------------------------------------------------- C

function warmthLineOf(w: { thanks: number; swears: number } | null): string | null {
  if (!w) return null
  if (w.thanks > 0 && w.swears > 0) {
    return fill(cardsCopy.cWarmthBoth.text, {
      thanks: formatCount(w.thanks),
      swears: formatCount(w.swears),
    })
  }
  if (w.thanks > 0 && w.swears === 0) {
    return fill(cardsCopy.cWarmthSaint.text, { thanks: formatCount(w.thanks) })
  }
  if (w.swears > 0 && w.thanks === 0) {
    return fill(cardsCopy.cWarmthDoomed.text, { swears: formatCount(w.swears) })
  }
  return null
}

export function cardCData(c: Ok<CardsVM['C']>): CardCData {
  const url = campaignUrl('card-c')
  const agent = c.basis === 'agent'
  const whys = c.whys
  const times = act3Copy.timesUnit.text
  const statValues: string[] = []
  const statUnits: string[] = []
  const statLabels: string[] = []

  if (whys && c.questions !== null) {
    statValues.push(formatCount(c.questions))
    statUnits.push('')
    statLabels.push(cardsCopy.cStatQuestions.text)

    if (whys.confirms > 0) {
      statValues.push(formatCount(whys.confirms))
      statUnits.push(times)
      statLabels.push(cardsCopy.cStatConfirm.text)
    } else {
      statValues.push(`${percent(whys.why.share)}%`)
      statUnits.push('')
      statLabels.push(cardsCopy.cStatWhy.text)
    }

    if (c.longestLoop !== null && c.longestLoop >= 4) {
      statValues.push(formatCount(c.longestLoop))
      statUnits.push(cardsCopy.cLoopUnit.text)
      statLabels.push(cardsCopy.cStatLoop.text)
    } else if (whys.overrides > 0) {
      statValues.push(formatCount(whys.overrides))
      statUnits.push(times)
      statLabels.push(cardsCopy.cStatOverride.text)
    } else {
      statValues.push(`${percent(whys.why.share)}%`)
      statUnits.push('')
      statLabels.push(cardsCopy.cStatWhy.text)
    }
  } else if (c.questions !== null) {
    statValues.push(formatCount(c.questions))
    statUnits.push('')
    statLabels.push(cardsCopy.cAnswersUnit.text)
  }

  const title = agent
    ? c.agentName
      ? fill(cardsCopy.cFrom.text, { agent: c.agentName })
      : cardsCopy.cFromGeneric.text
    : cardsCopy.cOwnQuestion.text

  return {
    mode: c.basis,
    note: null,
    tag: agent ? cardsCopy.tagC.text : cardsCopy.tagQuestion.text,
    title,
    text: c.text,
    statValues,
    statUnits,
    statLabels,
    warmthLine: agent ? warmthLineOf(c.warmth) : null,
    url,
  }
}

/**
 * The Chat card: card C's layout with the web AI's verdict. Its memory counted nothing, so no
 * stat row; a note says whose memory the line comes from instead.
 */
export function cardChatData(c: Ok<CardsVM['CHAT']>): CardCData {
  return {
    mode: 'chat',
    tag: cardsCopy.tagChat.text,
    title: fill(cardsCopy.cFrom.text, { agent: c.aiName }),
    text: c.text,
    statValues: [],
    statUnits: [],
    statLabels: [],
    warmthLine: null,
    note: fill(cardsCopy.cChatNote.text, { ai: c.aiName }),
    url: campaignUrl('card-chat'),
  }
}

// ------------------------------------------------------------------- Leak

/** Playful estimated blast-radius cost (NTD per key) & damage copy per leakType code. */
const LEAK_IMPACT: Record<string, { cost: number; damage: string }> = {
  AWS: { cost: 300_000, damage: cardsCopy.leakDamageAWS.text },
  GCP: { cost: 300_000, damage: cardsCopy.leakDamageGCP.text },
  AZURE: { cost: 300_000, damage: cardsCopy.leakDamageAZURE.text },
  STRIPE: { cost: 500_000, damage: cardsCopy.leakDamageSTRIPE.text },
  DB_URL: { cost: 200_000, damage: cardsCopy.leakDamageDB_URL.text },
  PRIVATE_KEY: { cost: 150_000, damage: cardsCopy.leakDamagePRIVATE_KEY.text },
  NPM: { cost: 100_000, damage: cardsCopy.leakDamageNPM.text },
  GITHUB: { cost: 80_000, damage: cardsCopy.leakDamageGITHUB.text },
  GITLAB: { cost: 80_000, damage: cardsCopy.leakDamageGITLAB.text },
  OPENAI: { cost: 30_000, damage: cardsCopy.leakDamageOPENAI.text },
  ANTHROPIC: { cost: 30_000, damage: cardsCopy.leakDamageANTHROPIC.text },
  GOOGLE_AI: { cost: 20_000, damage: cardsCopy.leakDamageGOOGLE_AI.text },
  SLACK: { cost: 20_000, damage: cardsCopy.leakDamageSLACK.text },
  DISCORD: { cost: 15_000, damage: cardsCopy.leakDamageDISCORD.text },
  TELEGRAM: { cost: 15_000, damage: cardsCopy.leakDamageTELEGRAM.text },
  HUGGINGFACE: { cost: 15_000, damage: cardsCopy.leakDamageHUGGINGFACE.text },
  JWT: { cost: 15_000, damage: cardsCopy.leakDamageJWT.text },
  GENERIC: { cost: 10_000, damage: cardsCopy.leakDamageGENERIC.text },
  OTHER: { cost: 10_000, damage: cardsCopy.leakDamageOTHER.text },
}

const DEFAULT_IMPACT = { cost: 10_000, damage: cardsCopy.leakDamageOTHER.text }

function formatNtd(amount: number): string {
  return `NT$ ${formatCount(Math.min(amount, 9_999_000))}`
}

export function cardLeakData(l: Ok<CardsVM['LEAK']>): CardLeakData {
  const active = l.byType.filter((t) => t.count > 0)
  if (active.length > 0 && l.total > 0) {
    const scored = active
      .map((t) => {
        const impact = LEAK_IMPACT[t.code] ?? DEFAULT_IMPACT
        const cost = impact.cost * Math.min(t.count, 5)
        return { code: t.code, count: t.count, cost, damage: impact.damage }
      })
      .sort((a, b) => b.cost - a.cost || b.count - a.count)

    const totalCost = scored.reduce((s, r) => s + r.cost, 0)
    const top = scored.slice(0, 4)

    const sources: string[] = []
    if (l.bySource.pasted > 0)
      sources.push(fill(cardsCopy.leakSourcePasted.text, { count: formatCount(l.bySource.pasted) }))
    if (l.bySource.agentRead > 0)
      sources.push(
        fill(cardsCopy.leakSourceRead.text, { count: formatCount(l.bySource.agentRead) }),
      )
    if (l.bySource.shell > 0)
      sources.push(fill(cardsCopy.leakSourceShell.text, { count: formatCount(l.bySource.shell) }))

    const summary = [
      fill(cardsCopy.leakTotalSummary.text, { total: formatCount(l.total) }),
      ...sources.slice(0, 2),
    ].join(' · ')

    const altItems = top.slice(0, 3).map((t) =>
      fill(cardsCopy.leakCardItem.text, {
        count: formatCount(t.count),
        type: leakTypeLabel(t.code),
      }),
    )
    const altList = new Intl.ListFormat('zh-TW', { type: 'conjunction' }).format(altItems)

    return {
      kicker: cardsCopy.leakKickerRisk.text,
      totalCost: formatNtd(totalCost),
      summary,
      itemTitles: top.map((r) => `${leakTypeLabel(r.code)} × ${formatCount(r.count)}`),
      itemDamages: top.map((r) => r.damage),
      itemCosts: top.map((r) => formatNtd(r.cost)),
      harmless: l.maxLevel === 'MOSTLY_HARMLESS',
      alt: fill(cardsCopy.leakCardLine.text, { list: altList }),
    }
  }
  const safeLine = l.onlyExampleKeys
    ? cardsCopy.leakCardExampleOnly.text
    : cardsCopy.leakCardZero.text
  return {
    kicker: cardsCopy.leakKickerSafe.text,
    totalCost: 'NT$ 0',
    summary: safeLine,
    itemTitles: [],
    itemDamages: [],
    itemCosts: [],
    harmless: true,
    alt: safeLine,
  }
}

// -------------------------------------------------------------- the set

export type MainCardId = 'A' | 'B' | 'C' | 'CHAT' | 'LEAK'

export interface CardEntry<K extends CardKind = CardKind> {
  id: MainCardId
  template: CardTemplate<K>
  /** One spec per size: the scene is framed per size. */
  specs: Record<CardSize, CardSpec<K>>
  /** Alt text for the card image. */
  alt: string
  /**
   * A preview with sample data, for a card that needs an agent run: the page covers it with a
   * lock and offers no share or download. Absent on the person's own cards.
   */
  locked?: boolean
}

const SIZES: readonly CardSize[] = ['9x16', '4x5']

function entry<K extends CardKind>(
  id: MainCardId,
  kind: K,
  template: CardTemplate<K>,
  data: CardSpec['data'],
  input: SceneInputs,
  utmContent: string,
  alt: string,
): CardEntry<K> {
  const specs = Object.fromEntries(
    SIZES.map((size) => [
      size,
      {
        kind,
        scene: cardScene(kind === 'LEAK' ? 'LEAK' : (kind as 'A' | 'B' | 'C'), size, input),
        data,
        utmContent,
      } satisfies CardSpec<K>,
    ]),
  ) as Record<CardSize, CardSpec<K>>
  return { id, template, specs, alt }
}

/** One main card from its data: the person's own, or the preview sample when locked. */
function mainEntry(id: MainCardId, vm: ViewModel, input: SceneInputs, locked: boolean): CardEntry {
  const { A, B, C, CHAT, LEAK } = vm.cards
  const made = ((): CardEntry => {
    switch (id) {
      case 'CHAT': {
        const value = locked || !CHAT.ok ? PREVIEW.CHAT : CHAT.value
        const c = cardChatData(value)
        return entry(
          'CHAT',
          'C',
          cardCTemplate,
          toData(c),
          input,
          'card-chat',
          fill(cardsCopy.cardChatAlt.text, { ai: value.aiName, verdict: c.text ?? '' }),
        )
      }
      case 'C': {
        const c = cardCData(locked || !C.ok ? PREVIEW.C : C.value)
        const questions = locked || !C.ok ? PREVIEW.C.questions : C.value.questions
        return entry(
          'C',
          'C',
          cardCTemplate,
          toData(c),
          input,
          'card-c',
          fill(cardsCopy.cardCAlt.text, {
            questions: questions !== null ? formatCount(questions) : '',
            verdict: c.text ?? '',
          }),
        )
      }
      case 'B': {
        const value = locked || !B.ok ? PREVIEW.B : B.value
        const b = cardBData(value)
        const alt =
          value.basis === 'memory'
            ? fill(cardsCopy.cardBMemoryAlt.text, {
                ai: value.aiName ?? 'AI',
                code: b.code,
                nickname: b.name,
              })
            : fill(cardsCopy.cardBAlt.text, { code: b.code, nickname: b.name })
        return entry('B', 'B', cardBTemplate, toData(b), input, 'card-b', alt)
      }
      case 'A': {
        const a = cardAData(locked || !A.ok ? PREVIEW.A : A.value)
        const alt = fill(cardsCopy.cardAAlt.text, {
          commits: formatCount(a.commits),
          lang: a.langNames[0] ?? '',
        })
        return entry('A', 'A', cardATemplate, toData(a), input, 'card-a', alt)
      }
      case 'LEAK': {
        const l = cardLeakData(locked || !LEAK.ok ? PREVIEW.LEAK : LEAK.value)
        return entry('LEAK', 'LEAK', cardLeakTemplate, toData(l), input, 'card-leak', l.alt)
      }
    }
  })()
  return locked
    ? { ...made, locked, alt: fill(cardsCopy.lockedAlt.text, { card: made.alt }) }
    : made
}

/**
 * The card page's carousel, in storyboard order: C (the agent's verdict), the Chat card (the web
 * AI's verdict), B, A, then the Leak card (both findings and the 0-leak safe badge). Cards the person would have had with an agent follow as locked
 * previews with sample data (see `lockedCards`), so the first card is always a real one when
 * there is one.
 */
export function cardEntries(vm: ViewModel): CardEntry[] {
  const input = sceneInputs(vm)
  const order: readonly MainCardId[] = ['C', 'CHAT', 'B', 'A', 'LEAK']
  const locked = new Set(lockedCards(vm))
  const own = order.filter((id) => vm.cards[id].ok)
  return [
    ...own.map((id) => mainEntry(id, vm, input, false)),
    ...order.filter((id) => locked.has(id)).map((id) => mainEntry(id, vm, input, true)),
  ]
}
