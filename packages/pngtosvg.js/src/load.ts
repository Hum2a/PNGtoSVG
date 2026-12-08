import type { RasterImage } from './raster'
import { isRaster } from './raster'

export type TraceInput = RasterImage | Blob | Uint8Array | string

export async function decodeBlob(blob: Blob): Promise<RasterImage> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    throw new Error('This runtime cannot draw a Blob. Pass ImageData, or a PNG or JPG path in Node.')
  }
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('This browser cannot read image pixels.')
    ctx.drawImage(bitmap, 0, 0)
    const image = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    return { width: image.width, height: image.height, data: image.data }
  } finally {
    bitmap.close()
  }
}

export async function rasterFromInput(input: TraceInput, decodeBytes: (input: string | Uint8Array) => Promise<RasterImage>): Promise<RasterImage> {
  if (isRaster(input)) return { width: input.width, height: input.height, data: input.data }
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    if (typeof document !== 'undefined') return decodeBlob(input)
    return decodeBytes(new Uint8Array(await input.arrayBuffer()))
  }
  if (typeof input === 'string' || input instanceof Uint8Array) return decodeBytes(input)
  throw new TypeError('Expected ImageData, a Blob or File, a Uint8Array, or a file path.')
}
