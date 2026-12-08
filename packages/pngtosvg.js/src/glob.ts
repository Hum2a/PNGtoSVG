import { readdir } from 'node:fs/promises'
import path from 'node:path'

function matchSegment(name: string, pattern: string): boolean {
  const source = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')
  return new RegExp(`^${source}$`).test(name)
}

async function walk(dir: string, rest: string[]): Promise<string[]> {
  const [head, ...tail] = rest
  if (!head) return [dir]
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  const out: string[] = []
  if (head === '**') {
    out.push(...(await walk(dir, tail)))
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      out.push(...(await walk(path.join(dir, entry.name), rest)))
    }
    return out
  }
  const wild = /[*?]/.test(head)
  for (const entry of entries) {
    if (wild ? !matchSegment(entry.name, head) : entry.name !== head) continue
    const next = path.join(dir, entry.name)
    if (!tail.length) {
      if (entry.isFile()) out.push(next)
      continue
    }
    if (entry.isDirectory()) out.push(...(await walk(next, tail)))
  }
  return out
}

export async function expandGlobs(patterns: string[]): Promise<string[]> {
  const files: string[] = []
  for (const pattern of patterns) {
    if (!pattern.includes('*') && !pattern.includes('?')) {
      files.push(pattern)
      continue
    }
    const absolute = path.resolve(pattern)
    const parts = absolute.split(path.sep).filter(Boolean)
    const firstWild = parts.findIndex((part) => part.includes('*') || part.includes('?'))
    const root = firstWild <= 0 ? path.parse(absolute).root : path.join(path.parse(absolute).root, ...parts.slice(0, firstWild))
    const rest = parts.slice(firstWild < 0 ? parts.length : firstWild)
    const matches = (await walk(root, rest)).filter((file) => /\.(png|jpe?g|webp)$/i.test(file))
    if (!matches.length) throw new Error(`No PNG or JPG files matched ${pattern}`)
    files.push(...matches.sort())
  }
  return files
}
