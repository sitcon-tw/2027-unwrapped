import type { UniverseFocus, UniverseScene } from '@unwrapped/model'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useReducedMotion } from '@/app'
import { Button, Field, FieldRow, Switch, Toggle } from '@/ui'

import { measureFrames, type FrameReport } from '../measure'
import { type PresetId, PRESETS } from '../presets'
import { createUniverseRenderer, type HalftoneUniverse, type UniverseStats } from '../renderer'

const PRESET_IDS: PresetId[] = ['A', 'B', 'C']
const MEASURE_MS = 10_000
const MEASURE_SWITCH_MS = 2_000

/** What e2e and the on-device measure script reach through `window.__universe`. */
export interface UniverseLabHandle {
  renderer: HalftoneUniverse
  presets: typeof PRESETS
  setPreset(id: PresetId): void
  /** Offscreen still of a preset as a PNG data URL. */
  renderPng(id: PresetId, width: number, height: number, seed?: number): Promise<string>
  /** SHA-256 of an offscreen still's RGBA pixels. */
  renderHash(id: PresetId, width: number, height: number, seed?: number): Promise<string>
  /** Scene switches for `ms` (A → B → C …) while frame pacing is measured. */
  measure(ms?: number): Promise<FrameReport>
}

declare global {
  interface Window {
    __universe?: UniverseLabHandle
  }
}

async function bitmapHash(bitmap: ImageBitmap): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  ctx?.drawImage(bitmap, 0, 0)
  bitmap.close()
  const data = ctx?.getImageData(0, 0, canvas.width, canvas.height).data ?? new Uint8ClampedArray()
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function bitmapToPng(bitmap: ImageBitmap): string {
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas.toDataURL('image/png')
}

interface Params {
  zoom: number
  rotation: number
  orbits: number
  tilt: number
  particles: number
  blackHole: number
  seed: number
  litRatio: number
  vortexSpeed: number
  focus: UniverseFocus['target']
}

const FOCI: UniverseFocus['target'][] = ['overview', 'planet', 'blackHole', 'orbits']

function paramsOf(scene: UniverseScene): Params {
  return {
    zoom: scene.camera.zoom,
    rotation: scene.camera.rotation,
    orbits: scene.orbits.count,
    tilt: scene.orbits.tilt,
    particles: scene.particles,
    blackHole: scene.blackHole.radius,
    seed: scene.seed,
    litRatio: scene.litRatio ?? 1,
    vortexSpeed: scene.vortexSpeed ?? 1,
    focus: scene.focus?.target ?? 'overview',
  }
}

function applyParams(scene: UniverseScene, p: Params): UniverseScene {
  // Another focus than the preset's: centre the framed body instead of the preset's offset.
  const ownFocus = (scene.focus?.target ?? 'overview') === p.focus
  return {
    ...scene,
    camera: {
      center: ownFocus ? scene.camera.center : { x: 0, y: 0 },
      zoom: p.zoom,
      rotation: p.rotation,
    },
    litRatio: p.litRatio,
    vortexSpeed: p.vortexSpeed,
    focus: { target: p.focus },
    orbits: { count: p.orbits, tilt: p.tilt },
    particles: p.particles,
    blackHole: { ...scene.blackHole, radius: p.blackHole },
    seed: p.seed,
  }
}

const SLIDERS: {
  key: Exclude<keyof Params, 'focus'>
  label: string
  min: number
  max: number
  step: number
}[] = [
  { key: 'zoom', label: 'Zoom', min: 0.3, max: 4, step: 0.05 },
  { key: 'rotation', label: 'Roll°', min: -180, max: 180, step: 1 },
  { key: 'orbits', label: 'Orbits', min: 0, max: 6, step: 1 },
  { key: 'tilt', label: 'Tilt°', min: 0, max: 82, step: 1 },
  { key: 'particles', label: 'Particles', min: 0, max: 20000, step: 1 },
  { key: 'blackHole', label: 'Black hole', min: 0, max: 0.8, step: 0.01 },
  { key: 'seed', label: 'Seed', min: 0, max: 999999, step: 1 },
  { key: 'litRatio', label: 'Lit', min: 0, max: 1, step: 0.01 },
  { key: 'vortexSpeed', label: 'Vortex', min: 0, max: 4, step: 0.05 },
]

/** A text area (title block) dimmed for readability, demonstrating DimRect. */
const DEMO_DIM = [{ x: 0.06, y: 0.12, width: 0.88, height: 0.22, strength: 0.9 }]

export function UniverseLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<HalftoneUniverse | null>(null)
  const reduced = useReducedMotion()
  const query = useMemo(() => new URLSearchParams(window.location.search), [])
  const initialPreset = PRESET_IDS.find((id) => id === query.get('preset')) ?? 'A'
  const [preset, setPreset] = useState<PresetId>(initialPreset)
  const [params, setParams] = useState<Params>(() => paramsOf(PRESETS[initialPreset]))
  const [dim, setDim] = useState(false)
  const [stats, setStats] = useState<UniverseStats | null>(null)
  const [report, setReport] = useState<FrameReport | null>(null)
  const [png, setPng] = useState<string | null>(null)
  const sceneRef = useRef<UniverseScene>(applyParams(PRESETS[initialPreset], params))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = createUniverseRenderer(canvas, {
      scene: sceneRef.current,
      reducedMotion: reduced,
      // ?fallback=1 previews the no-WebGL2 path.
      forceFallback: query.get('fallback') === '1',
    })
    rendererRef.current = renderer
    const handle: UniverseLabHandle = {
      renderer,
      presets: PRESETS,
      setPreset: (id) => {
        setPreset(id)
        setParams(paramsOf(PRESETS[id]))
      },
      renderPng: async (id, w, h, seed) => {
        const scene = seed === undefined ? PRESETS[id] : { ...PRESETS[id], seed }
        return bitmapToPng(await renderer.renderOffscreen(scene, w, h))
      },
      renderHash: async (id, w, h, seed) => {
        const scene = seed === undefined ? PRESETS[id] : { ...PRESETS[id], seed }
        return bitmapHash(await renderer.renderOffscreen(scene, w, h))
      },
      measure: (ms = MEASURE_MS) => {
        let index = 0
        return measureFrames(ms, (elapsed) => {
          const next = Math.floor(elapsed / MEASURE_SWITCH_MS)
          if (next !== index) {
            index = next
            renderer.setScene(PRESETS[PRESET_IDS[index % 3]!], { duration: 900 })
          }
        })
      },
    }
    window.__universe = handle
    const timer = window.setInterval(() => setStats(renderer.stats), 500)
    if (query.get('measure') === '1') {
      void handle.measure().then(setReport)
    }
    return () => {
      window.clearInterval(timer)
      renderer.dispose()
      rendererRef.current = null
      delete window.__universe
    }
    // The renderer lives as long as the page; reduced motion is pushed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    rendererRef.current?.setReducedMotion(reduced)
  }, [reduced])

  useEffect(() => {
    const scene = applyParams(PRESETS[preset], params)
    sceneRef.current = scene
    rendererRef.current?.setScene(scene, { duration: 900 })
  }, [preset, params])

  useEffect(() => {
    rendererRef.current?.setDimRects(dim ? DEMO_DIM : [])
  }, [dim])

  const exportStill = async () => {
    const renderer = rendererRef.current
    if (!renderer) return
    setPng(bitmapToPng(await renderer.renderOffscreen(sceneRef.current, 1080, 1920)))
  }

  return (
    <main data-route="lab-universe" className="min-h-dvh">
      <canvas
        ref={canvasRef}
        data-testid="universe-canvas"
        aria-hidden="true"
        className="fixed inset-0 size-full"
      />
      <section
        aria-label="Universe controls"
        className="fixed inset-x-0 bottom-0 flex max-h-1/2 flex-col gap-3 overflow-y-auto bg-navy-veil pt-4 px-safe-4 pb-safe-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_IDS.map((id) => (
            <Toggle
              key={id}
              pressed={preset === id}
              data-testid={`preset-${id}`}
              onPressedChange={() => {
                setPreset(id)
                setParams(paramsOf(PRESETS[id]))
              }}
            >
              {id}
            </Toggle>
          ))}
          <Button onClick={() => void exportStill()}>1080×1920</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FOCI.map((focus) => (
            <Toggle
              key={focus}
              pressed={params.focus === focus}
              data-testid={`focus-${focus}`}
              onPressedChange={() => setParams((p) => ({ ...p, focus }))}
            >
              {focus}
            </Toggle>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {SLIDERS.map((s) => (
            <label key={s.key} className="flex flex-col gap-1 text-xs text-cream-muted">
              <span className="tabular-nums">
                {s.label} · {params[s.key]}
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={params[s.key]}
                className="w-full accent-orbit"
                onChange={(e) => setParams((p) => ({ ...p, [s.key]: Number(e.target.value) }))}
              />
            </label>
          ))}
        </div>
        <Field>
          <FieldRow spread>
            Dim text area
            <Switch checked={dim} onCheckedChange={setDim} />
          </FieldRow>
        </Field>
        <output data-testid="universe-stats" className="text-xs text-cream-muted tabular-nums">
          {stats
            ? `${stats.mode} · tier ${stats.tier} · ${stats.width}×${stats.height} · frames ${stats.frames} · ${stats.running ? 'running' : 'still'}`
            : 'starting'}
        </output>
        {report ? (
          <output data-testid="measure-result" className="text-xs whitespace-pre text-cream">
            {JSON.stringify(report, null, 2)}
          </output>
        ) : null}
        {png ? (
          <a
            href={png}
            download={`universe-${preset}.png`}
            className="text-sm text-celestial underline"
          >
            Download still
          </a>
        ) : null}
      </section>
    </main>
  )
}
