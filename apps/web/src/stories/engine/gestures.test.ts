import { describe, expect, it } from 'vitest'

import {
  dismissScale,
  gesture,
  isTextEntry,
  lockAxis,
  shouldDismiss,
  swipeOutcome,
  tapZone,
} from './gestures'

const W = 390
const H = 844

describe('tapZone', () => {
  it('sends the left third back and the rest forward', () => {
    expect(tapZone(10 + 30, 400, W, H)).toBe('back')
    expect(tapZone(W / 3 + 1, 400, W, H)).toBe('forward')
    expect(tapZone(W - 30, 400, W, H)).toBe('forward')
  })

  it('reserves 80px at the top and bottom for the chrome', () => {
    expect(tapZone(W / 2, 79, W, H)).toBe('chrome')
    expect(tapZone(W / 2, H - 79, W, H)).toBe('chrome')
    expect(tapZone(W / 2, 81, W, H)).toBe('forward')
  })
})

describe('lockAxis', () => {
  it('waits for the slop radius', () => {
    expect(lockAxis(3, 4, 200, W)).toBeNull()
  })

  it('locks down-drags to dismiss and up-drags to nothing', () => {
    expect(lockAxis(2, 30, 200, W)).toBe('dismiss')
    expect(lockAxis(2, -30, 200, W)).toBe('ignored')
  })

  it('ignores horizontal swipes that start within 20px of an edge', () => {
    expect(lockAxis(40, 2, 10, W)).toBe('ignored')
    expect(lockAxis(-40, 2, W - 10, W)).toBe('ignored')
    expect(lockAxis(40, 2, gesture.edgePx + 1, W)).toBe('swipe')
  })
})

describe('release outcomes', () => {
  it('closes past 120px or on a fast flick', () => {
    expect(shouldDismiss(121, 0)).toBe(true)
    expect(shouldDismiss(60, 0.1)).toBe(false)
    expect(shouldDismiss(40, 1.2)).toBe(true)
  })

  it('switches acts past a quarter width or on a flick', () => {
    expect(swipeOutcome(-W / 3, 0, W)).toBe(1)
    expect(swipeOutcome(W / 3, 0, W)).toBe(-1)
    expect(swipeOutcome(-30, 0.1, W)).toBe(0)
    expect(swipeOutcome(-30, -0.9, W)).toBe(1)
  })

  it('shrinks the player to 0.92 over a full screen of drag', () => {
    expect(dismissScale(0, H, 0.92)).toBe(1)
    expect(dismissScale(H, H, 0.92)).toBeCloseTo(0.92)
  })
})

describe('isTextEntry', () => {
  it('treats text inputs as text entry, buttons and radios not', () => {
    const text = document.createElement('input')
    const radio = document.createElement('input')
    radio.type = 'radio'
    expect(isTextEntry(text)).toBe(true)
    expect(isTextEntry(radio)).toBe(false)
    expect(isTextEntry(document.createElement('textarea'))).toBe(true)
    expect(isTextEntry(document.createElement('button'))).toBe(false)
  })
})
