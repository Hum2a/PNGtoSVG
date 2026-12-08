export interface TraceOptions {
  /** 0–255. Pixels darker than this become ink in monochrome. Default 160. */
  threshold?: number
  /** Drop regions smaller than this many pixels. Default 2. */
  turdSize?: number
  /** 0 keeps corners. 1.33 rounds them. Default 1. */
  smoothing?: number
  /**
   * Curve optimisation. `false` keeps detail. `true` uses a tolerance of 1.
   * A number is the tolerance in pixels (0–2). Default 1.
   */
  optimise?: boolean | number
  /** Trace the light pixels instead of the dark ones. Default false. */
  invert?: boolean
  /** Ink colour for a monochrome trace, `#rrggbb`. Default `#000000`. */
  color?: string
  /** Same as `color`. */
  colour?: string
  /** `false` traces one ink colour. 2–32 posterises to that many colours. Default false. */
  posterise?: number | false
  /** Same as `posterise`. */
  posterize?: number | false
  /** Drop the background colour. Default true. */
  transparent?: boolean
  /** Flat background used when `transparent` is false. Default `#ffffff`. */
  background?: string
  /** Longest edge, in pixels, before tracing. Default 1000. */
  maxDimension?: number
}

export interface ResolvedOptions {
  threshold: number
  turdSize: number
  smoothing: number
  optimise: number | false
  invert: boolean
  color: string
  posterise: number | false
  transparent: boolean
  background: string
  maxDimension: number
}

const HEX = /^#([0-9a-fA-F]{6})$/

function num(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function hex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value.trim()) ? value.trim().toLowerCase() : fallback
}

export function resolveOptions(input: TraceOptions | undefined): ResolvedOptions {
  const source = input ?? {}
  const posterRaw = source.posterise !== undefined ? source.posterise : source.posterize
  let posterise: number | false = false
  if (posterRaw !== false && posterRaw !== undefined && posterRaw !== null) {
    posterise = Math.round(num(posterRaw, 2, 32, 2))
  }
  const optimiseRaw = source.optimise
  let optimise: number | false
  if (optimiseRaw === false) optimise = false
  else if (typeof optimiseRaw === 'number' || (typeof optimiseRaw === 'string' && optimiseRaw !== '')) {
    optimise = Math.round(num(optimiseRaw, 0, 2, 1) * 100) / 100
  } else optimise = 1
  return {
    threshold: Math.round(num(source.threshold, 0, 255, 160)),
    turdSize: Math.round(num(source.turdSize, 0, 200, 2)),
    smoothing: Math.round(num(source.smoothing, 0, 1.33, 1) * 100) / 100,
    optimise,
    invert: source.invert === true,
    color: hex(source.color ?? source.colour, '#000000'),
    posterise,
    transparent: source.transparent !== false,
    background: hex(source.background, '#ffffff'),
    maxDimension: Math.round(num(source.maxDimension, 16, 4096, 1000)),
  }
}

export function parseHex(hexColor: string): [number, number, number] {
  const match = HEX.exec(hexColor.trim())
  const value = match?.[1] ?? '000000'
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)]
}
