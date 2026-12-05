// Read a folder of SC42 strings: one volunteer per file, any text around the string is fine.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { decodeSync, type DecodeError, type Payload } from './workspace.ts'

export interface Sample {
  /** Dataset label given on the command line, e.g. `real` or `control`. */
  set: string
  /** File name inside its folder (never printed for real samples). */
  file: string
  payload: Payload
}

export interface Rejected {
  set: string
  file: string
  error: DecodeError['kind']
}

/** Every regular, non-hidden file in `dir`, sorted by name. */
export function listFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => !f.startsWith('.') && statSync(join(dir, f)).isFile())
    .sort()
}

export function readSamples(
  dirs: readonly string[],
  set: string,
): { samples: Sample[]; rejected: Rejected[] } {
  const samples: Sample[] = []
  const rejected: Rejected[] = []
  for (const dir of dirs) {
    for (const file of listFiles(dir)) {
      const r = decodeSync(readFileSync(join(dir, file), 'utf8'))
      if (r.ok) samples.push({ set, file, payload: r.payload })
      else rejected.push({ set, file, error: r.error.kind })
    }
  }
  return { samples, rejected }
}
