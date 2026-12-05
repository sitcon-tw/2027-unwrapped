import { act, cleanup, render } from '@testing-library/react'
import { RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers'
import { router } from '@/app/router'

import {
  currentUniverseScene,
  HOST_FIRST_SCENE,
  resetUniverseHostForTests,
  useUniverse,
} from './host'

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  // jsdom has no canvas contexts; the host must survive that.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  resetUniverseHostForTests()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const canvases = () => document.querySelectorAll('canvas[data-universe]')

describe('UniverseHost', () => {
  it('keeps the same canvas element across route changes', async () => {
    await act(() => router.navigate({ to: '/' }))
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )
    await act(() => router.load())
    expect(canvases()).toHaveLength(1)
    const first = canvases()[0]

    for (const to of ['/start', '/settings', '/quiz', '/privacy', '/'] as const) {
      await act(() => router.navigate({ to }))
      expect(canvases(), to).toHaveLength(1)
      expect(canvases()[0], to).toBe(first)
    }
  })

  it('queues scenes asked for before the renderer exists', () => {
    let handle: ReturnType<typeof useUniverse> | null = null
    function Probe() {
      handle = useUniverse()
      return null
    }
    render(<Probe />)
    expect(handle!.ready).toBe(false)
    const scene = { ...HOST_FIRST_SCENE, particles: 7 }
    handle!.setScene(scene)
    expect(currentUniverseScene()).toBe(scene)
    expect(handle!.bodyScreenRect({ kind: 'blackHole' })).toBeNull()
  })
})
