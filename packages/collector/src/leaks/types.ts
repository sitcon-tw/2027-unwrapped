// gitleaks rule id -> codes.json `leakType`, and the danger level of a hit. B5 owns this table
// (codes.json leakType $comment). Rules not listed fold to OTHER.

import codes from '@unwrapped/codec/dict/codes.json' with { type: 'json' }

export const LEAK_TYPE = {
  OTHER: 0,
  AWS: 1,
  GCP: 2,
  AZURE: 3,
  GITHUB: 4,
  GITLAB: 5,
  OPENAI: 6,
  ANTHROPIC: 7,
  GOOGLE_AI: 8,
  SLACK: 9,
  DISCORD: 10,
  TELEGRAM: 11,
  STRIPE: 12,
  PRIVATE_KEY: 13,
  JWT: 14,
  DB_URL: 15,
  NPM: 16,
  HUGGINGFACE: 17,
  GENERIC: 18,
} as const

export const LEAK_SOURCE = { PASTED: 0, AGENT_READ: 1, SHELL: 2 } as const
export const LEAK_LEVEL = { MOSTLY_HARMLESS: 1, MILD: 2, DANGEROUS: 3, DONT_PANIC: 4 } as const

/** Rule id prefix -> type. */
const TABLE: readonly [prefix: string, type: number][] = [
  ['aws-', LEAK_TYPE.AWS],
  ['gcp-api-key', LEAK_TYPE.GCP],
  ['azure-', LEAK_TYPE.AZURE],
  ['github-', LEAK_TYPE.GITHUB],
  ['gitlab-', LEAK_TYPE.GITLAB],
  ['openai-', LEAK_TYPE.OPENAI],
  ['anthropic-', LEAK_TYPE.ANTHROPIC],
  ['slack-', LEAK_TYPE.SLACK],
  ['discord-', LEAK_TYPE.DISCORD],
  ['telegram-', LEAK_TYPE.TELEGRAM],
  ['stripe-', LEAK_TYPE.STRIPE],
  ['private-key', LEAK_TYPE.PRIVATE_KEY],
  ['age-secret-key', LEAK_TYPE.PRIVATE_KEY],
  ['jwt', LEAK_TYPE.JWT],
  ['local-db-connection-string', LEAK_TYPE.DB_URL],
  ['planetscale-password', LEAK_TYPE.DB_URL],
  ['npm-', LEAK_TYPE.NPM],
  ['huggingface-', LEAK_TYPE.HUGGINGFACE],
  ['generic-api-key', LEAK_TYPE.GENERIC],
  ['curl-auth-', LEAK_TYPE.GENERIC],
]

export function leakType(rule: string): number {
  // longest matching prefix wins
  let best: [number, number] = [-1, LEAK_TYPE.OTHER]
  for (const [p, t] of TABLE) if (rule.startsWith(p) && p.length > best[0]) best = [p.length, t]
  return best[1]
}

const DEFAULT_LEVEL = new Map<number, number>(
  codes.leakType.entries.map((e) => [e.id, e.defaultLevel]),
)

/** Test-mode keys: known not to grant real access. */
const TEST_KEY = /^(?:sk|pk|rk)_test_|^whsec_test|test[_-]?key|^xox[a-z]-0+-|^AKIA0{16}$/i

/** Danger level 1..4 (codes.json leakLevel). */
export function leakLevel(type: number, secret: string): number {
  if (TEST_KEY.test(secret)) return LEAK_LEVEL.MOSTLY_HARMLESS
  return DEFAULT_LEVEL.get(type) ?? LEAK_LEVEL.MILD
}

export function leakTypeLabel(type: number): string {
  return codes.leakType.entries.find((e) => e.id === type)?.label ?? 'secret'
}
