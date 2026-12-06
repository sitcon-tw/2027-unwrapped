// Commit-word counters from data/commit-words.json (A4a), shared by the collector (local
// `git log` subjects) and the web app (subjects read from GitHub). Only the counts leave the
// caller; the subject text is never stored.

import commitWords from '../data/commit-words.json' with { type: 'json' }

export interface CommitWordMatcher {
  fix(subject: string): boolean
  revert(subject: string): boolean
}

interface Word {
  word: string
  lang: string
  category: string
}

const words = commitWords.words as readonly Word[]
const REVERT_EN = new Set(['revert', 'reverted'])
const REVERT_ZH = ['還原', '回滾', '回退']

const fixEn = new Set(
  words
    .filter((w) => w.category === 'fix' && w.lang === 'en' && !REVERT_EN.has(w.word))
    .map((w) => w.word),
)
const fixZh = words.filter((w) => w.category === 'fix' && w.lang !== 'en').map((w) => w.word)

function normalize(subject: string): { tokens: string[]; text: string } {
  const text = subject.normalize('NFKC').toLowerCase()
  return { tokens: text.split(/[^a-z0-9]+/).filter(Boolean), text }
}

export const commitWordMatcher: CommitWordMatcher = {
  fix(subject) {
    const { tokens, text } = normalize(subject)
    return tokens.some((t) => fixEn.has(t)) || fixZh.some((w) => text.includes(w))
  },
  revert(subject) {
    if (subject.startsWith('Revert "')) return true
    const { tokens, text } = normalize(subject)
    return tokens.some((t) => REVERT_EN.has(t)) || REVERT_ZH.some((w) => text.includes(w))
  },
}
