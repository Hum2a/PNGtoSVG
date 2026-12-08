import { presetOptions, vectorize, type VectorizeOptions } from '@homotope/engine'
import { parseHex, resolveOptions, type ResolvedOptions, type TraceOptions } from './options'
import { cornerColor, invertRaster, scaleRaster, type RasterImage } from './raster'
import { finishSvg, type TracePath } from './svg'

export interface TraceResult {
  svg: string
  width: number
  height: number
  paths: TracePath[]
}

function engineOptions(options: ResolvedOptions): VectorizeOptions {
  const preset = options.posterise === false ? 'black-white' : options.posterise <= 8 ? 'logo' : 'illustration'
  const next = presetOptions(preset)
  next.preprocess.upsample = 1
  next.preprocess.denoise = 'none'
  next.preprocess.alphaMode = options.transparent ? 'keep' : 'flatten'
  next.preprocess.alphaThreshold = 16
  next.preprocess.background = parseHex(options.background)
  next.segment.minRegionArea = options.turdSize
  const smooth = options.smoothing / 1.33
  next.fit.smoothing = smooth
  next.fit.smoothingReach = smooth > 0.35 ? Math.round(4 + smooth * 10) : 0
  next.fit.tolerance = options.optimise === false ? 0.25 : options.optimise
  next.export.backgroundRect = false
  next.export.seamStroke = 0
  next.export.mergeByColor = true
  next.centerline.enabled = false
  if (options.posterise === false) {
    next.preprocess.threshold = options.threshold
    next.quantize.colors = 2
    next.quantize.maxColors = 2
  } else {
    next.preprocess.threshold = null
    next.quantize.colors = options.posterise
    next.quantize.maxColors = options.posterise
  }
  return next
}

export async function traceImage(image: RasterImage, options?: TraceOptions): Promise<TraceResult> {
  const resolved = resolveOptions(options)
  if (resolved.invert) image = invertRaster(image)
  image = scaleRaster(image, resolved.maxDimension)
  const key = resolved.posterise === false ? null : cornerColor(image)
  let traced: { svg: string; width: number; height: number }
  try {
    traced = vectorize(image, engineOptions(resolved))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Tracing failed.'
    throw new Error(message)
  }
  const finished = finishSvg(traced.svg, image.width, image.height, resolved, key)
  return { svg: finished.svg, width: image.width, height: image.height, paths: finished.paths }
}
