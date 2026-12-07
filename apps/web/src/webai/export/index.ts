// Read a ChatGPT or Claude.ai data export in the browser and turn it into an SC42 payload (meta
// and the agent module), so the agent stories can play for people who chat on the web instead of
// using a coding agent. Nothing is uploaded: the file is read in a Web Worker (on the page where
// workers are unavailable), and only the counts come back.
//
// Accepts the export's .zip as downloaded, or its conversations.json alone; which one, and which
// service, is told from the content, not the file name.
//
// What these exports can't tell, compared with a coding agent's transcripts: there are no
// interrupts and no plan mode (agent 10 and 11 are 0, so the persona's PROCESS axis rests on
// short follow-ups and numbered first messages only), no prompt history beyond the conversations,
// no masked first message (agent 19 is absent), and Claude.ai names no model (agent 1 is empty).

import type { ExportRequest, ExportResponse } from './export.worker'
import type { ExportProgress, ExportResult, ReadExportOptions } from './types'

export type { ExportError, ExportProgress, ExportResult, ExportSource } from './types'

async function readOnPage(file: Blob, opts: ReadExportOptions): Promise<ExportResult> {
  const { readExportHere } = await import('./read')
  return readExportHere(file, opts)
}

function startWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  try {
    return new Worker(new URL('./export.worker.ts', import.meta.url), {
      type: 'module',
      name: 'chat-export',
    })
  } catch {
    return null
  }
}

/**
 * Read a chat export. Resolves with the payload or the reason it can't be read; rejects only
 * when `signal` aborts (with the signal's reason).
 */
export function readExport(
  file: Blob,
  opts: { year?: number; signal?: AbortSignal; onProgress?: (p: ExportProgress) => void } = {},
): Promise<ExportResult> {
  const { signal, onProgress } = opts
  if (signal?.aborted) return Promise.reject(signal.reason as Error)
  const worker = startWorker()
  if (!worker) return readOnPage(file, opts)
  return new Promise<ExportResult>((resolve, reject) => {
    let heard = false
    const stop = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      stop()
      reject(signal?.reason as Error)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    worker.onmessage = (e: MessageEvent<ExportResponse>) => {
      heard = true
      const msg = e.data
      if (msg.kind === 'progress') {
        onProgress?.(msg.progress)
        return
      }
      stop()
      resolve(msg.result)
    }
    worker.onerror = (e) => {
      e.preventDefault()
      stop()
      // The worker failed to load: read on the page. It crashed mid-way: give up.
      if (heard) resolve({ kind: 'error', reason: 'unreadable' })
      else readOnPage(file, opts).then(resolve, reject)
    }
    const request: ExportRequest = { file, year: opts.year }
    worker.postMessage(request)
  })
}
