import { init, potrace } from 'esm-potrace-wasm'
import { prepareImage } from './raster'
import type { TraceSettings } from './settings'
import { countPaths, finalizeSvg, svgByteLength } from './svg'

let ready: Promise<void> | null = null

export function loadTracer(): Promise<void> {
  ready ??= init().catch((error: unknown) => {
    ready = null
    throw error
  })
  return ready
}

export interface TraceOutput {
  svg: string
  width: number
  height: number
  originalUrl: string
  bytes: number
  paths: number
}

export async function traceBitmap(bitmap: ImageBitmap, settings: TraceSettings): Promise<TraceOutput> {
  await loadTracer()
  const prepared = prepareImage(bitmap, settings)
  const raw = await potrace(prepared.imageData, {
    turdsize: settings.turdsize,
    turnpolicy: settings.turnpolicy,
    alphamax: settings.alphamax,
    opticurve: settings.opticurve ? 1 : 0,
    opttolerance: settings.opttolerance,
    pathonly: false,
    extractcolors: settings.mode === 'colour',
    posterizelevel: settings.posterizeLevel,
    posterizationalgorithm: settings.posterizeAlgorithm,
  })
  if (typeof raw !== 'string' || !raw.includes('<svg')) {
    throw new Error('Tracing produced no SVG.')
  }
  const svg = finalizeSvg(raw, {
    mode: settings.mode,
    fill: settings.fill,
    transparentBackground: settings.transparentBackground,
    background: settings.background,
    removeFill: prepared.removeFill,
  })
  return {
    svg,
    width: prepared.width,
    height: prepared.height,
    originalUrl: prepared.originalUrl,
    bytes: svgByteLength(svg),
    paths: countPaths(svg),
  }
}
