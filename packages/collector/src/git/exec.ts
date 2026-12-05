import { execFile } from 'node:child_process'

/**
 * Run git with a fixed environment; resolves stdout or undefined on any failure. `overrides`
 * replaces variables of the inherited environment; an undefined value removes the variable.
 */
export function git(
  args: readonly string[],
  cwd: string,
  maxBuffer = 256 * 1024 * 1024,
  overrides: Readonly<Record<string, string | undefined>> = {},
): Promise<string | undefined> {
  const env: Record<string, string | undefined> = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1',
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete env[k]
    else env[k] = v
  }
  return new Promise((resolve) => {
    execFile(
      'git',
      [...args],
      { cwd, maxBuffer, encoding: 'utf8', env, windowsHide: true },
      (err, stdout) => resolve(err ? undefined : stdout),
    )
  })
}
