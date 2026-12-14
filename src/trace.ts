import type { TraceSettings } from './settings'
import type { TraceProgress, TracedSvg } from './trace-core'
import type { TraceRequest, TraceResponse } from './trace-protocol'

export type { TraceProgress, TraceStage } from './trace-core'

export interface TraceOutput extends TracedSvg {
  /** Object URL (worker path) or data URL (fallback) of the traced-size original. */
  originalUrl: string
}

export class TraceCancelledError extends Error {
  constructor() {
    super('Trace cancelled.')
    this.name = 'TraceCancelledError'
  }
}

export function isTraceCancelled(error: unknown): boolean {
  return error instanceof TraceCancelledError
}

/** The slice of the Worker API the client uses; injectable for tests. */
export interface TraceWorkerLike {
  onmessage: ((event: MessageEvent<TraceResponse>) => void) | null
  onerror: ((event: unknown) => void) | null
  postMessage(message: TraceRequest, transfer: Transferable[]): void
  terminate(): void
}

export interface TraceClientDeps {
  /** Return null (or throw) when module workers are unavailable. */
  createWorker?: () => TraceWorkerLike | null
  /** Main-thread trace, used when there is no usable worker. */
  fallback?: (
    bitmap: ImageBitmap,
    settings: TraceSettings,
    onProgress?: (progress: TraceProgress) => void,
  ) => Promise<TraceOutput>
  /** Clone the page's bitmap so the original survives transfer to the worker. */
  cloneBitmap?: (bitmap: ImageBitmap) => Promise<ImageBitmap>
}

interface Pending {
  bitmap: ImageBitmap
  settings: TraceSettings
  onProgress?: (progress: TraceProgress) => void
  resolve: (output: TraceOutput) => void
  reject: (error: unknown) => void
}

function defaultCreateWorker(): TraceWorkerLike | null {
  if (typeof Worker === 'undefined') return null
  return new Worker(new URL('./trace-worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as TraceWorkerLike
}

/**
 * Main-thread fallback: the original tracing path, unchanged. Loaded lazily
 * so the tracer stays out of the main bundle when the worker works. A
 * running fallback trace cannot be interrupted (it is synchronous once
 * started); cancellation takes effect by discarding its result.
 */
async function fallbackTrace(
  bitmap: ImageBitmap,
  settings: TraceSettings,
  onProgress?: (progress: TraceProgress) => void,
): Promise<TraceOutput> {
  const { fittedSize, progressFor, tracePixels } = await import('./trace-core')
  onProgress?.(progressFor('reading'))
  const size = fittedSize(bitmap.width, bitmap.height, settings.maxDimension)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('This browser cannot read image pixels.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, size.width, size.height)
  const originalUrl = canvas.toDataURL('image/png')
  const image = ctx.getImageData(0, 0, size.width, size.height)
  const output = await tracePixels(image, settings, onProgress)
  return { ...output, originalUrl }
}

export class TraceClient {
  private readonly createWorker: () => TraceWorkerLike | null
  private readonly fallback: NonNullable<TraceClientDeps['fallback']>
  private readonly cloneBitmap: (bitmap: ImageBitmap) => Promise<ImageBitmap>
  private worker: TraceWorkerLike | null = null
  private workerBroken = false
  private nextId = 1
  private readonly pending = new Map<number, Pending>()

  constructor(deps: TraceClientDeps = {}) {
    this.createWorker = deps.createWorker ?? defaultCreateWorker
    this.fallback = deps.fallback ?? fallbackTrace
    this.cloneBitmap = deps.cloneBitmap ?? ((bitmap) => createImageBitmap(bitmap))
  }

  get tracing(): boolean {
    return this.pending.size > 0
  }

  async traceBitmap(
    bitmap: ImageBitmap,
    settings: TraceSettings,
    options: {
      onProgress?: (progress: TraceProgress) => void
      signal?: AbortSignal
    } = {},
  ): Promise<TraceOutput> {
    const { onProgress, signal } = options
    if (signal?.aborted) throw new TraceCancelledError()
    const worker = this.ensureWorker()
    if (!worker) return this.fallback(bitmap, settings, onProgress)

    let clone: ImageBitmap
    try {
      clone = await this.cloneBitmap(bitmap)
    } catch {
      // Cloning is only needed for transfer; trace on the main thread instead.
      return this.fallback(bitmap, settings, onProgress)
    }
    if (signal?.aborted) {
      clone.close()
      throw new TraceCancelledError()
    }

    const id = this.nextId++
    return new Promise<TraceOutput>((resolve, reject) => {
      const onAbort = () => this.cancelActive()
      signal?.addEventListener('abort', onAbort, { once: true })
      this.pending.set(id, {
        bitmap,
        settings,
        onProgress,
        resolve: (output) => {
          signal?.removeEventListener('abort', onAbort)
          resolve(output)
        },
        reject: (error) => {
          signal?.removeEventListener('abort', onAbort)
          reject(error)
        },
      })
      try {
        worker.postMessage({ type: 'trace', id, bitmap: clone, settings }, [clone])
      } catch {
        // Transfer failed (for example a detached bitmap): fall back.
        this.pending.delete(id)
        signal?.removeEventListener('abort', onAbort)
        clone.close()
        this.fallback(bitmap, settings, onProgress).then(resolve, reject)
      }
    })
  }

  /**
   * Stop the running trace. The engine call inside the worker is
   * synchronous, so the only way to stop it mid-trace is to terminate the
   * worker; a fresh one is created lazily for the next trace. Any other
   * queued requests are cancelled with it (the app traces one at a time).
   */
  cancelActive(): void {
    if (!this.pending.size) return
    const worker = this.worker
    this.worker = null
    worker?.terminate()
    const cancelled = [...this.pending.values()]
    this.pending.clear()
    for (const entry of cancelled) entry.reject(new TraceCancelledError())
  }

  private ensureWorker(): TraceWorkerLike | null {
    if (this.worker) return this.worker
    if (this.workerBroken) return null
    try {
      const worker = this.createWorker()
      if (!worker) {
        this.workerBroken = true
        return null
      }
      worker.onmessage = (event) => this.onMessage(event.data)
      worker.onerror = () => this.onWorkerError()
      this.worker = worker
      return worker
    } catch {
      // Module workers unsupported or blocked: fall back for the session.
      this.workerBroken = true
      return null
    }
  }

  private onMessage(message: TraceResponse): void {
    const entry = this.pending.get(message.id)
    if (!entry) return
    switch (message.type) {
      case 'progress':
        entry.onProgress?.(message.progress)
        break
      case 'result':
        this.pending.delete(message.id)
        entry.resolve({ ...message.output, originalUrl: URL.createObjectURL(message.original) })
        break
      case 'unsupported':
        // Worker runs but cannot read pixels; do not try it again.
        this.pending.delete(message.id)
        this.workerBroken = true
        this.worker?.terminate()
        this.worker = null
        this.fallback(entry.bitmap, entry.settings, entry.onProgress).then(
          entry.resolve,
          entry.reject,
        )
        break
      case 'error':
        this.pending.delete(message.id)
        entry.reject(new Error(message.message))
        break
    }
  }

  private onWorkerError(): void {
    // The worker failed to load or crashed. Fall back for everything in
    // flight and for the rest of the session rather than failing traces.
    this.workerBroken = true
    const worker = this.worker
    this.worker = null
    worker?.terminate()
    const stranded = [...this.pending.values()]
    this.pending.clear()
    for (const entry of stranded) {
      this.fallback(entry.bitmap, entry.settings, entry.onProgress).then(
        entry.resolve,
        entry.reject,
      )
    }
  }
}

const client = new TraceClient()

export function traceBitmap(
  bitmap: ImageBitmap,
  settings: TraceSettings,
  options: {
    onProgress?: (progress: TraceProgress) => void
    signal?: AbortSignal
  } = {},
): Promise<TraceOutput> {
  return client.traceBitmap(bitmap, settings, options)
}

/** Cancel the running trace, if any. The next trace starts a fresh worker. */
export function cancelActiveTrace(): void {
  client.cancelActive()
}
