// The payload a chat export turns into: meta (key 0) built the way the collector's finalize does,
// plus the agent module (key 2).

import {
  type AgentModule,
  DICT_VERSIONS,
  type Meta,
  MetaKey,
  type Payload,
  PayloadKey,
} from '@unwrapped/codec'

import { browserOffset } from './time'

/** meta 0 for payloads built in the browser from a chat export (the collector writes its semver). */
export const WEB_EXPORT_COLLECTOR = 'web-export'

/** meta 9 allows up to a day. */
const MAX_SECONDS = 86400

export interface PayloadInput {
  module: AgentModule
  /** codes.json `source` of the export. */
  source: number
  /** Local days (days since 1970-01-01) of the first and last counted message. */
  firstDay: number
  lastDay: number
  year: number
  /** Epoch seconds when reading started and when it finished. */
  startedAt: number
  now: number
}

export function buildPayload(p: PayloadInput): Payload {
  const meta: Meta = {
    [MetaKey.collector]: WEB_EXPORT_COLLECTOR,
    // No agent ran the semantic step.
    [MetaKey.agent]: 0,
    // No prompt was issued, so there is no nonce to echo.
    [MetaKey.nonce]: 0,
    [MetaKey.generatedAt]: p.now,
    [MetaKey.tzOffset]: browserOffset(p.now),
    [MetaKey.modules]: [PayloadKey.agent],
    [MetaKey.ranges]: [[p.source, p.firstDay, p.lastDay]],
    [MetaKey.dicts]: DICT_VERSIONS,
    [MetaKey.year]: p.year,
    [MetaKey.collectSeconds]: Math.min(MAX_SECONDS, Math.max(0, p.now - p.startedAt)),
  }
  return { [PayloadKey.meta]: meta, [PayloadKey.agent]: p.module }
}
