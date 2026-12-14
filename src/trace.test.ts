import { trace } from 'pngtosvg.js'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type TraceSettings } from './settings'
import { fittedSize, traceOptions, tracePixels, type PixelImage, type TraceProgress } from './trace-core'
import type { TraceRequest, TraceResponse } from './trace-protocol'
import {
  TraceCancelledError,
  TraceClient,
  type TraceOutput,
  type TraceWorkerLike,
} from './trace'

/** The same synthetic images the pngtosvg.js package tests trace. */
function squareImage(): PixelImage {
  const width = 24
  const height = 24
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const ink = x >= 6 && x < 18 && y >= 6 && y < 18
      const value = ink ? 10 : 245
      data[i] = value
      data[i + 1] = value
      data[i + 2] = value
      data[i + 3] = 255
    }
  }
  return { width, height, data }
}

function colourImage(): PixelImage {
  const width = 24
  const height = 24
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const left = x < 12
      data[i] = left ? 220 : 20
      data[i + 1] = 40
      data[i + 2] = left ? 30 : 180
      data[i + 3] = 255
    }
  }
  return { width, height, data }
}

const settings = (patch: Partial<TraceSettings>): TraceSettings => ({
  ...DEFAULT_SETTINGS,
  ...patch,
})

describe('trace core (the code the worker runs)', () => {
  it('produces byte-identical SVG to calling pngtosvg.js directly, as the old main-thread path did', async () => {
    const cases: { image: PixelImage; settings: TraceSettings }[] = [
      { image: squareImage(), settings: settings({}) },
      { image: squareImage(), settings: settings({ threshold: 128, fill: '#112233', invert: true }) },
      { image: colourImage(), settings: settings({ mode: 'colour', posterizeLevel: 4 }) },
      {
        image: colourImage(),
        settings: settings({ mode: 'colour', posterizeLevel: 12, transparentBackground: false }),
      },
    ]
    for (const { image, settings: caseSettings } of cases) {
      const viaCore = await tracePixels(image, caseSettings)
      const direct = await trace(image, traceOptions(caseSettings, image))
      expect(viaCore.svg).toBe(direct.svg)
      expect(viaCore.width).toBe(direct.width)
      expect(viaCore.height).toBe(direct.height)
      expect(viaCore.paths).toBe(direct.paths.length)
      expect(viaCore.bytes).toBe(new TextEncoder().encode(direct.svg).length)
    }
  })

  it('keeps the settings-to-engine mapping the main-thread trace used', () => {
    expect(traceOptions(DEFAULT_SETTINGS, { width: 360, height: 240 })).toEqual({
      threshold: 160,
      turdSize: 2,
      smoothing: 1,
      optimise: 1,
      invert: false,
      color: '#141210',
      posterise: false,
      transparent: true,
      background: '#ffffff',
      maxDimension: 360,
    })
    expect(
      traceOptions(settings({ mode: 'colour', posterizeLevel: 5, opticurve: false }), {
        width: 10,
        height: 20,
      }),
    ).toMatchObject({ posterise: 5, optimise: false, maxDimension: 20 })
  })

  it('fits the longest edge to the trace size', () => {
    expect(fittedSize(360, 240, 1000)).toEqual({ width: 360, height: 240 })
    expect(fittedSize(4000, 2000, 1000)).toEqual({ width: 1000, height: 500 })
    expect(fittedSize(2000, 4000, 256)).toEqual({ width: 128, height: 256 })
  })

  it('reports tracing then done progress', async () => {
    const seen: TraceProgress[] = []
    await tracePixels(squareImage(), DEFAULT_SETTINGS, (progress) => seen.push(progress))
    expect(seen).toEqual([
      { stage: 'tracing', fraction: 0.5 },
      { stage: 'done', fraction: 1 },
    ])
  })
})

class FakeWorker implements TraceWorkerLike {
  onmessage: TraceWorkerLike['onmessage'] = null
  onerror: TraceWorkerLike['onerror'] = null
  requests: TraceRequest[] = []
  terminated = false
  /** Set by each test: how the worker answers a request. */
  respond: (request: TraceRequest, reply: (message: TraceResponse) => void) => void = () => {}

  postMessage(message: TraceRequest): void {
    this.requests.push(message)
    this.respond(message, (response) => {
      this.onmessage?.({ data: response } as MessageEvent<TraceResponse>)
    })
  }

  terminate(): void {
    this.terminated = true
  }
}

const fakeBitmap = () =>
  ({ width: 24, height: 24, close: vi.fn() }) as unknown as ImageBitmap

const fallbackOutput: TraceOutput = {
  svg: '<svg/>',
  width: 24,
  height: 24,
  bytes: 6,
  paths: 1,
  originalUrl: 'data:image/png;base64,',
}

function clientWith(worker: FakeWorker | null, fallback = vi.fn(async () => fallbackOutput)) {
  return {
    fallback,
    client: new TraceClient({
      createWorker: () => worker,
      fallback,
      cloneBitmap: async (bitmap) => bitmap,
    }),
  }
}

describe('trace client', () => {
  it('forwards progress and resolves with the worker result', async () => {
    const worker = new FakeWorker()
    worker.respond = (request, reply) => {
      reply({ type: 'progress', id: request.id, progress: { stage: 'reading', fraction: 0.15 } })
      reply({ type: 'progress', id: request.id, progress: { stage: 'tracing', fraction: 0.5 } })
      reply({
        type: 'result',
        id: request.id,
        output: { svg: '<svg><path/></svg>', width: 24, height: 24, bytes: 19, paths: 1 },
        original: new Blob(['png'], { type: 'image/png' }),
      })
    }
    const { client, fallback } = clientWith(worker)
    const seen: TraceProgress[] = []
    const output = await client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS, {
      onProgress: (progress) => seen.push(progress),
    })
    expect(seen.map((progress) => progress.stage)).toEqual(['reading', 'tracing'])
    expect(output.svg).toBe('<svg><path/></svg>')
    expect(output.originalUrl).toMatch(/^blob:/)
    expect(fallback).not.toHaveBeenCalled()
    expect(worker.requests).toHaveLength(1)
  })

  it('cancel terminates the worker, rejects as cancelled, and the next trace starts a fresh worker', async () => {
    const workers: FakeWorker[] = []
    const client = new TraceClient({
      createWorker: () => {
        const worker = new FakeWorker()
        workers.push(worker)
        return worker
      },
      fallback: async () => fallbackOutput,
      cloneBitmap: async (bitmap) => bitmap,
    })
    const running = client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)
    // Let the clone/post settle so the request is in flight.
    await vi.waitFor(() => expect(workers[0]?.requests).toHaveLength(1))
    client.cancelActive()
    await expect(running).rejects.toBeInstanceOf(TraceCancelledError)
    expect(workers[0].terminated).toBe(true)

    workers[0].respond = () => {}
    const second = client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)
    await vi.waitFor(() => expect(workers).toHaveLength(2))
    client.cancelActive()
    await expect(second).rejects.toBeInstanceOf(TraceCancelledError)
  })

  it('an abort signal cancels the running trace', async () => {
    const worker = new FakeWorker()
    const { client } = clientWith(worker)
    const controller = new AbortController()
    const running = client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS, {
      signal: controller.signal,
    })
    await vi.waitFor(() => expect(worker.requests).toHaveLength(1))
    controller.abort()
    await expect(running).rejects.toBeInstanceOf(TraceCancelledError)
    expect(worker.terminated).toBe(true)
  })

  it('falls back to the main thread when module workers are unavailable', async () => {
    const { client, fallback } = clientWith(null)
    await expect(client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)).resolves.toBe(fallbackOutput)
    expect(fallback).toHaveBeenCalledTimes(1)
  })

  it('falls back when creating the worker throws', async () => {
    const fallback = vi.fn(async () => fallbackOutput)
    const client = new TraceClient({
      createWorker: () => {
        throw new Error('module workers unsupported')
      },
      fallback,
      cloneBitmap: async (bitmap) => bitmap,
    })
    await expect(client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)).resolves.toBe(fallbackOutput)
    expect(fallback).toHaveBeenCalledTimes(1)
  })

  it('falls back when the worker has no OffscreenCanvas, and does not retry it', async () => {
    const worker = new FakeWorker()
    worker.respond = (request, reply) => reply({ type: 'unsupported', id: request.id })
    const { client, fallback } = clientWith(worker)
    await expect(client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)).resolves.toBe(fallbackOutput)
    expect(worker.terminated).toBe(true)
    await expect(client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)).resolves.toBe(fallbackOutput)
    expect(worker.requests).toHaveLength(1)
    expect(fallback).toHaveBeenCalledTimes(2)
  })

  it('falls back for in-flight traces when the worker errors', async () => {
    const worker = new FakeWorker()
    const { client, fallback } = clientWith(worker)
    const running = client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)
    await vi.waitFor(() => expect(worker.requests).toHaveLength(1))
    worker.onerror?.(new Error('worker failed to load'))
    await expect(running).resolves.toBe(fallbackOutput)
    expect(fallback).toHaveBeenCalledTimes(1)
  })

  it('surfaces a trace error from the worker instead of falling back', async () => {
    const worker = new FakeWorker()
    worker.respond = (request, reply) =>
      reply({ type: 'error', id: request.id, message: 'Tracing failed.' })
    const { client, fallback } = clientWith(worker)
    await expect(client.traceBitmap(fakeBitmap(), DEFAULT_SETTINGS)).rejects.toThrow(
      'Tracing failed.',
    )
    expect(fallback).not.toHaveBeenCalled()
  })
})
