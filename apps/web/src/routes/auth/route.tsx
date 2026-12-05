import { createRoute, useNavigate } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useEffect, useMemo, useState } from 'react'

import { rootRoute } from '@/app/root-route'
import { whenBackendReady } from '@/api/backend'
import { completeGitHubLogin, type CompleteResult, startGitHubLogin } from '@/auth/github'
import { authScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene } from '@/flow/ui'
import { Button } from '@/ui'

/**
 * One callback per page load. completeGitHubLogin scrubs the code from the URL synchronously
 * and must run exactly once, even under StrictMode's double effects.
 */
let pending: Promise<CompleteResult> | null = null
function completeOnce(): Promise<CompleteResult> {
  pending ??= completeGitHubLogin()
  return pending
}

/** Test hook. */
export function resetAuthCallbackForTests(): void {
  pending = null
}

/** Only app-relative paths are followed after login. */
function safeReturn(path: string | null): string {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : '/start?step=github'
}

/** F6 GitHub 回呼 (storyboard §F6): wait, and when it fails, retry or go on without signing in. */
function AuthCallback() {
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const scene = useMemo(() => authScene(), [])
  useFlowScene(scene)

  useEffect(() => {
    let live = true
    completeOnce().then(
      (result) => {
        if (live) void navigate({ href: safeReturn(result.returnTo), replace: true })
      },
      () => {
        if (live) setFailed(true)
      },
    )
    return () => {
      live = false
    }
  }, [navigate])

  const retry = () => {
    setBusy(true)
    pending = null
    whenBackendReady()
      .then(() => startGitHubLogin({ returnTo: '/start?step=github' }))
      .catch(() => setBusy(false))
  }

  return (
    <FlowFrame route="auth" className="justify-center">
      <Enter at={0} className="flex flex-col items-start gap-4">
        <div data-legible className="flex flex-col items-start gap-4">
          <p role="status" aria-live="polite" className="text-2xl font-black text-cream">
            {failed ? flowCopy.authFailed.text : flowCopy.authLoading.text}
          </p>
          {failed && (
            <div className="flex flex-wrap gap-3">
              <Button variant="accent" onClick={retry} disabled={busy}>
                {flowCopy.authRetry.text}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  void navigate({ to: '/start', search: { step: 'github' }, replace: true })
                }
              >
                {flowCopy.authSkip.text}
              </Button>
            </div>
          )}
        </div>
      </Enter>
    </FlowFrame>
  )
}

export const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/github',
  component: AuthCallback,
})
