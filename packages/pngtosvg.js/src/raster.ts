export interface RasterImage {
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray
}

export function isRaster(value: unknown): value is RasterImage {
  if (typeof value !== 'object' || value === null) return false
  const record = value as RasterImage
  return (
    Number.isInteger(record.width) &&
    record.width > 0 &&
    Number.isInteger(record.height) &&
    record.height > 0 &&
    record.data instanceof Uint8ClampedArray &&
    record.data.length === record.width * record.height * 4
  )
}

export function fittedSize(width: number, height: number, maxDimension: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  const scale = longest > maxDimension ? maxDimension / longest : 1
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export function scaleRaster(image: RasterImage, maxDimension: number): RasterImage {
  const size = fittedSize(image.width, image.height, maxDimension)
  if (size.width === image.width && size.height === image.height) return image
  const data = new Uint8ClampedArray(size.width * size.height * 4)
  const xRatio = image.width / size.width
  const yRatio = image.height / size.height
  for (let y = 0; y < size.height; y += 1) {
    const y0 = Math.floor(y * yRatio)
    const y1 = Math.min(image.height, Math.max(y0 + 1, Math.ceil((y + 1) * yRatio)))
    for (let x = 0; x < size.width; x += 1) {
      const x0 = Math.floor(x * xRatio)
      const x1 = Math.min(image.width, Math.max(x0 + 1, Math.ceil((x + 1) * xRatio)))
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      let n = 0
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const i = (yy * image.width + xx) * 4
          r += image.data[i]
          g += image.data[i + 1]
          b += image.data[i + 2]
          a += image.data[i + 3]
          n += 1
        }
      }
      const o = (y * size.width + x) * 4
      data[o] = Math.round(r / n)
      data[o + 1] = Math.round(g / n)
      data[o + 2] = Math.round(b / n)
      data[o + 3] = Math.round(a / n)
    }
  }
  return { width: size.width, height: size.height, data }
}

export function invertRaster(image: RasterImage): RasterImage {
  const data = new Uint8ClampedArray(image.data)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i]
    data[i + 1] = 255 - data[i + 1]
    data[i + 2] = 255 - data[i + 2]
  }
  return { width: image.width, height: image.height, data }
}

/** Average of the four corners when they are opaque. Null when a corner is transparent. */
export function cornerColor(image: RasterImage): [number, number, number] | null {
  const points: [number, number][] = [
    [0, 0],
    [image.width - 1, 0],
    [0, image.height - 1],
    [image.width - 1, image.height - 1],
  ]
  let r = 0
  let g = 0
  let b = 0
  for (const [x, y] of points) {
    const i = (y * image.width + x) * 4
    if (image.data[i + 3] < 16) return null
    r += image.data[i]
    g += image.data[i + 1]
    b += image.data[i + 2]
  }
  return [Math.round(r / 4), Math.round(g / 4), Math.round(b / 4)]
}
