// Player gestures that do not depend on how fast the machine is.
//
// The player reads gestures from pointer events and their `timeStamp`: a press is a tap only
// if it is released within 250 ms, and a release velocity is measured over the last 100 ms.
// Playwright's touchscreen.tap() and mouse.move(..., { steps }) send each event in its own
// round trip, so on a loaded machine a tap can take longer than 250 ms and stop being a tap.
// These helpers dispatch a whole gesture inside one page task, so the events reach the player
// back to back and their timestamps are as close together as the browser can make them. A
// drag then has no velocity, so the outcome depends only on its distance. Hold timers are
// setTimeout based, so long presses use the page clock (or a real wait) between down and up.
import type { Locator } from '@playwright/test'

type Point = [x: number, y: number]

/** Dispatch pointerdown, moves along `path` and pointerup in one task, on `target`. */
async function gesture(target: Locator, path: Point[], pointerType: 'touch' | 'mouse') {
  await target.evaluate(
    (el, { path, pointerType }) => {
      const rect = el.getBoundingClientRect()
      const at = ([x, y]: [number, number]) => {
        const clientX = rect.left + x
        const clientY = rect.top + y
        return {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: 7,
          pointerType,
          isPrimary: true,
          button: 0,
          buttons: 1,
          clientX,
          clientY,
        }
      }
      const first = path[0]!
      const hit = document.elementFromPoint(rect.left + first[0], rect.top + first[1]) ?? el
      hit.dispatchEvent(new PointerEvent('pointerdown', at(first)))
      for (const p of path.slice(1)) hit.dispatchEvent(new PointerEvent('pointermove', at(p)))
      const last = path[path.length - 1]!
      hit.dispatchEvent(new PointerEvent('pointerup', { ...at(last), buttons: 0 }))
    },
    { path, pointerType },
  )
}

/** A tap at (x, y), relative to `target`'s box. */
export function tapAt(target: Locator, x: number, y: number): Promise<void> {
  return gesture(target, [[x, y]], 'touch')
}

/** A drag from `from` to `to` (relative to `target`) in `steps` moves, with no velocity. */
export function dragBy(target: Locator, from: Point, to: Point, steps = 8): Promise<void> {
  const path: Point[] = [from]
  for (let i = 1; i <= steps; i++) {
    path.push([
      from[0] + ((to[0] - from[0]) * i) / steps,
      from[1] + ((to[1] - from[1]) * i) / steps,
    ])
  }
  return gesture(target, path, 'touch')
}

/** Press at (x, y) without releasing; returns the release. */
export async function pressAt(target: Locator, x: number, y: number): Promise<() => Promise<void>> {
  const init = (type: string) =>
    target.evaluate(
      (el, { x, y, type }) => {
        const rect = el.getBoundingClientRect()
        const hit = document.elementFromPoint(rect.left + x, rect.top + y) ?? el
        hit.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: rect.left + x,
            clientY: rect.top + y,
          }),
        )
      },
      { x, y, type },
    )
  await init('pointerdown')
  return () => init('pointerup')
}
