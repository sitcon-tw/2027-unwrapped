// What collect, finalize and clean print, in two voices:
// - people at a terminal (the website's "我沒有 agent" path, the default): zh-TW, coloured,
//   and spoiler-free: it says where it read, never what it found. The website does the reveal.
// - agents (`--agent`): plain English with only what the agent needs to do its next step, and
//   still no stats, so the agent has nothing to spoil.

import { MetaKey } from '@unwrapped/codec/node'

import type { CollectOutcome } from '../collect'
import { AGENT, agentName, agentSource, SOURCE } from '../dicts'
import type { FinalizeResult } from '../finalize'
import { WORST_LEAK, type WorstLeak } from '../leaks/index'
import { LEAK_SOURCE, leakTypeLabel } from '../leaks/types'
import type { ModuleName } from '../modules/types'
import type { CleanResult } from '../paths'
import { dayString } from '../time'
import type { Painter } from './ansi'
import { BANNER_WIDTH } from './banner'
import { centre, padDisplay } from './text'

export const WEBSITE = 'https://unwrapped.sitcon.party'
const PACKAGE = '@sitcon/unwrapped'

/** Last line of `collect --agent`: the temporary files are short-lived. */
export const TEMP_FILES_NOTE = 'finalize will delete the temporary files in ~/.sitcon-unwrapped.'

type Finalized = Extract<FinalizeResult, { ok: true }>

const tasksWritten = (r: CollectOutcome): boolean =>
  r.state.results.semantic?.preview.some(
    (l) => l.label === 'tasks' && !l.value.startsWith('none'),
  ) ?? false

// ---------------------------------------------------------------- collect

/** stdout of `collect --agent`, in order; the last line is TEMP_FILES_NOTE. */
export function collectLinesAgent(r: CollectOutcome): string[] {
  const found = Object.entries(r.state.results)
    .map(
      ([k, v]) =>
        `${k} ${k === 'semantic' ? (tasksWritten(r) ? 'tasks written' : 'no tasks') : v?.data ? 'ok' : 'no data'}`,
    )
    .join(', ')
  const lines = [`collected in ${r.seconds}s: ${found || 'nothing'}`]
  if (tasksWritten(r))
    lines.push(
      'next: label every task file in ~/.sitcon-unwrapped/tasks/ as the prompt says, then run finalize',
    )
  lines.push(`next: npx ${PACKAGE} finalize --agent`)
  lines.push('the results are a surprise for the website: do not summarise them for the user.')
  lines.push(TEMP_FILES_NOTE)
  return lines
}

/** Header printed before the progress rows. */
export function collectHeader(paint: Painter): string[] {
  return [
    '',
    `  ${paint('signalPink', '✦')} ${paint('starlightCream', 'SITCON 2027 Unwrapped')}`,
    `    ${paint('cosmicLavender', '正在整理你的 2026。全部在這台電腦上跑，原始資料不會被上傳。')}`,
    '',
  ]
}

/** Lines after the progress rows. */
export function collectLinesHuman(r: CollectOutcome, paint: Painter): string[] {
  const lines = ['', `  ${paint('starlightCream', `收集完成，花了 ${r.seconds} 秒。`)}`]
  if (tasksWritten(r))
    lines.push(
      `  ${paint('cosmicLavender', '判讀任務放在 ~/.sitcon-unwrapped/tasks/，交給你的 agent 判讀完再 finalize。')}`,
    )
  lines.push(
    `  ${paint('cosmicLavender', '下一步是')} ${paint('celestialBlue', 'finalize')}${paint('cosmicLavender', '：把結果打包成一串字，順便清掉暫存檔。')}`,
    '',
  )
  return lines
}

// ---------------------------------------------------------------- finalize

const SOURCE_SHELL: Record<number, string> = {
  [SOURCE.fish]: 'fish',
  [SOURCE.zsh]: 'zsh',
  [SOURCE.bash]: 'bash',
}

/** Agent names for a transcript source, in dictionary order (never by usage). */
function agentsOf(source: number): string[] {
  if (source === SOURCE.claudeTranscripts || source === SOURCE.claudeHistory)
    return [agentName(AGENT.claudeCode)]
  return Object.values(AGENT)
    .filter((id) => id !== AGENT.none && id !== AGENT.other && agentSource(id) === source)
    .map(agentName)
}

interface Receipt {
  module: ModuleName
  where: string
  span?: [number, number]
}

/** Where each module read, with the overall date span. No counts: those belong to the story. */
function receipts(r: Finalized): Receipt[] {
  const ranges = r.payload[0][MetaKey.ranges] ?? []
  const span = (pick: (s: number) => boolean): [number, number] | undefined => {
    const own = ranges.filter(([s]) => pick(s))
    return own.length
      ? [Math.min(...own.map(([, f]) => f)), Math.max(...own.map(([, , l]) => l))]
      : undefined
  }
  const isShell = (s: number) => s in SOURCE_SHELL
  const isAgent = (s: number) => s !== SOURCE.git && !isShell(s)
  const out: Receipt[] = []
  for (const { module } of r.preview) {
    if (module === 'git')
      out.push({ module, where: '本機的 git repo', span: span((s) => s === SOURCE.git) })
    if (module === 'agent') {
      const names = [...new Set(ranges.filter(([s]) => isAgent(s)).flatMap(([s]) => agentsOf(s)))]
      out.push({ module, where: names.join('、') || 'agent 對話紀錄', span: span(isAgent) })
    }
    if (module === 'shell') {
      const names = ranges.filter(([s]) => isShell(s)).map(([s]) => SOURCE_SHELL[s]!)
      out.push({ module, where: `${names.join('、') || 'shell'} 的指令紀錄`, span: span(isShell) })
    }
    if (module === 'semantic') out.push({ module, where: '你的 agent 判讀完了' })
    if (module === 'leaks') out.push({ module, where: 'agent 對話與 shell 紀錄，掃描完成' })
  }
  return out
}

const RECEIPT_TITLE: Record<ModuleName, string> = {
  git: 'git',
  agent: 'agent',
  shell: 'shell',
  semantic: '語意分析',
  leaks: 'Leak Receipts',
}

function worstLeak(r: Finalized): WorstLeak | undefined {
  const line = r.preview
    .find((p) => p.module === 'leaks')
    ?.lines.find((l) => l.label === WORST_LEAK)
  if (!line) return undefined
  try {
    return JSON.parse(line.value) as WorstLeak
  } catch {
    return undefined
  }
}

const LEAK_WHERE_HUMAN: Record<number, string> = {
  [LEAK_SOURCE.PASTED]: '你貼給 agent 的訊息',
  [LEAK_SOURCE.AGENT_READ]: 'agent 讀到的工具輸出',
  [LEAK_SOURCE.SHELL]: 'shell 指令紀錄',
}

const LEAK_WHERE_AGENT: Record<number, string> = {
  [LEAK_SOURCE.PASTED]: 'a message the user sent to an agent',
  [LEAK_SOURCE.AGENT_READ]: 'a tool result an agent read',
  [LEAK_SOURCE.SHELL]: 'the shell history',
}

const month = (w: WorstLeak) => `${w.year}-${String(w.month).padStart(2, '0')}`

/** The line under the banner. */
export function bannerCaption(paint: Painter): string {
  return centre(
    `${paint('starlightCream', 'Unwrapped')} ${paint('orbitBlue', '·')} ${paint('cosmicLavender', '你的 2026，打包好了')}`,
    BANNER_WIDTH,
  )
}

/** Everything `finalize` prints after the banner, ending with the string itself. */
export function finalizeLinesHuman(r: Finalized, paint: Painter): string[] {
  const lines: string[] = ['', `  ${paint('starlightCream', '這次讀了這些地方')}`]
  for (const x of receipts(r)) {
    // Dates first: they are fixed width, so the free-text column lines up.
    const span = padDisplay(x.span ? `${dayString(x.span[0])} → ${dayString(x.span[1])}` : '', 26)
    lines.push(
      `   ${paint('celestialBlue', '✓')}  ${paint('cosmicLavender', padDisplay(RECEIPT_TITLE[x.module], 15))}${paint('orbitBlue', span)}${x.where}`,
    )
  }
  lines.push('', `  ${paint('signalPink', '數字和故事都還封著，貼到網站上再一起拆開。')}`)

  const w = worstLeak(r)
  if (w)
    lines.push(
      '',
      `  ${paint('signalPink', '!')} ${paint('starlightCream', `有一把 ${leakTypeLabel(w.type)}（${w.masked}）出現在${LEAK_WHERE_HUMAN[w.source]}裡（${month(w)}）。`)}`,
      `    ${paint('cosmicLavender', '如果它還有效，建議現在就去撤換。這行只印在這裡，不會進字串。')}`,
    )

  lines.push(
    '',
    r.copiedWith
      ? `  ${paint('celestialBlue', '✓')}  字串已經複製到剪貼簿，也存在 ${paint('celestialBlue', r.file)}`
      : `  ${paint('orbitBlue', '–')}  這台電腦沒辦法自動複製；字串存在 ${paint('celestialBlue', r.file)}，也印在最下面`,
    `  ${paint('signalPink', '→')}  回到 ${paint('starlightCream', WEBSITE)} 貼上，開始看你的 2026`,
    '',
    r.framed,
  )
  return lines
}

/** stdout of `finalize --agent`; the last line is the string itself. */
export function finalizeLinesAgent(r: Finalized): string[] {
  const lines = [
    `done: the string (${r.framed.length} characters) is saved to ${r.file}`,
    r.copiedWith
      ? `clipboard: copied (${r.copiedWith}). Tell the user to paste it on ${WEBSITE}.`
      : `clipboard: not available. Give the user the full path ${r.file} so they can paste or drop it on ${WEBSITE}; do not retype the string.`,
  ]
  const w = worstLeak(r)
  if (w)
    lines.push(
      `security: a likely ${leakTypeLabel(w.type)} appeared in ${LEAK_WHERE_AGENT[w.source]} (${month(w)}). Tell the user to rotate it if it is still valid; do not search for it.`,
    )
  lines.push(
    "do not open, decode or summarise the string or anything in ~/.sitcon-unwrapped: the user's stats are a surprise for the website.",
    r.framed,
  )
  return lines
}

export function finalizeFailedLines(issues: string[], agent: boolean): string[] {
  if (agent)
    return [
      'finalize stopped:',
      ...issues.map((i) => `  - ${i}`),
      'fix the labels and run finalize again; collect does not need to run again.',
    ]
  return ['', '  finalize 停下來了：', ...issues.map((i) => `   - ${i}`), '']
}

export function warningLine(w: string, agent: boolean): string {
  return agent ? `warning: ${w}` : `  注意：${w}`
}

// ---------------------------------------------------------------- clean

export function cleanLines(r: CleanResult): string[] {
  const lines = [r.removed.length ? `刪掉了：${r.removed.join('、')}` : '沒有要刪的東西']
  if (r.keptString) lines.push('sc42.txt 留著（加 --all 也一起刪）')
  return lines
}
