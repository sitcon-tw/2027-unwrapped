import {
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from '@tanstack/react-router'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { initBackend, resetBackendForTests } from '@/api/backend'
import { json, META_ON, mockFetch } from '@/api/mock-backend.test-helper'

import { PROMISES, PrivacyPage } from './privacy-page'

function renderPrivacy() {
  const root = createRootRoute()
  const privacy = createRoute({ getParentRoute: () => root, path: '/', component: PrivacyPage })
  const stub = (path: string) => createRoute({ getParentRoute: () => root, path })
  const router = createRouter({
    routeTree: root.addChildren([privacy, stub('/me'), stub('/settings')]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  return render(<RouterProvider router={router} />)
}

beforeEach(() => resetBackendForTests())
afterEach(() => resetBackendForTests())

describe('/privacy', () => {
  it('shows every promise, the true tracking line and the footer links; no contact without config', async () => {
    mockFetch({ 'config.json': () => json({}) })
    await initBackend(false)
    renderPrivacy()
    expect(await screen.findByRole('heading', { level: 1 })).toHaveProperty(
      'textContent',
      optinCopy.privacyTitle.text,
    )
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(PROMISES.length)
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
    renderPrivacy()
    expect(await screen.findByText(optinCopy.pContactTitle.text)).toBeTruthy()
    const link = screen.getByRole('link', { name: 'contact@sitcon.org' })
    expect(link.getAttribute('href')).toBe('mailto:contact@sitcon.org')
  })
})
