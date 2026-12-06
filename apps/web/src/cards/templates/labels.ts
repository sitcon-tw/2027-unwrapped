import codesDict from '@unwrapped/codec/dict/codes.json' with { type: 'json' }
import { act1Copy } from '@unwrapped/content/copy/act1'
import { act2Copy } from '@unwrapped/content/copy/act2'
import { act3Copy } from '@unwrapped/content/copy/act3'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import angerCopy from '@unwrapped/content/data/anger-copy.json' with { type: 'json' }
import type {
  Act,
  CelebrityReason,
  CollabCode,
  LeakLevelCode,
  PersonaCode,
  RelationshipCode,
  RelationshipVM,
} from '@unwrapped/model'

import { fill, formatCount } from './format'

// Codes in the view-model -> display text. Sentences come from the copy deck;
// data labels (secret types) come from the codec dictionaries.

type Act1Key = keyof typeof act1Copy
type Act2Key = keyof typeof act2Copy

const REASON_KEYS: Record<CelebrityReason['feature'], { high: Act1Key; low: Act1Key }> = {
  night: { high: 'reasonNightHigh', low: 'reasonNightLow' },
  burst: { high: 'reasonBurstHigh', low: 'reasonBurstLow' },
  volume: { high: 'reasonVolumeHigh', low: 'reasonVolumeLow' },
  iterate: { high: 'reasonReviseHigh', low: 'reasonReviseLow' },
  breadth: { high: 'reasonBreadthHigh', low: 'reasonBreadthLow' },
  // collab runs solo (1) -> collaborative (5); the copy is phrased from "solo".
  collab: { high: 'reasonSoloLow', low: 'reasonSoloHigh' },
}

/** "都在深夜趕工" for a shared high night score. */
export function reasonText(r: Pick<CelebrityReason, 'feature' | 'direction'>): string {
  return act1Copy[REASON_KEYS[r.feature][r.direction]].text
}

const RELATION_KEYS: Record<RelationshipCode, Act1Key> = {
  SINGLE: 'relationSingle',
  STEADY: 'relationSteady',
  TRIANGLE: 'relationTriangle',
  LONG_DISTANCE: 'relationLongDistance',
  ON_AND_OFF: 'relationLingering',
  COMPLICATED: 'relationComplicated',
}

export function relationText(code: RelationshipCode): string {
  return act1Copy[RELATION_KEYS[code]].text
}

/** One-line evidence for Card A's relationship badge, e.g. "兩個 repo 輪流切，換了 84 次". */
export function relationEvidenceText(ev: RelationshipVM['evidence']): string {
  switch (ev.kind) {
    case 'created':
      return fill(act1Copy.relationSingleWhy.text, { count: formatCount(ev.count) })
    case 'top-repo-share':
      return fill(act1Copy.relationSteadyWhy.text, { pct: ev.pct })
    case 'switches':
      return fill(act1Copy.relationTriangleWhy.text, { count: formatCount(ev.count) })
    case 'languages':
      return fill(act1Copy.relationLongDistanceWhy.text, { count: formatCount(ev.count) })
    case 'revived':
      return fill(act1Copy.relationLingeringWhy.text, { count: formatCount(ev.count) })
    case 'reverts':
      return fill(act1Copy.relationComplicatedWhy.text, { revert: formatCount(ev.revert) })
  }
}

const COLLAB_KEYS: Record<CollabCode, Act2Key> = {
  OUTSOURCE: 'collabOutsource',
  SUPERVISOR: 'collabSupervise',
  PAIR: 'collabPair',
  APPRENTICE: 'collabApprentice',
  FIREFIGHTER: 'collabFirefight',
  PLANNER: 'collabPlan',
  RUBBER_DUCK: 'collabRubberDuck',
}

export function collabText(code: CollabCode): string {
  return act2Copy[COLLAB_KEYS[code]].text
}

const ANGER_KEYS = new Map(angerCopy.reasons.map((r) => [r.code, r.copyKey.replace(/^act2\./, '')]))

/** Copy for an anger reason code; null for OTHER or an unknown code (never shown). */
export function angerText(code: string): string | null {
  const key = ANGER_KEYS.get(code)
  if (!key || !(key in act2Copy)) return null
  return act2Copy[key as Act2Key].text
}

export function personaName(code: PersonaCode): string {
  return act2Copy[`type${code}Name`].text
}

export function personaLine(code: PersonaCode): string {
  return act2Copy[`type${code}Line`].text
}

const LEAK_LEVEL_KEYS: Record<LeakLevelCode, Act2Key> = {
  MOSTLY_HARMLESS: 'leakLevelHarmless',
  MILD: 'leakLevelCareful',
  DANGEROUS: 'leakLevelDanger',
  DONT_PANIC: 'leakLevelRotate',
}

export function leakLevelText(code: LeakLevelCode): string {
  return act2Copy[LEAK_LEVEL_KEYS[code]].text
}

const LEAK_LABELS = new Map(codesDict.leakType.entries.map((e) => [e.code, e.label]))

/** Dictionary label of a secret type, e.g. "AWS access key". */
export function leakTypeLabel(code: string): string {
  return LEAK_LABELS.get(code) ?? LEAK_LABELS.get('OTHER') ?? code
}

const ACT_NAMES: Record<Act, string | null> = {
  0: null,
  1: cardsCopy.frameAct1.text,
  2: cardsCopy.frameAct2.text,
  3: act3Copy.actName.text,
}

/** Act tag of a story share frame; the prologue has none (storyboard §0.4). */
export function actName(act: Act): string | null {
  return ACT_NAMES[act]
}
