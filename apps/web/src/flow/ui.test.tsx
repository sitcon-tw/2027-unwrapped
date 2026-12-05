import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ActionBar } from './ui'

/*
 * The ActionBar's structure is what keeps it legible (docs/design/legibility.md §ActionBar): a
 * fade on top, then a solid ink box that holds every word and button of the bar, so nothing
 * scrolling behind can show through them.
 */
describe('ActionBar', () => {
  afterEach(cleanup)

  const renderBar = (aside?: string) =>
    render(
      <ActionBar aside={aside}>
        <button type="button">back</button>
        <button type="button">next</button>
      </ActionBar>,
    ).container.querySelector<HTMLElement>('[data-action-bar]')!

  it('is a sticky quiet zone: a hidden fade above a solid ink box', () => {
    const bar = renderBar('20')
    expect(bar.hasAttribute('data-legible')).toBe(true)
    expect(bar.className).toContain('sticky')
    const [scrim, body] = Array.from(bar.children) as HTMLElement[]
    expect(bar.children).toHaveLength(2)
    expect(scrim!.hasAttribute('data-action-bar-scrim')).toBe(true)
    expect(scrim!.getAttribute('aria-hidden')).toBe('true')
    expect(scrim!.textContent).toBe('')
    expect(scrim!.className).toContain('from-ink')
    expect(body!.hasAttribute('data-action-bar-body')).toBe(true)
    expect(body!.className.split(' ')).toContain('bg-ink')
  })

  it('keeps the aside and every button inside the solid box, the aside on its own line first', () => {
    const bar = renderBar('20')
    const body = bar.querySelector('[data-action-bar-body]')!
    expect(body.querySelectorAll('button')).toHaveLength(2)
    const aside = body.querySelector('[data-action-bar-aside]')!
    expect(aside.textContent).toBe('20')
    expect(body.firstElementChild).toBe(aside)
    expect(aside.querySelector('button')).toBeNull()
  })

  it('gives the last child, the primary action, the remaining width', () => {
    const bar = renderBar()
    expect(bar.querySelector('[data-action-bar-aside]')).toBeNull()
    const row = bar.querySelector('[data-action-bar-body]')!.lastElementChild!
    expect(row.children[0]!.tagName).toBe('BUTTON')
    expect(row.children[1]!.className).toContain('flex-1')
    expect(row.children[1]!.textContent).toBe('next')
  })
})
