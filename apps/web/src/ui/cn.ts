import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// tailwind-merge must know the custom utilities in styles/theme.css so it never
// drops one as a "conflict" (e.g. type-display vs a font-* class).
const twMerge = extendTailwindMerge<'motion-preset' | 'motion-interaction' | 'text-halo'>({
  extend: {
    classGroups: {
      'text-halo': ['text-halo'],
      'motion-preset': [
        'motion-fade',
        'motion-pop',
        'motion-pop-centered',
        'motion-rise',
        'motion-sheet',
        'motion-sheet-backdrop',
        'motion-toast',
        'motion-tab-indicator',
        'progress-fill',
      ],
      'motion-interaction': ['motion-press', 'motion-state'],
    },
  },
})

/** Merge class names, letting later Tailwind classes win. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
