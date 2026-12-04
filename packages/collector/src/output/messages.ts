import type { CollectOutcome } from '../collect'
import type { CleanResult } from '../paths'

/** Last line of `collect`: the temporary files are short-lived. */
export const TEMP_FILES_NOTE = 'finalize will delete the temporary files in ~/.sitcon-unwrapped.'

/** stdout lines of `collect`, in order; the last one is TEMP_FILES_NOTE. */
export function collectLines(r: CollectOutcome): string[] {
  const found = Object.entries(r.state.results)
    .map(([k, v]) => `${k} ${v?.data ? 'ok' : 'no data'}`)
    .join(', ')
  return [
    `collected in ${r.seconds}s: ${found}`,
    'next: npx @sitcon/unwrapped finalize',
    TEMP_FILES_NOTE,
  ]
}

export function cleanLines(r: CleanResult): string[] {
  const lines = [r.removed.length ? `removed: ${r.removed.join(', ')}` : 'nothing to remove']
  if (r.keptString) lines.push('kept sc42.txt (use --all to delete it too)')
  return lines
}
