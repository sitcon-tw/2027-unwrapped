// Section constructors shared by every builder.

import type { MissingReason, Section } from './types'

export const ok = <T>(value: T): Section<T> => ({ ok: true, value })
export const missing = <T>(reason: MissingReason): Section<T> => ({ ok: false, reason })

/** Year this edition of Unwrapped looks back on. */
export const YEAR = 2026
