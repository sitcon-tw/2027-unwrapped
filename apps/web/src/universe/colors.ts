import type { ViColor } from '@unwrapped/model'

/** Linear-ish sRGB triple, 0..1. */
export type Rgb = readonly [number, number, number]

/**
 * The six VI colours as numbers for WebGL. Mirrors the `--color-*` tokens in
 * styles/theme.css (docs/brand/vi-spec.md, RGB edition); the test in
 * colors.test.ts fails if the two drift apart.
 */
export const VI_RGB: Record<ViColor, Rgb> = {
  navy: [21 / 255, 31 / 255, 65 / 255],
  orbit: [22 / 255, 139 / 255, 238 / 255],
  celestial: [163 / 255, 213 / 255, 255 / 255],
  lavender: [197 / 255, 181 / 255, 255 / 255],
  signal: [255 / 255, 130 / 255, 192 / 255],
  cream: [255 / 255, 243 / 255, 227 / 255],
}

export function rgbOf(color: ViColor): Rgb {
  return VI_RGB[color]
}

/**
 * The quiet floor: the key visual's violet-black space (#06030e), the `--color-ink` token
 * (styles/theme.css). Text and controls sit on it wherever the mask silences the universe.
 */
export const INK: Rgb = [6 / 255, 3 / 255, 14 / 255]
