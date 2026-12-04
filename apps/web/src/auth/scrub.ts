// Remove secrets from the address bar before anything third-party (GTM, Pixel) can read it.

/** Query parameters GitHub appends to the OAuth redirect. */
const OAUTH_PARAMS = ['code', 'state', 'error', 'error_description', 'error_uri'] as const

export interface OAuthParams {
  code: string | null
  state: string | null
  error: string | null
}

/**
 * Read the OAuth parameters, then drop them (and a `#del=` delete-link hash) from the URL with
 * history.replaceState. Safe to call more than once; a clean URL is left untouched.
 */
export function scrubSensitiveUrl(): OAuthParams {
  const url = new URL(globalThis.location.href)
  const found: OAuthParams = {
    code: url.searchParams.get('code'),
    state: url.searchParams.get('state'),
    error: url.searchParams.get('error'),
  }
  let changed = false
  for (const key of OAUTH_PARAMS) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key)
      changed = true
    }
  }
  if (url.hash.startsWith('#del=')) {
    url.hash = ''
    changed = true
  }
  if (changed) {
    globalThis.history.replaceState(
      globalThis.history.state,
      '',
      url.pathname + url.search + url.hash,
    )
  }
  return found
}

/** True when the URL still carries something scrubSensitiveUrl would remove. */
export function hasSensitiveUrl(): boolean {
  const url = new URL(globalThis.location.href)
  return OAUTH_PARAMS.some((k) => url.searchParams.has(k)) || url.hash.startsWith('#del=')
}
