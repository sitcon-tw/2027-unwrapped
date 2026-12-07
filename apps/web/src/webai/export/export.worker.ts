// Reads a chat export off the page. Only progress and the result (the counts) are posted back;
// the file stays a Blob handle and no message text ever leaves the worker.

import { readExportHere } from './read'
import type { ExportProgress, ExportResult } from './types'

export interface ExportRequest {
  file: Blob
  year: number | undefined
}

export type ExportResponse =
  { kind: 'progress'; progress: ExportProgress } | { kind: 'result'; result: ExportResult }

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ExportRequest>) => void) | null
  postMessage(message: ExportResponse): void
}

scope.onmessage = (e) => {
  const { file, year } = e.data
  readExportHere(file, {
    ...(year === undefined ? {} : { year }),
    onProgress: (progress) => scope.postMessage({ kind: 'progress', progress }),
  }).then(
    (result) => scope.postMessage({ kind: 'result', result }),
    () => scope.postMessage({ kind: 'result', result: { kind: 'error', reason: 'unreadable' } }),
  )
}
