import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initBackend, resetBackendForTests } from '@/api/backend'
import { json, META_ON, mockFetch } from '@/api/mock-backend.test-helper'

import { type HomeSheet, HomeSheets, MUSIC_CREDIT_URL, PROMISES } from './home-sheets'

/** Desktop (dialog) when true, phone (bottom sheet) when false. */
function stubDesktop(desktop: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: desktop,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

function renderSheet(open: HomeSheet) {
  const root = createRootRoute()
  const home = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => <HomeSheets open={open} onClose={() => {}} />,
  })
  const stub = (path: string) => createRoute({ getParentRoute: () => root, path })
  const router = createRouter({
    routeTree: root.addChildren([home, stub('/me'), stub('/settings')]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  return render(<RouterProvider router={router} />)
}

beforeEach(() => {
  resetBackendForTests()
  stubDesktop(false)
})
afterEach(() => {
  resetBackendForTests()
  vi.unstubAllGlobals()
})

describe('privacy sheet', () => {
  it('shows every promise, the true tracking line and the footer links; no contact without config', async () => {
    mockFetch({ 'config.json': () => json({}) })
    await initBackend(false)
    renderSheet('privacy')
    const dialog = await screen.findByRole('dialog', { name: optinCopy.privacyTitle.text })
    expect(dialog.getAttribute('data-sheet')).toBe('privacy')
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(PROMISES.length)
    expect(screen.getByText(optinCopy.pTrackingBody.text)).toBeTruthy()
    expect(screen.getByRole('link', { name: optinCopy.privacySettings.text })).toHaveProperty(
      'pathname',
      '/settings',
    )
    expect(screen.getByRole('link', { name: optinCopy.privacyMyUploads.text })).toHaveProperty(
      'pathname',
      '/me',
    )
    expect(screen.queryByText(optinCopy.pContactTitle.text)).toBeNull()
  })

  it('shows the contact line with config.json contactEmail', async () => {
    mockFetch({
      'config.json': () =>
        json({ apiBase: 'https://api.test', contactEmail: 'contact@sitcon.org' }),
      'GET https://api.test/v1/meta': () => json(META_ON),
    })
    await initBackend(false)
    renderSheet('privacy')
    expect(await screen.findByText(optinCopy.pContactTitle.text)).toBeTruthy()
    const link = screen.getByRole('link', { name: 'contact@sitcon.org' })
    expect(link.getAttribute('href')).toBe('mailto:contact@sitcon.org')
  })

  it('is a dialog with a close button on desktop', async () => {
    stubDesktop(true)
    mockFetch({ 'config.json': () => json({}) })
    await initBackend(false)
    renderSheet('privacy')
    await screen.findByRole('dialog', { name: optinCopy.privacyTitle.text })
    expect(screen.getByRole('button', { name: flowCopy.close.text })).toBeTruthy()
  })
})

describe('music sheet', () => {
  it("gives Uppbeat's credit: the track page and the licence code", async () => {
    renderSheet('music')
    await screen.findByRole('dialog', { name: flowCopy.musicTitle.text })
    const link = screen.getByRole('link', { name: MUSIC_CREDIT_URL })
    expect(link.getAttribute('href')).toBe(MUSIC_CREDIT_URL)
    expect(screen.getByText(flowCopy.homeMusicLicense.text, { exact: false })).toBeTruthy()
  })
})
