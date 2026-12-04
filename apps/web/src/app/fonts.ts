/** Families the app renders text with: the variable face, then static fallbacks. */
export const FONT_FAMILIES = ['Noto Sans TC Variable', 'Noto Sans TC'] as const

/**
 * Make sure the glyphs for `text` are downloaded and decoded at the given
 * weights before something is drawn or animated with them (story prepare(),
 * share-card export). Noto Sans TC ships as unicode-range slices, so the
 * browser only fetches the slices `text` needs.
 *
 * Resolves with the faces that loaded. Never rejects: a missing font must not
 * block a story; it just renders with the fallback.
 */
export async function ensureFonts(
  text: string,
  weights: readonly number[] = [400, 700, 900],
  families: readonly string[] = FONT_FAMILIES,
): Promise<FontFace[]> {
  if (typeof document === 'undefined' || !('fonts' in document)) return []
  const sample = text.length > 0 ? text : ' '
  const loads = weights.flatMap((weight) =>
    families.map((family) => document.fonts.load(`${weight} 1em "${family}"`, sample)),
  )
  const settled = await Promise.allSettled(loads)
  return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
}
