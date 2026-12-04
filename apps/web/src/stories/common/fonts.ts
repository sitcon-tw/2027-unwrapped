import { ensureFonts } from '@/app'

/**
 * `prepare()` helper: load the glyphs a story will draw (interpolated text
 * included) at the weights stories use, so nothing pops in mid-animation.
 * Never rejects.
 */
export async function preloadStoryText(texts: readonly (string | null | undefined)[]) {
  const text = texts.filter((t): t is string => typeof t === 'string' && t.length > 0).join('')
  // Digits for count-ups, whatever the final value.
  await ensureFonts(`${text}0123456789,:%`, [400, 700, 900])
}
