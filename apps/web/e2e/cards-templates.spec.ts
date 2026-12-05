import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { devices, expect, type Page, test } from '@playwright/test'

import type { CardTemplatesHandle, Patch } from '../src/routes/cards/lab/harness'

// C6a card templates and the /cards page. Needs a build with VITE_LAB=1 (?fixture=…).

const ROOT = join(import.meta.dirname, '../../..')
const EVIDENCE = join(ROOT, 'evidence/C6a')
const ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
const SIZES = ['9x16', '4x5'] as const

declare global {
  interface Window {
    __cardTemplates?: CardTemplatesHandle
  }
}

const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '-')

async function open(page: Page, role = 'full'): Promise<void> {
  await page.goto(`/cards?fixture=${role}`)
  await page.waitForFunction(() => window.__cardTemplates !== undefined)
}

function save(dir: string, file: string, dataUrl: string): Buffer {
  const buf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
  mkdirSync(join(EVIDENCE, dir), { recursive: true })
  writeFileSync(join(EVIDENCE, dir, file), buf)
  return buf
}

function expectSize(buf: Buffer, size: (typeof SIZES)[number]): void {
  // PNG IHDR: width and height, big-endian, at bytes 16..24.
  expect(buf.readUInt32BE(16)).toBe(1080)
  expect(buf.readUInt32BE(20)).toBe(size === '9x16' ? 1920 : 1350)
}

test.describe('card templates', () => {
  test.setTimeout(240_000)

  test('baseline PNGs: every card of every fixture, both sizes', async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await open(page)
    const project = slug(info.project.name)
    const manifest: Record<string, string[]> = {}
    for (const role of ROLES) {
      const ids = await page.evaluate((r) => window.__cardTemplates!.cards(r), role)
      manifest[role] = ids
      for (const id of ids)
        for (const size of SIZES) {
          const url = await page.evaluate(
            ([r, i, s]) => window.__cardTemplates!.renderPng(r, i, s),
            [role, id, size] as const,
          )
          expectSize(save(`baseline-${project}`, `${role}-${id}-${size}.png`, url), size)
        }
    }
    // Same inputs, same pixels: the baselines are reproducible.
    const again = await page.evaluate(() => window.__cardTemplates!.renderPng('full', 'C', '9x16'))
    const first = readFileSync(join(EVIDENCE, `baseline-${project}`, 'full-C-9x16.png'))
    expect(Buffer.from(again.split(',')[1]!, 'base64').equals(first)).toBe(true)
    writeFileSync(
      join(EVIDENCE, `baseline-${project}`, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
    )
    for (const size of SIZES) {
      for (const kind of ['group', 'story'] as const) {
        const url = await page.evaluate(([k, s]) => window.__cardTemplates!.renderExtra(k, s), [
          kind,
          size,
        ] as const)
        expectSize(save(`baseline-${project}`, `extra-${kind}-${size}.png`, url), size)
      }
      for (const id of ['A', 'B', 'C']) {
        const url = await page.evaluate(
          ([i, s]) => window.__cardTemplates!.renderPng('full', i, s, { debug: true }),
          [id, size] as const,
        )
        save(`debug-${project}`, `full-${id}-${size}-safe-area.png`, url)
      }
    }
    expect(errors).toEqual([])
  })

  test('stress: long names, long verdicts, huge numbers', async ({ page }, info) => {
    await open(page)
    const project = slug(info.project.name)
    const long = 'Supercalifragilistic 超長超長超長超長的暱稱一路寫到底'
    const verdict =
      '你很少問為什麼，但你說不對的時候，通常是對的。你也常常在半夜三點把整個專案重寫一遍，然後說這只是小改動，接著又重寫一遍。'
    const cases: { id: string; role: string; name: string; patch: Patch }[] = [
      {
        id: 'A',
        role: 'full',
        name: 'huge-numbers-long-name',
        patch: {
          name: '沃爾夫岡·阿瑪迪斯·莫札特·超長名字測試',
          meta: '作曲家與鍵盤演奏家與指揮家 · 18 世紀',
          commits: 987654321,
          language: 'Jupyter Notebook 100%',
          lateNight: 100,
          similarity: 100,
          relation: '藕斷絲連',
        },
      },
      {
        id: 'B',
        role: 'full',
        name: 'long-nickname',
        patch: {
          name: long,
          line: verdict,
          anger: '最常生氣：「你剛剛不是這樣說的」100%',
          collab: '最常的合作：橡皮鴨型 100%',
          footnote: '真人 INFP · 資料期間 01/01–12/31',
        },
      },
      {
        id: 'C',
        role: 'full',
        name: 'long-verdict-huge-numbers',
        patch: {
          number: 987654321,
          whys: [100, 9876543, 1234567],
          text: verdict,
          title: '來自 Claude Code Enterprise Preview Edition 的評價',
        },
      },
      {
        id: 'C',
        role: 'no-agent',
        name: 'own-question-80',
        patch: { text: verdict.slice(0, 80), number: 123456789 },
      },
      {
        id: 'C',
        role: 'quiz-only',
        name: 'quiz-question-80',
        patch: { text: verdict.slice(0, 80) },
      },
      {
        id: 'LEAK',
        role: 'full',
        name: 'three-types-huge',
        patch: {
          line: '我今年把 99,999 把 AWS access key、88,888 把 Google Cloud key和77,777 把 OpenAI key 交給了 AI',
        },
      },
    ]
    for (const c of cases)
      for (const size of SIZES) {
        const url = await page.evaluate(
          ([r, i, s, p]) =>
            window.__cardTemplates!.renderPng(r as never, i, s, { patch: p, debug: true }),
          [c.role, c.id, size, c.patch] as const,
        )
        expectSize(save(`stress-${project}`, `${c.id}-${c.name}-${size}.png`, url), size)
      }
    const group = await page.evaluate(() =>
      window.__cardTemplates!.renderExtra('group', '9x16', {
        debug: true,
        patch: {
          name: 'Super Long Community Name 超長的社群名稱一路寫到底',
          members: 123456,
          commits: 987654321,
        },
      }),
    )
    save(`stress-${project}`, 'group-long-name-9x16.png', group)
  })

  test('side by side with CONCEPT.jpg', async ({ page }, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'one comparison is enough')
    await open(page)
    const cards: Record<string, string> = {}
    for (const size of SIZES)
      for (const id of ['A', 'B', 'C'])
        cards[`${id}-${size}`] = await page.evaluate(
          ([i, s]) => window.__cardTemplates!.renderPng('full', i, s),
          [id, size] as const,
        )
    const concept = `data:image/jpeg;base64,${readFileSync(join(ROOT, 'CONCEPT.jpg')).toString('base64')}`
    await page.setViewportSize({ width: 1800, height: 1000 })
    const img = (src: string, h: number) =>
      `<img src="${src}" style="height:${h}px;border-radius:12px">`
    await page.setContent(`
      <body style="margin:0;background:#ece8e1;font:16px sans-serif;padding:24px">
        <div style="display:flex;gap:16px;align-items:flex-start">
          ${img(concept, 560)}
          ${['A', 'B', 'C'].map((id) => img(cards[`${id}-9x16`]!, 560)).join('')}
        </div>
        <p>Left: CONCEPT.jpg. Right: A, B, C rendered from the full fixture (9:16).</p>
        <div style="display:flex;gap:16px">
          ${['A', 'B', 'C'].map((id) => img(cards[`${id}-4x5`]!, 420)).join('')}
        </div>
        <p>4:5 versions.</p>
      </body>`)
    await page.waitForFunction(() => [...document.images].every((i) => i.complete))
    mkdirSync(EVIDENCE, { recursive: true })
    await page.screenshot({ path: join(EVIDENCE, 'compare-concept.png'), fullPage: true })
  })
})

test.describe('cards page', () => {
  test.setTimeout(120_000)

  test('flip, switch format, MBTI, share fallbacks', async ({ browser }, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'recorded on iPhone 15')
    const dir = join(EVIDENCE, 'video-tmp')
    const context = await browser.newContext({
      ...devices['iPhone 15'],
      recordVideo: { dir, size: { width: 393, height: 852 } },
    })
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/cards?fixture=full')
    const carousel = page.getByTestId('cards-carousel')
    await expect(page.getByTestId('card-C')).toHaveAttribute('data-ready', 'true', {
      timeout: 60_000,
    })
    await expect(page.getByTestId('share')).toBeEnabled()
    await page.waitForTimeout(1200)

    // Swipe through: C -> B -> A -> Leak and back.
    const flip = async (dx: number) => {
      const box = (await carousel.boundingBox())!
      const y = box.y + box.height / 2
      await page.mouse.move(box.x + box.width * 0.7, y)
      await carousel.evaluate(
        (el, d) => el.scrollBy({ left: d * el.clientWidth * 0.8, behavior: 'smooth' }),
        dx,
      )
      await page.waitForTimeout(900)
    }
    await flip(1)
    await expect(page.getByTestId('mbti-select')).toBeVisible()
    await page.getByTestId('mbti-select').selectOption('INFP')
    await expect(page.getByTestId('card-B')).toHaveAttribute('data-ready', 'true', {
      timeout: 30_000,
    })
    await page.waitForTimeout(800)
    await flip(1)
    await expect(page.getByTestId('card-A')).toHaveAttribute('data-ready', 'true', {
      timeout: 30_000,
    })
    await flip(1)
    await page.waitForTimeout(600)
    await page.getByTestId('format-4x5').click()
    await expect(page.getByTestId('card-C')).toHaveAttribute('data-ready', 'true', {
      timeout: 30_000,
    })
    await page.waitForTimeout(800)
    await flip(-1)
    await flip(-1)
    await flip(-1)
    await page.screenshot({ path: join(EVIDENCE, 'cards-page-iphone-15.png'), fullPage: true })

    // The preview is the PNG itself.
    const natural = await page
      .getByTestId('card-C')
      .locator('img')
      .evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
    expect(natural).toEqual([1080, 1350])
    expect(errors).toEqual([])

    const video = page.video()
    await context.close()
    const path = await video!.path()
    renameSync(path, join(EVIDENCE, 'cards-page-iphone-15.webm'))
  })

  test('keyboard ←→ flips cards', async ({ page }, info) => {
    test.skip(info.project.name !== 'Pixel 7', 'one engine is enough')
    await page.goto('/cards?fixture=full')
    await expect(page.getByTestId('card-C')).toHaveAttribute('data-ready', 'true', {
      timeout: 60_000,
    })
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('mbti-select')).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByTestId('mbti-select')).toBeHidden()
  })

  test('without data the page goes home', async ({ page }) => {
    await page.goto('/cards')
    await expect(page).toHaveURL(/\/$/)
  })
})

// ---------------------------------------------------------------------------
// User text up to its contract is never cut; outline pills keep >= 4.5:1.

const seg = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
const take = (text: string, n: number): string =>
  Array.from(seg.segment(text.repeat(4)), (s) => s.segment)
    .slice(0, n)
    .join('')
const CJK_80 = take(
  '如果 agent 什麼都會寫，我們還需要學什麼？我想知道人跟工具之間的界線在哪裡，',
  80,
).replace(/[a-z ]/g, '問')
const MIXED_80 = take(
  'Why does my TypeScript build pass locally but fail on CI with ESM imports and 中文路徑? ',
  80,
)
const CJK_40 = take('你很少問為什麼，但你說不對的時候，通常是對的。你也常在半夜重寫整個專案。', 40)
const MIXED_40 = take('You ship at 3 a.m. and call it a small refactor, 然後再重寫一次。', 40)

test.describe('fit and contrast', () => {
  test.setTimeout(300_000)

  test('80-grapheme questions, 40-grapheme verdicts and long names fit without truncation', async ({
    page,
  }, info) => {
    await open(page)
    const project = slug(info.project.name)
    expect([...seg.segment(CJK_80)].length).toBe(80)
    expect([...seg.segment(MIXED_80)].length).toBe(80)
    const cases: { role: string; id: string; name: string; patch: Patch }[] = [
      { role: 'no-agent', id: 'C', name: 'question-cjk-80', patch: { text: CJK_80 } },
      { role: 'no-agent', id: 'C', name: 'question-mixed-80', patch: { text: MIXED_80 } },
      { role: 'quiz-only', id: 'C', name: 'quiz-cjk-80', patch: { text: CJK_80 } },
      { role: 'quiz-only', id: 'C', name: 'quiz-mixed-80', patch: { text: MIXED_80 } },
      { role: 'full', id: 'C', name: 'verdict-cjk-40', patch: { text: CJK_40 } },
      { role: 'full', id: 'C', name: 'verdict-mixed-40', patch: { text: MIXED_40 } },
      {
        role: 'full',
        id: 'A',
        name: 'name-cjk-16',
        patch: { name: take('沃爾夫岡·阿瑪迪斯·莫札特', 16) },
      },
      {
        role: 'full',
        id: 'A',
        name: 'name-latin-24',
        patch: { name: 'Wolfgang Amadeus Mozart X' },
      },
    ]
    const report: unknown[] = []
    for (const c of cases)
      for (const size of SIZES) {
        const r = await page.evaluate(
          ([ro, i, s, p]) => window.__cardTemplates!.inspect(ro as never, i, s, p),
          [c.role, c.id, size, c.patch] as const,
        )
        report.push({ ...c, size, fits: r.fits })
        expect(r.fits.length, `${c.name} ${size}`).toBeGreaterThan(0)
        for (const f of r.fits) expect(f.truncated, `${c.name} ${size}: ${f.text}`).toBe(false)
        const url = await page.evaluate(
          ([ro, i, s, p]) => window.__cardTemplates!.renderPng(ro as never, i, s, { patch: p }),
          [c.role, c.id, size, c.patch] as const,
        )
        expectSize(save(`fit-${project}`, `${c.id}-${c.name}-${size}.png`, url), size)
      }
    writeFileSync(join(EVIDENCE, `fit-${project}`, 'report.json'), JSON.stringify(report, null, 2))
  })

  test('every outline pill keeps >= 4.5:1 against the rendered pixels', async ({ page }, info) => {
    await open(page)
    const rows: { card: string; size: string; text: string; ratio: number }[] = []
    const targets: [string, string][] = []
    for (const role of ROLES) {
      const ids = await page.evaluate((r) => window.__cardTemplates!.cards(r), role)
      for (const id of ids) targets.push([role, id])
    }
    targets.push(['extra', 'group'], ['extra', 'story'])
    for (const [role, id] of targets)
      for (const size of SIZES) {
        const r = await page.evaluate(
          ([ro, i, s]) => window.__cardTemplates!.inspect(ro as never, i, s),
          [role, id, size] as const,
        )
        for (const p of r.pills)
          rows.push({ card: `${role}/${id}`, size, text: p.text, ratio: p.ratio })
      }
    mkdirSync(EVIDENCE, { recursive: true })
    writeFileSync(
      join(EVIDENCE, `pill-contrast-${slug(info.project.name)}.json`),
      JSON.stringify(
        rows.map((r) => ({ ...r, ratio: Math.round(r.ratio * 100) / 100 })),
        null,
        2,
      ),
    )
    expect(rows.length).toBeGreaterThan(20)
    for (const r of rows)
      expect(r.ratio, `${r.card} ${r.size} ${r.text}`).toBeGreaterThanOrEqual(4.5)
  })
})
