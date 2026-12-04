// ASCII galaxy: a spiral whose arms, size and star density come from the payload, seeded by the
// string's checksum so every person's sky is different and the same string draws the same sky.
// A "42" hides among the stars.

import { AgentKey, GitKey, ShellKey, type Payload } from '@unwrapped/codec/node'

import type { Colour, Painter } from './ansi'

export const GALAXY_WIDTH = 64
export const GALAXY_HEIGHT = 17

/** Mulberry32: small deterministic PRNG. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedOf(framed: string): number {
  let h = 2166136261
  for (let i = 0; i < framed.length; i++) h = Math.imul(h ^ framed.charCodeAt(i), 16777619)
  return h >>> 0
}

interface Cell {
  ch: string
  colour: Colour
}

/** Grid of the galaxy, without colour codes (tests read this). */
export function galaxyGrid(payload: Payload, framed: string): Cell[][] {
  const rand = rng(seedOf(framed))
  const git = payload[1]
  const agent = payload[2]
  const shell = payload[3]
  const commits = git?.[GitKey.commits] ?? 0
  const messages = agent?.[AgentKey.messages] ?? 0
  const commands = shell?.[ShellKey.total] ?? 0
  const modules = [git, agent, shell, payload[4], payload[5]].filter(Boolean).length

  const arms = Math.max(2, Math.min(5, modules + 1))
  const stars = Math.round(
    Math.min(260, 40 + 18 * Math.log2(1 + commits + messages + commands / 10)),
  )
  const twist = 2.2 + (git?.[GitKey.languageCount] ?? 2) * 0.25
  const armColour: Colour[] = [
    'orbitBlue',
    'cosmicLavender',
    'signalPink',
    'celestialBlue',
    'starlightCream',
  ]

  const grid: Cell[][] = Array.from({ length: GALAXY_HEIGHT }, () =>
    Array.from({ length: GALAXY_WIDTH }, () => ({ ch: ' ', colour: 'starlightCream' })),
  )
  const cx = GALAXY_WIDTH / 2
  const cy = GALAXY_HEIGHT / 2
  const put = (x: number, y: number, ch: string, colour: Colour) => {
    const xi = Math.round(x)
    const yi = Math.round(y)
    if (yi < 0 || yi >= GALAXY_HEIGHT || xi < 0 || xi >= GALAXY_WIDTH) return
    grid[yi]![xi] = { ch, colour }
  }

  // Background dust.
  for (let i = 0; i < stars / 4; i++)
    put(rand() * GALAXY_WIDTH, rand() * GALAXY_HEIGHT, '.', 'celestialBlue')
  // Arms.
  for (let i = 0; i < stars; i++) {
    const arm = i % arms
    const r = Math.pow(rand(), 0.7)
    const theta = (arm / arms) * Math.PI * 2 + r * twist + (rand() - 0.5) * 0.5
    const x = cx + Math.cos(theta) * r * (GALAXY_WIDTH / 2 - 2)
    const y = cy + Math.sin(theta) * r * (GALAXY_HEIGHT / 2 - 1)
    const b = rand()
    const ch = r < 0.15 ? '@' : b > 0.92 ? '*' : b > 0.7 ? '+' : b > 0.4 ? ':' : '.'
    put(x, y, ch, armColour[arm] ?? 'starlightCream')
  }
  put(cx, cy, '@', 'starlightCream')

  // The hidden 42: somewhere in the outer sky, coloured like the dust.
  const left = rand() < 0.5
  const hx = left ? 2 + Math.floor(rand() * 8) : GALAXY_WIDTH - 10 + Math.floor(rand() * 7)
  const hy = rand() < 0.5 ? Math.floor(rand() * 3) : GALAXY_HEIGHT - 1 - Math.floor(rand() * 3)
  put(hx, hy, '4', 'celestialBlue')
  put(hx + 1, hy, '2', 'celestialBlue')
  return grid
}

export function renderGalaxy(payload: Payload, framed: string, paint: Painter): string {
  return galaxyGrid(payload, framed)
    .map((row) =>
      row
        .map((c) => (c.ch === ' ' ? ' ' : paint(c.colour, c.ch)))
        .join('')
        .replace(/\s+$/, ''),
    )
    .join('\n')
}
