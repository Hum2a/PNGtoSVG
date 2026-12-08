import { describe, expect, it } from 'vitest'
import { fittedSize } from './raster'

describe('fittedSize', () => {
  it('shrinks the long edge and leaves smaller images alone', () => {
    expect(fittedSize(2000, 1000, 1000)).toEqual({ width: 1000, height: 500 })
    expect(fittedSize(320, 200, 1000)).toEqual({ width: 320, height: 200 })
  })
})
