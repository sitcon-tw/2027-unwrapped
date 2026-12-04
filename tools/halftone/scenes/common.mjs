import { poly, rect, roundRect } from '../lib/geom.mjs'

/** Screen colour ramp: Celestial Blue leaves turning Starlight Cream at the hot centre. */
export const SCREEN = /** @type {[import('../lib/halftone.mjs').ColorName, number][]} */ ([
  ['celestial', 0],
  ['cream', 0.9],
])

/**
 * A laptop facing the viewer: lid frame (subject), keyboard deck (subject), glowing screen (glow).
 * The screen is the brightest region of every place illustration (brief §1).
 * @param {{ cx: number, base: number, w: number, open?: number, deckDepth?: number }} o
 * @returns {import('../lib/halftone.mjs').Shape[]}
 */
export function laptop({ cx, base, w, open = 0.62, deckDepth = 0.1 }) {
  const sh = w * open
  const bez = w * 0.035
  const top = base - sh - bez
  const deck = w * deckDepth
  return [
    {
      layer: 'subject',
      d: roundRect(cx - w / 2 - bez, top - bez, w + 2 * bez, sh + 2 * bez, bez),
      color: 'orbit',
      b: 0.36,
      noise: 0.04,
    },
    {
      layer: 'subject',
      d: poly([
        [cx - w / 2 - bez, base],
        [cx + w / 2 + bez, base],
        [cx + w / 2 + bez + deck * 0.9, base + deck],
        [cx - w / 2 - bez - deck * 0.9, base + deck],
      ]),
      color: 'orbit',
      b: ['linear', 0, base, 0, base + deck, 0.62, 0.42],
      noise: 0.04,
    },
    {
      layer: 'glow',
      d: rect(cx - w / 2, top, w, sh),
      color: SCREEN,
      b: ['radial', cx, top + sh * 0.45, w * 0.75, 1, 0.8],
      noise: 0.06,
      angle: 0,
      lit: false,
    },
  ]
}

export const PLACE_VIGNETTE = { cx: 540, cy: 540, r0: 440, r1: 660 }
export const PLACE_NEBULA = { scale: 7, amount: 0.12 }
