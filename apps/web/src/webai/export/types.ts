import type { Payload } from '@unwrapped/codec'

/** Which web chat the export came from. */
export type ExportSource = 'chatgpt' | 'claude-ai'

/**
 * Why an export could not be read.
 * - `not-an-export`: neither a ChatGPT nor a Claude.ai data export (zip or conversations.json).
 * - `too-large`: the file, one zip entry or one conversation is past the size limits.
 * - `no-messages-in-year`: a valid export without a single message typed in the year.
 * - `unreadable`: a broken zip, deflate stream or JSON, or an unsupported zip feature.
 */
export type ExportError = 'not-an-export' | 'too-large' | 'no-messages-in-year' | 'unreadable'

/**
 * Progress, in phase order. `reading`: finding the conversations (zip directory), 0/1 then 1/1.
 * `parsing`: compressed bytes of the conversation files read so far (the file's bytes for a bare
 * conversations.json); conversations are counted as they are parsed. `counting`: building and
 * checking the payload, 0/1 then 1/1.
 */
export interface ExportProgress {
  phase: 'reading' | 'parsing' | 'counting'
  done: number
  total: number
}

export type ExportResult =
  | {
      kind: 'ok'
      source: ExportSource
      /** Meta (key 0) and the agent module (key 2), validated like a decoded SC42 string. */
      payload: Payload
      /** Conversations with at least one message typed in the year. */
      conversations: number
      /** Messages typed in the year. */
      messages: number
      /** Epoch seconds of the first and the last message typed in the year. */
      range: { first: number; last: number }
    }
  | { kind: 'error'; reason: ExportError }

export interface ReadExportOptions {
  /** Calendar year to count (local time at each message). Default: the payload year, 2026. */
  year?: number
  /** Aborting rejects the promise with the signal's reason and stops the work. */
  signal?: AbortSignal
  onProgress?: (p: ExportProgress) => void
}
