import { describe, expect, it } from 'vitest'

import { looksLikeSecret } from './secrets'

describe('looksLikeSecret', () => {
  it.each([
    'AKIA' + 'ABCDEFGHIJKLMNOP',
    'ghp_' + 'a'.repeat(36),
    'github_pat_' + 'a'.repeat(30),
    'sk-' + 'a'.repeat(40),
    'sk-ant-' + 'api03-' + 'a'.repeat(30),
    'xoxb-' + '1234567890-abc',
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    '你把 gh​p_' + 'b'.repeat(36) + ' 貼給我了',
  ])('rejects %s', (text) => {
    expect(looksLikeSecret(text)).toBe(true)
  })

  it.each([
    '你很會問為什麼，但從不看文件',
    'sk- 是什麼？',
    'ask-me-anything',
    'git push 前總是猶豫三秒',
  ])('keeps ordinary prose: %s', (text) => {
    expect(looksLikeSecret(text)).toBe(false)
  })
})
