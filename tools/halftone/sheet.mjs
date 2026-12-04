#!/usr/bin/env node
// Overview sheet: node tools/halftone/sheet.mjs → evidence/E1/sheet.html + sheet.png
// Renders every generated SVG next to the VI reference (CONCEPT.jpg and the six colours),
// plus the cheese hole states, the layer build-up and the canvas renderer (draw.ts).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire, stripTypeScriptTypes } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { COLORS } from './lib/halftone.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(ROOT, 'apps/web/src/assets/illustrations')
const OUT = join(ROOT, 'evidence/E1')
mkdirSync(OUT, { recursive: true })

const names = readdirSync(SRC)
  .filter((f) => f.endsWith('.svg'))
  .map((f) => f.slice(0, -4))
const order = (/** @type {string} */ n) =>
  ['place', 'cheese', 'badge-babel', 'badge-rel', 'stamp'].findIndex((p) => n.startsWith(p))
names.sort((a, b) => order(a) - order(b))
const svg = (/** @type {string} */ n) => readFileSync(join(SRC, `${n}.svg`), 'utf8')
const kb = (/** @type {string} */ n) => (Buffer.byteLength(svg(n)) / 1024).toFixed(1)
const card = (/** @type {string} */ n, inner = svg(n), note = `${kb(n)} KB`) =>
  `<figure>${inner}<figcaption>${n}<span>${note}</span></figcaption></figure>`

// The SVG ids are per asset; showing the same asset twice needs fresh ids.
const reid = (/** @type {string} */ s, /** @type {string} */ tag) =>
  s.replaceAll('ht-', `ht${tag}-`)

const cheeseStates = [0, 12, 42]
  .map((n) =>
    card(
      'cheese',
      reid(svg('cheese'), `o${n}`).replace('<svg ', `<svg data-open="${n}" `),
      `${n} holes open`,
    ),
  )
  .join('')
const place = 'place-fast-food'
const layerSteps = ['bg', 'subject', 'detail', 'glow']
  .map((l, k) =>
    card(
      place,
      reid(svg(place), `l${k}`).replace('<svg ', `<svg data-upto="${k}" `),
      `layers → ${l}`,
    ),
  )
  .join('')

const drawJs = stripTypeScriptTypes(readFileSync(join(SRC, 'draw.ts'), 'utf8')).replace(
  /^export /gm,
  '',
)
const canvasNames = [
  'place-library',
  'cheese',
  'badge-babel-fish',
  'badge-relation-complicated',
  'stamp-leak-rotate',
]
const canvasData = Object.fromEntries(
  canvasNames.map((n) => [n, JSON.parse(readFileSync(join(SRC, `${n}.json`), 'utf8'))]),
)

const swatches = Object.entries(COLORS)
  .map(([k, v]) => `<div class="sw"><i style="background:${v}"></i>${k}<br>${v}</div>`)
  .join('')

const html = `<!doctype html><meta charset="utf-8"><title>E1 halftone sheet</title>
<style>
  body { margin: 0; padding: 32px; background: #0d1430; color: #fff3e3; font: 14px/1.4 system-ui, sans-serif; width: 2200px; }
  h2 { font-size: 18px; margin: 28px 0 12px; color: #a3d5ff; letter-spacing: .04em; }
  .ref { display: flex; gap: 24px; align-items: flex-start; }
  .ref img { width: 1100px; border-radius: 12px; }
  .sws { display: grid; grid-template-columns: repeat(3, 150px); gap: 12px; }
  .sw i { display: block; height: 70px; border-radius: 8px; border: 1px solid #fff3; margin-bottom: 6px; }
  .grid { display: flex; flex-wrap: wrap; gap: 16px; }
  figure { margin: 0; background: #151f41; border-radius: 12px; padding: 10px; }
  figure svg, figure canvas { display: block; width: 300px; height: auto; }
  figcaption { font-size: 12px; margin-top: 6px; display: flex; justify-content: space-between; gap: 8px; color: #c5b5ff; }
  figcaption span { color: #fff3e3aa; }
</style>
<h2>VI reference: CONCEPT.jpg and the six colours (docs/brand/vi-spec.md)</h2>
<div class="ref"><img src="${pathToFileURL(join(ROOT, 'CONCEPT.jpg'))}"><div class="sws">${swatches}</div></div>
<h2>All assets (SVG, as shipped; cheese with all holes closed)</h2>
<div class="grid">${names.map((n) => card(n)).join('')}</div>
<h2>Cheese: holes open in order (data-hole 1..n)</h2>
<div class="grid">${cheeseStates}</div>
<h2>Place illustration: data-layer build-up (bg → subject → detail → glow)</h2>
<div class="grid">${layerSteps}</div>
<h2>Canvas renderer (draw.ts drawHalftone on the .json point lists)</h2>
<div class="grid" id="canvases"></div>
<script>
${drawJs}
const DATA = ${JSON.stringify(canvasData)};
for (const svg of document.querySelectorAll('svg[data-open]')) {
  const n = Number(svg.dataset.open);
  for (const g of svg.querySelectorAll('[data-hole]')) {
    const open = Number(g.dataset.hole) <= n;
    g.querySelector('[data-hole-state="open"]').setAttribute('opacity', open ? '1' : '0');
    g.querySelector('[data-hole-state="closed"]').setAttribute('opacity', open ? '0' : '1');
  }
}
for (const svg of document.querySelectorAll('svg[data-upto]')) {
  const k = Number(svg.dataset.upto);
  ['bg','subject','detail','glow'].forEach((l, i) => { const g = svg.querySelector('[data-layer="' + l + '"]'); if (g && i > k) g.setAttribute('opacity', '0'); });
}
const host = document.getElementById('canvases');
for (const [name, data] of Object.entries(DATA)) {
  const fig = document.createElement('figure');
  const c = document.createElement('canvas');
  c.width = data.width; c.height = data.height;
  drawHalftone(c.getContext('2d'), data, { openHoles: name === 'cheese' ? 20 : 0 });
  fig.append(c);
  const cap = document.createElement('figcaption');
  cap.textContent = name + ' (canvas' + (name === 'cheese' ? ', 20 holes open)' : ')');
  fig.append(cap);
  host.append(fig);
}
</script>`
writeFileSync(join(OUT, 'sheet.html'), html)

const require = createRequire(join(ROOT, 'package.json'))
const { chromium } = /** @type {typeof import('playwright')} */ (require('playwright'))
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 2264, height: 1200 } })
const errors = /** @type {string[]} */ ([])
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(pathToFileURL(join(OUT, 'sheet.html')).href)
await page.screenshot({ path: join(OUT, 'sheet.png'), fullPage: true })
await browser.close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log(`wrote ${join(OUT, 'sheet.png')}`)
