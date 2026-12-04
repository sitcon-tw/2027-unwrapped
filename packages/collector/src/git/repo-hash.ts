// Salted repo hash (docs/contracts/payload.md "Repo hash"), node:crypto twin of
// packages/model/fixtures/repo-hash.ts. Only this number ever leaves the machine.

import { createHash, createHmac } from 'node:crypto'

export function repoSalt(nonce: number): Buffer {
  return createHash('sha256').update(`sc42/repo-salt/v1/${nonce}`).digest()
}

/** First 6 bytes (big-endian) of HMAC-SHA256(salt, lower-case identity). */
export function repoHash(nonce: number, identity: string): number {
  const mac = createHmac('sha256', repoSalt(nonce)).update(identity.toLowerCase()).digest()
  return mac.readUIntBE(0, 6)
}
