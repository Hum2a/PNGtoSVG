export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Composite translucent pixels on white, then keep pixels darker than the threshold. */
export function applyMono(data: Uint8ClampedArray, threshold: number, invert: boolean): void {
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]
    let dark = false
    if (alpha >= 16) {
      const a = alpha / 255
      const r = data[i] * a + 255 * (1 - a)
      const g = data[i + 1] * a + 255 * (1 - a)
      const b = data[i + 2] * a + 255 * (1 - a)
      dark = luminance(r, g, b) < threshold
      if (invert) dark = !dark
    }
    const v = dark ? 0 : 255
    data[i] = v
    data[i + 1] = v
    data[i + 2] = v
    data[i + 3] = 255
  }
}

export function invertRgb(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i]
    data[i + 1] = 255 - data[i + 1]
    data[i + 2] = 255 - data[i + 2]
  }
}

export function flattenAlpha(data: Uint8ClampedArray, bg: readonly [number, number, number]): void {
  const [br, bgc, bb] = bg
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255
    data[i] = Math.round(data[i] * a + br * (1 - a))
    data[i + 1] = Math.round(data[i + 1] * a + bgc * (1 - a))
    data[i + 2] = Math.round(data[i + 2] * a + bb * (1 - a))
    data[i + 3] = 255
  }
}

export function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) return true
  }
  return false
}

/** A flat colour that fully opaque pixels do not already use, for knocking out transparency. */
export function unusedColor(data: Uint8ClampedArray): [number, number, number] {
  const used = new Set<number>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue
    used.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
  }
  const candidates: [number, number, number][] = [
    [255, 0, 255],
    [0, 255, 0],
    [0, 255, 255],
    [255, 255, 0],
  ]
  for (const candidate of candidates) {
    const key = (candidate[0] << 16) | (candidate[1] << 8) | candidate[2]
    if (!used.has(key)) return candidate
  }
  return [255, 0, 255]
}

export function dominantCorner(data: Uint8ClampedArray, width: number, height: number): [number, number, number] {
  const points: [number, number][] = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
  ]
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>()
  for (const [x, y] of points) {
    if (x < 0 || y < 0) continue
    const i = (y * width + x) * 4
    const key = `${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    bucket.n += 1
    bucket.r += data[i]
    bucket.g += data[i + 1]
    bucket.b += data[i + 2]
    buckets.set(key, bucket)
  }
  let best: { n: number; r: number; g: number; b: number } | null = null
  for (const bucket of buckets.values()) {
    if (!best || bucket.n > best.n) best = bucket
  }
  if (!best) return [255, 255, 255]
  return [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)]
}

export function rgbToHex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

export function parseHex(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!match) return null
  const value = match[1]
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)]
}
