import { describe, expect, it } from 'vitest'
import {
  applyMono,
  dominantCorner,
  flattenAlpha,
  hasTransparency,
  invertRgb,
  unusedColor,
} from './pixels'

function pixel(data: Uint8ClampedArray, index: number): number[] {
  const i = index * 4
  return [data[i], data[i + 1], data[i + 2], data[i + 3]]
}

describe('applyMono', () => {
  it('turns dark pixels into shapes and keeps transparent pixels as background', () => {
    const data = new Uint8ClampedArray([
      10, 10, 10, 255,
      240, 240, 240, 255,
      0, 0, 0, 0,
    ])
    applyMono(data, 128, false)
    expect(pixel(data, 0)).toEqual([0, 0, 0, 255])
    expect(pixel(data, 1)).toEqual([255, 255, 255, 255])
    expect(pixel(data, 2)).toEqual([255, 255, 255, 255])
  })

  it('inverts opaque pixels and still treats transparency as background', () => {
    const data = new Uint8ClampedArray([
      10, 10, 10, 255,
      240, 240, 240, 255,
      0, 0, 0, 10,
    ])
    applyMono(data, 128, true)
    expect(pixel(data, 0)).toEqual([255, 255, 255, 255])
    expect(pixel(data, 1)).toEqual([0, 0, 0, 255])
    expect(pixel(data, 2)).toEqual([255, 255, 255, 255])
  })
})

describe('colour helpers', () => {
  it('inverts and flattens alpha onto a background', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 128])
    invertRgb(data)
    expect(pixel(data, 0).slice(0, 3)).toEqual([0, 255, 255])
    flattenAlpha(data, [0, 0, 0])
    expect(pixel(data, 0)[3]).toBe(255)
    expect(pixel(data, 0)[0]).toBeLessThan(10)
  })

  it('finds an unused flat colour and the dominant corner', () => {
    const data = new Uint8ClampedArray([
      255, 0, 255, 255,
      10, 20, 30, 255,
      10, 20, 30, 255,
      10, 20, 30, 255,
    ])
    expect(hasTransparency(data)).toBe(false)
    expect(unusedColor(data)).toEqual([0, 255, 0])
    expect(dominantCorner(data, 2, 2)).toEqual([10, 20, 30])
  })
})
