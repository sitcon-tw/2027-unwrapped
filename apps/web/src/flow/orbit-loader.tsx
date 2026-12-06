import { m, useReducedMotion } from 'motion/react'

import { ease } from '@/styles/motion'

const SIZE_CLASS = {
  sm: 'size-4',
  md: 'size-10',
} as const

/**
 * Minimal orbital waiting mark in the KV's starlight palette: a hairline ring with one orbiting
 * celestial point. Under reduced motion the ring stays still.
 */
export function OrbitLoader({ size = 'md' }: { size?: keyof typeof SIZE_CLASS }) {
  const reduced = useReducedMotion()
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center ${SIZE_CLASS[size]}`}
    >
      <svg viewBox="0 0 40 40" className="size-full overflow-visible" fill="none">
        <circle cx="20" cy="20" r="15" className="stroke-cream-line" strokeWidth="1.5" />
        <circle cx="20" cy="20" r="2.5" className="fill-cream-faint" />
      </svg>
      <m.svg
        viewBox="0 0 40 40"
        className="absolute inset-0 size-full overflow-visible"
        fill="none"
        animate={reduced ? undefined : { rotate: 360 }}
        transition={
          reduced ? undefined : { duration: 2.2, ease: ease.linear, repeat: Infinity }
        }
      >
        <path
          d="M 20 5 A 15 15 0 0 1 34.2 15.3"
          className="stroke-celestial"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <circle cx="20" cy="5" r="2.5" className="fill-cream" />
      </m.svg>
    </span>
  )
}
