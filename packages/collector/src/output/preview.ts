import type { ModuleName, PreviewLine } from '../modules/types'
import type { Painter } from './ansi'

const TITLES: Record<ModuleName, string> = {
  git: 'git',
  agent: 'agents',
  shell: 'shell',
  semantic: 'semantic',
  leaks: 'leak receipts',
}

/** Human-readable module summaries, one block per module. */
export function renderPreview(
  preview: { module: ModuleName; lines: PreviewLine[] }[],
  paint: Painter,
): string {
  const out: string[] = []
  for (const { module, lines } of preview) {
    out.push(paint('orbitBlue', `■ ${TITLES[module]}`))
    const w = Math.max(...lines.map((l) => l.label.length), 0)
    for (const l of lines) out.push(`  ${paint('cosmicLavender', l.label.padEnd(w))}  ${l.value}`)
  }
  return out.join('\n')
}
