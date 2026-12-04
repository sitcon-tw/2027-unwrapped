import { universe as universeMotion } from '@/styles/motion'

/** Reduced-motion scene change: duration.crossfade, linear (motion-grammar §9). */
export const CROSSFADE_MS: number = universeMotion.reduced.duration

/**
 * Crossfades two stills under reduced motion without a render loop. After
 * every still the canvas is copied into a 2D snapshot. When the scene changes,
 * the snapshot (the old still) goes into an overlay canvas stacked on top of
 * the universe canvas, the new still is drawn underneath, and the overlay's
 * opacity animates from 1 to 0 on the compositor. Nothing waits for the
 * animation's end event.
 */
export class StillCrossfader {
  private readonly canvas: HTMLCanvasElement
  private snapshot: HTMLCanvasElement | null = null
  private overlay: HTMLCanvasElement | null = null
  private animation: Animation | null = null
  private hasSnapshot = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }

  /** Copy the still that was just drawn. Must run in the same task as the draw. */
  capture(): void {
    if (typeof document === 'undefined') return
    this.snapshot ??= document.createElement('canvas')
    const snap = this.snapshot
    if (snap.width !== this.canvas.width) snap.width = this.canvas.width
    if (snap.height !== this.canvas.height) snap.height = this.canvas.height
    const ctx = snap.getContext('2d')
    if (!ctx) return
    ctx.drawImage(this.canvas, 0, 0)
    this.hasSnapshot = true
  }

  /** Put the previous still on top and start fading it out. False if it cannot. */
  begin(): boolean {
    const parent = this.canvas.parentNode
    if (!this.hasSnapshot || !this.snapshot || !parent) return false
    const overlay = this.ensureOverlay(parent)
    if (overlay.width !== this.snapshot.width) overlay.width = this.snapshot.width
    if (overlay.height !== this.snapshot.height) overlay.height = this.snapshot.height
    const ctx = overlay.getContext('2d')
    if (!ctx) return false
    ctx.clearRect(0, 0, overlay.width, overlay.height)
    ctx.drawImage(this.snapshot, 0, 0)
    this.animation?.cancel()
    if (typeof overlay.animate !== 'function') {
      overlay.style.opacity = '0'
      return false
    }
    this.animation = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: CROSSFADE_MS,
      easing: 'linear',
      fill: 'forwards',
    })
    return true
  }

  private ensureOverlay(parent: ParentNode & Node): HTMLCanvasElement {
    if (this.overlay?.parentNode === parent) return this.overlay
    const overlay = document.createElement('canvas')
    // Same classes as the universe canvas, so it sits exactly on top of it.
    overlay.className = `${this.canvas.className} pointer-events-none`
    overlay.setAttribute('aria-hidden', 'true')
    overlay.dataset.testid = 'universe-crossfade'
    overlay.style.opacity = '0'
    parent.insertBefore(overlay, this.canvas.nextSibling)
    this.overlay = overlay
    return overlay
  }

  dispose(): void {
    this.animation?.cancel()
    this.overlay?.remove()
    this.overlay = null
    this.snapshot = null
    this.hasSnapshot = false
  }
}
