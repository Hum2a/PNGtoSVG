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
