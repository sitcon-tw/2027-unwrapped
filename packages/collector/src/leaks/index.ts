// Leak Receipts (payload key 5). Scans what the user typed to agents, what agents read in tool
// results and the shell history with the gitleaks rules, and keeps only
// type x source x month x level counts. Each distinct secret counts once per source, in the
// first month it was seen; dedup uses an HMAC with a per-run random key, held in memory only.
//
// The most dangerous hit is kept only masked (first 4 and last 2 characters) in the module
// preview: the terminal shows it, and it is saved with the rest of the preview in state.json
// (mode 0600) until finalize or `unwrapped clean` deletes that file. It never enters the payload.

import { createHmac, randomBytes } from 'node:crypto'

import { LeaksKey, type LeakItem, type LeaksModule } from '@unwrapped/codec/node'

import type { ModuleAdapter, ModuleResult, PreviewLine } from '../modules/types'
import type { CollectContext } from '../modules/types'
import { localTime } from '../time'
import { scan } from './rules'
import { claudeToolResults, codexToolResults, shellLines, type TextBlock } from './sources'
import { LEAK_SOURCE, leakLevel, leakType, leakTypeLabel } from './types'

/** Payload row cap (schema: at most 64 items). */
const MAX_ITEMS = 64

const SOURCE_LABEL: Record<number, string> = {
  [LEAK_SOURCE.PASTED]: 'you pasted it to an agent',
  [LEAK_SOURCE.AGENT_READ]: 'an agent read it in a tool result',
  [LEAK_SOURCE.SHELL]: 'shell history',
}

/**
 * Preview label of the machine-readable copy of the most dangerous hit (JSON of WorstLeak), so
 * the terminal can word the alert for a person or for an agent.
 */
export const WORST_LEAK = 'worst-leak'

export interface WorstLeak {
  /** codes.json leakType id. */
  type: number
  /** LEAK_SOURCE. */
  source: number
  year: number
  month: number
  masked: string
}

/** First 4 and last 2 characters; shorter secrets show less. Never the whole secret. */
export function maskSecret(secret: string): string {
  const s = secret.replace(/\s+/g, ' ')
  if (s.length >= 12) return `${s.slice(0, 4)}…${s.slice(-2)}`
  if (s.length >= 6) return `${s.slice(0, 2)}…`
  return '…'
}

interface Worst {
  level: number
  type: number
  source: number
  month: number
  masked: string
}

export class LeakTally {
  private readonly key = randomBytes(32)
  private readonly seen = new Map<string, { type: number; level: number; month: number }>()
  exampleKey = false
  worst: Worst | undefined

  /** Scan one block from `source`. Returns nothing; only counts are kept. */
  add(source: number, block: TextBlock, year: number): void {
    if (block.at === undefined) return
    const t = localTime(block.at, block.offset)
    if (t.year !== year) return
    for (const hit of scan(block.text)) {
      if (hit.example) {
        this.exampleKey = true
        continue
      }
      const type = leakType(hit.rule)
      const level = leakLevel(type, hit.secret)
      const id = `${source}:${createHmac('sha256', this.key).update(hit.secret).digest('base64')}`
      const cur = this.seen.get(id)
      if (cur) {
        if (t.month < cur.month) cur.month = t.month
      } else this.seen.set(id, { type, level, month: t.month })
      if (!this.worst || level > this.worst.level)
        this.worst = { level, type, source, month: t.month, masked: maskSecret(hit.secret) }
    }
  }

  module(): LeaksModule {
    const groups = new Map<string, [number, number, number, number, number]>()
    for (const [id, v] of this.seen) {
      const source = Number(id.slice(0, id.indexOf(':')))
      const k = `${v.type}/${source}/${v.month}/${v.level}`
      const g = groups.get(k)
      if (g) g[4]++
      else groups.set(k, [v.type, source, v.month, v.level, 1])
    }
    let items: LeakItem[] = [...groups.values()]
    if (items.length > MAX_ITEMS)
      items = [...items].sort((a, b) => b[4] - a[4] || a[0] - b[0]).slice(0, MAX_ITEMS)
    items = [...items].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3])
    return {
      [LeaksKey.items]: items,
      [LeaksKey.exampleKey]: this.exampleKey,
      [LeaksKey.total]: items.reduce((s, i) => s + i[4], 0),
    }
  }

  preview(year: number): PreviewLine[] {
    const m = this.module()
    const bySource = [LEAK_SOURCE.PASTED, LEAK_SOURCE.AGENT_READ, LEAK_SOURCE.SHELL].map((s) =>
      m[LeaksKey.items].filter((i) => i[1] === s).reduce((a, i) => a + i[4], 0),
    )
    const lines: PreviewLine[] = [
      {
        label: 'suspected secrets',
        value: `${m[LeaksKey.total]} (pasted ${bySource[0]}, read by agents ${bySource[1]}, shell ${bySource[2]})`,
      },
      { label: 'official example keys', value: m[LeaksKey.exampleKey] ? 'seen' : 'none' },
    ]
    if (this.worst) {
      const w = this.worst
      lines.push({
        label: 'most dangerous (only shown here)',
        value: `${leakTypeLabel(w.type)} ${w.masked} · ${SOURCE_LABEL[w.source]} · ${year}-${String(w.month).padStart(2, '0')}`,
      })
      const worst: WorstLeak = {
        type: w.type,
        source: w.source,
        year,
        month: w.month,
        masked: w.masked,
      }
      lines.push({ label: WORST_LEAK, value: JSON.stringify(worst) })
    }
    return lines
  }
}

export const leaksModule: ModuleAdapter<LeaksModule> = {
  name: 'leaks',
  async collect(ctx: CollectContext): Promise<ModuleResult<LeaksModule>> {
    const tally = new LeakTally()
    for (const m of ctx.shared.humanMessages)
      tally.add(LEAK_SOURCE.PASTED, { text: m.text, at: m.at, offset: m.offset }, ctx.year)
    const read = (b: TextBlock) => tally.add(LEAK_SOURCE.AGENT_READ, b, ctx.year)
    try {
      await claudeToolResults(ctx, read)
    } catch {
      ctx.warn('claude-code', 'tool results could not be scanned')
    }
    try {
      await codexToolResults(ctx, read)
    } catch {
      ctx.warn('codex', 'tool results could not be scanned')
    }
    try {
      await shellLines(ctx, (b) => tally.add(LEAK_SOURCE.SHELL, b, ctx.year))
    } catch {
      ctx.warn('other', 'shell history could not be scanned')
    }
    // leaks has no date range of its own: its sources are already in meta 6.
    return { data: tally.module(), dataRange: [], preview: tally.preview(ctx.year) }
  },
}
