// Reads a chat export on the current thread. export.worker.ts runs this off the page; index.ts
// falls back to calling it directly where a worker can't start.
//
// The file is streamed: the zip directory is read, the conversations entries are inflated as a
// stream, the JSON array is split into conversations, and each conversation is turned into a
// session, counted and dropped. Message text never outlives its conversation; only the counts
// (the agent module) come out.

import {
  AgentAccumulator,
  AgentKey,
  type AgentInputSink,
  type AgentSession,
  localTime,
  PAYLOAD_YEAR,
  validatePayloadV1,
} from '@unwrapped/codec'

import { chatgptSession, isChatGptConversation } from './chatgpt'
import { claudeAiSession, isClaudeAiConversation } from './claude-ai'
import { JsonArraySplitter, JsonShapeError } from './json-array'
import { buildPayload } from './payload'
import { EXPORT_AGENTS } from './sources'
import type {
  ExportError,
  ExportProgress,
  ExportResult,
  ExportSource,
  ReadExportOptions,
} from './types'
import {
  blobStream,
  counted,
  looksLikeZip,
  openEntry,
  readBytes,
  readZipDirectory,
  ZipError,
} from './zip'

export const EXPORT_LIMITS = {
  /** Largest file accepted, a zip or a bare conversations.json. */
  fileBytes: 1024 ** 3,
  /** Inflating one zip entry stops past this. */
  entryBytes: 1.5 * 1024 ** 3,
  /** One conversation's JSON (a JavaScript string holds at most about 512 M characters). */
  conversationBytes: 256 * 1024 ** 2,
  /** The zip's central directory. */
  directoryBytes: 64 * 1024 ** 2,
}
export type ExportLimits = typeof EXPORT_LIMITS

export interface ReadHereOptions extends ReadExportOptions {
  /** Clock, epoch milliseconds (tests). */
  now?: () => number
  /** Smaller limits (tests). */
  limits?: Partial<ExportLimits>
}

class ExportFailure extends Error {
  override name = 'ExportFailure'
  readonly reason: ExportError
  constructor(reason: ExportError) {
    super(`chat export: ${reason}`)
    this.reason = reason
  }
}

const failure = (reason: ExportError): ExportResult => ({ kind: 'error', reason })

/** One conversations file: its size on disk (progress) and its bytes as a stream. */
interface Part {
  bytes: number
  open(onRaw: (bytes: number) => void): Promise<ReadableStream<Uint8Array>>
}

/** conversations.json, or conversations-000.json and so on, anywhere in the archive. */
const CONVERSATIONS = /(?:^|\/)conversations[^/]*\.json$/i

/** First byte that is not a byte order mark or whitespace. */
function firstByte(head: Uint8Array): number | undefined {
  let i = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0
  while (i < head.length && [0x20, 0x0a, 0x0d, 0x09].includes(head[i]!)) i++
  return head[i]
}

/** The conversations files in the upload, told apart by content: a JSON array, or a zip. */
async function locate(file: Blob, limits: ExportLimits): Promise<Part[]> {
  const head = await readBytes(file, 0, 64)
  if (firstByte(head) === 0x5b /* [ */) {
    return [
      { bytes: file.size, open: (onRaw) => Promise.resolve(counted(blobStream(file), onRaw)) },
    ]
  }
  if (!looksLikeZip(head)) throw new ExportFailure('not-an-export')
  const entries = (await readZipDirectory(file, limits.directoryBytes))
    .filter((e) => CONVERSATIONS.test(e.name) && !/(?:^|\/)__MACOSX\//.test(e.name))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  if (entries.length === 0) throw new ExportFailure('not-an-export')
  return entries.map((e) => ({
    bytes: e.compressedSize,
    open: (onRaw) => openEntry(file, e, onRaw),
  }))
}

/** Read a stream to its end, refusing more than `maxBytes`. */
async function consume(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
  signal: AbortSignal | undefined,
  onChunk: (chunk: Uint8Array) => void,
): Promise<void> {
  const reader = stream.getReader()
  let total = 0
  try {
    for (;;) {
      signal?.throwIfAborted()
      const { done, value } = await reader.read()
      if (done) return
      total += value.length
      if (total > maxBytes) throw new ExportFailure('too-large')
      onChunk(value)
    }
  } catch (e) {
    await reader.cancel().catch(() => undefined)
    throw e
  }
}

/** Progress callback that skips updates smaller than 1% of a phase. */
function reporter(cb: ((p: ExportProgress) => void) | undefined) {
  let last: ExportProgress | undefined
  return (phase: ExportProgress['phase'], done: number, total: number, force = false): void => {
    if (!cb) return
    if (!force && last?.phase === phase && done - last.done < total / 100) return
    last = { phase, done, total }
    cb(last)
  }
}

export async function readExportHere(
  file: Blob,
  opts: ReadHereOptions = {},
): Promise<ExportResult> {
  const year = opts.year ?? PAYLOAD_YEAR
  const limits: ExportLimits = { ...EXPORT_LIMITS, ...opts.limits }
  const clock = opts.now ?? Date.now
  const { signal } = opts
  const report = reporter(opts.onProgress)
  const startedAt = Math.floor(clock() / 1000)

  const acc = new AgentAccumulator(year)
  let source: ExportSource | undefined
  let sink: AgentInputSink | undefined
  const seen = new Set<string>()
  let first = Infinity
  let last = -Infinity
  let elements = 0
  const decoder = new TextDecoder()

  const onElement = (bytes: Uint8Array): void => {
    let value: unknown
    try {
      value = JSON.parse(decoder.decode(bytes))
    } catch {
      throw new ExportFailure('unreadable')
    }
    const fallbackId = `#${elements++}`
    if (source === undefined) {
      if (isChatGptConversation(value)) source = 'chatgpt'
      else if (isClaudeAiConversation(value)) source = 'claude-ai'
      else throw new ExportFailure('not-an-export')
      sink = acc.begin(EXPORT_AGENTS[source].agent)
    }
    // Entries that do not look like the export's conversations are skipped.
    let session: AgentSession | undefined
    if (source === 'chatgpt' && isChatGptConversation(value))
      session = chatgptSession(value as Record<string, unknown>, fallbackId)
    else if (source === 'claude-ai' && isClaudeAiConversation(value))
      session = claudeAiSession(value as Record<string, unknown>, fallbackId)
    if (!session || seen.has(session.id)) return
    seen.add(session.id)
    for (const e of session.events) {
      if (e.kind !== 'human' || localTime(e.at, e.offset).year !== year) continue
      if (e.at < first) first = e.at
      if (e.at > last) last = e.at
    }
    sink?.session(session)
  }

  try {
    signal?.throwIfAborted()
    if (file.size > limits.fileBytes) return failure('too-large')
    report('reading', 0, 1, true)
    const parts = await locate(file, limits)
    report('reading', 1, 1, true)
    const total = parts.reduce((n, p) => n + p.bytes, 0)
    let done = 0
    report('parsing', 0, total, true)
    for (const part of parts) {
      const splitter = new JsonArraySplitter(limits.conversationBytes)
      const stream = await part.open((n) => {
        done += n
      })
      await consume(stream, limits.entryBytes, signal, (chunk) => {
        splitter.push(chunk, onElement)
        report('parsing', done, total)
      })
      splitter.end()
    }
    report('parsing', total, total, true)

    report('counting', 0, 1, true)
    sink?.end()
    const { module, transcriptDays } = acc.finish()
    if (!module || source === undefined) return failure('no-messages-in-year')
    const { agent, source: sourceCode } = EXPORT_AGENTS[source]
    let firstDay = Infinity
    let lastDay = -Infinity
    for (const d of transcriptDays.get(agent) ?? []) {
      if (d < firstDay) firstDay = d
      if (d > lastDay) lastDay = d
    }
    const payload = buildPayload({
      module,
      source: sourceCode,
      firstDay,
      lastDay,
      year,
      startedAt,
      now: Math.floor(clock() / 1000),
    })
    // The same schema check a decoded SC42 string goes through, so the model can trust it.
    if (validatePayloadV1(payload).length > 0) return failure('unreadable')
    report('counting', 1, 1, true)
    return {
      kind: 'ok',
      source,
      payload,
      conversations: module[AgentKey.sessions],
      messages: module[AgentKey.messages],
      range: { first, last },
    }
  } catch (e) {
    if (signal?.aborted) throw signal.reason
    if (e instanceof ExportFailure || e instanceof ZipError) return failure(e.reason)
    if (e instanceof JsonShapeError) {
      if (e.reason === 'too-large') return failure('too-large')
      const shape = e.reason === 'not-array' || e.reason === 'not-object'
      return failure(shape && source === undefined ? 'not-an-export' : 'unreadable')
    }
    return failure('unreadable')
  }
}
