// Dictionary lookups the agent aggregation needs, shared by the collector and the web app. The
// JSON files are bundled (tsup for the collector, Vite for the web); nothing is read at runtime.

import agents from '../dict/agents.json' with { type: 'json' }
import codes from '../dict/codes.json' with { type: 'json' }
import commands from '../dict/commands.json' with { type: 'json' }
import extensions from '../dict/extensions.json' with { type: 'json' }
import languages from '../dict/languages.json' with { type: 'json' }
import models from '../dict/models.json' with { type: 'json' }
import tools from '../dict/tools.json' with { type: 'json' }
import type { DictVersions } from './schema'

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
