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
export const TEMP_FILES_NOTE =
  'finalize will delete the temporary files in ~/.sitcon-unwrapped once it succeeds; `npx @sitcon/unwrapped clean` deletes them any time.'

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
    `    ${paint('cosmicLavender', '掃描本機 2026 紀錄中。程式本身不連網，不會上傳任何資料。')}`,
    '',
  ]
}

/** Lines after the progress rows. */
export function collectLinesHuman(r: CollectOutcome, paint: Painter): string[] {
  const lines = ['', `  ${paint('starlightCream', `收集完成（${r.seconds}s）`)}`]
  if (tasksWritten(r))
    lines.push(
      `  ${paint('cosmicLavender', '語意分析任務已寫入 ~/.sitcon-unwrapped/tasks/，請先交由 agent 完成判讀再執行 finalize。')}`,
    )
  lines.push(
    `  ${paint('cosmicLavender', '下一步：執行')} ${paint('celestialBlue', 'finalize')} ${paint('cosmicLavender', '打包結果並清除暫存檔。')}`,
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
      out.push({ module, where: '本機 git repo', span: span((s) => s === SOURCE.git) })
    if (module === 'agent') {
      const names = [...new Set(ranges.filter(([s]) => isAgent(s)).flatMap(([s]) => agentsOf(s)))]
      out.push({ module, where: names.join('、') || 'agent 對話紀錄', span: span(isAgent) })
    }
    if (module === 'shell') {
      const names = ranges.filter(([s]) => isShell(s)).map(([s]) => SOURCE_SHELL[s]!)
      out.push({ module, where: `${names.join('、') || 'shell'} 指令紀錄`, span: span(isShell) })
    }
    if (module === 'semantic') out.push({ module, where: '已完成 agent 判讀' })
    if (module === 'leaks') out.push({ module, where: 'agent 對話與 shell 紀錄' })
  }
  return out
}

const RECEIPT_TITLE: Record<ModuleName, string> = {
  git: 'git',
  agent: 'agent',
  shell: 'shell',
  semantic: '語意分析',
  leaks: '敏感資訊檢查',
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
  [LEAK_SOURCE.PASTED]: '你傳給 agent 的訊息',
  [LEAK_SOURCE.AGENT_READ]: 'agent 讀取的工具輸出',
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
    `${paint('starlightCream', 'Unwrapped')} ${paint('orbitBlue', '·')} ${paint('cosmicLavender', '2026 結果已打包')}`,
    BANNER_WIDTH,
  )
}

/** Everything `finalize` prints after the banner, ending with the string itself. */
export function finalizeLinesHuman(r: Finalized, paint: Painter): string[] {
  const lines: string[] = ['', `  ${paint('starlightCream', '資料來源')}`]
  for (const x of receipts(r)) {
    // Dates first: they are fixed width, so the free-text column lines up.
    const span = padDisplay(x.span ? `${dayString(x.span[0])} → ${dayString(x.span[1])}` : '', 26)
    lines.push(
      `   ${paint('celestialBlue', '✓')}  ${paint('cosmicLavender', padDisplay(RECEIPT_TITLE[x.module], 15))}${paint('orbitBlue', span)}${x.where}`,
    )
  }
  lines.push('', `  ${paint('signalPink', '詳細統計已編碼，貼回網站即可查看完整回顧。')}`)

  const w = worstLeak(r)
  if (w)
    lines.push(
      '',
      `  ${paint('signalPink', '!')} ${paint('starlightCream', `在${LEAK_WHERE_HUMAN[w.source]}發現疑似 ${leakTypeLabel(w.type)}（${w.masked}，${month(w)}）。`)}`,
      `    ${paint('cosmicLavender', '若仍在使用中，建議儘快撤換；此提醒僅顯示於終端機，不會寫入結果字串。')}`,
    )

  lines.push(
    '',
    r.copiedWith
      ? `  ${paint('celestialBlue', '✓')}  字串已複製到剪貼簿，同時儲存於 ${paint('celestialBlue', r.file)}`
      : `  ${paint('orbitBlue', '–')}  無法自動複製到剪貼簿；字串已儲存於 ${paint('celestialBlue', r.file)}，並輸出於下方`,
    `  ${paint('signalPink', '→')}  前往 ${paint('starlightCream', WEBSITE)} 貼上字串以查看結果`,
    '',
    r.framed,
  )
  return lines
}

/** stdout of `finalize --agent`; the last line is the string itself. */
export function finalizeLinesAgent(r: Finalized): string[] {
  const lines = [
    `done: the string (${r.framed.length} characters) is saved to ${r.file}`,
    r.copiedWith ? `clipboard: copied (${r.copiedWith}).` : 'clipboard: not available.',
    `next: reply in the user's language. Show the string (the last line below) in one code block, exactly as printed, so the user can copy it from the conversation; say whether it was copied to their clipboard; point out that it is also saved at ${r.file}; then tell them to paste it on ${WEBSITE}.`,
  ]
  const w = worstLeak(r)
  if (w)
    lines.push(
      `security: a likely ${leakTypeLabel(w.type)} appeared in ${LEAK_WHERE_AGENT[w.source]} (${month(w)}). Tell the user to rotate it if it is still valid; do not search for it.`,
    )
  lines.push(
    "copy the string as printed, but do not open, decode or summarise it or anything in ~/.sitcon-unwrapped: the user's stats are a surprise for the website.",
    r.framed,
  )
  return lines
}

const HUMAN_ISSUES: Record<string, string> = {
  'no collected data found; run `collect` first': '找不到收集資料，請先執行 collect',
  'the string is too long': '結果字串超過長度上限',
  'could not write the output file': '無法寫入輸出檔案',
}

export function finalizeFailedLines(issues: string[], agent: boolean): string[] {
  if (agent)
    return [
      'finalize stopped:',
      ...issues.map((i) => `  - ${i}`),
      'fix the labels and run finalize again; collect does not need to run again.',
    ]
  return ['', '  finalize 失敗：', ...issues.map((i) => `   - ${HUMAN_ISSUES[i] ?? i}`), '']
}

export function warningLine(w: string, agent: boolean): string {
  return agent ? `warning: ${w}` : `  警告：${w}`
}

// ---------------------------------------------------------------- clean

export function cleanLines(r: CleanResult): string[] {
  const lines = [r.removed.length ? `已刪除：${r.removed.join('、')}` : '沒有可清除的暫存檔']
  if (r.keptString) lines.push('已保留 sc42.txt（加上 --all 可一併刪除）')
  return lines
}
