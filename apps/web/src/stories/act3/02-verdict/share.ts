import type { CardSpec, ViewModel } from '@unwrapped/model'

import { store } from '@/data/store'
import { storyFrame } from '@/stories/common'

import { verdictScene } from '../common/scene'
import { fromText, quote, verdictsValue } from './model'

/** Card C's lower half: the source and the picked verdict (the first until one is picked). */
export function verdictShareFrame(vm: ViewModel): CardSpec<'story'> {
  const v = verdictsValue(vm)
  const scene = verdictScene(vm)
  if (!v) return storyFrame('agent-verdict', 3, scene, { kicker: null, hero: '' })
  const picked = store.getState().selections.verdictIndex
  const item = v.items.find((i) => i.index === picked) ?? v.items[0]!
  return storyFrame('agent-verdict', 3, scene, {
    kicker: fromText(v),
    hero: quote(item.text),
  })
}
