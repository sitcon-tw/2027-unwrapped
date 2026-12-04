import { COLLECTOR_NAME, parseArgs } from './index'

const action = parseArgs(process.argv.slice(2))

if (action === 'help') {
  process.stdout.write(`Usage: npx @sitcon/unwrapped [--help] [--version]\n`)
} else if (action === 'version') {
  process.stdout.write(`${COLLECTOR_NAME} 0.0.0\n`)
} else {
  process.stdout.write(`${COLLECTOR_NAME}: not implemented yet\n`)
}
