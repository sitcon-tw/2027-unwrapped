import { act2Copy } from '@unwrapped/content/copy/act2'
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
  reasonText,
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

/** Short names for languages too long for a stat column; others are shown as is. */
const LANGUAGE_SHORT: Record<string, string> = {
  TypeScript: 'TS',
  JavaScript: 'JS',
  'Jupyter Notebook': 'Jupyter',
  'Objective-C': 'ObjC',
  PowerShell: 'PS',
}

export function cardAData(a: Ok<CardsVM['A']>): CardAData {
  return {
    name: a.celebrity.name,
    meta: `${a.celebrity.discipline} · ${a.celebrity.era}`,
    similarity: percent(a.similarity),
    reasons: a.reasons.slice(0, 2).map(reasonText),
    commits: a.commits,
    language: a.topLanguage
      ? `${LANGUAGE_SHORT[a.topLanguage.name] ?? a.topLanguage.name} ${percent(a.topLanguage.share)}%`
      : null,
    lateNight: percent(a.lateNight),
    relation: a.relationship ? relationText(a.relationship) : null,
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
  const anger = b.topAnger ? angerText(b.topAnger.code) : null
  const footnote = [
    b.selfMbti ? fill(cardsCopy.bMbti.text, { mbti: b.selfMbti }) : null,
    b.range ? fill(cardsCopy.bRange.text, rangeParts(b.range)) : null,
  ].filter((s): s is string => !!s)
  return {
    code: b.code,
    name: personaName(b.code),
    line: personaLine(b.code),
    axisLabels: [...left, ...right],
    axisValues: values,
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
    footnote: footnote.length ? footnote.join(' · ') : null,
    quiz: b.basis === 'quiz',
  }
}

// ---------------------------------------------------------------------- C

export function cardCData(c: Ok<CardsVM['C']>): CardCData {
  const url = campaignUrl('card-c')
  if (c.basis === 'quiz') {
    return {
      mode: 'quiz',
      tag: `${cardsCopy.tagQuestion.text} · ${cardsCopy.quizEdition.text}`,
      kicker: null,
      number: null,
      unit: null,
      whys: [],
      title: cardsCopy.cOwnQuestion.text,
      text: c.text,
      url,
    }
  }
  const agent = c.basis === 'agent'
  const whys = c.whys
  return {
    mode: c.basis,
    tag: agent ? cardsCopy.tagC.text : cardsCopy.tagQuestion.text,
    // With whys the number is questions asked; without an agent it is answers (commits).
    kicker:
      c.questions === null ? null : whys ? cardsCopy.cKicker.text : cardsCopy.cAnswersKicker.text,
    number: c.questions,
    unit:
      c.questions === null
        ? null
        : whys
          ? cardsCopy.cQuestionsUnit.text
          : cardsCopy.cAnswersUnit.text,
    whys: whys ? [percent(whys.why.share), whys.confirms, whys.overrides] : [],
    title:
      agent && c.agentName
        ? fill(cardsCopy.cFrom.text, { agent: c.agentName })
        : cardsCopy.cOwnQuestion.text,
    text: c.text,
    url,
  }
}

// ------------------------------------------------------------------- Leak

export function cardLeakData(
  l: Ok<CardsVM['LEAK']>,
  level: { code: Parameters<typeof leakLevelText>[0] } | null,
): CardLeakData {
  const items = l.byType.slice(0, 3).map((t) =>
    fill(cardsCopy.leakCardItem.text, {
      count: formatCount(t.count),
      type: leakTypeLabel(t.code),
    }),
  )
  // Locale list format joins with 、 and 和 (no hand-written CJK in code).
  const list = new Intl.ListFormat('zh-TW', { type: 'conjunction' }).format(items)
  return {
    line: fill(cardsCopy.leakCardLine.text, { list }),
    level: level ? leakLevelText(level.code) : null,
    harmless: level?.code === 'MOSTLY_HARMLESS',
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
 * optional Leak card when there are pasted findings.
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
          questions: c.number === null ? '' : formatCount(c.number),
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
        fill(cardsCopy.cardAAlt.text, { name: a.name, pct: a.similarity }),
      ),
    )
  }
  if (LEAK.ok && LEAK.value.byType.some((t) => t.count > 0)) {
    const harmless = vm['mostly-harmless']
    const l = cardLeakData(LEAK.value, harmless.ok ? { code: harmless.value.maxLevel } : null)
    out.push(entry('LEAK', 'LEAK', cardLeakTemplate, toData(l), input, 'card-leak', l.line))
  }
  return out
}
