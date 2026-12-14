import type { TraceSettings } from './settings'
import type { TraceProgress, TracedSvg } from './trace-core'

/** Messages between src/trace.ts (main thread) and src/trace-worker.ts. */

export interface TraceRequest {
  type: 'trace'
  id: number
  /** A clone of the page's bitmap; ownership transfers to the worker. */
  bitmap: ImageBitmap
  settings: TraceSettings
}

export type TraceResponse =
  | { type: 'progress'; id: number; progress: TraceProgress }
  | { type: 'result'; id: number; output: TracedSvg; original: Blob }
  /** The worker cannot read pixels (no OffscreenCanvas); use the fallback. */
  | { type: 'unsupported'; id: number }
  | { type: 'error'; id: number; message: string }
