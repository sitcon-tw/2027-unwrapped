// Sharing a card PNG. navigator.share must run synchronously inside the click
// handler (transient activation; iOS drops it after any await), so everything
// async happens before the click, in prepareShare.

export type ShareRoute =
  /** navigator.share({ files }) works. */
  | 'share'
  /** Save via <a download>. */
  | 'download'
  /** iOS without file share: show the image; the user long-presses to save it. */
  | 'long-press'

export interface PreparedShare {
  file: File
  route: ShareRoute
  /** Object URL for download / long-press; revoke with `releaseShare`. */
  url: string
}

export interface ShareEnv {
  navigator?: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
    share?: Navigator['share']
    canShare?: Navigator['canShare']
  }
  document?: Document
}

function isIos(nav: NonNullable<ShareEnv['navigator']>): boolean {
  return (
    /iP(hone|ad|od)/.test(nav.userAgent) ||
    (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
  )
}

function canShareFiles(nav: NonNullable<ShareEnv['navigator']>, file: File): boolean {
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false
  try {
    return nav.canShare({ files: [file] })
  } catch {
    return false
  }
}

/** Wraps the blob in a File and decides, ahead of the click, how it will leave the page. */
export function prepareShare(
  blob: Blob,
  name = 'sitcon-2027-unwrapped.png',
  env: ShareEnv = {},
): PreparedShare {
  const nav = env.navigator ?? navigator
  const file = new File([blob], name, { type: blob.type || 'image/png' })
  let route: ShareRoute = 'download'
  if (canShareFiles(nav, file)) route = 'share'
  else if (isIos(nav)) route = 'long-press'
  return { file, route, url: URL.createObjectURL(file) }
}

export type ShareOutcome =
  | { kind: 'shared' }
  /** The user closed the share sheet. */
  | { kind: 'cancelled' }
  | { kind: 'downloaded' }
  /** Caller shows `url` as an <img> with a "long-press to save" hint. */
  | { kind: 'show-image'; url: string }

export interface ShareExtras {
  /** Link shared along with the image (e.g. the landing page with UTM tags). */
  url?: string
}

/**
 * Call directly from the click handler, with nothing awaited before it. The
 * share sheet opens synchronously; the returned promise settles after.
 * If the share call itself is refused, falls back to download (or, on iOS,
 * to showing the image).
 */
export function shareNow(
  prepared: PreparedShare,
  env: ShareEnv = {},
  extras: ShareExtras = {},
): Promise<ShareOutcome> {
  const nav = env.navigator ?? navigator
  if (prepared.route === 'share' && typeof nav.share === 'function') {
    let pending: Promise<void>
    try {
      pending = nav.share(
        extras.url ? { files: [prepared.file], url: extras.url } : { files: [prepared.file] },
      )
    } catch {
      return Promise.resolve(fallback(prepared, env))
    }
    return pending.then(
      (): ShareOutcome => ({ kind: 'shared' }),
      (err: unknown): ShareOutcome =>
        err instanceof DOMException && err.name === 'AbortError'
          ? { kind: 'cancelled' }
          : fallback(prepared, env),
    )
  }
  if (prepared.route === 'long-press')
    return Promise.resolve({ kind: 'show-image', url: prepared.url })
  return Promise.resolve(download(prepared, env))
}

/**
 * iOS saves an <a download> to Files, never to Photos; only the share sheet ("Save Image") or a
 * long press on the image gets there.
 */
export function savesViaSheet(env: ShareEnv = {}): boolean {
  return isIos(env.navigator ?? navigator)
}

/** The save button, called like `shareNow`: a plain download, except on iOS (`savesViaSheet`). */
export function saveNow(prepared: PreparedShare, env: ShareEnv = {}): Promise<ShareOutcome> {
  return savesViaSheet(env) ? shareNow(prepared, env) : Promise.resolve(download(prepared, env))
}

function fallback(prepared: PreparedShare, env: ShareEnv): ShareOutcome {
  return isIos(env.navigator ?? navigator)
    ? { kind: 'show-image', url: prepared.url }
    : download(prepared, env)
}

function download(prepared: PreparedShare, env: ShareEnv): ShareOutcome {
  const doc = env.document ?? document
  const a = doc.createElement('a')
  a.href = prepared.url
  a.download = prepared.file.name
  a.rel = 'noopener'
  doc.body.append(a)
  a.click()
  a.remove()
  return { kind: 'downloaded' }
}

export function releaseShare(prepared: PreparedShare): void {
  URL.revokeObjectURL(prepared.url)
}
