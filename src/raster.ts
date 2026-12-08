import type { TraceSettings } from './settings'
import {
  applyMono,
  dominantCorner,
  flattenAlpha,
  hasTransparency,
  invertRgb,
  parseHex,
  rgbToHex,
  unusedColor,
} from './pixels'

export interface PreparedImage {
  imageData: ImageData
  width: number
  height: number
  originalUrl: string
  removeFill: string | null
}

export function fittedSize(width: number, height: number, maxDimension: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  const scale = longest > maxDimension ? maxDimension / longest : 1
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export function prepareImage(bitmap: ImageBitmap, settings: TraceSettings): PreparedImage {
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
  const source = ctx.getImageData(0, 0, size.width, size.height)
  const pixels = new Uint8ClampedArray(source.data)
  let removeFill: string | null = null

  if (settings.mode === 'mono') {
    applyMono(pixels, settings.threshold, settings.invert)
  } else {
    if (settings.invert) invertRgb(pixels)
    if (settings.transparentBackground) {
      if (hasTransparency(pixels)) {
        const key = unusedColor(pixels)
        flattenAlpha(pixels, key)
        removeFill = rgbToHex(key)
      } else {
        removeFill = rgbToHex(dominantCorner(pixels, size.width, size.height))
      }
    } else {
      const bg = parseHex(settings.background) ?? [255, 255, 255]
      flattenAlpha(pixels, bg)
    }
  }

  return {
    imageData: new ImageData(pixels, size.width, size.height),
    width: size.width,
    height: size.height,
    originalUrl,
    removeFill,
  }
}
