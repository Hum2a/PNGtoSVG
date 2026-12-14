import { trace } from 'pngtosvg.js'
import type { TraceSettings } from './settings'

/**
 * Shared tracing core. The Web Worker (src/trace-worker.ts) and the
 * main-thread fallback (src/trace.ts) both call this with pixels read the
 * same way, so both paths hand pngtosvg.js identical input and options and
 * produce byte-identical SVG for the same image and settings.
 */

export type TraceStage = 'reading' | 'tracing' | 'done'

export interface TraceProgress {
  stage: TraceStage
  /** 0..1. Stage-based: the engine is synchronous and reports no finer progress. */
  fraction: number
}

export const STAGE_FRACTION: Record<TraceStage, number> = {
  reading: 0.15,
  tracing: 0.5,
  done: 1,
}

export function progressFor(stage: TraceStage): TraceProgress {
  return { stage, fraction: STAGE_FRACTION[stage] }
}

export interface TracedSvg {
  svg: string
  width: number
  height: number
  bytes: number
  paths: number
}

export interface PixelImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

export function fittedSize(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  const longest = Math.max(width, height)
  const scale = longest > maxDimension ? maxDimension / longest : 1
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Settings-to-engine mapping. Unchanged from the original main-thread trace. */
export function traceOptions(settings: TraceSettings, size: { width: number; height: number }) {
  return {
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
  } as const
}

export async function tracePixels(
  image: PixelImage,
  settings: TraceSettings,
  onProgress?: (progress: TraceProgress) => void,
): Promise<TracedSvg> {
  onProgress?.(progressFor('tracing'))
  const result = await trace(image, traceOptions(settings, image))
  onProgress?.(progressFor('done'))
  return {
    svg: result.svg,
    width: result.width,
    height: result.height,
    bytes: new TextEncoder().encode(result.svg).length,
    paths: result.paths.length,
  }
}
