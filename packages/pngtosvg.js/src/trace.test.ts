import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { main } from './cli'
import { expandGlobs } from './glob'
import { trace } from './index'

function squarePng(): Buffer {
  const png = new PNG({ width: 24, height: 24 })
  for (let y = 0; y < 24; y += 1) {
    for (let x = 0; x < 24; x += 1) {
      const i = (y * 24 + x) * 4
      const ink = x >= 6 && x < 18 && y >= 6 && y < 18
      const value = ink ? 10 : 245
      png.data[i] = value
      png.data[i + 1] = value
      png.data[i + 2] = value
      png.data[i + 3] = 255
    }
  }
  return PNG.sync.write(png)
}

function colourPng(): Buffer {
  const png = new PNG({ width: 24, height: 24 })
  for (let y = 0; y < 24; y += 1) {
    for (let x = 0; x < 24; x += 1) {
      const i = (y * 24 + x) * 4
      const left = x < 12
      png.data[i] = left ? 220 : 20
      png.data[i + 1] = left ? 40 : 40
      png.data[i + 2] = left ? 30 : 180
      png.data[i + 3] = 255
    }
  }
  return PNG.sync.write(png)
}

describe('trace', () => {
  it('traces a PNG buffer to a monochrome SVG', async () => {
    const result = await trace(squarePng(), { threshold: 128, turdSize: 1, color: '#112233', maxDimension: 64 })
    expect(result.width).toBe(24)
    expect(result.height).toBe(24)
    expect(result.svg).toContain('<svg')
    expect(result.svg).toContain('fill="#112233"')
    expect(result.svg).not.toContain('<script')
    expect(result.paths.length).toBeGreaterThan(0)
    expect(result.paths.every((path) => path.d.length > 0)).toBe(true)
  })

  it('drops the paper colour in a colour trace', async () => {
    const result = await trace(colourPng(), { posterise: 4, transparent: true, turdSize: 1, maxDimension: 64 })
    expect(result.paths.length).toBeGreaterThan(0)
    const fills = new Set(result.paths.map((path) => path.fill))
    expect(fills.size).toBeGreaterThan(0)
    expect(result.svg).not.toContain('data-background')
  })

  it('reads a file path', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'pngtosvg-'))
    const file = path.join(dir, 'mark.png')
    await writeFile(file, squarePng())
    const result = await trace(file, { threshold: 200, maxDimension: 32 })
    expect(result.svg).toContain('viewBox="0 0 24 24"')
  })

  it('expands a glob and writes a batch from the CLI', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'pngtosvg-batch-'))
    await writeFile(path.join(dir, 'a.png'), squarePng())
    await writeFile(path.join(dir, 'b.png'), squarePng())
    const matches = await expandGlobs([path.join(dir, '*.png')])
    expect(matches).toHaveLength(2)
    const logs: string[] = []
    const code = await main(['-o', dir, path.join(dir, '*.png'), '--threshold', '128'], {
      stdout: (text) => logs.push(text),
      stderr: (text) => logs.push(text),
    })
    expect(code).toBe(0)
    const svg = await readFile(path.join(dir, 'a.svg'), 'utf8')
    expect(svg).toContain('<path')
    expect(logs.join('')).toContain('a.svg')
  })

  it('prints help and rejects a missing file', async () => {
    const help: string[] = []
    expect(await main(['--help'], { stdout: (text) => help.push(text), stderr: () => undefined })).toBe(0)
    expect(help.join('')).toContain('--posterise')
    const errors: string[] = []
    expect(await main(['missing.png'], { stdout: () => undefined, stderr: (text) => errors.push(text) })).toBe(1)
    expect(errors.join('')).toMatch(/ENOENT|no such file/i)
  })
})
