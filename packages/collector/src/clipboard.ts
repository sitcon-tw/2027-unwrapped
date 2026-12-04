import { spawnSync } from 'node:child_process'

/** Clipboard commands in the order the spec asks for. */
export const CLIPBOARD_COMMANDS: readonly (readonly [string, ...string[]])[] = [
  ['pbcopy'],
  ['wl-copy'],
  ['xclip', '-selection', 'clipboard'],
  ['xsel', '--clipboard', '--input'],
  ['clip.exe'],
]

/** Copy text; returns the command that worked, or undefined. Never throws. */
export function copyToClipboard(text: string, commands = CLIPBOARD_COMMANDS): string | undefined {
  for (const [cmd, ...args] of commands) {
    try {
      const r = spawnSync(cmd, args, {
        input: text,
        timeout: 3000,
        stdio: ['pipe', 'ignore', 'ignore'],
        windowsHide: true,
      })
      if (!r.error && r.status === 0) return cmd
    } catch {
      /* try the next one */
    }
  }
  return undefined
}
