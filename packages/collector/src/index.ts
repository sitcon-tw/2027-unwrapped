export const COLLECTOR_NAME = 'unwrapped'

/** Parses argv into the action the CLI should take. */
export function parseArgs(argv: readonly string[]): 'help' | 'version' | 'collect' {
  if (argv.includes('--help') || argv.includes('-h')) return 'help'
  if (argv.includes('--version') || argv.includes('-v')) return 'version'
  return 'collect'
}
