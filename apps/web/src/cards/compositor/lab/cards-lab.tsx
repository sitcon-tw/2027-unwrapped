import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { CardSize, CardSpec, CardTemplate } from '@unwrapped/model'
import { useEffect, useRef, useState } from 'react'

import { Button, Switch, Toggle } from '@/ui'

import { canvasToPng, renderCard } from '../compose'
import { cLikeSpec, cLikeTemplate, demoSpec, demoTemplate } from '../demo/templates'
import { type PreparedShare, prepareShare, shareNow } from '../share'

type DemoId = 'c-like' | 'demo'

const DEMOS: Record<DemoId, { template: CardTemplate; spec: () => CardSpec }> = {
  'c-like': { template: cLikeTemplate, spec: cLikeSpec },
  demo: { template: demoTemplate, spec: demoSpec },
}
const DEMO_IDS: DemoId[] = ['c-like', 'demo']

/** What e2e reaches through `window.__cards`. */
export interface CardsLabHandle {
  /** PNG data URL of a demo card. */
  renderPng(id: DemoId, size: CardSize, debug?: boolean): Promise<string>
  /** Milliseconds for one full composeCard (universe + fonts + layout + PNG encode). */
  time(id: DemoId, size: CardSize): Promise<number>
}

declare global {
  interface Window {
    __cards?: CardsLabHandle
  }
}

async function pngOf(id: DemoId, size: CardSize, debug = false): Promise<Blob> {
  const { template, spec } = DEMOS[id]
  return canvasToPng(await renderCard(template, spec(), size, { debug }))
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

/** /lab/cards: the compositor's demo templates, drawn into the on-screen canvas. */
export function CardsLab() {
  const [id, setId] = useState<DemoId>('c-like')
  const [size, setSize] = useState<CardSize>('9x16')
  const [debug, setDebug] = useState(true)
  const [ready, setReady] = useState(false)
  const [prepared, setPrepared] = useState<PreparedShare | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const sizes = DEMOS[id].template.sizes
  const activeSize = sizes.includes(size) ? size : sizes[0]!

  useEffect(() => {
    window.__cards = {
      renderPng: async (demo, s, d) => blobToDataUrl(await pngOf(demo, s, d)),
      time: async (demo, s) => {
        const t0 = performance.now()
        await pngOf(demo, s)
        return performance.now() - t0
      },
    }
    return () => {
      delete window.__cards
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let live = true
    setReady(false)
    const { template, spec } = DEMOS[id]
    // The preview is the card canvas itself, scaled by CSS.
    void renderCard(template, spec(), activeSize, { debug, canvas })
      .then((c) => canvasToPng(c))
      .then((blob) => {
        if (!live) return
        setPrepared(prepareShare(blob, `unwrapped-${id}-${activeSize}.png`))
        setReady(true)
      })
    return () => {
      live = false
    }
  }, [id, activeSize, debug])

  return (
    <main
      data-route="lab-cards"
      className="flex min-h-dvh flex-col items-center gap-4 pt-safe-4 px-safe-4 pb-safe-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        {DEMO_IDS.map((d) => (
          <Toggle
            key={d}
            pressed={id === d}
            onPressedChange={() => setId(d)}
            data-testid={`demo-${d}`}
          >
            {d}
          </Toggle>
        ))}
        {sizes.map((s) => (
          <Toggle key={s} pressed={activeSize === s} onPressedChange={() => setSize(s)}>
            {s === '9x16' ? cardsCopy.formatStory.text : cardsCopy.formatPost.text}
          </Toggle>
        ))}
        <Switch checked={debug} onCheckedChange={setDebug} aria-label="safe area guide" />
      </div>
      <canvas
        ref={canvasRef}
        data-testid="card-canvas"
        data-ready={ready}
        aria-label={id}
        className="h-auto w-full max-w-sm rounded-lg"
      />
      <div className="flex gap-2">
        <Button
          variant="primary"
          disabled={!prepared}
          onClick={() => {
            // Synchronous in the click handler: nothing is awaited before share().
            if (!prepared) return
            void shareNow(prepared).then((out) => {
              if (out.kind === 'show-image') setShown(out.url)
            })
          }}
        >
          {cardsCopy.share.text}
        </Button>
      </div>
      {shown && (
        <figure className="flex flex-col items-center gap-2">
          <img src={shown} alt={id} className="h-auto w-full max-w-sm" />
          <figcaption className="text-sm text-cream-muted">{cardsCopy.savedHint.text}</figcaption>
        </figure>
      )}
    </main>
  )
}
