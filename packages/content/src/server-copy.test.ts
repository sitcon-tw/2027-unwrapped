import { readFileSync, writeFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { buildServerCopy, serializeServerCopy } from './server-copy'

const path = new URL('../data/server-copy.json', import.meta.url)

describe('data/server-copy.json', () => {
  it('matches the copy deck (run export:server-copy to refresh)', () => {
    const expected = serializeServerCopy()
    if (process.env.UPDATE_SERVER_COPY === '1') writeFileSync(path, expected)
    expect(readFileSync(path, 'utf8')).toBe(expected)
  })

  it('has all 16 personas', () => {
    expect(Object.keys(buildServerCopy().personas)).toHaveLength(16)
  })
})
