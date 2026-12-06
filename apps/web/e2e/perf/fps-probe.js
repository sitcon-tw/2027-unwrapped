/* global window, document, requestAnimationFrame, MutationObserver, innerWidth, innerHeight, devicePixelRatio, matchMedia */
/*
 * D2 -> G4: frame-rate probe for real phones (iOS Safari, Android Chrome).
 *
 * Measures what the D2 suite cannot on a GPU-less CI machine: the real frame pacing of the
 * universe and the stories. Paste it into the page, or load it as a bookmarklet, while the
 * stories play. It records every requestAnimationFrame interval and every page switch for
 * DURATION_MS, then shows the result on screen and logs it as JSON.
 *
 * How to run (see e2e/perf/README.md for the full checklist):
 * - Android Chrome: chrome://inspect on a desktop, inspect the phone's tab, paste into the
 *   console. Or a bookmarklet: `javascript:` + this file's contents (minified is fine).
 * - iOS Safari: Settings > Safari > Advanced > Web Inspector on, connect to a Mac, Develop menu
 *   > the phone > the tab, paste into the console. Or the bookmarklet.
 *
 * Budget (e2e/perf/budget.json): mean frame <= 18 ms (about 55 fps) over 30 s of playback.
 * Results are only shown and logged; nothing is sent anywhere.
 */
;(() => {
  const DURATION_MS = 30_000
  const frames = []
  const switches = []
  let last = performance.now()
  let running = true

  const tick = (t) => {
    frames.push(t - last)
    last = t
    if (running) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  let item = null
  const watch = () => {
    const el = document.querySelector('[data-story-player]')
    const now = el ? el.getAttribute('data-item') : null
    if (now !== item) {
      switches.push({ at: Math.round(performance.now()), item: now })
      item = now
    }
  }
  const observer = new MutationObserver(watch)
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-item'],
  })
  watch()

  // Main-thread stalls, where the browser reports them (Chrome; not Safari).
  const longTasks = []
  let lt = null
  try {
    lt = new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        longTasks.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) })
    })
    lt.observe({ type: 'longtask' })
  } catch {
    // unsupported
  }

  const badge = document.createElement('div')
  badge.setAttribute('aria-hidden', 'true')
  badge.textContent = 'fps probe: 30 s'
  Object.assign(badge.style, {
    position: 'fixed',
    top: 'calc(env(safe-area-inset-top) + 4px)',
    left: '4px',
    zIndex: '2147483647',
    font: '12px/1.3 ui-monospace, monospace',
    background: 'rgba(0,0,0,.75)',
    color: '#fff',
    padding: '4px 6px',
    borderRadius: '4px',
    pointerEvents: 'none',
    whiteSpace: 'pre',
  })
  document.body.append(badge)

  setTimeout(() => {
    running = false
    observer.disconnect()
    if (lt) lt.disconnect()
    const f = frames.slice(1).sort((a, b) => a - b)
    const mean = f.reduce((a, b) => a + b, 0) / f.length
    const pct = (p) => f[Math.min(f.length - 1, Math.floor(f.length * p))]
    const dropped = f.filter((x) => x > (1000 / 60) * 1.5).length
    const result = {
      userAgent: navigator.userAgent,
      viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      seconds: DURATION_MS / 1000,
      frames: f.length,
      meanFrameMs: +mean.toFixed(2),
      fps: +(1000 / mean).toFixed(1),
      p50FrameMs: +pct(0.5).toFixed(2),
      p95FrameMs: +pct(0.95).toFixed(2),
      p99FrameMs: +pct(0.99).toFixed(2),
      droppedFrames: dropped,
      switches: switches.length,
      longTasks,
      pass: mean <= 18,
    }
    badge.textContent =
      `fps ${result.fps}  mean ${result.meanFrameMs} ms  p95 ${result.p95FrameMs} ms\n` +
      `dropped ${dropped}/${f.length}  switches ${switches.length}  ${result.pass ? 'PASS' : 'FAIL'}`
    console.log('[fps-probe]', JSON.stringify(result, null, 2))
    window.__fpsProbe = result
  }, DURATION_MS)
})()
