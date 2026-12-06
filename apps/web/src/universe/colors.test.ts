import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { INK, VI_RGB } from './colors'

describe('VI_RGB', () => {
  it('matches the @theme colour tokens', () => {
    const css = readFileSync(join(import.meta.dirname, '../styles/theme.css'), 'utf8')
    for (const [name, rgb] of Object.entries(VI_RGB)) {
      const hex = new RegExp(`--color-${name}:\\s*#([0-9a-f]{6})`, 'i').exec(css)?.[1]
      expect(hex, name).toBeDefined()
      const expected = [0, 2, 4].map((i) => parseInt(hex!.slice(i, i + 2), 16))
      expect(rgb.map((v) => Math.round(v * 255))).toEqual(expected)
    }
  })
})

describe('INK', () => {
  it('is the --color-ink token, the floor the shader draws under text', () => {
    const css = readFileSync(join(import.meta.dirname, '../styles/theme.css'), 'utf8')
    const hex = /--color-ink:\s*#([0-9a-f]{6})/i.exec(css)?.[1]
    expect(hex).toBeDefined()
    const expected = [0, 2, 4].map((i) => parseInt(hex!.slice(i, i + 2), 16))
    expect(INK.map((v) => Math.round(v * 255))).toEqual(expected)
  })
})
