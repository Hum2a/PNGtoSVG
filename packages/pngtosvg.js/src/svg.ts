import type { ResolvedOptions } from './options'
import { parseHex } from './options'

export interface TracePath {
  d: string
  fill: string | null
}

interface RawPath {
  d: string
  fill: string | null
}

function parseColor(input: string | null): [number, number, number] | null {
  if (!input) return null
  const value = input.trim().toLowerCase()
  if (value === 'none') return null
  if (value === 'black') return [0, 0, 0]
  if (value === 'white') return [255, 255, 255]
  const short = /^#([0-9a-f]{3})$/.exec(value)
  if (short) {
    const [r, g, b] = short[1].split('')
    return [parseInt(r + r, 16), parseInt(g + g, 16), parseInt(b + b, 16)]
  }
  const long = /^#([0-9a-f]{6})$/.exec(value)
  if (!long) return null
  return [parseInt(long[1].slice(0, 2), 16), parseInt(long[1].slice(2, 4), 16), parseInt(long[1].slice(4, 6), 16)]
}

function luminance(rgb: [number, number, number]): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}

function channelDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))
}

function readPaths(svg: string): RawPath[] {
  const paths: RawPath[] = []
  for (const match of svg.matchAll(/<path\b([^>]*)\/?>/g)) {
    const attrs = match[1]
    const fill = /\bfill="([^"]*)"/.exec(attrs)?.[1] ?? null
    const d = /\bd="([^"]*)"/.exec(attrs)?.[1] ?? ''
    if (!d || fill === 'none') continue
    paths.push({ d, fill })
  }
  return paths
}

export function finishSvg(
  source: string,
  width: number,
  height: number,
  options: ResolvedOptions,
  backgroundKey: [number, number, number] | null,
): { svg: string; paths: TracePath[] } {
  let paths = readPaths(source)
  if (options.posterise === false) {
    const ink = options.color
    paths = paths.flatMap((path) => {
      const rgb = parseColor(path.fill)
      if (options.transparent && rgb && luminance(rgb) > 210) return []
      return [{ d: path.d, fill: ink }]
    })
  } else if (options.transparent && backgroundKey) {
    let bestIndex = -1
    let bestDist = Infinity
    for (let index = 0; index < paths.length; index += 1) {
      const rgb = parseColor(paths[index].fill)
      if (!rgb) continue
      const dist = channelDistance(rgb, backgroundKey)
      if (dist < bestDist) {
        bestDist = dist
        bestIndex = index
      }
    }
    if (bestIndex >= 0 && bestDist <= 96 && paths.length > 1) {
      const drop = parseColor(paths[bestIndex].fill)
      paths = paths.filter((path) => {
        const rgb = parseColor(path.fill)
        return !rgb || !drop || channelDistance(rgb, drop) > 2
      })
    }
  } else if (!options.transparent) {
    const bg = parseHex(options.background)
    paths = paths.filter((path) => {
      const rgb = parseColor(path.fill)
      return !rgb || channelDistance(rgb, bg) > 12
    })
  }

  const body = paths
    .map((path) => `<path fill="${path.fill ?? '#000000'}" d="${path.d}"/>`)
    .join('')
  const background = options.transparent
    ? ''
    : `<rect data-background="true" x="0" y="0" width="100%" height="100%" fill="${options.background}"/>`
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill-rule="evenodd"><title>Traced image</title>${background}${body}</svg>`
  return {
    svg,
    paths: paths.map((path) => ({ d: path.d, fill: path.fill })),
  }
}

export function svgFileName(filename: string): string {
  const base = filename
    .replace(/\.(png|jpe?g|webp|gif)$/i, '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  return `${base || 'image'}.svg`
}
