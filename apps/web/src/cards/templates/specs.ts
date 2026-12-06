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
import type { CardGroupData } from './card-group'
import type { CardLeakData } from './card-leak'
import { cardLeakTemplate } from './card-leak'
import { toData } from './data'
import { fill, formatCount, percent, rangeParts } from './format'
import {
  angerText,
  collabText,
  leakLevelText,
  leakTypeLabel,
  personaLine,
  personaName,
  relationEvidenceText,
  relationText,
} from './labels'
import { cardScene, type SceneInputs, sceneInputs } from './scenes'

// ViewModel -> what each card draws. All text is resolved here so the
// templates only lay out; card data stays plain JSON (CardSpec.data).

type Ok<S> = S extends { ok: true; value: infer V } ? V : never

/** Campaign URL on the cards (QR on C): no personal data, only which card. */
export function campaignUrl(utmContent: string): string {
  const q = new URLSearchParams({
    utm_source: 'unwrapped',
    utm_medium: 'card',
    utm_content: utmContent,
  })
  return `https://${cardsCopy.url.text}?${q.toString()}`
}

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

/** 0..1 from the low letter to the high letter; quiz steps at 125/375/625/875‰. */
export function axisFraction(a: AxisVM): number {
  const p = a.position
  const permille = p.kind === 'data' ? p.permille : 125 + 250 * p.highVotes
  return Math.min(1, Math.max(0, permille / 1000))
}

export function cardBData(b: Ok<CardsVM['B']>): CardBData {
  const left: string[] = []
  const right: string[] = []
  const values: number[] = []
  for (const a of b.axes) {
    const poles = POLES[a.axis]
    const high = a.letter === poles.highLetter
    left.push(high ? poles.high : poles.low)
    right.push(high ? poles.low : poles.high)
    const f = axisFraction(a)
    values.push(high ? 1 - f : f)
  }

  let kicker: string = cardsCopy.bKicker.text
  let contrast = false
  if (b.selfMbti) {
    kicker = fill(cardsCopy.bKickerMbti.text, { mbti: b.selfMbti })
    contrast = true
  } else if (b.quizCode) {
    kicker = fill(cardsCopy.bKickerQuizDiff.text, { quiz: b.quizCode })
    contrast = true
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
  const footnote = b.range ? fill(cardsCopy.bRange.text, rangeParts(b.range)) : null
  return {
    kicker,
    contrast,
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
    quiz: b.basis === 'quiz',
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
  if (c.basis === 'quiz') {
    return {
      mode: 'quiz',
      tag: `${cardsCopy.tagQuestion.text} · ${cardsCopy.quizEdition.text}`,
      title: cardsCopy.cOwnQuestion.text,
      text: c.text,
      statValues: [],
      statUnits: [],
      statLabels: [],
      warmthLine: null,
      invite: cardsCopy.cInvite.text,
      url,
    }
  }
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

  const invite =
    c.answers !== null && c.answers > 0
      ? fill(cardsCopy.cInviteWithAnswers.text, { answers: formatCount(c.answers) })
      : cardsCopy.cInvite.text

  return {
    mode: c.basis,
    tag: agent ? cardsCopy.tagC.text : cardsCopy.tagQuestion.text,
    title,
    text: c.text,
    statValues,
    statUnits,
    statLabels,
    warmthLine: agent ? warmthLineOf(c.warmth) : null,
    invite,
    url,
  }
}

// ------------------------------------------------------------------- Leak

export function cardLeakData(l: Ok<CardsVM['LEAK']>): CardLeakData {
  if (l.byType.some((t) => t.count > 0)) {
    const items = l.byType
      .filter((t) => t.count > 0)
      .slice(0, 3)
      .map((t) =>
        fill(cardsCopy.leakCardItem.text, {
          count: formatCount(t.count),
          type: leakTypeLabel(t.code),
        }),
      )
    const list = new Intl.ListFormat('zh-TW', { type: 'conjunction' }).format(items)
    return {
      line: fill(cardsCopy.leakCardLine.text, { list }),
      level: leakLevelText(l.maxLevel),
      harmless: l.maxLevel === 'MOSTLY_HARMLESS',
    }
  }
  return {
    line: l.onlyExampleKeys ? cardsCopy.leakCardExampleOnly.text : cardsCopy.leakCardZero.text,
    level: cardsCopy.leakCardSafeBadge.text,
    harmless: true,
  }
}

// ------------------------------------------------------------------ Group

/** For C7: a group card spec from the group API's numbers. */
export function groupCardSpec(
  data: CardGroupData,
  scene: Pick<SceneInputs, 'seed'> & Partial<SceneInputs>,
  size: CardSize = '9x16',
): CardSpec<'GROUP'> {
  return {
    kind: 'GROUP',
    scene: cardScene('GROUP', size, {
      seed: scene.seed,
      commits: scene.commits ?? data.commits,
      questions: null,
      agents: scene.agents ?? 2,
    }),
    data: toData(data),
    utmContent: 'card-group',
  }
}

// -------------------------------------------------------------- the set

export type MainCardId = 'A' | 'B' | 'C' | 'LEAK'

export interface CardEntry<K extends CardKind = CardKind> {
  id: MainCardId
  template: CardTemplate<K>
  /** One spec per size: the scene is framed per size. */
  specs: Record<CardSize, CardSpec<K>>
  /** Alt text for the card image. */
  alt: string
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

/**
 * The card page's carousel, in storyboard order: C, B, A (quiz users: B, C), then the
 * Leak card (both findings and the 0-leak safe badge).
 */
export function cardEntries(vm: ViewModel): CardEntry[] {
  const input = sceneInputs(vm)
  const { A, B, C, LEAK } = vm.cards
  const out: CardEntry[] = []
  const quizOnly = !vm.meta.has.payload

  const c = C.ok ? cardCData(C.value) : null
  const cEntry = c
    ? entry(
        'C',
        'C',
        cardCTemplate,
        toData(c),
        input,
        'card-c',
        fill(cardsCopy.cardCAlt.text, {
          questions: C.ok && C.value.questions !== null ? formatCount(C.value.questions) : '',
          verdict: c.text ?? '',
        }),
      )
    : null
  const b = B.ok ? cardBData(B.value) : null
  const bEntry = b
    ? entry(
        'B',
        'B',
        cardBTemplate,
        toData(b),
        input,
        'card-b',
        fill(cardsCopy.cardBAlt.text, { code: b.code, nickname: b.name }),
      )
    : null

  if (quizOnly) {
    if (bEntry) out.push(bEntry)
    if (cEntry) out.push(cEntry)
  } else {
    if (cEntry) out.push(cEntry)
    if (bEntry) out.push(bEntry)
  }
  if (A.ok) {
    const a = cardAData(A.value)
    out.push(
      entry(
        'A',
        'A',
        cardATemplate,
        toData(a),
        input,
        'card-a',
        fill(cardsCopy.cardAAlt.text, {
          commits: formatCount(a.commits),
          lang: a.langNames[0] ?? '',
        }),
      ),
    )
  }
  if (LEAK.ok) {
    const l = cardLeakData(LEAK.value)
    out.push(entry('LEAK', 'LEAK', cardLeakTemplate, toData(l), input, 'card-leak', l.line))
  }
  return out
}
