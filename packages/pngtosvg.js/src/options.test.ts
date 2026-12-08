import { describe, expect, it } from 'vitest'
import { resolveOptions } from './options'

describe('resolveOptions', () => {
  it('fills defaults and clamps numbers', () => {
    const options = resolveOptions({
      threshold: 900,
      turdSize: -3,
      smoothing: 9,
      optimise: 4,
      posterise: 1,
      color: 'red',
      maxDimension: 2,
    })
    expect(options.threshold).toBe(255)
    expect(options.turdSize).toBe(0)
    expect(options.smoothing).toBe(1.33)
    expect(options.optimise).toBe(2)
    expect(options.posterise).toBe(2)
    expect(options.color).toBe('#000000')
    expect(options.maxDimension).toBe(16)
    expect(options.transparent).toBe(true)
  })

  it('accepts British and American spellings', () => {
    const options = resolveOptions({ colour: '#abcdef', posterize: 6, optimise: false, transparent: false })
    expect(options.color).toBe('#abcdef')
    expect(options.posterise).toBe(6)
    expect(options.optimise).toBe(false)
    expect(options.transparent).toBe(false)
  })
})
