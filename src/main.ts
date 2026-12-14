import '@fontsource/fraunces/latin-600.css'
import '@fontsource/outfit/latin-400.css'
import '@fontsource/outfit/latin-500.css'
import '@fontsource/outfit/latin-600.css'
import './styles.css'

import { zipSync, strToU8 } from 'fflate'
import {
  DEFAULT_SETTINGS,
  PRESETS,
  clampSettings,
  type PresetName,
  type TraceSettings,
} from './settings'
import { formatBytes, uniqueSvgName } from './svg'
import { cancelActiveTrace, isTraceCancelled, traceBitmap, type TraceStage } from './trace'

const SETTINGS_KEY = 'pngtosvg-settings'
const MAX_FILES = 20
const MAX_BYTES = 25 * 1024 * 1024

interface Item {
  id: string
  name: string
  bitmap: ImageBitmap
  originalUrl: string | null
  svg: string | null
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
  bytes: number
  paths: number
  error: string | null
  state: 'waiting' | 'tracing' | 'done' | 'stale' | 'failed' | 'cancelled'
  /** 0..1 stage progress while tracing. */
  progress: number
  stage: TraceStage | null
}

const items: Item[] = []
let activeId: string | null = null
let settings: TraceSettings = loadSettings()
let job = 0
let timer = 0
let scale = 1
let panX = 0
let panY = 0
let fitted = true
let fitKey = ''
let dragDepth = 0

const $ = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id}`)
  return el as T
}

function loadSettings(): TraceSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return clampSettings(raw ? (JSON.parse(raw) as Partial<TraceSettings>) : DEFAULT_SETTINGS)
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function saveSettings(): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

function active(): Item | undefined {
  return items.find((item) => item.id === activeId)
}

function setStatus(message: string): void {
  $('status').textContent = message
}

function currentTheme(): 'light' | 'dark' {
  const explicit = document.documentElement.dataset.theme
  if (explicit === 'light' || explicit === 'dark') return explicit
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function paintThemeButton(): void {
  const dark = currentTheme() === 'dark'
  const button = $<HTMLButtonElement>('theme')
  button.textContent = dark ? 'Light theme' : 'Dark theme'
  button.setAttribute('aria-pressed', String(dark))
  button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme')
}

function readSettings(): void {
  const mode = document.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value
  settings = clampSettings({
    mode: mode === 'colour' ? 'colour' : 'mono',
    threshold: $<HTMLInputElement>('threshold').value,
    turdsize: $<HTMLInputElement>('turdsize').value,
    alphamax: $<HTMLInputElement>('alphamax').value,
    opticurve: $<HTMLInputElement>('opticurve').checked,
    opttolerance: $<HTMLInputElement>('opttolerance').value,
    invert: $<HTMLInputElement>('invert').checked,
    fill: $<HTMLInputElement>('fill').value,
    transparentBackground: $<HTMLInputElement>('transparent').checked,
    background: $<HTMLInputElement>('background').value,
    posterizeLevel: $<HTMLInputElement>('posterize').value,
    maxDimension: $<HTMLInputElement>('max-dimension').value,
  })
}

function writeSettings(): void {
  document.querySelectorAll<HTMLInputElement>('input[name="mode"]').forEach((input) => {
    input.checked = input.value === settings.mode
  })
  $<HTMLInputElement>('threshold').value = String(settings.threshold)
  $<HTMLInputElement>('turdsize').value = String(settings.turdsize)
  $<HTMLInputElement>('alphamax').value = String(settings.alphamax)
  $<HTMLInputElement>('opticurve').checked = settings.opticurve
  $<HTMLInputElement>('opttolerance').value = String(settings.opttolerance)
  $<HTMLInputElement>('invert').checked = settings.invert
  $<HTMLInputElement>('fill').value = settings.fill
  $<HTMLInputElement>('transparent').checked = settings.transparentBackground
  $<HTMLInputElement>('background').value = settings.background
  $<HTMLInputElement>('posterize').value = String(settings.posterizeLevel)
  $<HTMLInputElement>('max-dimension').value = String(settings.maxDimension)
  syncReadouts()
}

function syncReadouts(): void {
  $('threshold-out').textContent = String(settings.threshold)
  $('turdsize-out').textContent = `${settings.turdsize} px`
  $('alphamax-out').textContent = settings.alphamax.toFixed(2)
  $('opttolerance-out').textContent = settings.opttolerance.toFixed(2)
  $('posterize-out').textContent = String(settings.posterizeLevel)
  $('max-dimension-out').textContent = `${settings.maxDimension} px`
  $<HTMLFieldSetElement>('mono-fields').disabled = settings.mode !== 'mono'
  $<HTMLFieldSetElement>('colour-fields').disabled = settings.mode !== 'colour'
  $<HTMLInputElement>('opttolerance').disabled = !settings.opticurve
  $<HTMLInputElement>('background').disabled = settings.transparentBackground
  document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => {
    button.setAttribute('aria-pressed', 'false')
  })
}

function commitFromForm(): void {
  readSettings()
  saveSettings()
  syncReadouts()
  scheduleActive()
}

function scheduleActive(): void {
  const gen = ++job
  window.clearTimeout(timer)
  // A control change makes any running trace stale: stop it now (the
  // debounce below then starts one trace with the settled settings,
  // instead of queueing one per slider movement).
  cancelActiveTrace()
  const item = active()
  if (!item) return
  for (const other of items) {
    if (other.id !== item.id && other.svg && other.state !== 'tracing') other.state = 'stale'
  }
  renderBatch()
  timer = window.setTimeout(() => {
    void traceOne(item.id, gen)
  }, 160)
}

const STAGE_LABEL: Record<TraceStage, string> = {
  reading: 'reading pixels',
  tracing: 'tracing',
  done: 'finishing',
}

type TraceOutcome = 'done' | 'failed' | 'cancelled' | 'superseded'

async function traceOne(
  id: string,
  gen: number,
  position?: { index: number; total: number },
): Promise<TraceOutcome> {
  if (gen !== job) return 'superseded'
  const item = items.find((entry) => entry.id === id)
  if (!item) return 'superseded'
  item.error = null
  item.state = 'tracing'
  item.progress = 0
  item.stage = null
  render()
  const where = position && position.total > 1 ? ` (${position.index + 1} of ${position.total})` : ''
  setStatus(`Tracing ${item.name}${where}…`)
  $('viewer').setAttribute('aria-busy', 'true')
  try {
    const output = await traceBitmap(item.bitmap, settings, {
      onProgress: (progress) => {
        if (gen !== job) return
        item.progress = progress.fraction
        item.stage = progress.stage
        renderBatch()
        if (item.id === activeId) {
          $('pane-status').textContent = `Tracing… ${STAGE_LABEL[progress.stage]}`
        }
      },
    })
    if (gen !== job) {
      if (output.originalUrl.startsWith('blob:')) URL.revokeObjectURL(output.originalUrl)
      return 'superseded'
    }
    if (item.originalUrl?.startsWith('blob:')) URL.revokeObjectURL(item.originalUrl)
    item.svg = output.svg
    item.originalUrl = output.originalUrl
    item.width = output.width
    item.height = output.height
    item.bytes = output.bytes
    item.paths = output.paths
    item.state = 'done'
    item.progress = 1
    item.stage = null
    setStatus(`Traced ${item.name}. ${formatBytes(output.bytes)}, ${output.paths} ${output.paths === 1 ? 'path' : 'paths'}.`)
    return 'done'
  } catch (error) {
    if (isTraceCancelled(error)) {
      // The item shows as cancelled even when a newer job superseded this
      // one; only the status line belongs to the current job.
      if (item.state === 'tracing') {
        item.state = 'cancelled'
        item.progress = 0
        item.stage = null
      }
      if (gen === job) setStatus(`Cancelled tracing ${item.name}.`)
      return 'cancelled'
    }
    if (gen !== job) return 'superseded'
    item.svg = null
    item.state = 'failed'
    item.progress = 0
    item.stage = null
    item.error = error instanceof Error ? error.message : 'Tracing failed.'
    setStatus(`${item.name}: ${item.error}`)
    return 'failed'
  } finally {
    if (gen === job) {
      $('viewer').removeAttribute('aria-busy')
      render()
    } else {
      renderBatch()
    }
  }
}

async function traceIds(ids: string[]): Promise<void> {
  const gen = ++job
  window.clearTimeout(timer)
  cancelActiveTrace()
  for (const [index, id] of ids.entries()) {
    if (gen !== job) return
    const outcome = await traceOne(id, gen, { index, total: ids.length })
    if (outcome === 'cancelled') return
  }
}

function isImage(file: File): boolean {
  if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return true
  return /\.(png|jpe?g|webp)$/i.test(file.name)
}

async function addFiles(list: FileList | File[]): Promise<void> {
  const incoming = [...list].filter(isImage)
  const rejected = [...list].length - incoming.length
  if (rejected) setStatus('Only PNG, JPG, and WebP files can be traced.')
  const room = MAX_FILES - items.length
  const accepted = incoming.slice(0, Math.max(0, room)).filter((file) => file.size <= MAX_BYTES)
  if (incoming.length > accepted.length) {
    setStatus(`Add up to ${MAX_FILES} images, each under 25 MB.`)
  }
  if (!accepted.length) return

  const created: Item[] = []
  for (const file of accepted) {
    try {
      const bitmap = await createImageBitmap(file)
      created.push({
        id: crypto.randomUUID(),
        name: file.name || 'pasted-image',
        bitmap,
        originalUrl: null,
        svg: null,
        width: bitmap.width,
        height: bitmap.height,
        sourceWidth: bitmap.width,
        sourceHeight: bitmap.height,
        bytes: 0,
        paths: 0,
        error: null,
        state: 'waiting',
        progress: 0,
        stage: null,
      })
    } catch {
      setStatus(`${file.name || 'That image'} could not be opened.`)
    }
  }
  if (!created.length) return
  items.push(...created)
  if (!activeId) activeId = created[0].id
  $('empty').hidden = true
  $('viewer').hidden = false
  render()
  await traceIds(created.map((item) => item.id))
}

function removeItem(id: string): void {
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) return
  if (items[index].state === 'tracing') cancelActiveTrace()
  if (items[index].originalUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(items[index].originalUrl)
  }
  items[index].bitmap.close()
  items.splice(index, 1)
  if (activeId === id) activeId = items[0]?.id ?? null
  if (!items.length) {
    $('viewer').hidden = true
    $('empty').hidden = false
    $<HTMLTextAreaElement>('source').value = ''
    setStatus('')
  }
  render()
}

function mountSvg(container: HTMLElement, svg: string | null): void {
  container.replaceChildren()
  if (!svg) return
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const el = doc.querySelector('svg')
  if (!el) return
  const node = document.importNode(el, true)
  node.setAttribute('aria-hidden', 'true')
  node.style.display = 'block'
  node.style.width = '100%'
  node.style.height = '100%'
  container.append(node)
}

function renderBatch(): void {
  const list = $('batch')
  list.replaceChildren()
  for (const item of items) {
    const li = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'item'
    button.setAttribute('aria-current', item.id === activeId ? 'true' : 'false')
    const img = document.createElement('img')
    img.alt = ''
    if (item.originalUrl) img.src = item.originalUrl
    const text = document.createElement('span')
    const name = document.createElement('span')
    name.className = 'name'
    name.textContent = item.name
    const sub = document.createElement('span')
    sub.className = 'sub'
    sub.textContent =
      item.state === 'failed'
        ? 'Failed'
        : item.state === 'tracing'
          ? `Tracing…${item.stage ? ` ${STAGE_LABEL[item.stage]}` : ''}`
          : item.state === 'stale'
            ? 'Out of date'
            : item.state === 'cancelled'
              ? 'Cancelled'
              : item.state === 'done' && item.svg
                ? formatBytes(item.bytes)
                : 'Waiting'
    text.append(name, sub)
    button.append(img, text)
    button.addEventListener('click', () => {
      activeId = item.id
      render()
      if (item.state !== 'tracing' && (item.state !== 'done' || !item.svg)) {
        const gen = ++job
        cancelActiveTrace()
        void traceOne(item.id, gen)
      }
    })
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'remove'
    remove.textContent = 'Remove'
    remove.setAttribute('aria-label', `Remove ${item.name}`)
    remove.addEventListener('click', () => removeItem(item.id))
    li.append(button)
    if (item.state === 'waiting' || item.state === 'tracing') {
      const bar = document.createElement('progress')
      bar.className = 'trace-progress'
      bar.max = 1
      bar.value = item.state === 'tracing' ? item.progress : 0
      bar.setAttribute('aria-label', `Trace progress for ${item.name}`)
      li.append(bar)
    }
    li.append(remove)
    list.append(li)
  }
  const pending = items.some((item) => item.state !== 'done' || !item.svg)
  const retrace = $<HTMLButtonElement>('retrace-btn')
  retrace.hidden = items.length < 2 || !pending
  const zip = $<HTMLButtonElement>('zip-btn')
  const ready = items.filter((item) => item.svg && item.state === 'done')
  zip.hidden = items.length < 2
  zip.disabled = ready.length === 0
  zip.textContent = ready.length ? `Download all (${ready.length})` : 'Download all'
  $<HTMLButtonElement>('cancel-btn').hidden = !items.some((item) => item.state === 'tracing')
}

function render(): void {
  renderBatch()
  const item = active()
  const download = $<HTMLButtonElement>('download-btn')
  const copy = $<HTMLButtonElement>('copy-btn')
  const hasSvg = Boolean(item?.svg)
  download.disabled = !hasSvg
  copy.disabled = !hasSvg
  $<HTMLTextAreaElement>('source').value = item?.svg ?? ''
  $('meta-size').textContent = item?.svg ? formatBytes(item.bytes) : '—'
  $('meta-paths').textContent = item?.svg ? `${item.paths} ${item.paths === 1 ? 'path' : 'paths'}` : '—'
  const note = $('scale-note')
  if (item?.originalUrl && (item.sourceWidth !== item.width || item.sourceHeight !== item.height)) {
    note.textContent = `Traced at ${item.width}×${item.height} from ${item.sourceWidth}×${item.sourceHeight}.`
  } else if (item?.originalUrl) {
    note.textContent = `Traced at ${item.width}×${item.height}.`
  } else {
    note.textContent = ''
  }
  if (item?.originalUrl) {
    $<HTMLImageElement>('split-original-img').src = item.originalUrl
    $<HTMLImageElement>('compare-original-img').src = item.originalUrl
    for (const id of ['split-original-world', 'split-svg-world', 'compare-world', 'split-original-art', 'split-svg-art', 'compare-original-art', 'compare-svg-art']) {
      const el = $(id)
      el.style.width = `${item.width}px`
      el.style.height = `${item.height}px`
    }
  }
  mountSvg($('split-svg-art'), item?.svg ?? null)
  mountSvg($('compare-svg-art'), item?.svg ?? null)
  const tracing = item?.state === 'tracing'
  $('pane-status').hidden = !tracing
  if (tracing) {
    $('pane-status').textContent = `Tracing…${item.stage ? ` ${STAGE_LABEL[item.stage]}` : ''}`
  }
  if (item?.width) {
    const key = `${item.id}:${item.width}x${item.height}:${$('viewer').dataset.layout}`
    if (key !== fitKey) {
      fitKey = key
      requestAnimationFrame(() => fitZoom())
    }
  }
}

function currentView(): HTMLElement {
  return $('viewer').dataset.layout === 'compare' ? $('compare-view') : $('split-original-view')
}

function applyZoom(): void {
  const transform = `translate(${panX}px, ${panY}px) scale(${scale})`
  for (const id of ['split-original-world', 'split-svg-world', 'compare-world']) {
    $(id).style.transform = transform
  }
  $<HTMLButtonElement>('zoom-label').textContent = `${Math.round(scale * 100)}%`
}

function fitZoom(): void {
  const item = active()
  if (!item?.width) return
  const rect = currentView().getBoundingClientRect()
  if (rect.width < 20 || rect.height < 20) return
  scale = Math.min((rect.width - 16) / item.width, (rect.height - 16) / item.height)
  scale = Math.max(0.05, scale)
  panX = (rect.width - item.width * scale) / 2
  panY = (rect.height - item.height * scale) / 2
  fitted = true
  applyZoom()
}

function zoomAt(factor: number, cx: number, cy: number): void {
  const next = Math.min(16, Math.max(0.05, scale * factor))
  const worldX = (cx - panX) / scale
  const worldY = (cy - panY) / scale
  scale = next
  panX = cx - worldX * scale
  panY = cy - worldY * scale
  fitted = false
  applyZoom()
}

function setLayout(layout: 'split' | 'compare'): void {
  $('viewer').dataset.layout = layout
  $('frames').hidden = layout !== 'split'
  $('compare-panel').hidden = layout !== 'compare'
  $<HTMLButtonElement>('tab-split').setAttribute('aria-selected', String(layout === 'split'))
  $<HTMLButtonElement>('tab-compare').setAttribute('aria-selected', String(layout === 'compare'))
  fitKey = ''
  render()
}

function setCompare(value: number): void {
  $('compare-svg-art').style.clipPath = `inset(0 0 0 ${value}%)`
  $('compare-line').style.left = `${value}%`
  $('compare-out').textContent = `${Math.round(value)}% original`
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function downloadActive(): void {
  const item = active()
  if (!item?.svg) return
  downloadBlob(uniqueSvgName(item.name, new Set()), new Blob([item.svg], { type: 'image/svg+xml' }))
}

async function copyActive(): Promise<void> {
  const item = active()
  if (!item?.svg) return
  const button = $<HTMLButtonElement>('copy-btn')
  try {
    await navigator.clipboard.writeText(item.svg)
    button.textContent = 'Copied'
    setStatus('SVG markup copied.')
  } catch {
    const source = $<HTMLTextAreaElement>('source')
    source.focus()
    source.select()
    setStatus('Clipboard is unavailable. The markup is selected so you can copy it.')
  }
  window.setTimeout(() => {
    button.textContent = 'Copy markup'
  }, 1600)
}

function downloadZip(): void {
  const used = new Set<string>()
  const files: Record<string, Uint8Array> = {}
  for (const item of items) {
    if (!item.svg || item.state !== 'done') continue
    files[uniqueSvgName(item.name, used)] = strToU8(item.svg)
  }
  const names = Object.keys(files)
  if (!names.length) return
  const zipped = zipSync(files)
  downloadBlob('pngtosvg.zip', new Blob([zipped], { type: 'application/zip' }))
  setStatus(`Zipped ${names.length} ${names.length === 1 ? 'SVG' : 'SVGs'}.`)
}

function bindPan(viewport: HTMLElement): void {
  let dragging = false
  let lastX = 0
  let lastY = 0
  viewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    dragging = true
    fitted = false
    lastX = event.clientX
    lastY = event.clientY
    viewport.setPointerCapture(event.pointerId)
  })
  viewport.addEventListener('pointermove', (event) => {
    if (!dragging) return
    panX += event.clientX - lastX
    panY += event.clientY - lastY
    lastX = event.clientX
    lastY = event.clientY
    applyZoom()
  })
  const stop = () => {
    dragging = false
  }
  viewport.addEventListener('pointerup', stop)
  viewport.addEventListener('pointercancel', stop)
  viewport.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const rect = viewport.getBoundingClientRect()
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12
      zoomAt(factor, event.clientX - rect.left, event.clientY - rect.top)
    },
    { passive: false },
  )
}

function wire(): void {
  writeSettings()
  paintThemeButton()
  setCompare(50)

  $<HTMLButtonElement>('theme').addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem('pngtosvg-theme', next)
    paintThemeButton()
  })
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintThemeButton)

  const controls = document.querySelector('.panel')
  controls?.addEventListener('input', (event) => {
    if ((event.target as HTMLElement).id === 'compare-range') return
    commitFromForm()
  })
  $<HTMLButtonElement>('reset-btn').addEventListener('click', () => {
    settings = { ...DEFAULT_SETTINGS }
    writeSettings()
    saveSettings()
    scheduleActive()
  })
  document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      const name = button.dataset.preset as PresetName
      settings = clampSettings({ ...settings, ...PRESETS[name] })
      writeSettings()
      button.setAttribute('aria-pressed', 'true')
      saveSettings()
      scheduleActive()
    })
  })

  const fileInput = $<HTMLInputElement>('file-input')
  fileInput.addEventListener('change', () => {
    if (fileInput.files?.length) void addFiles(fileInput.files)
    fileInput.value = ''
  })
  $<HTMLButtonElement>('add-btn').addEventListener('click', () => $<HTMLInputElement>('file-input').click())
  $<HTMLButtonElement>('sample-btn').addEventListener('click', async () => {
    const response = await fetch('/samples/mark.png')
    const blob = await response.blob()
    await addFiles([new File([blob], 'mark.png', { type: 'image/png' })])
  })
  $<HTMLButtonElement>('cancel-btn').addEventListener('click', () => cancelActiveTrace())
  $<HTMLButtonElement>('download-btn').addEventListener('click', downloadActive)
  $<HTMLButtonElement>('copy-btn').addEventListener('click', () => void copyActive())
  $<HTMLButtonElement>('zip-btn').addEventListener('click', downloadZip)
  $<HTMLButtonElement>('retrace-btn').addEventListener('click', () => {
    for (const item of items) if (item.state !== 'tracing') item.state = 'stale'
    void traceIds(items.map((item) => item.id))
  })
  $<HTMLButtonElement>('tab-split').addEventListener('click', () => setLayout('split'))
  $<HTMLButtonElement>('tab-compare').addEventListener('click', () => setLayout('compare'))
  $<HTMLButtonElement>('zoom-in').addEventListener('click', () => {
    const rect = currentView().getBoundingClientRect()
    zoomAt(1.2, rect.width / 2, rect.height / 2)
  })
  $<HTMLButtonElement>('zoom-out').addEventListener('click', () => {
    const rect = currentView().getBoundingClientRect()
    zoomAt(1 / 1.2, rect.width / 2, rect.height / 2)
  })
  $<HTMLButtonElement>('zoom-fit').addEventListener('click', fitZoom)
  $<HTMLButtonElement>('zoom-label').addEventListener('click', fitZoom)
  $<HTMLInputElement>('compare-range').addEventListener('input', () => {
    setCompare(Number($<HTMLInputElement>('compare-range').value))
  })

  for (const id of ['split-original-view', 'split-svg-view', 'compare-view']) bindPan($(id))
  new ResizeObserver(() => {
    if (fitted) fitZoom()
  }).observe($('frames'))

  window.addEventListener('paste', (event) => {
    const files = [...(event.clipboardData?.files ?? [])].filter(isImage)
    if (!files.length) return
    event.preventDefault()
    void addFiles(files)
  })
  window.addEventListener('dragenter', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    dragDepth += 1
    $('drop-overlay').hidden = false
  })
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) $('drop-overlay').hidden = true
  })
  window.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
  })
  window.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length) return
    event.preventDefault()
    dragDepth = 0
    $('drop-overlay').hidden = true
    void addFiles(event.dataTransfer.files)
  })

}

wire()
