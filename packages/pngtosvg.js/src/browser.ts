import { decodeBlob, type TraceInput } from './load'
import type { TraceOptions } from './options'
import { isRaster } from './raster'
import { traceImage, type TraceResult } from './trace'

export type { TraceInput, TraceResult }
export type { ResolvedOptions, TraceOptions } from './options'
export { resolveOptions } from './options'
export type { TracePath } from './svg'
export type { RasterImage } from './raster'

export async function trace(input: TraceInput, options?: TraceOptions): Promise<TraceResult> {
  if (isRaster(input)) return traceImage(input, options)
  if (typeof Blob !== 'undefined' && input instanceof Blob) return traceImage(await decodeBlob(input), options)
  throw new TypeError('The browser build accepts ImageData or a Blob. File paths and PNG bytes use the Node build.')
}
