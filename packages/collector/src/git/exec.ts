import { execFile } from 'node:child_process'

/** Run git with a fixed environment; resolves stdout or undefined on any failure. */
export function git(
  args: readonly string[],
  cwd: string,
  maxBuffer = 256 * 1024 * 1024,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(
      'git',
      [...args],
      {
        cwd,
        maxBuffer,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GIT_OPTIONAL_LOCKS: '0',
          LC_ALL: 'C',
          GIT_CONFIG_NOSYSTEM: '1',
        },
        windowsHide: true,
      },
      (err, stdout) => resolve(err ? undefined : stdout),
    )
  })
}
