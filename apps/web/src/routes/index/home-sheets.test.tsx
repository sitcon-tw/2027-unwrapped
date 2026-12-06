import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { privacyCopy } from '@unwrapped/content/copy/privacy'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_CONTACT_EMAIL, initBackend, resetBackendForTests } from '@/api/backend'
import { json, META_ON, mockFetch } from '@/api/mock-backend.test-helper'

import {
  type HomeSheet,
  HomeSheets,
  MUSIC_CREDIT_URL,
  NOTICE,
  PROMISES,
  UPLOADS,
} from './home-sheets'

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

const c = privacyCopy

describe('privacy sheet', () => {
  it('shows every promise, the upload table, the tracking disclosure and the footer links', async () => {
    mockFetch({ 'config.json': () => json({}) })
    await initBackend(false)
    renderSheet('privacy')
    const dialog = await screen.findByRole('dialog', { name: c.title.text })
    expect(dialog.getAttribute('data-sheet')).toBe('privacy')
    expect(dialog.querySelectorAll('[data-privacy-promise]')).toHaveLength(PROMISES.length)
    for (const [name] of UPLOADS) expect(screen.getByText(c[name].text)).toBeTruthy()
    expect(screen.getByText(c.trackingGtm.text)).toBeTruthy()
    expect(screen.getByText(c.celebTitle.text)).toBeTruthy()
    expect(screen.getByRole('link', { name: c.settings.text })).toHaveProperty(
      'pathname',
      '/settings',
    )
    expect(screen.getByRole('link', { name: c.myUploads.text })).toHaveProperty('pathname', '/me')
  })

  it('folds the 個資法 notice, with every row and the default contact address', async () => {
    mockFetch({ 'config.json': () => json({}) })
    await initBackend(false)
    renderSheet('privacy')
    const dialog = await screen.findByRole('dialog', { name: c.title.text })
    const notice = dialog.querySelector<HTMLDetailsElement>('[data-privacy-notice]')!
    expect(notice.open).toBe(false)
    const inDialog = within(dialog)
    fireEvent.click(inDialog.getByText(c.noticeTitle.text))
    for (const [label] of NOTICE) expect(inDialog.getByText(c[label].text)).toBeTruthy()
    const link = inDialog.getByRole('link', { name: DEFAULT_CONTACT_EMAIL, hidden: true })
    expect(link.getAttribute('href')).toBe(`mailto:${DEFAULT_CONTACT_EMAIL}`)
  })

  it('uses config.json contactEmail for the contact address', async () => {
    mockFetch({
      'config.json': () =>
        json({ apiBase: 'https://api.test', contactEmail: 'privacy@sitcon.org' }),
      'GET https://api.test/v1/meta': () => json(META_ON),
    })
    await initBackend(false)
    renderSheet('privacy')
    const link = await screen.findByRole('link', { name: 'privacy@sitcon.org', hidden: true })
    expect(link.getAttribute('href')).toBe('mailto:privacy@sitcon.org')
  })

  it('is a dialog with a close button on desktop', async () => {
    stubDesktop(true)
    mockFetch({ 'config.json': () => json({}) })
    await initBackend(false)
    renderSheet('privacy')
    await screen.findByRole('dialog', { name: c.title.text })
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
