import { parseHex } from './pixels'

const ALLOWED_TAGS = new Set(['svg', 'g', 'path', 'rect', 'polygon', 'polyline', 'title', 'desc'])
const ALLOWED_ATTRS = new Set([
  'xmlns',
  'width',
  'height',
  'viewbox',
  'preserveaspectratio',
  'version',
  'transform',
  'fill',
  'stroke',
  'd',
  'fill-rule',
  'clip-rule',
  'stroke-width',
  'points',
  'x',
  'y',
  'id',
  'data-background',
])

export interface FinalizeOptions {
  mode: 'mono' | 'colour'
  fill: string
  transparentBackground: boolean
  background: string
  /** Colour to drop when the background should be transparent. Nearest posterised fill is removed. */
  removeFill: string | null
}

export function parseColor(input: string | null): [number, number, number] | null {
  if (!input) return null
  const value = input.trim().toLowerCase()
  if (value === 'black') return [0, 0, 0]
  if (value === 'white') return [255, 255, 255]
  if (value === 'none') return null
  const short = /^#([0-9a-f]{3})$/.exec(value)
  if (short) {
    const [r, g, b] = short[1].split('')
    return [parseInt(r + r, 16), parseInt(g + g, 16), parseInt(b + b, 16)]
  }
  const long = parseHex(value)
  if (long) return long
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(value)
  if (!rgb) return null
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])].map((channel) =>
    Math.max(0, Math.min(255, channel)),
  ) as [number, number, number]
}

function isBlack(input: string | null): boolean {
  const rgb = parseColor(input)
  return !!rgb && rgb[0] < 8 && rgb[1] < 8 && rgb[2] < 8
}

function channelDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))
}

function sanitize(svg: Element): void {
  for (const attr of [...svg.attributes]) {
    const name = attr.name.toLowerCase()
    if (name.startsWith('on') || name === 'style' || name.includes('href') || !ALLOWED_ATTRS.has(name)) {
      svg.removeAttribute(attr.name)
    }
  }
  for (const child of [...svg.children]) {
    if (!ALLOWED_TAGS.has(child.localName)) {
      child.remove()
      continue
    }
    sanitize(child)
  }
}

function effectiveFill(el: Element): string | null {
  const own = el.getAttribute('fill')
  if (own && own !== 'inherit') return own
  const parent = el.parentElement
  if (!parent || parent.localName === 'svg') return null
  return effectiveFill(parent)
}

function nearestFill(svg: Element, target: [number, number, number]): string | null {
  let best: { fill: string; dist: number } | null = null
  for (const el of svg.querySelectorAll('[fill]')) {
    const fill = el.getAttribute('fill')
    const rgb = parseColor(fill)
    if (!fill || !rgb) continue
    const dist = channelDistance(rgb, target)
    if (!best || dist < best.dist) best = { fill, dist }
  }
  if (!best || best.dist > 96) return null
  return best.fill
}

function sameFill(a: string | null, b: string): boolean {
  const left = parseColor(a)
  const right = parseColor(b)
  if (!left || !right) return false
  return left[0] === right[0] && left[1] === right[1] && left[2] === right[2]
}

function removeFillPaths(svg: Element, fill: string): void {
  for (const path of [...svg.querySelectorAll('path, polygon, polyline')]) {
    if (sameFill(effectiveFill(path), fill)) path.remove()
  }
  for (const group of [...svg.querySelectorAll('g')].reverse()) {
    if (group.children.length === 0) group.remove()
  }
}

export function finalizeSvg(source: string, options: FinalizeOptions): string {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
  if (doc.querySelector('parsererror')) {
    throw new Error('The tracer returned markup that could not be read.')
  }
  const svg = doc.querySelector('svg')
  if (!svg) throw new Error('The tracer did not return an SVG.')

  sanitize(svg)
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')

  if (options.mode === 'mono') {
    for (const el of svg.querySelectorAll('[fill]')) {
      if (isBlack(el.getAttribute('fill'))) el.setAttribute('fill', options.fill)
    }
    const group = svg.querySelector('g')
    if (group && !group.getAttribute('fill')) group.setAttribute('fill', options.fill)
  } else if (options.transparentBackground && options.removeFill) {
    const target = parseColor(options.removeFill)
    if (target) {
      const fill = nearestFill(svg, target)
      if (fill) removeFillPaths(svg, fill)
    }
  }

  for (const existing of svg.querySelectorAll('[data-background]')) existing.remove()
  if (!options.transparentBackground) {
    const rect = doc.createElementNS('http://www.w3.org/2000/svg', 'rect')
    rect.setAttribute('data-background', 'true')
    rect.setAttribute('x', '0')
    rect.setAttribute('y', '0')
    rect.setAttribute('width', '100%')
    rect.setAttribute('height', '100%')
    rect.setAttribute('fill', options.background)
    svg.insertBefore(rect, svg.firstChild)
  }

  const existingTitle = svg.querySelector('title')
  existingTitle?.remove()
  const title = doc.createElementNS('http://www.w3.org/2000/svg', 'title')
  title.textContent = 'Traced image'
  svg.insertBefore(title, svg.firstChild)

  const body = new XMLSerializer().serializeToString(svg)
  return body.startsWith('<?xml') ? body : `<?xml version="1.0" encoding="UTF-8"?>\n${body}`
}

export function countPaths(svg: string): number {
  return svg.match(/<path\b/g)?.length ?? 0
}

export function svgByteLength(svg: string): number {
  return new TextEncoder().encode(svg).length
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) {
    const value = bytes / 1024
    return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function svgFileName(filename: string): string {
  const base = filename
    .replace(/\.(png|jpe?g|webp|gif|svg)$/i, '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  return `${base || 'image'}.svg`
}

export function uniqueSvgName(filename: string, used: Set<string>): string {
  const desired = svgFileName(filename)
  if (!used.has(desired)) {
    used.add(desired)
    return desired
  }
  const stem = desired.replace(/\.svg$/, '')
  let n = 2
  while (used.has(`${stem}-${n}.svg`)) n += 1
  const name = `${stem}-${n}.svg`
  used.add(name)
  return name
}
