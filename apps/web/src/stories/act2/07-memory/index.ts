import type { StoryDefinition, StoryProps } from '@unwrapped/model'
import type { ComponentType } from 'react'

import { preloadStoryText } from '@/stories/common'

import {
  MemoryArc,
  MemoryBlindspot,
  MemoryGroupChat,
  MemoryMoments,
  MemoryPersona,
  MemoryPortrait,
  MemoryRitual,
  MemoryTopics,
  MemoryUnasked,
} from './memory'
import { memoryAnnounce, memoryDuration, type MemoryPageId, memoryValue } from './model'
import { memoryVerdictStory } from '../06b-verdict'
import { memoryScene } from './scene'
import { memoryPageText, memoryShareFrame } from './share'

export { frameContent, memoryPageText } from './share'

function memoryStory(id: MemoryPageId, Component: ComponentType<StoryProps>): StoryDefinition {
  return {
    id,
    act: 2,
    duration: (vm) => memoryDuration(vm, id),
    available: (vm) => memoryValue(vm, id) !== null,
    scene: (vm) => memoryScene(vm, id),
    prepare: (vm) => preloadStoryText(memoryPageText(vm, id)),
    Component,
    shareFrame: (vm) => memoryShareFrame(vm, id),
    announce: (vm) => memoryAnnounce(vm, id),
  }
}

/**
 * Act 2 from a web AI's memory (ChatGPT, Claude.ai…): after the agent stories, or on its own
 * when the person brought only that. Ten pages with an arc: recognised (portrait, topics,
 * ritual), the peak (moments, blind spot), the warm turn (arc, group chat, persona), its verdict
 * on you (the shared verdict page, picked for the Chat card), and a quiet close that hands over
 * to act 3.
 */
export const memoryStories: readonly StoryDefinition[] = [
  memoryStory('memory-portrait', MemoryPortrait),
  memoryStory('memory-topics', MemoryTopics),
  memoryStory('memory-ritual', MemoryRitual),
  memoryStory('memory-moments', MemoryMoments),
  memoryStory('memory-blindspot', MemoryBlindspot),
  memoryStory('memory-arc', MemoryArc),
  memoryStory('memory-group-chat', MemoryGroupChat),
  memoryStory('memory-persona', MemoryPersona),
  memoryVerdictStory,
  memoryStory('memory-unasked', MemoryUnasked),
]
