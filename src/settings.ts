export type TraceMode = 'mono' | 'colour'

export interface TraceSettings {
  mode: TraceMode
  threshold: number
  turdsize: number
  alphamax: number
  opticurve: boolean
  opttolerance: number
  invert: boolean
  fill: string
  transparentBackground: boolean
  background: string
  posterizeLevel: number
  posterizeAlgorithm: 0 | 1
  turnpolicy: number
  maxDimension: number
}

export const DEFAULT_SETTINGS: TraceSettings = {
  mode: 'mono',
  threshold: 160,
  turdsize: 2,
  alphamax: 1,
  opticurve: true,
  opttolerance: 0.2,
  invert: false,
  fill: '#141210',
  transparentBackground: true,
  background: '#ffffff',
  posterizeLevel: 5,
  posterizeAlgorithm: 1,
  turnpolicy: 4,
  maxDimension: 1000,
}

const HEX = /^#[0-9a-fA-F]{6}$/

function num(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function hex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : fallback
}

export function clampSettings(
  input: Partial<Record<keyof TraceSettings, unknown>> | null | undefined,
): TraceSettings {
  const source = input ?? {}
  const algorithm = num(source.posterizeAlgorithm, 0, 1, DEFAULT_SETTINGS.posterizeAlgorithm)
  return {
    mode: source.mode === 'colour' ? 'colour' : 'mono',
    threshold: Math.round(num(source.threshold, 0, 255, DEFAULT_SETTINGS.threshold)),
    turdsize: Math.round(num(source.turdsize, 0, 40, DEFAULT_SETTINGS.turdsize)),
    alphamax: Math.round(num(source.alphamax, 0, 1.333, DEFAULT_SETTINGS.alphamax) * 100) / 100,
    opticurve: source.opticurve !== false,
    opttolerance: Math.round(num(source.opttolerance, 0, 1.5, DEFAULT_SETTINGS.opttolerance) * 100) / 100,
    invert: source.invert === true,
    fill: hex(source.fill, DEFAULT_SETTINGS.fill),
    transparentBackground: source.transparentBackground !== false,
    background: hex(source.background, DEFAULT_SETTINGS.background),
    posterizeLevel: Math.round(num(source.posterizeLevel, 2, 24, DEFAULT_SETTINGS.posterizeLevel)),
    posterizeAlgorithm: algorithm === 0 ? 0 : 1,
    turnpolicy: Math.round(num(source.turnpolicy, 0, 6, DEFAULT_SETTINGS.turnpolicy)),
    maxDimension: Math.round(num(source.maxDimension, 256, 2000, DEFAULT_SETTINGS.maxDimension)),
  }
}

export type PresetName = 'logo' | 'line' | 'poster' | 'photo'

export const PRESETS: Record<PresetName, Partial<TraceSettings>> = {
  logo: {
    mode: 'mono',
    threshold: 170,
    turdsize: 2,
    alphamax: 1,
    opticurve: true,
    opttolerance: 0.2,
    invert: false,
    maxDimension: 1200,
    turnpolicy: 4,
  },
  line: {
    mode: 'mono',
    threshold: 128,
    turdsize: 1,
    alphamax: 1.2,
    opticurve: true,
    opttolerance: 0.15,
    invert: false,
    maxDimension: 1400,
    turnpolicy: 4,
  },
  poster: {
    mode: 'colour',
    turdsize: 4,
    alphamax: 1,
    opticurve: true,
    opttolerance: 0.3,
    posterizeLevel: 4,
    posterizeAlgorithm: 0,
    maxDimension: 900,
    turnpolicy: 4,
  },
  photo: {
    mode: 'colour',
    turdsize: 8,
    alphamax: 1.1,
    opticurve: true,
    opttolerance: 0.45,
    posterizeLevel: 12,
    posterizeAlgorithm: 1,
    maxDimension: 800,
    turnpolicy: 4,
  },
}
