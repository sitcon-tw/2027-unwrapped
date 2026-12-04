// 3×5 dot-matrix digits for the hidden 42s, and stroke glyphs for ASCII marks.

/** @type {Record<string, string[]>} */
export const DIGITS = {
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
  ':': ['.', '#', '.', '#', '.'],
  ' ': ['.', '.', '.', '.', '.'],
}

/**
 * Dot positions (in pitch units, top-left origin) for a string; lines split on \n.
 * @param {string} text
 * @returns {{ dots: number[][], cols: number, rows: number }}
 */
export function digitDots(text) {
  /** @type {number[][]} */
  const dots = []
  const lines = text.split('\n')
  let cols = 0
  lines.forEach((line, li) => {
    let cx = 0
    for (const ch of line) {
      const g = DIGITS[ch]
      if (!g) throw new Error(`No digit glyph for ${JSON.stringify(ch)}`)
      g.forEach((row, ry) => {
        ;[...row].forEach((c, rx) => {
          if (c === '#') dots.push([cx + rx, li * 6 + ry])
        })
      })
      cx += g[0].length + 1
    }
    cols = Math.max(cols, cx - 1)
  })
  return { dots, cols, rows: lines.length * 6 - 1 }
}

/**
 * ASCII glyphs as strokes in a unit box centred on 0 (x, y ∈ [-0.5, 0.5]).
 * Each glyph is a list of polylines.
 * @type {Record<string, number[][][]>}
 */
export const GLYPHS = {
  '<': [
    [
      [0.3, -0.4],
      [-0.3, 0],
      [0.3, 0.4],
    ],
  ],
  '>': [
    [
      [-0.3, -0.4],
      [0.3, 0],
      [-0.3, 0.4],
    ],
  ],
  '/': [
    [
      [0.3, -0.5],
      [-0.3, 0.5],
    ],
  ],
  '\\': [
    [
      [-0.3, -0.5],
      [0.3, 0.5],
    ],
  ],
  '=': [
    [
      [-0.35, -0.18],
      [0.35, -0.18],
    ],
    [
      [-0.35, 0.18],
      [0.35, 0.18],
    ],
  ],
  '+': [
    [
      [-0.35, 0],
      [0.35, 0],
    ],
    [
      [0, -0.35],
      [0, 0.35],
    ],
  ],
  '-': [
    [
      [-0.35, 0],
      [0.35, 0],
    ],
  ],
  '{': [
    [
      [0.25, -0.5],
      [0, -0.4],
      [0, -0.1],
      [-0.2, 0],
      [0, 0.1],
      [0, 0.4],
      [0.25, 0.5],
    ],
  ],
  '}': [
    [
      [-0.25, -0.5],
      [0, -0.4],
      [0, -0.1],
      [0.2, 0],
      [0, 0.1],
      [0, 0.4],
      [-0.25, 0.5],
    ],
  ],
  '*': [
    [
      [-0.3, -0.3],
      [0.3, 0.3],
    ],
    [
      [0.3, -0.3],
      [-0.3, 0.3],
    ],
    [
      [0, -0.4],
      [0, 0.4],
    ],
  ],
  0: [
    [
      [-0.25, -0.45],
      [0.25, -0.45],
      [0.25, 0.45],
      [-0.25, 0.45],
      [-0.25, -0.45],
    ],
  ],
  1: [
    [
      [-0.15, -0.3],
      [0.05, -0.45],
      [0.05, 0.45],
    ],
  ],
}
