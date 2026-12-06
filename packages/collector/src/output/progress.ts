// collect's progress for people at a terminal: one row per module with a spinning moon, how
// long it has taken and how it ended, and a halftone bar that fills in the KV's gradient.
// Without a TTY it prints one plain line per finished module instead of animating.

import type { ModuleStatus, ProgressEvent } from '../collect'
import type { ModuleName } from '../modules/types'
import type { Colour, Painter } from './ansi'
import { padDisplay } from './text'

/** What each module is doing, in words a person reads while waiting. */
export const MODULE_TASK: Record<ModuleName, string> = {
  agent: '讀 agent 對話紀錄',
  git: '翻 git 紀錄',
  shell: '數 shell 指令',
  leaks: '掃描外洩的密鑰',
  semantic: '準備給 agent 的判讀任務',
}

const STATUS_TEXT: Record<ModuleStatus, string> = {
  data: '找到了',
  empty: '這台電腦上沒有',
  failed: '讀不了，先跳過',
  unavailable: '這一版還沒有',
}

const MOON = ['◐', '◓', '◑', '◒']
const GRADIENT: Colour[] = ['orbitBlue', 'celestialBlue', 'cosmicLavender', 'signalPink']
const BAR = 36
const FRAME_MS = 90

interface Row {
  module: ModuleName
  state: 'waiting' | 'running' | ModuleStatus
  startedAt?: number
  endedAt?: number
}

export interface ProgressView {
  handle(e: ProgressEvent): void
  /** Draw the last frame and give the cursor back. */
  stop(): void
}

export function progressView(
  write: (s: string) => void,
  paint: Painter,
  animate: boolean,
  now: () => number = Date.now,
): ProgressView {
  let rows: Row[] = []
  let frame = 0
  let drawn = 0
  let timer: ReturnType<typeof setInterval> | undefined

  const seconds = (r: Row) =>
    r.startedAt === undefined ? '' : `${(((r.endedAt ?? now()) - r.startedAt) / 1000).toFixed(1)}s`

  const rowLine = (r: Row): string => {
    const label = padDisplay(MODULE_TASK[r.module], 26)
    if (r.state === 'waiting')
      return `   ${paint('orbitBlue', '·')}  ${paint('cosmicLavender', label)}${paint('orbitBlue', '等一下')}`
    if (r.state === 'running') {
      const dots = Array.from({ length: 5 }, (_, i) => {
        const d = (frame - i + 50) % 6
        return d === 0
          ? paint('starlightCream', '●')
          : d === 1
            ? paint('signalPink', '•')
            : paint('orbitBlue', '·')
      }).join('')
      return `   ${paint('signalPink', MOON[frame % MOON.length]!)}  ${paint('starlightCream', label)}${dots}  ${paint('orbitBlue', seconds(r))}`
    }
    const ok = r.state === 'data'
    const mark = ok ? paint('celestialBlue', '✓') : paint('orbitBlue', '–')
    const text = r.module === 'semantic' && ok ? '任務檔備好了' : STATUS_TEXT[r.state]
    return `   ${mark}  ${paint('cosmicLavender', label)}${paint(ok ? 'celestialBlue' : 'orbitBlue', padDisplay(text, 16))}${paint('orbitBlue', seconds(r))}`
  }

  const barLine = (): string => {
    const total = Math.max(1, rows.length)
    const done = rows.filter((r) => r.state !== 'waiting' && r.state !== 'running').length
    const running = rows.some((r) => r.state === 'running')
    const filled = Math.round((done / total) * BAR)
    const segment = running ? Math.max(1, Math.round(BAR / total)) : 0
    const cells: string[] = []
    for (let i = 0; i < BAR; i++) {
      if (i < filled) cells.push(paint(GRADIENT[Math.floor((i / BAR) * GRADIENT.length)]!, '●'))
      else if (i < filled + segment) {
        // The module being read: a comet sweeping through its share of the bar.
        const head = filled + (frame % segment)
        cells.push(
          i === head ? paint('starlightCream', '●') : paint('cosmicLavender', i < head ? 'o' : '·'),
        )
      } else cells.push(paint('orbitBlue', '·'))
    }
    return `   ${cells.join('')}  ${paint('starlightCream', `${done}/${rows.length}`)}`
  }

  const draw = () => {
    const lines = [...rows.map(rowLine), '', barLine()]
    let out = drawn > 0 ? `\x1b[${drawn}F` : ''
    for (const l of lines) out += `\x1b[2K${l}\n`
    write(out)
    drawn = lines.length
    frame++
  }

  const restoreCursor = () => write('\x1b[?25h')

  return {
    handle(e) {
      if (e.kind === 'plan') {
        rows = e.modules.map((module) => ({ module, state: 'waiting' }))
        if (animate) {
          write('\x1b[?25l')
          process.once('exit', restoreCursor)
          draw()
          timer = setInterval(draw, FRAME_MS)
        }
        return
      }
      const row = rows.find((r) => r.module === e.module)
      if (!row) return
      if (e.kind === 'start') {
        row.state = 'running'
        row.startedAt = now()
      } else {
        row.state = e.status
        row.endedAt = now()
        row.startedAt ??= row.endedAt
        if (!animate) write(rowLine(row) + '\n')
      }
      if (animate) draw()
    },
    stop() {
      if (timer) clearInterval(timer)
      if (animate) {
        draw()
        restoreCursor()
        process.removeListener('exit', restoreCursor)
      }
    },
  }
}
