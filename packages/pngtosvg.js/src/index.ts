import { rasterFromInput, type TraceInput } from './load'
import type { TraceOptions } from './options'
import { traceImage, type TraceResult } from './trace'

export type { TraceInput, TraceResult }
export type { ResolvedOptions, TraceOptions } from './options'
export { resolveOptions } from './options'
export type { TracePath } from './svg'
export type { RasterImage } from './raster'

async function decodeBytes(input: string | Uint8Array) {
  const imported = await import('./node-decode.js')
  return imported.decodeNodeImage(input)
}

export async function trace(input: TraceInput, options?: TraceOptions): Promise<TraceResult> {
  return traceImage(await rasterFromInput(input, decodeBytes), options)
}
