import { readFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import jpeg from 'jpeg-js'
import type { RasterImage } from './raster'

function asBytes(input: Uint8Array): Buffer {
  return Buffer.from(input.buffer, input.byteOffset, input.byteLength)
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8
}

function decodeDataUrl(value: string): Uint8Array | null {
  const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,([a-zA-Z0-9+/=\s]+)$/.exec(value.trim())
  if (!match) return null
  return Buffer.from(match[1], 'base64')
}

export function decodeBytes(bytes: Uint8Array): RasterImage {
  if (isPng(bytes)) {
    const png = PNG.sync.read(asBytes(bytes))
    return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) }
  }
  if (isJpeg(bytes)) {
    const decoded = jpeg.decode(asBytes(bytes), { useTArray: true, formatAsRGBA: true })
    return { width: decoded.width, height: decoded.height, data: new Uint8ClampedArray(decoded.data) }
  }
  const head = Buffer.from(bytes.subarray(0, 12)).toString('ascii')
  if (head.startsWith('RIFF') && head.includes('WEBP')) {
    throw new Error('WebP files are decoded in the browser. In Node, pass PNG or JPG, or pass ImageData.')
  }
  throw new Error('Expected a PNG or JPG.')
}

export async function decodeNodeImage(input: string | Uint8Array): Promise<RasterImage> {
  if (typeof input === 'string') {
    const inline = decodeDataUrl(input)
    if (inline) return decodeBytes(inline)
    return decodeBytes(await readFile(input))
  }
  return decodeBytes(input)
}
