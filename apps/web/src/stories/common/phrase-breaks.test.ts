import { describe, expect, it } from 'vitest'

import { phraseParts } from './phrase-breaks'

describe('phraseParts', () => {
  it('cuts after CJK punctuation, never at the end', () => {
    expect(phraseParts('你打開 agent，第一句話通常是……')).toEqual([
      '你打開 agent，',
      '第一句話通常是……',
    ])
    expect(phraseParts('最後一題沒有標準答案。你最想問的問題是什麼？')).toEqual([
      '最後一題沒有標準答案。',
      '你最想問的問題是什麼？',
    ])
  })

  it('keeps a pair of marks together (？」), and cuts after a closing mark', () => {
    expect(phraseParts('agent 問你：「要用哪個資料庫？」')).toEqual([
      'agent 問你：',
      '「要用哪個資料庫？」',
    ])
    expect(phraseParts('「修 bug」然後呢')).toEqual(['「修 bug」', '然後呢'])
  })

  it('leaves text without marks alone and always joins back', () => {
    expect(phraseParts('agent 一次就做對了')).toEqual(['agent 一次就做對了'])
    expect(phraseParts('')).toEqual([''])
    for (const t of ['a、b、c', '你，我，他。', '？」？」x'])
      expect(phraseParts(t).join('')).toBe(t)
  })
})
