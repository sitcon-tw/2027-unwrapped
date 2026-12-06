import { afterEach, describe, expect, it, vi } from 'vitest'

import { collectTargets, columnsOf, LegibleRegistry, measureTargets } from './legible'
import type { QuietTarget } from './mask'

/** jsdom has no layout: give elements boxes by hand. */
function box(el: Element, x: number, y: number, width: number, height: number): void {
  el.getBoundingClientRect = () =>
    ({
      x,
      y,
      left: x,
      top: y,
      width,
      height,
      right: x + width,
      bottom: y + height,
      toJSON: () => ({}),
    })
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function page(): HTMLElement {
  document.body.innerHTML = `
    <main data-legible-scope id="scope">
      <h1 id="title">Title</h1>
      <div id="wrap"><p id="body">Body text</p><span id="empty">   </span></div>
      <button id="btn"><span id="label">Go</span></button>
      <label id="row"><span id="name">GitHub</span><button role="switch" id="sw"></button></label>
      <div aria-hidden="true"><p id="deco">decoration</p></div>
    </main>
    <aside><p id="outside">not in a scope</p><div data-legible id="explicit">x</div></aside>
  `
  return document.getElementById('scope')!
}

describe('collectTargets', () => {
  it('lists text blocks and controls in a scope, and explicit data-legible anywhere', () => {
    page()
    const ids = collectTargets(document)
      .map((el) => el.id)
      .sort()
    expect(ids).toEqual(['body', 'btn', 'explicit', 'row', 'title'])
  })

  it('does not list text inside a control again, nor aria-hidden decoration', () => {
    page()
    const ids = collectTargets(document).map((el) => el.id)
    expect(ids).not.toContain('label')
    expect(ids).not.toContain('name')
    expect(ids).not.toContain('sw')
    expect(ids).not.toContain('deco')
    expect(ids).not.toContain('outside')
  })
})

describe('text scope (data-legible-text)', () => {
  it('quiets its text and controls but adds no column for ornaments to avoid', () => {
    document.body.innerHTML = `
      <section data-legible-text id="player">
        <p id="kicker">Kicker</p>
        <svg><text id="tick">Jan</text></svg>
        <button id="close"><span>×</span></button>
        <span aria-hidden="true" id="digits">1,337</span><span class="sr-only">1337</span>
        <div aria-hidden="true" inert><p id="preload">next story</p></div>
      </section>
    `
    const ids = collectTargets(document).map((el) => el.id)
    // Visible text drawn aria-hidden (count-up digits) still needs its quiet floor.
    expect(ids).toEqual(expect.arrayContaining(['kicker', 'tick', 'close', 'digits']))
    expect(ids).not.toContain('preload')
    box(document.getElementById('player')!, 0, 0, 390, 844)
    expect(columnsOf(document, 844)).toEqual([])
  })
})

describe('measureTargets', () => {
  it('skips empty boxes and boxes far off screen', () => {
    page()
    const [a, b, c] = ['title', 'body', 'btn'].map((id) => document.getElementById(id)!)
    box(a!, 10, 10, 100, 20)
    box(b!, 10, 2000, 100, 20)
    box(c!, 10, 40, 0, 0)
    const out = measureTargets([a!, b!, c!], { width: 400, height: 800 })
    expect(out.map((t) => (t.key as Element).id)).toEqual(['title'])
    expect(out[0]!.strength).toBe(1)
  })

  it('reads a strength from data-legible', () => {
    document.body.innerHTML = '<p data-legible="0.5" id="p">x</p>'
    const p = document.getElementById('p')!
    box(p, 0, 0, 10, 10)
    expect(measureTargets([p], { width: 100, height: 100 })[0]!.strength).toBe(0.5)
  })
})

describe('columnsOf', () => {
  it('is the scope content box, as a band over the whole viewport height', () => {
    const scope = page()
    box(scope, 100, -300, 400, 2000)
    scope.style.paddingLeft = '28px'
    scope.style.paddingRight = '28px'
    expect(columnsOf(document, 900)).toEqual([{ x: 128, y: 0, width: 344, height: 900 }])
  })
})

describe('LegibleRegistry', () => {
  it('reports on the first measurement and then only when something moved', () => {
    page()
    for (const el of collectTargets(document)) box(el, 0, 0, 50, 10)
    const calls: QuietTarget[][] = []
    const reg = new LegibleRegistry((t) => calls.push(t))
    reg.flush()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toHaveLength(5)
    reg.flush()
    expect(calls).toHaveLength(1)
    box(document.getElementById('title')!, 0, 30, 50, 10)
    reg.flush()
    expect(calls).toHaveLength(2)
    document.getElementById('btn')!.remove()
    reg.flush()
    expect(calls).toHaveLength(3)
    expect(calls[2]).toHaveLength(4)
  })

  it('coalesces scroll, resize and DOM changes into one measurement per frame', async () => {
    page()
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb)
      return frames.length
    })
    const reg = new LegibleRegistry(() => {})
    reg.start()
    expect(frames).toHaveLength(1)
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('resize'))
    document.getElementById('title')!.setAttribute('class', 'moved')
    await Promise.resolve()
    expect(frames).toHaveLength(1)
    frames[0]!(0)
    expect(reg.flushes).toBe(1)
    window.dispatchEvent(new Event('scroll'))
    expect(frames).toHaveLength(2)
    reg.stop()
  })
})
