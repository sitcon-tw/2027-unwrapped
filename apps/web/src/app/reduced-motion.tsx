import { MotionConfig } from 'motion/react'
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function getSnapshot(): boolean {
  return window.matchMedia(QUERY).matches
}

function getServerSnapshot(): boolean {
  return false
}

type ReducedMotionState = {
  /** True when motion should collapse to crossfades. */
  reduced: boolean
  /** The OS / browser preference alone. */
  systemReduced: boolean
  /** Force a value (lab toggle, tests) or follow the system with null. */
  setOverride: (value: boolean | null) => void
}

const ReducedMotionContext = createContext<ReducedMotionState | null>(null)

/**
 * Tracks `prefers-reduced-motion`, lets /lab and tests force it, and keeps
 * three consumers in step: React (this context), Motion (MotionConfig) and
 * CSS (`data-reduced-motion` on <html>, read by motion.css).
 */
export function ReducedMotionProvider({ children }: { children: ReactNode }) {
  const systemReduced = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [override, setOverride] = useState<boolean | null>(null)
  const reduced = override ?? systemReduced

  useEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-reduced-motion', reduced)
    return () => root.removeAttribute('data-reduced-motion')
  }, [reduced])

  const value = useMemo(() => ({ reduced, systemReduced, setOverride }), [reduced, systemReduced])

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

/** True when the user (or an override) asks for reduced motion. */
export function useReducedMotion(): boolean {
  return useReducedMotionState().reduced
}

/** Read and force the reduced-motion state. For /lab and tests. */
export function useReducedMotionControl(): ReducedMotionState {
  return useReducedMotionState()
}
