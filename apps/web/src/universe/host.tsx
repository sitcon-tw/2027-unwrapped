// The one universe of the app: a single full-viewport canvas, created once in the root route
// and kept for the whole visit. Routes never mount their own canvas; they drive this one
// through useUniverse(), so route changes (/ -> /start -> /story) never cut the background.

import type { UniverseScene } from '@unwrapped/model'
import { useEffect, useRef, useSyncExternalStore } from 'react'

import { useReducedMotion } from '@/app/reduced-motion'

import type { DimRect } from './gl-core'
import { LegibleRegistry } from './legible'
import { createUniverseRenderer, type HalftoneUniverse } from './renderer'
import { DEFAULT_SCENE_DURATION } from './tween'

/** A body whose screen position a page may ask for (same shape as the renderer's SceneBody). */
export type UniverseBody = { kind: 'planet'; index: number } | { kind: 'blackHole' }

/** Box in viewport CSS px, origin top-left. */
export interface UniverseScreenRect {
  x: number
  y: number
  width: number
  height: number
}

export interface UniverseHandle {
  /** True once the renderer exists (false in environments without a canvas context). */
  ready: boolean
  /** Tween to a scene; duration defaults to duration.scene. Queued until ready. */
  setScene: (scene: UniverseScene, opts?: { duration?: number }) => void
  setLitRatio: (ratio: number) => void
  setDimRects: (rects: readonly DimRect[]) => void
  /** Where a body will sit once the current tween lands; null when absent or unsupported. */
  bodyScreenRect: (body: UniverseBody) => UniverseScreenRect | null
  renderOffscreen: (scene: UniverseScene, width: number, height: number) => Promise<ImageBitmap>
  pause: () => void
  resume: () => void
}

/**
 * First frame before any page asks for a scene: the galaxy seen from far away, nothing lit yet
 * (the entry flow's opening frame, storyboard F1).
 */
export const HOST_FIRST_SCENE: UniverseScene = {
  camera: { center: { x: 0, y: 0.55 }, zoom: 0.62, rotation: 0 },
  nebula: [
    { center: { x: 0, y: -0.9 }, radius: 0.9, intensity: 0.55, color: 'orbit' },
    { center: { x: 0.5, y: -0.6 }, radius: 0.5, intensity: 0.45, color: 'lavender' },
    { center: { x: -0.6, y: -1.2 }, radius: 0.6, intensity: 0.3, color: 'celestial' },
    // A far wisp of Signal Pink, as at the edge of the key visual's swirl.
    { center: { x: 0.95, y: -1.25 }, radius: 0.32, intensity: 0.3, color: 'signal' },
  ],
  planets: [],
  // Wide orbits round the galaxy that sweep past the frame, as in the key visual.
  orbits: { count: 3, tilt: 66, center: { x: 0, y: -0.9 }, radius: 1.25 },
  blackHole: { center: { x: 0, y: -0.9 }, radius: 0 },
  particles: 900,
  litRatio: 0,
  focus: { target: 'overview' },
  vortexSpeed: 0.4,
  palette: { base: 'navy', primary: 'orbit', secondary: 'celestial', accent: 'cream' },
  seed: 422026,
  mark042: { orbit: 1, angle: 42 },
}

type BodyAware = HalftoneUniverse & {
  bodyScreenRect?: (body: UniverseBody) => UniverseScreenRect | null
}

// ---------------------------------------------------------------------------
// Module-level host state: one renderer for the app lifetime.

let renderer: BodyAware | null = null
let canvasEl: HTMLCanvasElement | null = null
/** Quiet zones from the DOM (data-legible, FlowFrame), fed to the renderer's mask. */
let registry: LegibleRegistry | null = null
/** Last scene asked for, applied when the renderer appears (or kept as its first scene). */
let pendingScene: UniverseScene | null = null
let lastScene: UniverseScene = HOST_FIRST_SCENE
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const isReady = () => renderer !== null

const handle: Omit<UniverseHandle, 'ready'> = {
  setScene(scene, opts) {
    lastScene = scene
    if (!renderer) {
      pendingScene = scene
      return
    }
    renderer.setScene(scene, { duration: opts?.duration ?? DEFAULT_SCENE_DURATION })
  },
  setLitRatio(ratio) {
    renderer?.setLitRatio(ratio)
  },
  setDimRects(rects) {
    renderer?.setDimRects(rects)
  },
  bodyScreenRect(body) {
    if (!renderer || typeof renderer.bodyScreenRect !== 'function') return null
    const rect = renderer.bodyScreenRect(body)
    const box = canvasEl?.getBoundingClientRect()
    if (!rect || !box) return null
    return { ...rect, x: rect.x + box.left, y: rect.y + box.top }
  },
  renderOffscreen(scene, width, height) {
    if (!renderer) return Promise.reject(new Error('Universe not ready'))
    return renderer.renderOffscreen(scene, width, height)
  },
  pause() {
    renderer?.pause()
  },
  resume() {
    renderer?.resume()
  },
}

/** The scene most recently asked for (tests, and pages that want to continue from it). */
export function currentUniverseScene(): UniverseScene {
  return lastScene
}

/** Drive the app's universe. Safe to call before the host has created its renderer. */
export function useUniverse(): UniverseHandle {
  const ready = useSyncExternalStore(subscribe, isReady, isReady)
  return { ready, ...handle }
}

/** Run `fn` in an idle slot (soon: at most UNIVERSE_START_MS later), or a task where unsupported. */
function afterFirstCommit(fn: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(fn, { timeout: UNIVERSE_START_MS })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(fn, 0)
  return () => clearTimeout(id)
}

/** Longest the universe waits for an idle slot after the first commit. */
const UNIVERSE_START_MS = 500

/**
 * The full-viewport canvas behind all route content. Mount exactly once, in the root route.
 * The renderer is created on first mount and kept until the page unloads.
 */
export function UniverseHost() {
  const ref = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useReducedMotion()
  const reduced = useRef(reducedMotion)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || renderer) return
    canvasEl = canvas
    const start = () => {
      if (renderer || canvasEl !== canvas) return
      const first = pendingScene ?? lastScene
      pendingScene = null
      try {
        renderer = createUniverseRenderer(canvas, { scene: first, reducedMotion: reduced.current })
      } catch (error) {
        // No universe is a degraded page, not a broken one.
        console.error('[universe] unavailable', error)
        renderer = null
        return
      }
      // Tests and audits read which path is drawing (webgl2, or the canvas2d fallback).
      canvas.dataset.universeMode = renderer.stats.mode
      const target = renderer
      registry = new LegibleRegistry((targets, columns) => target.setQuietZones(targets, columns))
      registry.start()
      emit()
    }
    // WebGL setup (context, shader compile) is its own task after the page's first commit (P3):
    // in the commit it made the first page's frame a long task.
    const cancelStart = afterFirstCommit(start)
    // Kept for the app lifetime: the root route never unmounts outside tests/HMR.
    return () => {
      cancelStart()
      registry?.stop()
      registry = null
      renderer?.dispose()
      renderer = null
      canvasEl = null
      emit()
    }
  }, [])

  useEffect(() => {
    reduced.current = reducedMotion
    renderer?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  return (
    <canvas
      ref={ref}
      className="pointer-events-none fixed inset-0 -z-10 h-dvh w-full"
      aria-hidden="true"
      data-universe
    />
  )
}

/** Test hook: forget the renderer, as a reload would. */
export function resetUniverseHostForTests(): void {
  registry?.stop()
  registry = null
  renderer?.dispose()
  renderer = null
  canvasEl = null
  pendingScene = null
  lastScene = HOST_FIRST_SCENE
  emit()
}
