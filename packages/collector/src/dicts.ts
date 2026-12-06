// Dictionary lookups shared by the modules. The JSON files come from @unwrapped/codec/dict and
// are inlined into the bundle by tsup; nothing is read from disk at runtime.

import agents from '@unwrapped/codec/dict/agents.json' with { type: 'json' }
import codes from '@unwrapped/codec/dict/codes.json' with { type: 'json' }
import commands from '@unwrapped/codec/dict/commands.json' with { type: 'json' }
import extensions from '@unwrapped/codec/dict/extensions.json' with { type: 'json' }
import languages from '@unwrapped/codec/dict/languages.json' with { type: 'json' }
import models from '@unwrapped/codec/dict/models.json' with { type: 'json' }
import tools from '@unwrapped/codec/dict/tools.json' with { type: 'json' }
import type { DictVersions } from '@unwrapped/codec/node'

/** meta 7: versions in the fixed order commands, extensions, languages, models, tools, agents, codes. */
export const DICT_VERSIONS: DictVersions = [
  commands.version,
  extensions.version,
  languages.version,
  models.version,
  tools.version,
  agents.version,
  codes.version,
]

// ---------------------------------------------------------------- commands

const commandIds = new Map<string, number>()
for (const e of commands.entries) if (!commandIds.has(e.name)) commandIds.set(e.name, e.id)

/** commands.json id for an exact (case-sensitive) command name. */
export function commandId(name: string): number | undefined {
  return commandIds.get(name)
}

/** Command names by id. */
export function commandName(id: number): string | undefined {
  return commands.entries[id - 1]?.name
}

/** The 200 most common commands (dictionary order), the typo targets. */
export const COMMON_COMMANDS: readonly { id: number; name: string }[] = commands.entries
  .slice(0, 200)
  .map((e) => ({ id: e.id, name: e.name }))

// ---------------------------------------------------------------- languages

const extToLang = new Map<string, number>()
const fileToLang = new Map<string, number>()
for (const e of extensions.entries as readonly { ext?: string; file?: string; lang: number }[]) {
  if (e.ext !== undefined && !extToLang.has(e.ext)) extToLang.set(e.ext, e.lang)
  if (e.file !== undefined && !fileToLang.has(e.file)) fileToLang.set(e.file, e.lang)
}

/** Language id for a repo-relative path: exact basename first, then lower-cased extension. 0 = other. */
export function languageOf(path: string): number {
  const base = path.slice(path.lastIndexOf('/') + 1)
  const exact = fileToLang.get(base)
  if (exact !== undefined) return exact
  const dot = base.lastIndexOf('.')
  if (dot <= 0 || dot === base.length - 1) return 0
  return extToLang.get(base.slice(dot + 1).toLowerCase()) ?? 0
}

/** Display name of a language id. */
export function languageName(id: number): string {
  return languages.entries.find((e) => e.id === id)?.name ?? 'Other'
}

// ---------------------------------------------------------------- globs

function globToRegExp(glob: string): RegExp {
  const src = glob.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${src}$`)
}

// ---------------------------------------------------------------- models

const modelRules = models.entries
  .filter((e) => e.match.length > 0)
  .map((e) => ({ id: e.id, priority: e.priority, res: e.match.map(globToRegExp) }))
  .sort((a, b) => b.priority - a.priority || a.id - b.id)

/** models.json id for a raw model id; 0 = other. */
export function modelId(raw: string): number {
  // Agents that route through several providers log "provider/model" or "us.anthropic.model".
  const m = raw
    .toLowerCase()
    .replace(/^.*\//, '')
    .replace(/^(?:[a-z]{2}\.)?(?:anthropic|google|openai|meta|mistral|amazon)\./, '')
  for (const r of modelRules) if (r.res.some((re) => re.test(m))) return r.id
  return 0
}

export function modelName(id: number): string {
  return models.entries.find((e) => e.id === id)?.name ?? 'Other'
}

// ---------------------------------------------------------------- tools

const toolExact = new Map<string, number>()
const toolGlobs: { id: number; re: RegExp }[] = []
for (const e of tools.entries) {
  for (const m of e.match) {
    if (m.includes('*')) toolGlobs.push({ id: e.id, re: globToRegExp(m) })
    else if (!toolExact.has(m)) toolExact.set(m, e.id)
  }
}

/** tools.json id for a tool name: exact match first, then globs in id order (mcp__* last); 0 = other. */
export function toolId(name: string): number {
  const exact = toolExact.get(name)
  if (exact !== undefined) return exact
  for (const g of toolGlobs) if (g.re.test(name)) return g.id
  return 0
}

export function toolName(id: number): string {
  return tools.entries.find((e) => e.id === id)?.name ?? 'Other'
}

// ---------------------------------------------------------------- agents and codes

/** agents.json ids by key (camelCase). Checked against the dictionary in test/env.test.ts. */
export const AGENT = {
  none: 0,
  claudeCode: 1,
  codex: 2,
  geminiCli: 3,
  cursor: 4,
  copilot: 5,
  aider: 6,
  opencode: 7,
  other: 8,
  qwenCode: 9,
  crush: 10,
  goose: 11,
  factoryDroid: 12,
  amp: 13,
  pi: 14,
  kiloCode: 15,
  cline: 16,
  rooCode: 17,
  continue: 18,
  openhands: 19,
  kiro: 20,
  amazonQ: 21,
  warp: 22,
  windsurf: 23,
  zed: 24,
  kimiCode: 25,
  grok: 26,
  mistralVibe: 27,
  augment: 28,
  antigravity: 29,
  trae: 30,
} as const

/** codes.json `source` id of an agent's transcripts (agents.json `source`); OTHER_AGENT otherwise. */
export function agentSource(id: number): number {
  const e = (agents.entries as readonly { id: number; source?: number }[]).find((x) => x.id === id)
  return e?.source ?? codeId(codes.source, 'OTHER_AGENT')
}

export function agentName(id: number): string {
  return agents.entries.find((e) => e.id === id)?.name ?? 'Other agent'
}

function codeId(
  section: { entries: readonly { id: number; code: string }[] },
  code: string,
): number {
  const e = section.entries.find((x) => x.code === code)
  if (!e) throw new Error(`codes.json: missing ${code}`)
  return e.id
}

/** codes.json `source`. */
export const SOURCE = {
  git: codeId(codes.source, 'GIT'),
  claudeTranscripts: codeId(codes.source, 'CLAUDE_TRANSCRIPTS'),
  claudeHistory: codeId(codes.source, 'CLAUDE_HISTORY'),
  codex: codeId(codes.source, 'CODEX'),
  fish: codeId(codes.source, 'SHELL_FISH'),
  zsh: codeId(codes.source, 'SHELL_ZSH'),
  bash: codeId(codes.source, 'SHELL_BASH'),
} as const

/** codes.json `shell`. */
export const SHELL = {
  fish: codeId(codes.shell, 'FISH'),
  zsh: codeId(codes.shell, 'ZSH'),
  bash: codeId(codes.shell, 'BASH'),
} as const
