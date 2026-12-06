import { useNavigate } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { whenBackendReady } from '@/api/backend'
import {
  type AuthProgress,
  type AuthStage,
  completeGitHubLogin,
  type CompleteResult,
  startGitHubLogin,
} from '@/auth/github'
import type { CommitProgress } from '@/auth/commits'
import type { GitHubProfilePreview } from '@/auth/snapshot'
import { OrbitLoader } from '@/flow/orbit-loader'
import { authScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene } from '@/flow/ui'
import { fill, formatNumber } from '@/stories/common'
import { transition } from '@/styles/motion'
import { Button, Progress, ProgressLabel } from '@/ui'

const STAGES: readonly AuthStage[] = ['exchanging', 'profile', 'history', 'commits']
const SLOW_HINT_MS = 4000

/**
 * One callback per page load. completeGitHubLogin scrubs the code from the URL synchronously
 * and must run exactly once, even under StrictMode's double effects.
 */
let pending: Promise<CompleteResult> | null = null
let lastProgress: AuthProgress = { stage: 'exchanging' }
const progressListeners = new Set<(progress: AuthProgress) => void>()

function emitProgress(progress: AuthProgress): void {
  lastProgress = progress
  for (const listener of progressListeners) listener(progress)
}

function completeOnce(): Promise<CompleteResult> {
  pending ??= completeGitHubLogin({ onProgress: emitProgress })
  return pending
}

/** Test hook. */
export function resetAuthCallbackForTests(): void {
  pending = null
  lastProgress = { stage: 'exchanging' }
  progressListeners.clear()
}

/** Only app-relative paths are followed after login. */
function safeReturn(path: string | null): string {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : '/start?step=github'
}

function stageCopy(progress: AuthProgress): string {
  if (progress.stage === 'profile') return flowCopy.authStageProfile.text
  if (progress.stage === 'commits' && progress.commits?.repos)
    return fill(flowCopy.authStageCommits.text, { repos: progress.commits.repos })
  if (progress.stage === 'history' || progress.stage === 'commits') {
    const years = progress.preview?.yearsCount ?? 0
    return years > 1
      ? fill(flowCopy.authStageHistory.text, { years })
      : flowCopy.authStageHistoryOne.text
  }
  return flowCopy.authStageExchange.text
}

/** F6 GitHub 回呼 (storyboard §F6): staged progress, early viewer preview, and retry/skip on error. */
export function AuthCallback() {
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [progress, setProgress] = useState<AuthProgress>(() => lastProgress)

  const scene = useMemo(
    () => authScene(progress.stage, progress.preview?.totalContributions),
    [progress.stage, progress.preview?.totalContributions],
  )
  useFlowScene(scene)

  useEffect(() => {
    let live = true
    const onProgress = (next: AuthProgress) => {
      if (live) setProgress(next)
    }
    progressListeners.add(onProgress)
    onProgress(lastProgress)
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
      progressListeners.delete(onProgress)
    }
  }, [navigate])

  useEffect(() => {
    if (failed) return
    const timer = globalThis.setTimeout(() => setSlow(true), SLOW_HINT_MS)
    return () => globalThis.clearTimeout(timer)
  }, [failed])

  const retry = () => {
    setBusy(true)
    pending = null
    lastProgress = { stage: 'exchanging' }
    whenBackendReady()
      .then(() => startGitHubLogin({ returnTo: '/start?step=github' }))
      .catch(() => setBusy(false))
  }

  const stageIndex = STAGES.indexOf(progress.stage)
  const statusText = failed ? flowCopy.authFailed.text : stageCopy(progress)

  return (
    <FlowFrame route="auth" className="justify-center">
      <Enter at={0} className="flex flex-col items-start gap-5">
        <div data-legible className="flex w-full flex-col items-start gap-5">
          {!failed && (
            <div className="flex items-center gap-4">
              <OrbitLoader size="md" />
              <div className="flex items-center gap-2" aria-hidden="true">
                {STAGES.map((stage, i) => (
                  <span
                    key={stage}
                    className={
                      i < stageIndex
                        ? 'h-1.5 w-6 rounded-full bg-celestial motion-state'
                        : i === stageIndex
                          ? 'h-1.5 w-8 rounded-full bg-cream motion-state'
                          : 'h-1.5 w-4 rounded-full bg-cream-line motion-state'
                    }
                  />
                ))}
              </div>
            </div>
          )}

          <div className="min-h-10">
            <AnimatePresence mode="wait">
              <m.p
                key={failed ? 'failed' : progress.stage}
                role="status"
                aria-live="polite"
                className="text-2xl font-black text-cream"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={reduced ? transition.crossfade : transition.ui}
              >
                {statusText}
              </m.p>
            </AnimatePresence>
          </div>

          {!failed && progress.stage === 'commits' && progress.commits?.repos ? (
            <CommitsMeter progress={progress.commits} />
          ) : null}

          {!failed && progress.preview && <PreviewPill preview={progress.preview} />}

          {!failed && (
            <p className="text-sm text-cream-muted">
              {slow ? flowCopy.authSlowHint.text : flowCopy.authRevokeNote.text}
            </p>
          )}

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

/**
 * Reading this year's commits, the longest step: a bar by repos finished and a running count,
 * so a long wait shows it is moving. Not a live region: the status line above announces the
 * stage once.
 */
function CommitsMeter({ progress }: { progress: CommitProgress }) {
  const { repos, reposDone, commits } = progress
  return (
    <div data-auth-commits className="w-full max-w-80">
      <Progress
        value={Math.max(4, (100 * Math.min(reposDone, repos)) / repos)}
        aria-label={fill(flowCopy.authStageCommits.text, { repos })}
        tone="lavender"
      >
        <ProgressLabel>
          {fill(flowCopy.authCommitsCount.text, {
            done: reposDone,
            repos,
            commits: formatNumber(commits),
          })}
        </ProgressLabel>
      </Progress>
    </div>
  )
}

/** Early confirmation pill shown as soon as the first GraphQL round identifies the user. */
function PreviewPill({ preview }: { preview: GitHubProfilePreview }) {
  const reduced = useReducedMotion()
  const [avatarFailed, setAvatarFailed] = useState(false)
  const showAvatar = preview.avatarUrl !== '' && !avatarFailed

  return (
    <m.div
      data-auth-preview
      className="flex items-center gap-3 rounded-full border border-hairline bg-surface py-1.5 pr-4 pl-1.5"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? transition.crossfade : transition.enter}
    >
      {showAvatar ? (
        <img
          src={preview.avatarUrl}
          alt=""
          width={36}
          height={36}
          referrerPolicy="no-referrer"
          onError={() => setAvatarFailed(true)}
          className="size-9 shrink-0 rounded-full border border-hairline bg-ink"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-ink text-sm font-black text-cream uppercase"
        >
          {preview.login.slice(0, 1)}
        </span>
      )}
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-bold text-cream">
          {preview.name ?? preview.login}
        </span>
        <span className="truncate text-xs text-cream-muted">{`@${preview.login}`}</span>
      </div>
    </m.div>
  )
}
