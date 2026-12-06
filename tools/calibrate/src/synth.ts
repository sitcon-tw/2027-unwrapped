// Synthetic users for G3. The user decided (2026-12-05) that calibration runs on synthetic data,
// so this generator tries to look like the SITCON audience rather than like our own guesses:
//
// - a mixture of four archetypes (students, heavy agent users, light users, git-only),
// - heavy tails: counts and lengths are log-normal, shares are logit-normal, and plan mode and
//   numbered specs are zero-inflated (many people never use them),
// - correlated features through shared latent factors (night owls are also bursty, long
//   messages come with fewer messages per session, more detail and more specs, planners
//   interrupt less),
// - the one real sample (this machine, evidence/D1/samples/real) as an anchor for the heavy
//   agent user archetype; ANCHOR records it and the report prints where it falls.
//
// Every user starts from the A0 `full` fixture; the fields calibration reads are redrawn and the
// codec's cross-field invariants repaired, so every result encodes to a valid SC42 string. Fields
// calibration does not read (hour histograms, languages, repos) keep the fixture's shape.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { apportion, rng } from './stats.ts'
import { encodeSync, FIXTURES_DIR, ROOT, type Payload } from './workspace.ts'

type Json = Record<string, unknown>
type Obj = Record<string, Json>

/** Log-normal in base 10: median × 10^(s × z). */
export interface LogN {
  median: number
  s: number
}
/** Logit-normal share in (0, 1): sigmoid(logit(median) + s × z). */
export interface Logit {
  median: number
  s: number
}
/** Zero-inflated logit-normal: 0 with probability p0, otherwise Logit. */
export interface ZeroLogit extends Logit {
  p0: number
}
export interface Normal {
  mean: number
  sd: number
}

export interface Archetype {
  id: string
  share: number
  description: string
  /** Probability that the agent module is on (git is always on). */
  agent: number
  commits: LogN
  night: Logit
  burst: Normal
  iterate: Logit
  breadth: Normal
  sessions: LogN
  /** agent 14.0: graphemes per human message. */
  chars: LogN
  /** agent 14.1: human messages per session (drawn in messages, stored in tenths). */
  perSession: LogN
  detail: Logit
  feeling: Logit
  followups: Logit
  interrupts: Logit
  plan: ZeroLogit
  spec: ZeroLogit
  /** Probability of a GitHub login on the site (collab needs it; strings never carry it). */
  github: number
  /** Pull requests opened in the year. */
  pullRequests: LogN
  /** Merged external PRs / PRs (the collab feature). */
  collab: ZeroLogit
}

/**
 * The mixture. Shares follow the SITCON audience (students first). Medians and spreads come from
 * domain knowledge; the heavy agent user is anchored on the real sample (see ANCHOR).
 */
export const ARCHETYPES: readonly Archetype[] = [
  {
    id: 'student',
    share: 0.35,
    description:
      'High-school or university student: school and side projects, late nights, bursty, chatty and warm with the agent, rarely plans.',
    agent: 0.75,
    commits: { median: 80, s: 0.35 },
    night: { median: 0.2, s: 0.7 },
    burst: { mean: 450, sd: 220 },
    iterate: { median: 0.14, s: 0.6 },
    breadth: { mean: 1000, sd: 450 },
    sessions: { median: 30, s: 0.4 },
    chars: { median: 35, s: 0.3 },
    perSession: { median: 7, s: 0.25 },
    detail: { median: 0.2, s: 0.7 },
    feeling: { median: 0.2, s: 0.7 },
    followups: { median: 0.14, s: 0.7 },
    interrupts: { median: 0.08, s: 0.7 },
    plan: { p0: 0.45, median: 0.12, s: 0.8 },
    spec: { p0: 0.5, median: 0.08, s: 0.8 },
    github: 0.7,
    pullRequests: { median: 8, s: 0.4 },
    collab: { p0: 0.55, median: 0.2, s: 1 },
  },
  {
    id: 'heavy-agent',
    share: 0.25,
    description:
      'Working developer who delegates a lot: many sessions, long messages with specs and paths, few messages per session, plans. Anchored on the real sample.',
    agent: 1,
    commits: { median: 500, s: 0.35 },
    night: { median: 0.1, s: 0.7 },
    burst: { mean: 500, sd: 200 },
    iterate: { median: 0.15, s: 0.5 },
    breadth: { mean: 1700, sd: 450 },
    sessions: { median: 120, s: 0.35 },
    chars: { median: 220, s: 0.35 },
    perSession: { median: 5, s: 0.25 },
    detail: { median: 0.4, s: 0.6 },
    feeling: { median: 0.12, s: 0.7 },
    followups: { median: 0.06, s: 0.9 },
    interrupts: { median: 0.07, s: 0.6 },
    plan: { p0: 0.15, median: 0.2, s: 0.7 },
    spec: { p0: 0.15, median: 0.2, s: 0.8 },
    github: 0.8,
    pullRequests: { median: 40, s: 0.4 },
    collab: { p0: 0.35, median: 0.2, s: 1 },
  },
  {
    id: 'light',
    share: 0.2,
    description:
      'Occasional coder: few commits, tries an agent now and then with short messages; many fall below the 30-message and 30-commit story thresholds.',
    agent: 0.55,
    commits: { median: 35, s: 0.4 },
    night: { median: 0.08, s: 0.7 },
    burst: { mean: 300, sd: 250 },
    iterate: { median: 0.1, s: 0.6 },
    breadth: { mean: 800, sd: 450 },
    sessions: { median: 12, s: 0.4 },
    chars: { median: 25, s: 0.3 },
    perSession: { median: 4, s: 0.25 },
    detail: { median: 0.15, s: 0.7 },
    feeling: { median: 0.12, s: 0.7 },
    followups: { median: 0.12, s: 0.7 },
    interrupts: { median: 0.06, s: 0.7 },
    plan: { p0: 0.6, median: 0.1, s: 0.8 },
    spec: { p0: 0.6, median: 0.06, s: 0.8 },
    github: 0.5,
    pullRequests: { median: 3, s: 0.4 },
    collab: { p0: 0.7, median: 0.2, s: 1 },
  },
  {
    id: 'git-only',
    share: 0.2,
    description: 'Developer without a coding agent (or who turned the module off): git only.',
    agent: 0,
    commits: { median: 250, s: 0.4 },
    night: { median: 0.06, s: 0.7 },
    burst: { mean: 250, sd: 250 },
    iterate: { median: 0.12, s: 0.6 },
    breadth: { mean: 1500, sd: 500 },
    // Unused (agent = 0); kept so every archetype has the same shape.
    sessions: { median: 1, s: 0 },
    chars: { median: 1, s: 0 },
    perSession: { median: 1, s: 0 },
    detail: { median: 0.5, s: 0 },
    feeling: { median: 0.5, s: 0 },
    followups: { median: 0.5, s: 0 },
    interrupts: { median: 0.5, s: 0 },
    plan: { p0: 1, median: 0.5, s: 0 },
    spec: { p0: 1, median: 0.5, s: 0 },
    github: 0.75,
    pullRequests: { median: 30, s: 0.4 },
    collab: { p0: 0.4, median: 0.25, s: 1 },
  },
]

/**
 * Loadings of the shared latent factors (standard normal) on each feature's own z. A feature's z
 * is Σ loading × factor + sqrt(1 − Σ loading²) × own noise, so every z stays standard normal.
 */
export const LATENT: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  /** Night owl: late commits come in bursts. */
  owl: { night: 0.6, burst: 0.5 },
  /** Prolific: more commits, more languages. */
  prolific: { commits: 0.5, breadth: 0.4, sessions: 0.3, collab: 0.3 },
  /** Long-form: long messages, fewer per session, more detail, more numbered specs. */
  longform: { chars: 0.7, perSession: -0.3, detail: 0.4, spec: 0.35 },
  /** Planner: plan mode and specs up, short corrections and interrupts down. */
  planner: { plan: 0.6, spec: 0.4, followups: -0.4, interrupts: -0.3 },
}

/**
 * Where the one real sample (this machine) sits, coarsened to one significant figure and only
 * for the inputs that place the `heavy-agent` archetype. The exact values are the user's own data
 * and stay out of the repository (the local-only report in evidence/D1 has them).
 */
export const ANCHOR = {
  commits: 1000,
  chars: 900,
  perSession: 4,
  detail: 400,
  spec: 300,
} as const

/** Rounded and clamped; `+ 0` turns -0 into 0 (canonical CBOR has no negative zero integer). */
const clampInt = (x: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Math.round(x))) + 0
const logit = (p: number): number => Math.log(p / (1 - p))
const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x))

/** Base payload: an A0 fixture as parsed JSON (string keys, same shape the codec takes). */
export function loadFixture(role: string): Obj | null {
  return JSON.parse(
    readFileSync(join(ROOT, FIXTURES_DIR, role, 'payload.json'), 'utf8'),
  ) as Obj | null
}

function dropModule(p: Obj, key: number): void {
  delete p[String(key)]
  const meta = p['0']!
  meta['5'] = (meta['5'] as number[]).filter((m) => m !== key)
  meta['6'] = (meta['6'] as number[][]).filter((r) => r[0] !== key)
}

/** Correlated standard normals for one user, keyed by feature. */
function zs(gauss: () => number): (feature: string) => number {
  const factors = Object.fromEntries(Object.keys(LATENT).map((k) => [k, gauss()]))
  return (feature) => {
    let shared = 0
    let load2 = 0
    for (const [f, loads] of Object.entries(LATENT)) {
      const l = loads[feature] ?? 0
      shared += l * factors[f]!
      load2 += l * l
    }
    return shared + Math.sqrt(Math.max(0, 1 - load2)) * gauss()
  }
}

const logN = (d: LogN, z: number): number => d.median * 10 ** (d.s * z)
const share = (d: Logit, z: number): number => sigmoid(logit(d.median) + d.s * z)
const permille = (d: Logit, z: number): number => clampInt(1000 * share(d, z), 0, 1000)

function redrawGit(g: Json, a: Archetype, z: (f: string) => number): void {
  const baseCommits = g['0'] as number
  const commits = Math.max(5, Math.round(logN(a.commits, z('commits'))))
  g['0'] = commits
  const hw = apportion(g['4'] as number[], commits)
  g['4'] = hw
  const half = g['21'] as number[]
  const nextHalf: number[] = []
  for (let h = 0; h < 24; h++) {
    let hour = 0
    for (let wd = 0; wd < 7; wd++) hour += hw[wd * 24 + h]!
    nextHalf.push(...apportion([half[2 * h]!, half[2 * h + 1]!], hour))
  }
  g['21'] = nextHalf
  g['17'] = apportion(g['17'] as number[], commits)
  g['1'] = Math.max(
    1,
    Math.min(commits, 365, Math.round((g['1'] as number) * Math.sqrt(commits / baseCommits))),
  )
  if (commits < 42) g['6'] = null
  g['19'] = (g['19'] as number[][]).map((r) => {
    const repoCommits = Math.max(1, Math.round((r[5]! * commits) / baseCommits))
    return [r[0]!, r[1]!, r[2]!, Math.min(r[3]!, repoCommits), r[4]!, repoCommits]
  })
  g['9'] = Math.max(0, Math.round(a.breadth.mean + a.breadth.sd * z('breadth')))
  g['10'] = permille(a.night, z('night'))
  g['11'] = clampInt(a.burst.mean + a.burst.sd * z('burst'), -1000, 1000)
  const iterate = share(a.iterate, z('iterate'))
  const fixes = Math.round(commits * iterate * 0.85)
  g['12'] = fixes
  g['13'] = Math.round(commits * iterate) - fixes
}

function redrawAgent(
  ag: Json,
  a: Archetype,
  z: (f: string) => number,
  uniform: () => number,
): void {
  const sessions = Math.max(1, Math.round(logN(a.sessions, z('sessions'))))
  const perSession = Math.max(1, logN(a.perSession, z('perSession')))
  const transcript = Math.max(1, Math.round(sessions * perSession))
  // history.jsonl and other sources add messages beyond the transcripts.
  const messages = Math.round(transcript * (1 + 1.5 * uniform()))
  const chars = Math.max(1, Math.round(logN(a.chars, z('chars'))))
  const zeroable = (d: ZeroLogit, f: string): number => {
    const v = z(f) // draw even when zero, so the other features do not shift
    return uniform() < d.p0 ? 0 : permille(d, v)
  }
  const axes = {
    '0': chars,
    '1': Math.max(10, Math.round(10 * perSession)),
    '2': permille(a.detail, z('detail')),
    '3': permille(a.feeling, z('feeling')),
    '4': permille(a.followups, z('followups')),
    '5': permille(a.interrupts, z('interrupts')),
    '6': zeroable(a.plan, 'plan'),
    '7': zeroable(a.spec, 'spec'),
  }
  ag['14'] = axes
  const claude = 0.5 + 0.5 * uniform()
  const s1 = Math.round(sessions * claude)
  const m1 = Math.round(messages * claude)
  const usage = [
    [1, s1, m1, Math.round(m1 * 0.7)],
    [2, sessions - s1, messages - m1, Math.round((messages - m1) * 0.7)],
  ]
  ag['0'] = usage
  ag['2'] = sessions
  ag['3'] = messages
  ag['4'] = messages * chars
  ag['6'] = usage.reduce((x, u) => x + u[3]!, 0)
  ag['7'] = apportion(ag['7'] as number[], messages)
  if (messages < 42) ag['9'] = null
  ag['18'] = transcript
  ag['5'] = Math.min(transcript, Math.round(transcript * 0.2))
  ag['10'] = Math.round((transcript * axes['5']) / 1000)
  ag['11'] = Math.round((sessions * axes['6']) / 1000)
}

function pick(uniform: () => number): Archetype {
  let u = uniform()
  for (const a of ARCHETYPES) {
    if (u < a.share) return a
    u -= a.share
  }
  return ARCHETYPES[ARCHETYPES.length - 1]!
}

export interface GithubFields {
  pullRequests: number
  mergedExternalPullRequests: number
}

/** One synthetic user as a payload (JSON shape), its archetype and its GitHub fields. */
export function synthUser(
  base: Obj,
  uniform: () => number,
  gauss: () => number,
): { archetype: string; payload: Obj; github: GithubFields | null } {
  const p = structuredClone(base)
  dropModule(p, 4)
  // Story-only fields (month lines, top-repo stats, quotes, warmth) feed no calibrated number;
  // the redraws below would leave them out of step with the scaled counts.
  for (const k of ['22', '23']) delete p['1']?.[k]
  for (const k of ['19', '20', '21', '22']) delete p['2']?.[k]
  const a = pick(uniform)
  const z = zs(gauss)
  redrawGit(p['1']!, a, z)
  if (uniform() < a.agent) redrawAgent(p['2']!, a, z, uniform)
  else dropModule(p, 2)
  const zc = z('collab') // drawn for everyone, so the stream does not depend on the login
  const prs = Math.max(1, Math.round(logN(a.pullRequests, z('pullRequests'))))
  const github =
    uniform() < a.github
      ? {
          pullRequests: prs,
          mergedExternalPullRequests:
            uniform() < a.collab.p0 ? 0 : Math.round(prs * share(a.collab, zc)),
        }
      : null
  return { archetype: a.id, payload: p, github }
}

/**
 * `n` synthetic users, deterministic for a seed: the SC42 string and the GitHub fields (null
 * without a login). None has the semantic module (thresholds compare people on data only).
 */
export function synthesize(
  n: number,
  seed: number,
): { framed: string; github: GithubFields | null }[] {
  const base = loadFixture('full')!
  const { uniform, gauss } = rng(seed)
  const out: { framed: string; github: GithubFields | null }[] = []
  for (let i = 0; i < n; i++) {
    const u = synthUser(base, uniform, gauss)
    out.push({ framed: encodeSync(u.payload as unknown as Payload), github: u.github })
  }
  return out
}

/** Markdown: every distribution and parameter of the generator, for the report. */
export function synthMarkdown(n: number, seed: number): string {
  const ln = (d: LogN): string => `logN(med ${d.median}, s ${d.s})`
  const lg = (d: Logit): string => `logit(med ${d.median}, s ${d.s})`
  const pc = (x: number): string => `${Math.round(x * 100)}%`
  const zl = (d: ZeroLogit): string => `${pc(d.p0)} zero, else ${lg(d)}`
  const nm = (d: Normal): string => `N(${d.mean}, ${d.sd})`
  const rows: [string, (a: Archetype) => string][] = [
    ['share of users', (a) => pc(a.share)],
    ['agent module on', (a) => pc(a.agent)],
    ['commits (git 0)', (a) => ln(a.commits)],
    ['night ‰ (git 10)', (a) => lg(a.night)],
    ['burstiness (git 11)', (a) => nm(a.burst)],
    ['(fixes + reverts) / commits', (a) => lg(a.iterate)],
    ['language entropy, millibits (git 9)', (a) => nm(a.breadth)],
    ['agent sessions', (a) => (a.agent ? ln(a.sessions) : '–')],
    ['graphemes per message (agent 14.0)', (a) => (a.agent ? ln(a.chars) : '–')],
    ['messages per session (agent 14.1 / 10)', (a) => (a.agent ? ln(a.perSession) : '–')],
    ['detailed ‰ (14.2)', (a) => (a.agent ? lg(a.detail) : '–')],
    ['feeling ‰ (14.3)', (a) => (a.agent ? lg(a.feeling) : '–')],
    ['short follow-ups ‰ (14.4)', (a) => (a.agent ? lg(a.followups) : '–')],
    ['interrupts ‰ (14.5)', (a) => (a.agent ? lg(a.interrupts) : '–')],
    ['plan-mode sessions ‰ (14.6)', (a) => (a.agent ? zl(a.plan) : '–')],
    ['numbered-spec first messages ‰ (14.7)', (a) => (a.agent ? zl(a.spec) : '–')],
    ['GitHub login on the site', (a) => pc(a.github)],
    ['pull requests (GitHub)', (a) => ln(a.pullRequests)],
    ['merged external PRs / PRs (collab)', (a) => zl(a.collab)],
  ]
  return [
    '## Synthetic population',
    '',
    `G3 (user decision, 2026-12-05) calibrates on synthetic users instead of volunteers. ${n.toLocaleString('en')} users, seed ${seed}, generated by \`tools/calibrate/src/synth.ts\` (\`calibrate.sh synth --n ${n} --seed ${seed}\`). Each user starts from the A0 \`full\` fixture; the fields below are redrawn and the codec invariants repaired, so every user is a valid SC42 string. No semantic module (thresholds compare people on data only).`,
    '',
    '### Archetypes',
    '',
    ...ARCHETYPES.map((a) => `- **${a.id}** (${Math.round(a.share * 100)}%): ${a.description}`),
    '',
    'Notation: logN(med m, s) = m × 10^(s·z), a base-10 log-normal (heavy right tail; s = 0.3 puts p90 at about 2.4 × the median). logit(med m, s) = sigmoid(logit(m) + s·z), a share in (0, 1) skewed toward its nearer end; stored as ‰. N = normal, clipped to the field range. z is standard normal, correlated across features as below.',
    '',
    `| parameter | ${ARCHETYPES.map((a) => a.id).join(' | ')} |`,
    `| --- | ${ARCHETYPES.map(() => '---').join(' | ')} |`,
    ...rows.map(([label, f]) => `| ${label} | ${ARCHETYPES.map(f).join(' | ')} |`),
    '',
    'GitHub fields are not in the SC42 string (the site gets them through OAuth); the generator writes them to `.github.json` beside the strings and the tool attaches them, so `collab` is calibrated too. Derived fields: transcript messages = sessions × messages per session (story 2.5 needs ≥ 30); all messages = transcript × U(1, 2.5) (history beyond the transcripts); fixes = 85% and reverts = 15% of (fixes + reverts); session and message counts are split between Claude Code (50–100%) and Codex. Commits below 30 skip story 1.10, so light users thin out the celebrity sample on purpose.',
    '',
    '### Correlations',
    '',
    "Shared latent factors (standard normal). A feature's z = Σ loading × factor + √(1 − Σ loading²) × own noise.",
    '',
    '| factor | loadings | why |',
    '| --- | --- | --- |',
    `| owl | ${fmtLoads(LATENT.owl!)} | late-night work comes in sprints |`,
    `| prolific | ${fmtLoads(LATENT.prolific!)} | people who commit more touch more languages, open more sessions and contribute to others' repos |`,
    `| longform | ${fmtLoads(LATENT.longform!)} | pasted specs and long briefs: long messages, fewer turns, more paths and code, numbered specs |`,
    `| planner | ${fmtLoads(LATENT.planner!)} | planning up front means fewer short corrections and interrupts |`,
    '',
    'Archetype membership adds correlation on top (heavy agent users are high on commits, sessions, length, detail and planning together).',
    '',
    '### Anchor: the real sample',
    '',
    `The one real string (this machine) anchors \`heavy-agent\`: the archetype is centred near it but wide enough that one person does not define it. Coarse values (one significant figure; the exact ones stay in the local-only report) and their z within the archetype: ${anchorZs()}.`,
    '',
    'One trait of the real sample sits far outside the archetype: its short follow-up rate (z ≈ −3.4). Accepted at G3; the archetype is not re-centred on one person.',
    '',
  ].join('\n')
}

function fmtLoads(l: Readonly<Record<string, number>>): string {
  return Object.entries(l)
    .map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`)
    .join(', ')
}

function anchorZs(): string {
  const h = ARCHETYPES.find((a) => a.id === 'heavy-agent')!
  const zLog = (x: number, d: LogN): number => Math.log10(x / d.median) / d.s
  const zLogit = (pm: number, d: Logit): number =>
    (logit(Math.min(0.999, Math.max(0.001, pm / 1000))) - logit(d.median)) / d.s
  const items: [string, number][] = [
    ['commits ~1000', zLog(ANCHOR.commits, h.commits)],
    ['graphemes per message ~900', zLog(ANCHOR.chars, h.chars)],
    ['messages per session ~4', zLog(ANCHOR.perSession, h.perSession)],
    ['detailed ~400‰', zLogit(ANCHOR.detail, h.detail)],
    ['numbered specs ~300‰', zLogit(ANCHOR.spec, h.spec)],
  ]
  return items.map(([k, v]) => `${k} → z ${v >= 0 ? '+' : ''}${v.toFixed(1)}`).join('; ')
}

/** The A0 fixtures as SC42 strings; `github-only` has no payload and is listed as skipped. */
export function fixtureStrings(
  roles: readonly string[],
): { role: string; framed: string | null }[] {
  return roles.map((role) => {
    const p = loadFixture(role)
    return { role, framed: p ? encodeSync(p as unknown as Payload) : null }
  })
}
