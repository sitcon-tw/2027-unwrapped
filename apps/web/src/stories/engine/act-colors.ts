import type { Act } from '@unwrapped/model'

/*
 * Act colours (motion-grammar §8): prologue Starlight Cream, act 1 Celestial
 * Blue on text (Orbit Blue fills bars), act 2 Cosmic Lavender, act 3 Signal Pink. Static class maps so the
 * Tailwind scanner sees every class.
 */
export const actBgClass: Record<Act, string> = {
  0: 'bg-cream',
  1: 'bg-orbit',
  2: 'bg-lavender',
  3: 'bg-signal',
}

export const actTextClass: Record<Act, string> = {
  0: 'text-cream',
  1: 'text-celestial',
  2: 'text-lavender',
  3: 'text-signal',
}
