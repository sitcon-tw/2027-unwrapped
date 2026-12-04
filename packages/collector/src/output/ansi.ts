// 24-bit colours from the VI palette (docs/brand/vi-spec.md). NO_COLOR turns them off.

export const PALETTE = {
  orbitBlue: [22, 139, 238],
  celestialBlue: [163, 213, 255],
  cosmicLavender: [197, 181, 255],
  signalPink: [255, 130, 193],
  starlightCream: [255, 243, 227],
} as const

export type Colour = keyof typeof PALETTE

export interface Painter {
  (colour: Colour, text: string): string
  enabled: boolean
}

export function painter(
  env: Readonly<Record<string, string | undefined>>,
  isTTY: boolean,
): Painter {
  const enabled =
    env.NO_COLOR === undefined && (env.FORCE_COLOR !== undefined || isTTY) && env.TERM !== 'dumb'
  const paint = ((colour: Colour, text: string) => {
    if (!enabled) return text
    const [r, g, b] = PALETTE[colour]
    return `\x1b[38;2;${r};${g};${b}m${text}\x1b[0m`
  }) as Painter
  paint.enabled = enabled
  return paint
}
