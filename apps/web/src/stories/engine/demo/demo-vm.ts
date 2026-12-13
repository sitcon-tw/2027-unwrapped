/**
 * Demo ViewModel for /lab/stories. There is no payload → ViewModel builder
 * yet (B3), so this is written by hand. Every value is taken from the A0
 * `full` fixture (packages/model/fixtures/full/payload.json and
 * expected-notes.md); sections the three demo stories do not read are marked
 * missing. `satisfies ViewModel` makes any contract change break this file.
 */
import type { ViewModel } from '@unwrapped/model'

const unused = { ok: false, reason: 'not-started' } as const

export const demoViewModel = {
  meta: {
    displayName: 'nat1an',
    seed: 2026,
    verdictAgent: null,
    ranges: [],
    agentRange: null,
    nonceMismatch: false,
    has: {
      payload: true,
      git: true,
      agent: true,
      shell: true,
      semantic: true,
      leaks: true,
      github: true,
      memory: false,
    },
    // full: 4,213 answers (3,500 Claude Code + 713 Codex).
    answers: { count: 4213, source: 'agent' },
  },
  'prologue-computing': unused,
  'first-answer': unused,
  'month-guess': unused,
  // full payload git 0, 1, 2, 3, 6: 1,337 commits on 214 days, +98,213 / -41,377,
  // 42nd commit 2026-02-03 01:42 +08:00.
  'year-in-answers': {
    ok: true,
    value: {
      commits: 1337,
      source: 'git',
      activeDays: 214,
      linesAdded: 98213,
      linesDeleted: 41377,
      commit42: { at: 1770054120, offset: 480, date: '2026-02-03', hour: 1, minute: 42 },
      message42: null,
      githubContributions: null,
      curve: null,
      trend: null,
    },
  },
  // full payload git 7, 8 with names from packages/codec/dict/languages.json.
  'universe-composition': {
    ok: true,
    value: {
      planets: [
        { languageId: 1, key: 'typescript', name: 'TypeScript', share: 480 },
        { languageId: 3, key: 'python', name: 'Python', share: 170 },
        { languageId: 4, key: 'rust', name: 'Rust', share: 120 },
        { languageId: 5, key: 'go', name: 'Go', share: 80 },
        { languageId: 35, key: 'shell', name: 'Shell', share: 50 },
        { languageId: 39, key: 'css', name: 'CSS', share: 40 },
        { languageId: 44, key: 'markdown', name: 'Markdown', share: 30 },
      ],
      languageCount: 7,
      babelFish: true,
      newLanguages: [],
    },
  },
  'tech-age': unused,
  'top-project': unused,
  'answer-journeys': unused,
  'command-playlist': unused,
  'open-source': unused,
  'time-machine': unused,
  'celebrity-match': unused,
  'agent-lineup': unused,
  // full payload semantic 0 (percent → permille), codes from packages/codec/dict/codes.json.
  'anger-reasons': {
    ok: true,
    value: {
      reasons: [
        { code: 'I_DIDNT_ASK', id: 1, share: 340, count: 34 },
        { code: 'STILL_BROKEN', id: 3, share: 210, count: 21 },
        { code: 'SAME_MISTAKE', id: 4, share: 150, count: 15 },
        { code: 'MISUNDERSTOOD', id: 2, share: 120, count: 12 },
      ],
      peak: null,
      cross: [],
      longestLoop: 11,
      loopAt: null,
      sampleSize: 100,
      quote: null,
      warmth: null,
    },
  },
  'collab-styles': unused,
  'mostly-harmless': unused,
  'agent-persona': unused,
  'universe-twin': unused,
  'memory-portrait': unused,
  'memory-topics': unused,
  'memory-ritual': unused,
  'memory-moments': unused,
  'memory-blindspot': unused,
  'memory-arc': unused,
  'memory-group-chat': unused,
  'memory-persona': unused,
  'memory-verdict': unused,
  'memory-unasked': unused,
  'three-whys': unused,
  'agent-verdict': unused,
  'bring-your-question': unused,
  credits: unused,
  cards: { A: unused, B: unused, C: unused, CHAT: unused, LEAK: unused },
} satisfies ViewModel
