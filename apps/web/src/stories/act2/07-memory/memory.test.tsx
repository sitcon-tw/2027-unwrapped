import {
  buildViewModel,
  type MemoryReport,
  MEMORY_STORY_IDS,
  parseMemoryReport,
} from '@unwrapped/model'
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { buildPlaylist, storyItems } from '@/stories/engine/playlist'

import { renderStory } from '../test-utils'
import { memoryPageText, memoryStories } from './index'
import {
  chatScroll,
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
import {
  afterLabel,
  CHAT_FIRST,
  CHAT_STEP,
  chatMs,
  chatTimes,
  MEMORY_MS,
  type MemoryPageId,
  memoryAnnounce,
  memoryDuration,
  RECALL_LABEL,
  topicFractions,
} from './model'
import { frameContent } from './share'

const REPORT: MemoryReport = {
  aiName: 'ChatGPT',
  recall: 'some',
  portrait: {
    title: '深夜除錯師',
    line: '白天上課，晚上十一點後才開始真正的一天。',
    tags: ['Python 作業', '凌晨的 commit'],
  },
  topics: [
    { name: 'Python 作業', share: 60, detail: '每次都卡在縮排。' },
    { name: 'React 報錯', share: 30, detail: null },
    { name: '要不要轉系', share: null, detail: '半夜兩點才會提。' },
  ],
  ritual: {
    slot: 'late-night',
    hourHint: '大概半夜 1 點',
    scene: '宿舍燈關了你還在查錯。',
    catchphrase: '再簡單一點',
    catchphraseNote: '我也真的越講越短了。',
  },
  moments: {
    dumbest: { question: '為什麼我的 for 迴圈跑了 0 次？', comment: '答案是 range(0)。' },
    harshest: {
      quote: '<img src=x onerror=alert(1)>',
      context: '期末專題 deadline 前一晚',
      comment: '那次確實是我的錯。',
    },
  },
  blindspot: {
    surface: '你看起來很在意程式碼乾不乾淨',
    underneath: '你其實是怕別人覺得你不夠格',
    analysis: '每次重寫都發生在你要把東西給別人看之前。',
    secretLine: '第一版就已經夠好了。',
  },
  arc: {
    before: '年初你問問題前會先道歉。',
    after: '最近你直接丟錯誤訊息。',
    turningPoint: '第一次上台分享之後。',
    applause: '你把一個專案做完、上線了。',
  },
  groupChat: {
    name: '被同一個人使喚的我們',
    messages: [
      { from: 'ChatGPT', text: '今天又問我 React 了。' },
      { from: 'Claude', text: '昨天也問我。' },
      { from: 'Gemini', text: '至少還記得說謝謝。' },
    ],
  },
  persona: {
    code: 'HDFI',
    why: '話多、給細節、帶情緒、邊做邊改。',
    axes: {
      energy: { score: 78, evidence: '一則訊息常常三段起跳' },
      detail: { score: 85, evidence: null },
      tone: { score: 62, evidence: '卡住時會打很多個欸' },
      process: { score: 24, evidence: '總是先寫再說' },
    },
  },
  verdicts: ['你問的問題越來越好了。'],
  closing: { letter: '這一年你終於不再先道歉了。', unasked: '我真正想做的是什麼樣的軟體？' },
}

const memoryOnly = buildViewModel(null, null, { memory: REPORT })
const withMemory = (patch: Partial<MemoryReport>) =>
  buildViewModel(null, null, { memory: { ...REPORT, ...patch } })

describe('memory stories', () => {
  it('follow STORY_IDS order: ten pages, its verdict just before the closing', () => {
    expect(memoryStories.map((s) => s.id)).toEqual([...MEMORY_STORY_IDS])
    expect(MEMORY_STORY_IDS).toEqual([
      'memory-portrait',
      'memory-topics',
      'memory-ritual',
      'memory-moments',
      'memory-blindspot',
      'memory-arc',
      'memory-group-chat',
      'memory-persona',
      'memory-verdict',
      'memory-unasked',
    ])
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
    const vm = withMemory({ blindspot: null })
    const ids = memoryStories.filter((s) => s.available(vm)).map((s) => s.id)
    expect(ids).not.toContain('memory-blindspot')
    expect(ids).toHaveLength(MEMORY_STORY_IDS.length - 1)
  })

  it('plays a v1 answer: seven pages, no blind spot or arc', () => {
    const v1 = JSON.stringify({
      unwrapped: 'unwrapped-memory-1',
      ai: 'ChatGPT',
      portrait: { title: '深夜除錯師', line: '一句話' },
      topics: ['Python 作業'],
      peak: { slot: 'noon', comment: '吃飯時間' },
      dumbest: { question: '問題', comment: '吐槽' },
      catchphrase: { phrase: '救命', comment: '又來了' },
      groupChat: {
        name: '群組',
        messages: [
          { from: 'ChatGPT', text: 'a' },
          { from: 'Claude', text: 'b' },
        ],
      },
      persona: { code: 'HAFI', why: '理由' },
      unasked: '問題？',
    })
    const r = parseMemoryReport(v1, { fallbackName: 'AI' })
    if (!r.ok) throw new Error('v1')
    const vm = buildViewModel(null, null, { memory: r.report })
    const ids = memoryStories.filter((s) => s.available(vm)).map((s) => s.id)
    expect(ids).toEqual([
      'memory-portrait',
      'memory-topics',
      'memory-ritual',
      'memory-moments',
      'memory-group-chat',
      'memory-persona',
      'memory-unasked',
    ])
    for (const id of ids) renderStory(memoryStories.find((s) => s.id === id)!.Component, vm)
  })

  it('announce each page with the AI name and what it wrote', () => {
    for (const story of memoryStories) {
      const text = story.announce(memoryOnly)
      // The arc's line (memory.arcAnnounce) is about the person and carries no name.
      if (story.id === 'memory-arc') expect(text).toMatch(/\S/)
      else expect([story.id, text]).toEqual([story.id, expect.stringContaining('ChatGPT')])
    }
    const say = (id: MemoryPageId) => memoryAnnounce(memoryOnly, id)
    expect(say('memory-portrait')).toContain('深夜除錯師')
    expect(say('memory-portrait')).toContain('凌晨的 commit')
    expect(say('memory-topics')).toContain('60%')
    expect(say('memory-ritual')).toContain('再簡單一點')
    expect(say('memory-moments')).toContain('range(0)')
    expect(say('memory-moments')).toContain('期末專題')
    expect(say('memory-blindspot')).toContain('第一版就已經夠好了')
    expect(say('memory-arc')).toContain('上線')
    expect(say('memory-persona')).toContain('HDFI')
    expect(say('memory-unasked')).toContain('不再先道歉')
  })

  it('announces a portrait without tags without an empty slot', () => {
    const vm = withMemory({ portrait: { ...REPORT.portrait!, tags: [] } })
    const text = memoryAnnounce(vm, 'memory-portrait')
    expect(text).not.toMatch(/\{tags\}/)
    expect(text).toContain('深夜除錯師')
  })

  it('share frames carry the hero', () => {
    for (const story of memoryStories) {
      const frame = story.shareFrame!(memoryOnly)
      expect([story.id, frame.data.hero]).not.toEqual([story.id, ''])
      if (story.id === 'memory-portrait') expect(frame.data.clue).toBe(RECALL_LABEL.some)
      else expect(frame.data.clue).toBeNull()
    }
  })

  it('keeps the held-back line out of the share frame until it is opened', () => {
    expect(frameContent(memoryOnly, 'memory-blindspot')?.support).not.toContain(
      '第一版就已經夠好了。',
    )
    expect(frameContent(memoryOnly, 'memory-blindspot', true)?.support).toContain(
      '第一版就已經夠好了。',
    )
  })

  it('preloads every string a page draws', () => {
    const text = memoryPageText(memoryOnly, 'memory-moments').join('')
    expect(text).toContain('<img src=x onerror=alert(1)>')
    expect(text).toContain('期末專題')
    expect(memoryPageText(memoryOnly, 'memory-blindspot').join('')).toContain('第一版')
    expect(memoryPageText(memoryOnly, 'memory-persona').join('')).toContain('總是先寫再說')
  })

  it('plays longer for more text, within bounds', () => {
    for (const id of MEMORY_STORY_IDS) {
      // The verdict is interactive (the shared verdict page), not timed by its text.
      if (id === 'memory-verdict') continue
      const ms = memoryDuration(memoryOnly, id)
      expect([id, ms >= MEMORY_MS && ms <= 24_000]).toEqual([id, true])
    }
    const long = withMemory({
      blindspot: { ...REPORT.blindspot!, analysis: '很'.repeat(140), secretLine: '真'.repeat(70) },
    })
    expect(memoryDuration(long, 'memory-blindspot')).toBeGreaterThan(
      memoryDuration(memoryOnly, 'memory-blindspot'),
    )
    // One moment alone is shorter than two.
    const one = withMemory({ moments: { dumbest: REPORT.moments!.dumbest, harshest: null } })
    expect(memoryDuration(one, 'memory-moments')).toBeLessThan(
      memoryDuration(memoryOnly, 'memory-moments'),
    )
  })

  it('plays the group chat longer for more and longer messages, within bounds', () => {
    const msgs = (n: number, len = 10) =>
      Array.from({ length: n }, () => ({ from: 'a', text: '字'.repeat(len) }))
    expect(chatMs([])).toBe(MEMORY_MS)
    expect(chatMs(msgs(8))).toBeGreaterThan(chatMs(msgs(3)))
    expect(chatMs(msgs(3, 90))).toBeGreaterThan(chatMs(msgs(3, 10)))
    expect(chatMs(msgs(50, 100))).toBe(24_000)
    const times = chatTimes(msgs(3, 0))
    expect(times).toEqual([CHAT_FIRST, CHAT_FIRST + CHAT_STEP, CHAT_FIRST + 2 * CHAT_STEP])
  })
})

describe('memory pages', () => {
  it('portrait: the title, its fragments and the recall in the clue', () => {
    const { container } = renderStory(MemoryPortrait, memoryOnly)
    expect(screen.getAllByText('深夜除錯師').length).toBeGreaterThan(0)
    expect(container.querySelectorAll('[data-memory-tags] > li')).toHaveLength(2)
    const clue = container.querySelector('[data-memory-clue]')
    expect(clue?.textContent).toBe(RECALL_LABEL.some)
    expect(clue?.querySelectorAll('circle')).toHaveLength(3)
  })

  it('portrait: no tag list when the AI gave none', () => {
    const { container } = renderStory(
      MemoryPortrait,
      withMemory({ portrait: { ...REPORT.portrait!, tags: [] }, recall: null }),
    )
    expect(container.querySelector('[data-memory-tags]')).toBeNull()
    expect(container.querySelector('[data-memory-clue]')).toBeNull()
  })

  it('topics: one row per thread, a share only where the AI gave one', () => {
    const { container } = renderStory(MemoryTopics, memoryOnly)
    const rows = container.querySelectorAll('[data-memory-topics] > li')
    expect(rows).toHaveLength(3)
    expect(rows[0]?.textContent).toContain('每次都卡在縮排。')
    expect(rows[2]?.textContent).not.toMatch(/%/)
  })

  it('topic bars: relative to the heaviest, stepping down without a share', () => {
    expect(topicFractions([60, 30, null])).toEqual([1, 0.5, 0.35])
    const steps = topicFractions([null, null, null])
    expect(steps[1]).toBeCloseTo(0.7)
    expect(steps[2]).toBeCloseTo(0.49)
    expect(topicFractions([0.01, 50])[0]).toBeCloseTo(0.06)
  })

  it('ritual: the hour, the scene, and your line as your own bubble', () => {
    const { container } = renderStory(MemoryRitual, memoryOnly)
    expect(container.querySelector('[data-day-strip]')).not.toBeNull()
    expect(container.querySelector('[data-memory-catchphrase]')?.textContent).toBe('再簡單一點')
    expect(container.querySelector('[data-memory-reply]')?.textContent).toContain('ChatGPT：')
  })

  it('ritual: the catchphrase alone carries the page', () => {
    const vm = withMemory({
      ritual: { ...REPORT.ritual!, slot: null, hourHint: null, scene: null },
    })
    const { container } = renderStory(MemoryRitual, vm)
    expect(container.querySelector('[data-day-strip]')).toBeNull()
    expect(container.querySelector('[data-memory-catchphrase]')).not.toBeNull()
    expect(container.querySelector('h2')?.textContent).toContain('開場白')
  })

  it('moments: both scenes, and the AI text as text, never as markup', () => {
    const { container } = renderStory(MemoryMoments, memoryOnly)
    expect(container.querySelector('[data-memory-moment="dumbest"]')).not.toBeNull()
    expect(container.querySelector('[data-memory-moment="harshest"]')).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('moments: one scene alone', () => {
    const vm = withMemory({ moments: { dumbest: null, harshest: REPORT.moments!.harshest } })
    const { container } = renderStory(MemoryMoments, vm)
    expect(container.querySelector('[data-memory-moment="dumbest"]')).toBeNull()
    expect(container.querySelector('[data-memory-moment="harshest"]')).not.toBeNull()
  })

  it('blind spot: the line it held back opens on a tap that never turns the page', () => {
    const { container } = renderStory(MemoryBlindspot, memoryOnly)
    const button = container.querySelector<HTMLButtonElement>('[data-memory-secret-button]')
    expect(button).not.toBeNull()
    expect(button!.closest('[data-no-tap]')).not.toBeNull()
    expect(container.querySelector('[data-memory-secret]')?.textContent).toBe('')
    fireEvent.click(button!)
    expect(container.querySelector('[data-memory-secret]')?.textContent).toBe(
      '第一版就已經夠好了。',
    )
    expect(container.querySelector('[data-memory-secret-button]')).toBeNull()
  })

  it('blind spot: no button without a held-back line', () => {
    const vm = withMemory({ blindspot: { ...REPORT.blindspot!, secretLine: null } })
    const { container } = renderStory(MemoryBlindspot, vm)
    expect(container.querySelector('[data-memory-secret-button]')).toBeNull()
  })

  it('blind spot: a label the AI already wrote is not repeated', () => {
    const vm = withMemory({ blindspot: { ...REPORT.blindspot!, underneath: '其實你很怕被看見' } })
    const { container } = renderStory(MemoryBlindspot, vm)
    const under = container.querySelector('[data-memory-underneath]')?.textContent ?? ''
    expect(under.match(/其實/g)).toHaveLength(1)
    expect(afterLabel('其實', '其實你很怕')).toBe('你很怕')
    expect(afterLabel('其實', '其實')).toBe('其實')
  })

  it('arc: before, the turn, after, and the applause', () => {
    const { container } = renderStory(MemoryArc, memoryOnly)
    expect(container.querySelector('[data-memory-before]')?.textContent).toContain('道歉')
    expect(container.querySelector('[data-memory-turn]')).not.toBeNull()
    expect(container.querySelector('[data-memory-after]')?.textContent).toContain('錯誤訊息')
    expect(container.querySelector('[data-memory-applause]')).not.toBeNull()
  })

  it('arc: without the optional parts', () => {
    const vm = withMemory({ arc: { ...REPORT.arc!, turningPoint: null, applause: null } })
    const { container } = renderStory(MemoryArc, vm)
    expect(container.querySelector('[data-memory-turn]')).toBeNull()
    expect(container.querySelector('[data-memory-applause]')).toBeNull()
  })

  it('group chat: every message, the narrator on the right', () => {
    const { container } = renderStory(MemoryGroupChat, memoryOnly)
    expect(container.querySelectorAll('[data-chat] > li')).toHaveLength(3)
    expect(container.querySelector('[data-chat] > li.items-end')?.textContent).toContain(
      '今天又問我',
    )
  })

  it('persona: four axes as in 2.5, with their reasons', () => {
    const { container } = renderStory(MemoryPersona, memoryOnly)
    expect(container.querySelectorAll('[data-axis]')).toHaveLength(4)
    expect(container.querySelectorAll('[data-axis-evidence]')).toHaveLength(3)
    expect(container.querySelector('[data-memory-reply]')).toBeNull()
  })

  it('persona: falls back to its reason without axes', () => {
    const vm = withMemory({ persona: { ...REPORT.persona!, axes: null } })
    const { container } = renderStory(MemoryPersona, vm)
    expect(container.querySelector('[data-axis]')).toBeNull()
    expect(container.querySelector('[data-memory-reply]')?.textContent).toBe(
      'ChatGPT：話多、給細節、帶情緒、邊做邊改。',
    )
  })

  it('closing: the letter, then the question', () => {
    const { container } = renderStory(MemoryUnasked, memoryOnly)
    expect(container.querySelector('[data-memory-letter]')?.textContent).toContain('不再先道歉')
    expect(container.querySelector('[data-memory-unasked]')?.textContent).toContain(
      '我真正想做的是什麼樣的軟體？',
    )
  })

  it('closing: the question alone', () => {
    const vm = withMemory({ closing: { letter: null, unasked: '問題？' } })
    const { container } = renderStory(MemoryUnasked, vm)
    expect(container.querySelector('[data-memory-letter]')).toBeNull()
    expect(container.querySelector('h2')?.textContent).toContain('還沒問出口')
  })

  it('strips control and bidi marks from what the AI wrote', () => {
    const rlo = String.fromCharCode(0x202e)
    const bell = String.fromCharCode(7)
    const vm = withMemory({ portrait: { ...REPORT.portrait!, title: `a${rlo}b${bell}c` } })
    const { container } = renderStory(MemoryPortrait, vm)
    expect(container.textContent).not.toContain(rlo)
    expect(container.textContent).not.toContain(bell)
  })
})

describe('chatScroll', () => {
  const layout = { window: 300, bottoms: [100, 250, 420, 600] }
  const times = [
    CHAT_FIRST,
    CHAT_FIRST + CHAT_STEP,
    CHAT_FIRST + 2 * CHAT_STEP,
    CHAT_FIRST + 3 * CHAT_STEP,
  ]

  it('stays put until the list outgrows the window', () => {
    expect(chatScroll(0, layout, times, false)).toBe(0)
    expect(chatScroll(CHAT_FIRST + CHAT_STEP + 1000, layout, times, false)).toBe(0)
  })

  it('brings the newest message to the bottom once it is shown', () => {
    const third = CHAT_FIRST + 2 * CHAT_STEP
    expect(chatScroll(third + 1000, layout, times, false)).toBe(-120)
    expect(chatScroll(third + 3 * CHAT_STEP, layout, times, false)).toBe(-300)
  })

  it('follows uneven message times', () => {
    const uneven = [1400, 4000, 4500, 9000]
    expect(chatScroll(3999, layout, uneven, false)).toBe(0)
    expect(chatScroll(4500 + 1000, layout, uneven, false)).toBe(-120)
  })

  it('jumps to the end with reduced motion', () => {
    expect(chatScroll(0, layout, times, true)).toBe(-300)
  })

  it('is still without a layout', () => {
    expect(chatScroll(5000, null, times, false)).toBe(0)
  })
})
