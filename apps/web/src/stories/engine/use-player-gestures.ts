import { animate, type MotionValue } from 'motion/react'
import { type RefObject, useEffect, useRef } from 'react'

import { scale as scaleToken, spring } from '@/styles/motion'

import {
  type Axis,
  dismissScale,
  gesture,
  isTextEntry,
  lockAxis,
  OWN_POINTER_SELECTOR,
  shouldDismiss,
  swipeOutcome,
  tapZone,
} from './gestures'

export interface GestureActions {
  back(): void
  forward(): void
  prevAct(): void
  nextAct(): void
  close(): void
  /** Long press: held >= 200ms (true) or released (false). */
  hold(on: boolean): void
  /** Long press >= 600ms hides the chrome; release shows it. */
  hideUi(on: boolean): void
  /** A swipe is following the finger. */
  drag(on: boolean): void
  /** True while the current story waits for an answer: forward taps belong to it. */
  waitingForAnswer(): boolean
  hasPrevAct(): boolean
  hasNextAct(): boolean
}

export interface GestureValues {
  /** Swipe-down: the whole player follows y and scale. */
  dismissY: MotionValue<number>
  dismissScale: MotionValue<number>
  /** Act swipe: the stage follows x. */
  swipeX: MotionValue<number>
}

interface Track {
  id: number
  x0: number
  y0: number
  t0: number
  lastX: number
  lastY: number
  lastT: number
  vx: number
  vy: number
  axis: Axis | null
  ownTarget: boolean
  held: boolean
  hidden: boolean
  timers: number[]
}

/** Resistance when there is no act to swipe to. */
const RUBBER = 0.3

/**
 * Pointer gestures on the player surface. Listeners are registered here (not
 * through React) so the ones that call preventDefault can be non-passive.
 * `touch-action: none`, no callout and no selection come from the
 * `touch-surface` utility on the element. Every gesture is off while a text
 * input has focus.
 */
export function usePlayerGestures(
  ref: RefObject<HTMLElement | null>,
  actions: GestureActions,
  values: GestureValues,
): void {
  const actionsRef = useRef(actions)
  useEffect(() => {
    actionsRef.current = actions
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let track: Track | null = null
    const { dismissY, dismissScale: dScale, swipeX } = values

    const clearTimers = (t: Track) => {
      t.timers.forEach((id) => window.clearTimeout(id))
      t.timers = []
    }

    const settle = () => {
      void animate(dismissY, 0, spring.gesture)
      void animate(dScale, 1, spring.gesture)
      void animate(swipeX, 0, spring.gesture)
    }

    const release = (t: Track) => {
      clearTimers(t)
      if (t.held) actionsRef.current.hold(false)
      if (t.hidden) actionsRef.current.hideUi(false)
      if (t.axis === 'dismiss' || t.axis === 'swipe') actionsRef.current.drag(false)
    }

    const onDown = (e: PointerEvent) => {
      if (track || !e.isPrimary) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (isTextEntry(document.activeElement)) return
      const target = e.target instanceof Element ? e.target : null
      const t: Track = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        t0: e.timeStamp,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: e.timeStamp,
        vx: 0,
        vy: 0,
        axis: null,
        ownTarget: !!target?.closest(OWN_POINTER_SELECTOR),
        held: false,
        hidden: false,
        timers: [],
      }
      t.timers.push(
        window.setTimeout(() => {
          if (track !== t || t.axis) return
          t.held = true
          actionsRef.current.hold(true)
        }, gesture.holdPauseMs),
        window.setTimeout(() => {
          if (track !== t || t.axis) return
          t.hidden = true
          actionsRef.current.hideUi(true)
        }, gesture.holdHideUiMs),
      )
      track = t
    }

    const onMove = (e: PointerEvent) => {
      const t = track
      if (!t || e.pointerId !== t.id) return
      const dt = e.timeStamp - t.lastT
      if (dt > 0) {
        t.vx = (e.clientX - t.lastX) / dt
        t.vy = (e.clientY - t.lastY) / dt
      }
      t.lastX = e.clientX
      t.lastY = e.clientY
      t.lastT = e.timeStamp
      const dx = e.clientX - t.x0
      const dy = e.clientY - t.y0
      const rect = el.getBoundingClientRect()
      if (t.axis === null) {
        // Drags that start on the story's own controls stay theirs.
        if (t.ownTarget) return
        t.axis = lockAxis(dx, dy, t.x0 - rect.left, rect.width)
        if (t.axis === null) return
        clearTimers(t)
        if (t.axis === 'dismiss' || t.axis === 'swipe') {
          try {
            el.setPointerCapture(t.id)
          } catch {
            // Synthetic or already-released pointers cannot be captured; dragging still works.
          }
          actionsRef.current.drag(true)
        }
      }
      if (t.axis === 'dismiss') {
        const y = Math.max(dy, 0)
        dismissY.set(y)
        dScale.set(dismissScale(y, rect.height, scaleToken.dismissTo))
      } else if (t.axis === 'swipe') {
        const can = dx < 0 ? actionsRef.current.hasNextAct() : actionsRef.current.hasPrevAct()
        swipeX.set(can ? dx : dx * RUBBER)
      }
    }

    const onUp = (e: PointerEvent) => {
      const t = track
      if (!t || e.pointerId !== t.id) return
      track = null
      release(t)
      const a = actionsRef.current
      const rect = el.getBoundingClientRect()
      const dx = e.clientX - t.x0
      const dy = e.clientY - t.y0
      if (t.axis === 'dismiss') {
        if (shouldDismiss(dy, t.vy)) {
          void animate(dismissY, rect.height, spring.gesture)
          a.close()
        } else settle()
        return
      }
      if (t.axis === 'swipe') {
        const outcome = swipeOutcome(dx, t.vx, rect.width)
        if (outcome === 1 && a.hasNextAct()) a.nextAct()
        else if (outcome === -1 && a.hasPrevAct()) a.prevAct()
        settle()
        return
      }
      // A long press only pauses; letting go never navigates.
      if (t.axis !== null || t.ownTarget || t.held) return
      if (e.timeStamp - t.t0 > gesture.tapMaxMs) return
      const zone = tapZone(t.x0 - rect.left, t.y0 - rect.top, rect.width, rect.height)
      if (zone === 'back') a.back()
      else if (zone === 'forward' && !a.waitingForAnswer()) a.forward()
    }

    const onCancel = (e: PointerEvent) => {
      const t = track
      if (!t || e.pointerId !== t.id) return
      track = null
      release(t)
      settle()
    }

    const prevent = (e: Event) => {
      if (isTextEntry(document.activeElement)) return
      e.preventDefault()
    }
    const onTouchMove = (e: TouchEvent) => {
      if (track?.axis === 'dismiss' || track?.axis === 'swipe') e.preventDefault()
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onCancel)
    el.addEventListener('contextmenu', prevent)
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      if (track) clearTimers(track)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('contextmenu', prevent)
      el.removeEventListener('touchmove', onTouchMove)
    }
  }, [ref, values])
}
