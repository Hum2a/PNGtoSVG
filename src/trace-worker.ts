import { fittedSize, progressFor, tracePixels } from './trace-core'
import type { TraceRequest, TraceResponse } from './trace-protocol'

/**
 * Module Web Worker that reads pixels and traces off the main thread.
 * The draw below mirrors the main-thread fallback exactly (same fitted
 * size, same smoothing), so the pixels — and therefore the SVG bytes —
 * match the fallback for the same image and settings.
 *
 * Cancellation is handled by the client terminating this worker: the
 * engine call is synchronous, so there is no point at which a cancel
 * message could be received mid-trace.
 */

interface WorkerScope {
  onmessage: ((event: MessageEvent<TraceRequest>) => void) | null
  postMessage(message: TraceResponse): void
}

const scope = self as unknown as WorkerScope

scope.onmessage = (event) => {
  void handle(event.data)
}

async function handle(request: TraceRequest): Promise<void> {
  const { id, bitmap, settings } = request
  try {
    if (typeof OffscreenCanvas === 'undefined') {
      scope.postMessage({ type: 'unsupported', id })
      return
    }
    scope.postMessage({ type: 'progress', id, progress: progressFor('reading') })
    const size = fittedSize(bitmap.width, bitmap.height, settings.maxDimension)
    const canvas = new OffscreenCanvas(size.width, size.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      scope.postMessage({ type: 'unsupported', id })
      return
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, size.width, size.height)
    const image = ctx.getImageData(0, 0, size.width, size.height)
    const original = await canvas.convertToBlob({ type: 'image/png' })
    const output = await tracePixels(image, settings, (progress) => {
      scope.postMessage({ type: 'progress', id, progress })
    })
    scope.postMessage({ type: 'result', id, output, original })
  } catch (error) {
    scope.postMessage({
      type: 'error',
      id,
      message: error instanceof Error ? error.message : 'Tracing failed.',
    })
  } finally {
    bitmap.close()
  }
}
