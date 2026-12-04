import { ensureFonts } from '@/app/fonts'

/** The variable face the app uses everywhere (loaded in app/main.tsx). */
export const VARIABLE_FAMILY = 'Noto Sans TC Variable'
/** Static instances from @fontsource/noto-sans-tc, for canvases that ignore variable weights. */
export const STATIC_FAMILY = 'Noto Sans TC'

/**
 * iOS WebKit draws a variable face on canvas at its default instance for some
 * weights, so 900 comes out as 400. On iOS the card uses static faces
 * (700 and 900 for display text, 400 for small print).
 */
export function prefersStaticFaces(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator,
): boolean {
  const ua = nav.userAgent
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)
}

let staticFaces: Promise<unknown> | null = null

/** Registers the static 400, 700 and 900 @font-face rules (slices load on demand). */
function loadStaticFaces(): Promise<unknown> {
  staticFaces ??= Promise.all([
    import('@fontsource/noto-sans-tc/400.css'),
    import('@fontsource/noto-sans-tc/700.css'),
    import('@fontsource/noto-sans-tc/900.css'),
  ]).catch(() => undefined)
  return staticFaces
}

export interface FontPlan {
  /** CSS font-family list for ctx.font. */
  family: string
  /** Weight actually drawn for a requested one (static faces snap to 400, 700, 900). */
  weight(w: number): number
}

const VARIABLE_PLAN: FontPlan = {
  family: `"${VARIABLE_FAMILY}", "${STATIC_FAMILY}", sans-serif`,
  weight: (w) => w,
}

const STATIC_PLAN: FontPlan = {
  family: `"${STATIC_FAMILY}", sans-serif`,
  weight: (w) => (w >= 800 ? 900 : w >= 600 ? 700 : 400),
}

/**
 * Picks the face for this device and waits until the glyphs for `text` are
 * ready at every weight, so nothing is drawn with a fallback font.
 */
export async function prepareFonts(
  text: string,
  weights: readonly number[],
  opts: { forceStatic?: boolean } = {},
): Promise<FontPlan> {
  const useStatic = opts.forceStatic ?? prefersStaticFaces()
  if (useStatic) {
    await loadStaticFaces()
    const plan = STATIC_PLAN
    await ensureFonts(text, [...new Set(weights.map((w) => plan.weight(w)))], [STATIC_FAMILY])
    return plan
  }
  await ensureFonts(text, [...new Set(weights)], [VARIABLE_FAMILY])
  return VARIABLE_PLAN
}

export function fontString(plan: FontPlan, weight: number, size: number): string {
  return `${plan.weight(weight)} ${size}px ${plan.family}`
}
