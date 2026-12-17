import { MotionConfig } from 'motion/react'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'

type ReducedMotionState = {
  /** True when motion should collapse to crossfades. */
  reduced: boolean
  /** Force reduced motion on (lab toggle, tests) or turn it off with null. */
  setOverride: (value: boolean | null) => void
}

const ReducedMotionContext = createContext<ReducedMotionState | null>(null)

declare global {
  interface Window {
    /** Set by e2e init scripts to start with reduced motion forced on. */
    __reducedMotion?: boolean
  }
}

function initialOverride(): boolean | null {
  return typeof window !== 'undefined' && window.__reducedMotion === true ? true : null
}

/**
 * The OS / browser `prefers-reduced-motion` preference is ignored on purpose: the
 * full motion is always played. /lab and tests can still force reduced motion, and
 * this keeps three consumers in step: React (this context), Motion (MotionConfig)
 * and CSS (`data-reduced-motion` on <html>, read by motion.css).
 */
export function ReducedMotionProvider({ children }: { children: ReactNode }) {
  const [override, setOverride] = useState<boolean | null>(initialOverride)
  const reduced = override ?? false

  useEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-reduced-motion', reduced)
    return () => root.removeAttribute('data-reduced-motion')
  }, [reduced])

  const value = useMemo(() => ({ reduced, setOverride }), [reduced])

  return (
    <ReducedMotionContext.Provider value={value}>
      <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>{children}</MotionConfig>
    </ReducedMotionContext.Provider>
  )
}

function useReducedMotionState(): ReducedMotionState {
  const state = useContext(ReducedMotionContext)
  if (!state) throw new Error('useReducedMotion needs <ReducedMotionProvider> (see AppProviders)')
  return state
}

/** True only when an override (lab toggle, tests) forces reduced motion. */
export function useReducedMotion(): boolean {
  return useReducedMotionState().reduced
}

/** Read and force the reduced-motion state. For /lab and tests. */
export function useReducedMotionControl(): ReducedMotionState {
  return useReducedMotionState()
}
