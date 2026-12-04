import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createInterface } from 'node:readline'

/** Files bigger than this are skipped (PLAN-impl: streaming reads, skip > 50 MB). */
export const MAX_FILE_BYTES = 50 * 1024 * 1024

/** True when the file exists, is a regular file and is within the size limit. */
export async function readable(path: string, max = MAX_FILE_BYTES): Promise<boolean> {
  try {
    const s = await stat(path)
    return s.isFile() && s.size <= max
  } catch {
    return false
  }
}

/** Stream a text file line by line. Yields nothing when the file is missing or too big. */
export async function* lines(path: string, max = MAX_FILE_BYTES): AsyncGenerator<string> {
  if (!(await readable(path, max))) return
  const rl = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  })
  try {
    for await (const line of rl) yield line
  } finally {
    rl.close()
  }
}

/** Parse one JSONL line into an object, or undefined. */
export function parseLine(
  line: string,
  reviver?: (key: string, value: unknown) => unknown,
): Record<string, unknown> | undefined {
  if (line.length === 0 || line[0] !== '{') return undefined
  try {
    const v: unknown = JSON.parse(line, reviver)
    return v !== null && typeof v === 'object' && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}
