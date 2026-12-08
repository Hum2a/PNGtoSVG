import { describe, expect, it } from 'vitest'
import { clampSettings } from './settings'
import { finalizeSvg, formatBytes, svgFileName, uniqueSvgName } from './svg'

const MONO = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10">
  <g fill="#000000" stroke="none" onclick="alert(1)">
    <path d="M0 0"/>
    <script>alert(1)</script>
  </g>
</svg>`

describe('finalizeSvg', () => {
  it('recolours a monochrome trace, drops scripts, and can add a background', () => {
    const transparent = finalizeSvg(MONO, {
      mode: 'mono',
      fill: '#123456',
      transparentBackground: true,
      background: '#ffffff',
      removeFill: null,
    })
    expect(transparent).toContain('fill="#123456"')
    expect(transparent).not.toContain('onclick')
    expect(transparent).not.toContain('<script')
    expect(transparent).not.toContain('data-background')

    const backed = finalizeSvg(MONO, {
      mode: 'mono',
      fill: '#123456',
      transparentBackground: false,
      background: '#abcdef',
      removeFill: null,
    })
    expect(backed).toContain('data-background="true"')
    expect(backed).toContain('fill="#abcdef"')
  })

  it('removes the posterised background closest to the sampled colour', () => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8">
      <g fill="#ff00ee"><path d="M0 0"/></g>
      <g fill="#112233"><path d="M1 1"/></g>
    </svg>`
    const svg = finalizeSvg(source, {
      mode: 'colour',
      fill: '#000000',
      transparentBackground: true,
      background: '#ffffff',
      removeFill: '#ff00ff',
    })
    expect(svg).not.toContain('#ff00ee')
    expect(svg).toContain('#112233')
  })
})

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
      turnpolicy: 40,
      fill: 'red',
      maxDimension: 20,
    })
    expect(settings.mode).toBe('colour')
    expect(settings.threshold).toBe(255)
    expect(settings.turdsize).toBe(0)
    expect(settings.alphamax).toBe(1.33)
    expect(settings.posterizeLevel).toBe(2)
    expect(settings.turnpolicy).toBe(6)
    expect(settings.fill).toBe('#141210')
    expect(settings.maxDimension).toBe(256)
  })
})
