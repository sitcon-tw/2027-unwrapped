// Identity filter for shell command names that would be stored as text. Such text can end up on
// a share card, so a name that contains the user's account name, the machine's hostname, an
// email local part or a repo name, or that looks like a hash or id, is never kept as text: it is
// counted in an anonymous "other" bucket (shell 0 and 7 still include it).

import { hostname, userInfo } from 'node:os'

import type { CollectContext } from '../modules/types'

/** Tokens shorter than this only match a name exactly, so "ed" does not hide `sed`. */
const MIN_SUBSTRING = 3
/** 8+ hex characters anywhere: commit hashes, uuids, hex ids. */
const HEX_RUN = /[0-9a-f]{8,}/i

export interface IdentityTokens {
  /** Lower-cased, deduplicated. */
  tokens: string[]
}

function osUser(): string | undefined {
  try {
    return userInfo().username
  } catch {
    return undefined
  }
}

function osHost(): string | undefined {
  try {
    return hostname()
  } catch {
    return undefined
  }
}

/** Every identifying string for this run: account names, hostnames, email local parts, repo names. */
export function identityTokens(ctx: CollectContext): IdentityTokens {
  const raw: string[] = []
  const users = ctx.identity?.users ?? [ctx.env.USER, ctx.env.LOGNAME, osUser()]
  const hosts = ctx.identity?.hosts ?? [ctx.env.HOSTNAME, osHost()]
  for (const u of users) if (u) raw.push(u)
  for (const h of hosts) {
    if (!h) continue
    raw.push(h, h.split('.')[0] ?? h)
  }
  for (const e of ctx.emails) {
    const local = e.split('@')[0] ?? ''
    raw.push(local, ...local.split(/[+.]/))
  }
  for (const r of ctx.shared.repoNames) raw.push(r, ...r.split('/'))
  const tokens = [...new Set(raw.map((t) => t.trim().toLowerCase()).filter(Boolean))]
  return { tokens }
}

/** True when a command name must not be stored as text. */
export function isSensitiveName(name: string, id: IdentityTokens): boolean {
  if (HEX_RUN.test(name)) return true
  const n = name.toLowerCase()
  return id.tokens.some((t) => (t.length >= MIN_SUBSTRING ? n.includes(t) : n === t))
}
