import type { CardSpec } from '@unwrapped/model'

type Json = CardSpec['data'][string]

/** Card data as a typed record. Specs are built by specs.ts, so the shape is trusted. */
export function readData<T>(spec: CardSpec): T {
  return spec.data as unknown as T
}

/** A typed card record as `CardSpec.data` (plain, JSON-safe fields only). */
export function toData<T extends { [K in keyof T]: Json }>(data: T): CardSpec['data'] {
  return data
}
