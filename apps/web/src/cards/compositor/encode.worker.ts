// PNG encoding off the main thread (P3). A 1080×1920 card encodes in 200-350 ms under a 4x CPU
// slowdown; canvas.toBlob does that on the page's thread, in the middle of a story.

export interface EncodeRequest {
  id: number
  bitmap: ImageBitmap
}

export type EncodeResponse = { id: number; blob: Blob } | { id: number; error: string }

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<EncodeRequest>) => void) | null
  postMessage(message: EncodeResponse): void
}

scope.onmessage = (e) => {
  const { id, bitmap } = e.data
  void (async () => {
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2D context in worker')
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      scope.postMessage({ id, blob: await canvas.convertToBlob({ type: 'image/png' }) })
    } catch (error) {
      scope.postMessage({ id, error: String(error) })
    }
  })()
}
