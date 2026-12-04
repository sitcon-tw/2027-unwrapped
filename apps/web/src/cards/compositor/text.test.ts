import { describe, expect, it, vi } from 'vitest'

import {
  breakUnits,
  ELLIPSIS,
  fillSpacedText,
  graphemes,
  measurer,
  NO_LINE_END,
  NO_LINE_START,
  resetLetterSpacingCache,
  supportsLetterSpacing,
  wrapText,
} from './text'

/** Every grapheme is 10 px wide: a monospace CJK grid. */
const mono = (text: string) => graphemes(text).length * 10

describe('wrapText: 禁則 line breaking', () => {
  it('never starts a line with closing punctuation', () => {
    // 10 per line fits exactly "你很少問為什麼，但你" — the comma must not start line 2.
    const cases = [
      '你很少問為什麼，但你說不對的時候，通常是對的。',
      '一二三四五六七八九。十一',
      '一二三四五六七八九」十一',
    ]
    for (const text of cases) {
      for (const width of [40, 60, 90, 100, 120]) {
        const { lines } = wrapText(text, mono, { maxWidth: width })
        for (const line of lines.slice(1))
          expect(NO_LINE_START.has(graphemes(line)[0]!)).toBe(false)
        expect(lines.join('')).toBe(text)
      }
    }
  })

  it('never ends a line with an opening bracket', () => {
    const text = '他說一二三四五「六七八九十」對吧'
    for (const width of [40, 60, 70, 80, 100]) {
      const { lines } = wrapText(text, mono, { maxWidth: width })
      for (const line of lines.slice(0, -1))
        expect(NO_LINE_END.has(graphemes(line).at(-1)!)).toBe(false)
      expect(lines.join('')).toBe(text)
    }
  })

  it('lets a comma or full stop hang past the edge instead of pulling a character down', () => {
    // "一二三四五，" is 60 wide but its body is 50: it stays on one 50 px line.
    const { lines } = wrapText('一二三四五，六七', mono, { maxWidth: 50 })
    expect(lines).toEqual(['一二三四五，', '六七'])
  })

  it('pushes the previous character down when the punctuation cannot hang', () => {
    // 」 does not hang, so "五」" moves to the next line together.
    const { lines } = wrapText('一二三四五」六七', mono, { maxWidth: 50 })
    expect(lines[0]).toBe('一二三四')
    expect(lines[1]!.startsWith('五」')).toBe(true)
  })

  it('keeps Latin words whole and drops the space at a break', () => {
    const { lines } = wrapText('agent 的提議 Claude Code', mono, { maxWidth: 80 })
    expect(lines.every((l) => l === l.trim())).toBe(true)
    expect(lines.some((l) => l.includes('Claude'))).toBe(true)
    expect(lines.join(' ').replace(/\s+/g, ' ')).toContain('Claude')
  })

  it('splits a single unit wider than the line', () => {
    const { lines } = wrapText('supercalifragilistic', mono, { maxWidth: 50 })
    expect(lines.every((l) => mono(l) <= 50)).toBe(true)
    expect(lines.join('')).toBe('supercalifragilistic')
  })

  it('starts a new line at explicit newlines', () => {
    expect(wrapText('一二\n三四', mono, { maxWidth: 200 }).lines).toEqual(['一二', '三四'])
  })

  it('with clauseBreak, breaks after a comma when the line stays full enough', () => {
    const text = '你很少問為什麼，但你說不對的時候，通常是對的。'
    const greedy = wrapText(text, mono, { maxWidth: 130 }).lines
    // Greedy fills past the comma (exact cut depends on the word segmenter).
    expect(graphemes(greedy[0]!).length).toBeGreaterThan(9)
    const clause = wrapText(text, mono, { maxWidth: 130, clauseBreak: 0.4 }).lines
    expect(clause[0]).toBe('你很少問為什麼，')
    expect(clause.join('')).toBe(text)
    // Too short a head: stays greedy.
    expect(
      wrapText('一，二三四五六七八九十', mono, { maxWidth: 60, clauseBreak: 0.5 }).lines[0],
    ).toBe('一，二三四五')
  })

  it('glues opening brackets to the following word', () => {
    expect(
      breakUnits('說「好」').some(
        (u) => u.startsWith(String.fromCodePoint(0x300c)) && u.length > 1,
      ),
    ).toBe(true)
  })
})

describe('wrapText: truncation', () => {
  const long = '你很少問為什麼，但你說不對的時候，通常是對的。'.repeat(8)

  it('cuts over-long text at maxLines and ends with an ellipsis that fits', () => {
    const { lines, truncated } = wrapText(long, mono, { maxWidth: 120, maxLines: 3 })
    expect(truncated).toBe(true)
    expect(lines).toHaveLength(3)
    expect(lines[2]!.endsWith(ELLIPSIS)).toBe(true)
    expect(mono(lines[2]!)).toBeLessThanOrEqual(120)
  })

  it('does not leave punctuation right before the ellipsis', () => {
    for (const width of [70, 80, 90, 110, 130]) {
      const { lines } = wrapText(long, mono, { maxWidth: width, maxLines: 2 })
      const g = graphemes(lines[1]!)
      const before = g.at(-2)!
      expect(NO_LINE_END.has(before)).toBe(false)
      expect([String.fromCodePoint(0xff0c), String.fromCodePoint(0x3002)]).not.toContain(before)
    }
  })

  it('leaves short text alone', () => {
    expect(wrapText('一二三', mono, { maxWidth: 120, maxLines: 1 })).toEqual({
      lines: ['一二三'],
      truncated: false,
    })
  })

  it('caps the length of a huge untrusted string', () => {
    const { lines } = wrapText('x'.repeat(5000), mono, { maxWidth: 100, maxLines: 2 })
    expect(lines).toHaveLength(2)
  })
})

/** A 2D context stub: 10 px per character; letterSpacing optionally supported. */
function fakeCtx(native: boolean) {
  const calls: { text: string; x: number }[] = []
  const ctx: Record<string, unknown> = {
    textAlign: 'left',
    measureText: (t: string) => ({ width: Array.from(t).length * 10 }),
    fillText: (text: string, x: number) => calls.push({ text, x }),
  }
  if (native) {
    let ls = '0px'
    Object.defineProperty(ctx, 'letterSpacing', {
      get: () => ls,
      set: (v: string) => (ls = v),
      enumerable: true,
    })
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}

describe('letter spacing', () => {
  it('detects native support by writing and reading back', () => {
    expect(supportsLetterSpacing(fakeCtx(true).ctx)).toBe(true)
    expect(supportsLetterSpacing(fakeCtx(false).ctx)).toBe(false)
  })

  it('treats a property that ignores writes as unsupported', () => {
    const { ctx } = fakeCtx(false)
    Object.defineProperty(ctx, 'letterSpacing', {
      get: () => '0px',
      set: () => {},
      enumerable: true,
    })
    resetLetterSpacingCache(ctx)
    expect(supportsLetterSpacing(ctx)).toBe(false)
  })

  it('falls back to drawing grapheme by grapheme with manual advance', () => {
    const { ctx, calls } = fakeCtx(false)
    fillSpacedText(ctx, 'ab', 100, 0, 4)
    expect(calls).toEqual([
      { text: 'a', x: 100 },
      { text: 'b', x: 114 },
    ])
  })

  it('uses one native fillText when supported, and resets the property', () => {
    const { ctx, calls } = fakeCtx(true)
    fillSpacedText(ctx, 'ab', 100, 0, 4)
    expect(calls).toEqual([{ text: 'ab', x: 100 }])
    expect(ctx.letterSpacing).toBe('0px')
  })

  it('measures the same width with or without native support', () => {
    // The stub's native measureText ignores spacing, so make it honour it like browsers do.
    const nat = fakeCtx(true)
    const c = nat.ctx as unknown as {
      measureText: (t: string) => { width: number }
      letterSpacing: string
    }
    c.measureText = vi.fn((t: string) => ({
      width: Array.from(t).length * (10 + parseFloat(c.letterSpacing)),
    }))
    const manual = fakeCtx(false)
    expect(measurer(nat.ctx, 3)('一二三')).toBe(measurer(manual.ctx, 3)('一二三'))
  })
})
