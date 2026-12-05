// A question that gathers out of the black hole (storyboard O1): dots fly from the centre of
// the screen to the shape of the text over 1600 ms (ease.move), then the real text crossfades
// in and the dots fade. Only transform and opacity move. The shape comes from the laid-out DOM
// text itself: each grapheme is drawn at its own box on an offscreen canvas and sampled, so the
// dots land where the text will appear. Without a 2D context (tests) or under reduced motion
// the text simply crossfades in.

import { m } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'

import { duration, ease, seconds } from '@/styles/motion'

import { fitWithoutOrphan } from './wrap'

/** Gather time (storyboard O1). */
export const GATHER_MS = 1600
const MAX_DOTS = 460
const STEP = 5

interface Dot {
  x: number
  y: number
  /** Start, relative to the text box: the black hole at the centre of the viewport. */
  fromX: number
  fromY: number
  delay: number
}

/** Seeded so a question always gathers the same way (stable across re-renders). */
function rng(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

/** Points inside the glyphs of `el`'s text, relative to `el`'s box; null when unsupported. */
export function sampleTextPoints(el: HTMLElement, seed: string): Dot[] | null {
  const node = el.firstChild
  if (!node || node.nodeType !== Node.TEXT_NODE) return null
  const box = el.getBoundingClientRect()
  if (box.width < 1 || box.height < 1) return null
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(box.width)
  canvas.height = Math.ceil(box.height)
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  } catch {
    return null
  }
  if (!ctx) return null
  const style = getComputedStyle(el)
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  const text = node.textContent ?? ''
  const range = document.createRange()
  const seg = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
  for (const { segment, index } of seg.segment(text)) {
    if (!segment.trim()) continue
    range.setStart(node, index)
    range.setEnd(node, index + segment.length)
    const r = range.getBoundingClientRect()
    if (r.width === 0) continue
    ctx.fillText(segment, r.left - box.left, r.top - box.top + r.height / 2)
  }
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const inside: { x: number; y: number }[] = []
  for (let y = 0; y < canvas.height; y += STEP) {
    for (let x = 0; x < canvas.width; x += STEP) {
      if ((data[(y * canvas.width + x) * 4 + 3] ?? 0) > 128) inside.push({ x, y })
    }
  }
  if (inside.length === 0) return null
  const random = rng(seed)
  // Keep an even subset when there are too many.
  const keep = Math.min(1, MAX_DOTS / inside.length)
  const cx = window.innerWidth / 2 - box.left
  const cy = window.innerHeight / 2 - box.top
  return inside
    .filter(() => random() < keep)
    .map((p) => ({
      ...p,
      fromX: cx + (random() - 0.5) * 24,
      fromY: cy + (random() - 0.5) * 24,
      delay: random() * 0.25,
    }))
}

export function ParticleText({
  id,
  text,
  reduced,
  classes,
  onLayout,
}: {
  id: string
  text: string
  reduced: boolean
  /** Full class strings, largest size first; the first without an orphaned last line is used. */
  classes: readonly string[]
  /** The laid-out text box, in viewport px (for the universe's dim rect). */
  onLayout?: (box: DOMRect) => void
}) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [dots, setDots] = useState<Dot[] | null>(null)
  const [settled, setSettled] = useState(false)
  const [size, setSize] = useState(0)

  useLayoutEffect(() => {
    const el = ref.current
    if (el) {
      setSize(fitWithoutOrphan(el, classes))
      onLayout?.(el.getBoundingClientRect())
    }
    const points = !reduced && el ? sampleTextPoints(el, id) : null
    setDots(points)
    // JS clock, never an animation-end event: the text replaces the dots after the gather.
    const timer = setTimeout(() => setSettled(true), points ? GATHER_MS : 0)
    // Web fonts can change the line breaks: fit again once they are in.
    let live = true
    void document.fonts?.ready.then(() => {
      if (!live || !ref.current) return
      setSize(fitWithoutOrphan(ref.current, classes))
      onLayout?.(ref.current.getBoundingClientRect())
    })
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id, reduced, text, classes, onLayout])

  return (
    <div className="relative mx-auto w-fit max-w-full">
      <m.p
        ref={ref}
        data-wall-text
        data-settled={settled || undefined}
        className={classes[size]}
        initial={{ opacity: 0 }}
        animate={{ opacity: settled ? 1 : 0 }}
        transition={{ duration: seconds(duration.crossfade), ease: [...ease.enter] }}
      >
        {text}
      </m.p>
      {dots && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {dots.map((d, i) => (
            <m.span
              key={i}
              className="absolute top-0 left-0 size-1.5 rounded-full bg-cream"
              initial={{ x: d.fromX, y: d.fromY, opacity: 0, scale: 0.4 }}
              animate={{ x: d.x, y: d.y, opacity: settled ? 0 : 1, scale: 1 }}
              transition={{
                // Staggered starts, all landing by GATHER_MS.
                x: { duration: seconds(GATHER_MS) - d.delay, ease: [...ease.move], delay: d.delay },
                y: { duration: seconds(GATHER_MS) - d.delay, ease: [...ease.move], delay: d.delay },
                scale: { duration: seconds(GATHER_MS) - d.delay, delay: d.delay },
                opacity: settled
                  ? { duration: seconds(duration.crossfade) }
                  : { duration: seconds(duration.enter), delay: d.delay },
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
