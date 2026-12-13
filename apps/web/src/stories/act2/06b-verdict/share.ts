import type { CardSpec, ViewModel } from '@unwrapped/model'

import { store } from '@/data/store'
import { storyFrame } from '@/stories/common'

import { verdictScene } from './scene'
import { fromText, PICK_KEY, quote, type VerdictSource, verdictsValue } from './model'

/**
 * The source and the picked verdict (the first until one is picked): card C's lower half for
 * the agent, the Chat card's for the web AI.
 */
export function verdictShareFrame(
  vm: ViewModel,
  source: VerdictSource = 'agent',
): CardSpec<'story'> {
  const v = verdictsValue(vm, source)
  const id = source === 'memory' ? 'memory-verdict' : 'agent-verdict'
  const scene = verdictScene(vm, source)
  if (!v) return storyFrame(id, 2, scene, { kicker: null, hero: '' })
  const picked = store.getState().selections[PICK_KEY[source]]
  const item = v.items.find((i) => i.index === picked) ?? v.items[0]!
  return storyFrame(id, 2, scene, {
    kicker: fromText(v),
    hero: quote(item.text),
  })
}
