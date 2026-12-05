import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Headline, type HeadlineSize } from './headline'

/*
 * jsdom has no layout, so the browser's is stubbed: each grapheme of a headline is one square
 * glyph of its font size, laid out left to right in the container's width, `perLine` to a line.
 * The container's height follows the headline (auto height): lines × line height.
 */

const GLYPH: Partial<Record<HeadlineSize, number>> = { 'text-3xl': 30, 'text-2xl': 24 }
let width = 300

function glyph(el: Element): number {
  const size = (Object.keys(GLYPH) as HeadlineSize[]).find((s) => el.classList.contains(s))
  return GLYPH[size ?? 'text-2xl']!
}

/** Offset of `node` among the headline's text, so a Range maps to a grapheme index. */
function textOffset(head: Element, node: Node): number {
  let offset = 0
  const walker = document.createTreeWalker(head, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n && n !== node; n = walker.nextNode())
    offset += n.textContent?.length ?? 0
  return offset
}

function rangeRect(this: Range): DOMRect {
  const head = this.startContainer.parentElement?.closest('[data-headline]')
  if (!head) return new DOMRect()
  const px = glyph(head)
  const perLine = Math.floor(width / px)
  const i = textOffset(head, this.startContainer) + this.startOffset
  return new DOMRect((i % perLine) * px, Math.floor(i / perLine) * px * 1.25, px, px)
}

function lines(head: Element): number {
  const n = head.textContent?.length ?? 0
  return Math.ceil(n / Math.floor(width / glyph(head)))
}

// ResizeObserver, driven by the test.
type Callback = (entries: ResizeObserverEntry[], observer: ResizeObserver) => void
let observers: FakeObserver[] = []
class FakeObserver {
  target: Element | null = null
  constructor(readonly callback: Callback) {
    observers.push(this)
  }
  observe(target: Element) {
    this.target = target
  }
  unobserve() {}
  disconnect() {
    observers = observers.filter((o) => o !== this)
  }
  /** One notification for the container at `inline` × `block`. */
  notify(inline: number, block: number) {
    const size = [{ inlineSize: inline, blockSize: block }]
    this.callback(
      [
        {
          target: this.target!,
          contentRect: new DOMRect(0, 0, inline, block),
          contentBoxSize: size,
          borderBoxSize: size,
          devicePixelContentBoxSize: size,
        },
      ],
      this,
    )
  }
}

// Frames, run by the test.
let frames: FrameRequestCallback[] = []
const requestFrame = vi.fn((cb: FrameRequestCallback) => {
  frames.push(cb)
  return frames.length
})
function flushFrames() {
  for (let i = 0; i < 10 && frames.length; i++) {
    const run = frames
    frames = []
    act(() => run.forEach((cb) => cb(0)))
  }
}

beforeEach(() => {
  width = 300
  observers = []
  frames = []
  requestFrame.mockClear()
  vi.stubGlobal('ResizeObserver', FakeObserver)
  vi.stubGlobal('requestAnimationFrame', requestFrame)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  Range.prototype.getBoundingClientRect = rangeRect
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Eleven graphemes: 10 + 1 per line at text-3xl in 300px (an orphan), one line at text-2xl. */
const TEXT = '一二三四五六七八九十十'

function mount() {
  const { container } = render(
    <div data-testid="box">
      <Headline size="text-3xl">{TEXT}</Headline>
    </div>,
  )
  const head = container.querySelector('[data-headline]')!
  // Every size the headline takes, in order. The first render is always the preferred size;
  // the step against the orphan already happened in the mount's layout effect.
  const sizes: string[] = ['3xl']
  if (head.classList.contains('text-2xl')) sizes.push('2xl')
  const watch = new MutationObserver(() => {
    const now = head.classList.contains('text-3xl') ? '3xl' : '2xl'
    if (now !== sizes.at(-1)) sizes.push(now)
  })
  watch.observe(head, { attributes: true, attributeFilter: ['class'] })
  /** The container reports its size: width as set, height following the headline. */
  const report = async () => {
    observers[0]!.notify(width, lines(head) * glyph(head) * 1.25)
    await Promise.resolve()
  }
  return { head, sizes, report }
}

describe('Headline', () => {
  it('steps down once against an orphan, and a parent whose height follows it never undoes it', async () => {
    const { head, sizes, report } = mount()
    await act(async () => {
      await Promise.resolve()
    })
    expect(head.classList.contains('text-2xl')).toBe(true)
    expect(head.hasAttribute('data-stepped')).toBe(true)

    // The parent's height changes with every layout of the headline; the observer reports it
    // many times. Height-only notifications schedule nothing and change nothing.
    requestFrame.mockClear()
    for (let i = 0; i < 20; i++) {
      await act(report)
      flushFrames()
    }
    expect(requestFrame).not.toHaveBeenCalled()
    expect(head.classList.contains('text-2xl')).toBe(true)
    // One size change in all: 3xl -> 2xl.
    expect(sizes).toEqual(['3xl', '2xl'])
  })

  it('hysteresis: stays down while the width shrinks, goes back up only when it grows', async () => {
    const { head, sizes, report } = mount()
    await act(async () => {
      await Promise.resolve()
    })
    expect(head.classList.contains('text-2xl')).toBe(true)

    // Narrower than where it stepped: stays down, nothing re-measured.
    width = 280
    requestFrame.mockClear()
    await act(report)
    flushFrames()
    expect(requestFrame).not.toHaveBeenCalled()
    expect(head.classList.contains('text-2xl')).toBe(true)

    // Wider (11 glyphs fit on one line at text-3xl): back to the preferred size, no orphan.
    width = 340
    await act(report)
    flushFrames()
    expect(head.classList.contains('text-3xl')).toBe(true)
    expect(head.hasAttribute('data-stepped')).toBe(false)
    for (let i = 0; i < 10; i++) {
      await act(report)
      flushFrames()
    }
    expect(sizes).toEqual(['3xl', '2xl', '3xl'])
  })

  it('a step is never taken inside the observer callback (no ResizeObserver loop)', async () => {
    const { head, report } = mount()
    await act(async () => {
      await Promise.resolve()
    })
    width = 400
    const before = head.className
    observers[0]!.notify(width, 10) // synchronously, outside act: nothing may change here
    expect(head.className).toBe(before)
    expect(requestFrame).toHaveBeenCalled()
    flushFrames()
    await act(report)
    expect(head.classList.contains('text-3xl')).toBe(true)
  })

  it('renders a <wbr> after CJK punctuation; the text itself is unchanged', () => {
    const text = 'agent 問你：「要用哪個資料庫？」'
    const { container } = render(<Headline size="text-2xl">{text}</Headline>)
    const head = container.querySelector('[data-headline]')!
    expect(head.textContent).toBe(text)
    expect(head.querySelectorAll('wbr')).toHaveLength(1)
    expect(head.innerHTML).toBe('agent 問你：<wbr>「要用哪個資料庫？」')
  })
})
