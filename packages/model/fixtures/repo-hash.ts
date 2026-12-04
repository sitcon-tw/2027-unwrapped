// Reference implementation of the salted repo hash (docs/contracts/payload.md "Repo hash").
// Uses WebCrypto, so the same code runs in the browser (B3) and in Node >= 20 (B4).

const enc = new TextEncoder()

/** salt = SHA-256("sc42/repo-salt/v1/" + nonce), nonce in decimal. */
export async function repoSalt(nonce: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(
    await crypto.subtle.digest('SHA-256', enc.encode(`sc42/repo-salt/v1/${nonce}`)),
  )
}

/**
 * hash = first 6 bytes (big-endian) of HMAC-SHA256(key = salt, msg = lower-case identity).
 * Identity is "owner/name" for a github.com remote, else "local:" + root commit hash.
 */
export async function repoHash(nonce: number, identity: string): Promise<number> {
  const key = await crypto.subtle.importKey(
    'raw',
    await repoSalt(nonce),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, enc.encode(identity.toLowerCase())),
  )
  let h = 0
  for (let i = 0; i < 6; i++) h = h * 256 + (mac[i] ?? 0)
  return h
}
