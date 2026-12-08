import { describe, expect, it } from 'vitest'
import { clampSettings } from './settings'
import { formatBytes, svgFileName, uniqueSvgName } from './svg'

describe('names and sizes', () => {
  it('formats sizes and makes safe unique file names', () => {
    expect(formatBytes(12)).toBe('12 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(svgFileName('My Logo.png')).toBe('My-Logo.svg')
    expect(svgFileName('...')).toBe('image.svg')
    const used = new Set<string>()
    expect(uniqueSvgName('a.png', used)).toBe('a.svg')
    expect(uniqueSvgName('a.jpg', used)).toBe('a-2.svg')
  })

  it('clamps stored settings into the supported ranges', () => {
    const settings = clampSettings({
      mode: 'colour',
      threshold: 999,
      turdsize: -4,
      alphamax: 9,
      posterizeLevel: 1,
      fill: 'red',
      maxDimension: 20,
    })
    expect(settings.mode).toBe('colour')
    expect(settings.threshold).toBe(255)
    expect(settings.turdsize).toBe(0)
    expect(settings.alphamax).toBe(1.33)
    expect(settings.posterizeLevel).toBe(2)
    expect(settings.fill).toBe('#141210')
    expect(settings.maxDimension).toBe(256)
  })
})
