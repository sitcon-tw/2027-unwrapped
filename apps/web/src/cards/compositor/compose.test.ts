import type { CardSpec } from '@unwrapped/model'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./fonts', () => ({
  prepareFonts: () => Promise.resolve({ family: 'sans-serif', weight: (w: number) => w }),
  fontString: () => '400 10px sans-serif',
}))

const { defineLayoutTemplate, renderCard } = await import('./compose')

const spec = {
  kind: 'story',
  data: { n: 1 },
  utmContent: 'story-x',
} as unknown as CardSpec<'story'>
const background = () => Promise.resolve({} as CanvasImageSource)

describe('LayoutTemplate.prepare', () => {
  it('is awaited before draw', async () => {
    const order: string[] = []
    const t = defineLayoutTemplate<'story'>({
      kind: 'story',
      sizes: ['9x16'],
      layout: () => ({ scrims: [], nodes: [] }),
      async prepare(s) {
        expect(s).toBe(spec)
        await Promise.resolve()
        order.push('prepare')
      },
    })
    const draw = { ...t, draw: () => order.push('draw') }
    const canvas = { getContext: () => ({ drawImage: () => {} }) } as unknown as HTMLCanvasElement
    await renderCard(draw, spec, '9x16', { background, canvas })
    expect(order).toEqual(['prepare', 'draw'])
  })

  it('a failed prepare fails the render (no card without its assets)', async () => {
    const t = defineLayoutTemplate<'story'>({
      kind: 'story',
      sizes: ['9x16'],
      layout: () => ({ scrims: [], nodes: [] }),
      prepare: () => Promise.reject(new Error('art missing')),
    })
    await expect(renderCard(t, spec, '9x16', { background })).rejects.toThrow('art missing')
  })
})
