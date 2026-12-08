import { trace } from 'pngtosvg.js'
import type { TraceSettings } from './settings'

export interface TraceOutput {
  svg: string
  width: number
  height: number
  originalUrl: string
  bytes: number
  paths: number
}

function fittedSize(width: number, height: number, maxDimension: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  const scale = longest > maxDimension ? maxDimension / longest : 1
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export async function traceBitmap(bitmap: ImageBitmap, settings: TraceSettings): Promise<TraceOutput> {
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
  const result = await trace(image, {
    threshold: settings.threshold,
    turdSize: settings.turdsize,
    smoothing: settings.alphamax,
    optimise: settings.opticurve ? settings.opttolerance : false,
    invert: settings.invert,
    color: settings.fill,
    posterise: settings.mode === 'colour' ? settings.posterizeLevel : false,
    transparent: settings.transparentBackground,
    background: settings.background,
    maxDimension: Math.max(size.width, size.height),
  })
  return {
    svg: result.svg,
    width: result.width,
    height: result.height,
    originalUrl,
    bytes: new TextEncoder().encode(result.svg).length,
    paths: result.paths.length,
  }
}
