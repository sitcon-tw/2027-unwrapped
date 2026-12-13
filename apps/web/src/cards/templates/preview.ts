// Sample card data for the locked previews on /cards: what a card looks like for someone who
// did not run the collector with an agent. Made-up numbers in the shape of the full fixture, so
// the preview reads like a real card; the page lays a lock over it and never shares or saves it.

import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { CardsVM, ViewModel } from '@unwrapped/model'

import type { MainCardId } from './specs'

type Ok<S> = S extends { ok: true; value: infer V } ? V : never
type Axis = NonNullable<Ok<CardsVM['B']>['axes']>[number]

const axis = (
  key: 'energy' | 'detail' | 'tone' | 'process',
  letter: Axis['letter'],
  permille: number,
): Axis => ({
  axis: key,
  position: { kind: 'data', permille },
  letter,
  inputs: {},
  semantic: false,
})

export const PREVIEW: { [K in MainCardId]: Ok<CardsVM[K]> } = {
  A: {
    displayName: null,
    commits: 1337,
    activeDays: 214,
    linesChanged: 139590,
    longestStreak: 23,
    monthly: [4187, 5583, 8375, 6979, 9771, 8375, 11167, 12563, 15354, 18146, 23736, 15354],
    peakMonth: 11,
    peakWeekday: 3,
    lateNight: 580,
    languages: [
      { name: 'TypeScript', share: 480 },
      { name: 'Python', share: 170 },
      { name: 'Rust', share: 120 },
      { name: 'Go', share: 80 },
      { name: 'Shell', share: 50 },
    ],
    topLanguage: { name: 'TypeScript', share: 480 },
    techAge: {
      birthYear: 2006,
      culprits: [
        { kind: 'language', name: 'Python', born: 1991 },
        { kind: 'command', name: 'make', born: 1976 },
      ],
    },
    relationship: { code: 'TRIANGLE', evidence: { kind: 'switches', count: 57 } },
    topTypo: { typed: 'gti', intended: 'git', count: 31 },
    openSource: { tier: 'merged-pr', count: 24, topRepo: null },
  },
  B: {
    code: 'HDMI',
    basis: 'data',
    axes: [
      axis('energy', 'H', 584),
      axis('detail', 'D', 1000),
      axis('tone', 'M', 157),
      axis('process', 'I', 312),
    ],
    primaryAgent: 'Claude Code',
    charsTyped: 175680,
    sessions: 227,
    topAnger: { code: 'I_DIDNT_ASK', share: 340 },
    topCollab: { code: 'SUPERVISOR', share: 406 },
    range: null,
    aiName: null,
  },
  C: {
    questions: 1208,
    answers: 4213,
    whys: {
      questions: 1208,
      confirms: 23,
      overrides: 58,
      why: { count: 70, share: 58, source: 'semantic' },
    },
    longestLoop: 11,
    warmth: { thanks: 312, swears: 47 },
    agentName: 'Claude Code',
    text: cardsCopy.previewVerdict.text,
    basis: 'agent',
  },
  // Never locked (it needs a web AI's memory, not an agent run); the shape is here for the type.
  CHAT: {
    aiName: 'ChatGPT',
    text: cardsCopy.previewVerdict.text,
  },
  LEAK: {
    byType: [
      { code: 'OPENAI', count: 3 },
      { code: 'GITHUB', count: 2 },
      { code: 'AWS', count: 1 },
    ],
    bySource: { pasted: 7, agentRead: 14, shell: 2 },
    total: 23,
    onlyExampleKeys: false,
    maxLevel: 'DONT_PANIC',
  },
}

/**
 * The cards this person is missing only because there was no agent run, shown as locked
 * previews: B, C and the Leak card need agent data (B is not locked when a web AI's memory made
 * it; the Chat card needs that memory, not an agent, so it is never locked); A needs the collector's git data, so it is
 * locked only when nothing was collected at all (GitHub only). A card missing for any other
 * reason (too few commits, the Leak module off, an own question not written yet with a payload
 * in hand) stays hidden, as before: an agent would not fix those.
 */
export function lockedCards(vm: ViewModel): MainCardId[] {
  const { has } = vm.meta
  const { A, B, C, LEAK } = vm.cards
  const out: MainCardId[] = []
  if (!C.ok && !has.agent) out.push('C')
  if (!B.ok && !has.agent) out.push('B')
  if (!A.ok && !has.payload) out.push('A')
  if (!LEAK.ok && !has.agent) out.push('LEAK')
  return out
}
