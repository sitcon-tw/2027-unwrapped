import { buildViewModel, type MemoryReport, MEMORY_STORY_IDS } from '@unwrapped/model'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { buildPlaylist, storyItems } from '@/stories/engine/playlist'

import { renderStory } from '../test-utils'
import { memoryStories } from './index'
import { chatScroll, MemoryGroupChat, MemoryHarshest, MemoryPortrait } from './memory'
import { CHAT_FIRST, CHAT_STEP, chatMs, MEMORY_MS } from './model'

const REPORT: MemoryReport = {
  aiName: 'ChatGPT',
  recall: 'some',
  portrait: { title: '深夜除錯師', line: '白天上課，晚上十一點後才開始真正的一天。' },
  topics: ['Python 作業', 'React 報錯', '要不要轉系'],
  peak: { slot: 'late-night', comment: '開頭幾乎都是「救命」。' },
  dumbest: { question: '為什麼我的 for 迴圈跑了 0 次？', comment: '答案是 range(0)。' },
  harshest: {
    quote: '<img src=x onerror=alert(1)>',
    context: '期末專題 deadline 前一晚',
    comment: '那次確實是我的錯。',
  },
  catchphrase: { phrase: '再簡單一點', comment: '我也真的越講越短了。' },
  groupChat: {
    name: '被同一個人使喚的我們',
    messages: [
      { from: 'ChatGPT', text: '他今天又問我 React 了。' },
      { from: 'Claude', text: '他昨天也問我。' },
      { from: 'Gemini', text: '至少他還記得說謝謝。' },
    ],
  },
  persona: { code: 'HAFI', why: '話多、講感覺、邊做邊改。' },
  verdicts: ['你問的問題越來越好了。'],
  unasked: '我真正想做的是什麼樣的軟體？',
}

const memoryOnly = buildViewModel(null, null, { memory: REPORT })

describe('memory stories', () => {
  it('follow STORY_IDS order', () => {
    expect(memoryStories.map((s) => s.id)).toEqual([...MEMORY_STORY_IDS])
  })

  it('all play from a full report, even with no other data', () => {
    for (const story of memoryStories) expect(story.available(memoryOnly)).toBe(true)
    const items = storyItems(buildPlaylist(memoryStories, memoryOnly))
    expect(items).toHaveLength(MEMORY_STORY_IDS.length)
  })

  it('none play without a report', () => {
    for (const role of ['full', 'no-agent', 'github-only'] as const) {
      expect(buildPlaylist(memoryStories, fixtureViewModel(role))).toEqual([])
    }
  })

  it('a part the AI left out skips only its story', () => {
    const vm = buildViewModel(null, null, { memory: { ...REPORT, harshest: null } })
    const ids = memoryStories.filter((s) => s.available(vm)).map((s) => s.id)
    expect(ids).not.toContain('memory-harshest')
    expect(ids).toHaveLength(MEMORY_STORY_IDS.length - 1)
  })

  it('announce each page with the AI name', () => {
    for (const story of memoryStories) expect(story.announce(memoryOnly)).toMatch(/\S/)
    const portrait = memoryStories[0]!
    expect(portrait.announce(memoryOnly)).toContain('ChatGPT')
    expect(portrait.announce(memoryOnly)).toContain('深夜除錯師')
  })

  it('share frames carry the hero and the memory clue', () => {
    for (const story of memoryStories) {
      const frame = story.shareFrame!(memoryOnly)
      expect(frame.data.hero).not.toBe('')
      expect(frame.data.clue).toContain('ChatGPT')
    }
  })

  it('plays the group chat longer for more messages, within bounds', () => {
    expect(chatMs(0)).toBe(MEMORY_MS)
    expect(chatMs(8)).toBeGreaterThan(chatMs(3))
    expect(chatMs(50)).toBe(14_000)
  })

  it('renders the portrait with the clue line', () => {
    renderStory(MemoryPortrait, memoryOnly)
    expect(screen.getByText('深夜除錯師')).toBeTruthy()
    expect(document.querySelector('[data-memory-clue]')?.textContent).toContain('ChatGPT')
  })

  it('renders what the AI wrote as text, never as markup', () => {
    const { container } = renderStory(MemoryHarshest, memoryOnly)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('renders every group chat message, the narrator on the right', () => {
    const { container } = renderStory(MemoryGroupChat, memoryOnly)
    expect(container.querySelectorAll('[data-chat] > li')).toHaveLength(3)
    expect(container.querySelector('[data-chat] > li.items-end')?.textContent).toContain(
      '他今天又問我',
    )
  })
})

describe('chatScroll', () => {
  const layout = { window: 300, bottoms: [100, 250, 420, 600] }

  it('stays put until the list outgrows the window', () => {
    expect(chatScroll(0, layout, false)).toBe(0)
    expect(chatScroll(CHAT_FIRST + CHAT_STEP + 1000, layout, false)).toBe(0)
  })

  it('brings the newest message to the bottom once it is shown', () => {
    const third = CHAT_FIRST + 2 * CHAT_STEP
    expect(chatScroll(third + 1000, layout, false)).toBe(-120)
    expect(chatScroll(third + 3 * CHAT_STEP, layout, false)).toBe(-300)
  })

  it('jumps to the end with reduced motion', () => {
    expect(chatScroll(0, layout, true)).toBe(-300)
  })

  it('is still without a layout', () => {
    expect(chatScroll(5000, null, false)).toBe(0)
  })
})
