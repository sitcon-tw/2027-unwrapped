import { mkdir, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  encodeSync,
  FramedTooLongError,
  MetaKey,
  PayloadInvalidError,
  type Meta,
  type Payload,
  type SourceRange,
} from '@unwrapped/codec/node'

import { copyToClipboard } from './clipboard'
import { DICT_VERSIONS } from './dicts'
import { detectAgent } from './env'
import { MODULES, type FinalizeContext } from './modules/registry'
import { MODULE_KEY, MODULE_NAMES, type ModuleName, type PreviewLine } from './modules/types'
import { outPaths } from './paths'
import { readState, removeState, type CollectState } from './state'
import { machineOffset } from './time'

export interface FinalizeOptions {
  home?: string
  env?: Readonly<Record<string, string | undefined>>
  now?: () => number
  /** Skip the clipboard (tests). */
  clipboard?: boolean
}

export type FinalizeResult =
  | {
      ok: true
      framed: string
      payload: Payload
      file: string
      /** Clipboard command that worked, or undefined. */
      copiedWith: string | undefined
      preview: { module: ModuleName; lines: PreviewLine[] }[]
      warnings: string[]
      state: CollectState
    }
  | { ok: false; reason: 'no-state' | 'invalid' | 'write-failed'; issues: string[] }

/** finalize: validate, build the payload, encode, write sc42.txt, copy, delete task files. */
export async function runFinalize(opts: FinalizeOptions = {}): Promise<FinalizeResult> {
  const home = opts.home ?? homedir()
  const env = opts.env ?? process.env
  const now = opts.now ?? (() => Math.floor(Date.now() / 1000))
  const paths = outPaths(home)
  const state = await readState(paths.state)
  if (!state)
    return {
      ok: false,
      reason: 'no-state',
      issues: ['no collected data found; run `collect` first'],
    }

  // 1. Validation hooks (B5: semantic and leaks labels).
  const payload: Partial<Payload> = {}
  const previews: { module: ModuleName; lines: PreviewLine[] }[] = []
  let agent = detectAgent(env)
  const fctx: FinalizeContext = {
    home,
    outDir: paths.dir,
    tasksDir: paths.tasks,
    labelsDir: paths.labels,
    collected: state.results,
    local: state.local,
    payload,
    agent,
    setAgent: (id) => {
      agent = id
    },
  }
  const issues: string[] = []
  const ranges: SourceRange[] = []
  for (const name of MODULE_NAMES) {
    if (!state.modules.includes(name)) continue
    const collected = state.results[name]
    let data: unknown = collected?.data ?? null
    let preview = collected?.preview ?? []
    const mod = MODULES[name]
    if (mod?.finalize) {
      const out = await mod.finalize(fctx)
      issues.push(...out.issues)
      if (out.data !== undefined) data = out.data
      if (out.preview) preview = out.preview
    }
    if (data === null || data === undefined) continue
    ;(payload as Record<number, unknown>)[MODULE_KEY[name]] = data
    ranges.push(...(collected?.dataRange ?? []))
    previews.push({ module: name, lines: preview })
  }
  if (issues.length > 0) return { ok: false, reason: 'invalid', issues }

  // 2. Compose and encode.
  const at = now()
  const present = MODULE_NAMES.filter(
    (n) => (payload as Record<number, unknown>)[MODULE_KEY[n]] !== undefined,
  ).map((n) => MODULE_KEY[n])
  const meta: Meta = {
    [MetaKey.collector]: state.collector,
    [MetaKey.agent]: agent,
    [MetaKey.nonce]: state.nonce,
    [MetaKey.generatedAt]: at,
    [MetaKey.tzOffset]: machineOffset(at),
    [MetaKey.modules]: present,
    [MetaKey.ranges]: mergeRanges(ranges),
    [MetaKey.dicts]: DICT_VERSIONS,
    [MetaKey.year]: state.year,
    [MetaKey.collectSeconds]: Math.max(0, at - state.startedAt),
  }
  const full = { ...payload, 0: meta }
  let framed: string
  try {
    framed = encodeSync(full)
  } catch (e) {
    if (e instanceof PayloadInvalidError) {
      return {
        ok: false,
        reason: 'invalid',
        issues: e.issues.map((i) => `schema: ${i.path} ${i.message}`),
      }
    }
    if (e instanceof FramedTooLongError)
      return { ok: false, reason: 'invalid', issues: ['the string is too long'] }
    throw e
  }

  // 3. Write sc42.txt.
  try {
    await mkdir(paths.dir, { recursive: true, mode: 0o700 })
    await writeFile(paths.sc42, framed + '\n', { mode: 0o600 })
  } catch {
    return { ok: false, reason: 'write-failed', issues: ['could not write the output file'] }
  }

  // 4. Clipboard; failure never stops finalize.
  const copiedWith = opts.clipboard === false ? undefined : copyToClipboard(framed)

  // 5. Delete task files and the collect state.
  await rm(paths.tasks, { recursive: true, force: true })
  await rm(paths.labels, { recursive: true, force: true })
  for (const name of MODULE_NAMES) {
    for (const f of MODULES[name]?.cleanup ?? [])
      await rm(join(paths.dir, f), { recursive: true, force: true })
  }
  await removeState(paths.state)

  return {
    ok: true,
    framed,
    payload: full,
    file: paths.sc42,
    copiedWith,
    preview: previews,
    warnings: state.warnings,
    state,
  }
}

/** One range per source (sources can come from several modules), sorted by source. */
function mergeRanges(ranges: SourceRange[]): SourceRange[] {
  const m = new Map<number, [number, number]>()
  for (const [s, f, l] of ranges) {
    const cur = m.get(s)
    m.set(s, cur ? [Math.min(cur[0], f), Math.max(cur[1], l)] : [f, l])
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([s, [f, l]]) => [s, f, l] as const)
}
