import { mkdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { expandGlobs } from './glob'
import { trace } from './index'
import { svgFileName } from './svg'

const HELP = `pngtosvg.js — trace a PNG or JPG into an SVG

Usage
  pngtosvg.js <image> [-o out.svg]
  pngtosvg.js <images or globs> -o <directory>

Options
  -o, --output <file or directory>   Where to write. One image prints to stdout when this is omitted.
      --threshold <0-255>            Monochrome cutoff. Default 160.
      --turd-size <pixels>           Drop specks up to this size. Default 2.
      --smoothing <0-1.33>           Higher rounds corners. Default 1.
      --optimise <pixels>            Curve tolerance. Higher simplifies. Default 1.
      --no-optimise                  Keep more of the pixel outline.
      --invert                       Trace light pixels.
      --color <#rrggbb>              Ink colour for a monochrome trace.
      --posterise <2-32>             Colour count. Omit this for monochrome.
      --no-transparent               Paint a solid background instead of dropping it.
      --background <#rrggbb>         Background colour. Default #ffffff.
      --max-dimension <pixels>       Longest edge before tracing. Default 1000.
  -h, --help
`

interface Io {
  stdout: (text: string) => void
  stderr: (text: string) => void
}

function flagNumber(value: string | boolean | undefined, name: string): number | undefined {
  if (value === undefined || value === true) return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number.`)
  return n
}

async function isDirectory(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isDirectory()
  } catch {
    return false
  }
}

export async function main(argv: string[], io: Io = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
}): Promise<number> {
  let values: {
    output?: string
    threshold?: string
    'turd-size'?: string
    smoothing?: string
    optimise?: string
    optimize?: string
    'no-optimise'?: boolean
    'no-optimize'?: boolean
    invert?: boolean
    color?: string
    colour?: string
    posterise?: string
    posterize?: string
    transparent?: boolean
    background?: string
    'max-dimension'?: string
    help?: boolean
  }
  let positionals: string[]
  try {
    const parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        output: { type: 'string', short: 'o' },
        threshold: { type: 'string' },
        'turd-size': { type: 'string' },
        smoothing: { type: 'string' },
        optimise: { type: 'string' },
        optimize: { type: 'string' },
        'no-optimise': { type: 'boolean' },
        'no-optimize': { type: 'boolean' },
        invert: { type: 'boolean' },
        color: { type: 'string' },
        colour: { type: 'string' },
        posterise: { type: 'string' },
        posterize: { type: 'string' },
        transparent: { type: 'boolean', default: true },
        background: { type: 'string' },
        'max-dimension': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    })
    values = parsed.values
    positionals = parsed.positionals
  } catch (error) {
    io.stderr(`${error instanceof Error ? error.message : 'Could not read the arguments.'}\n`)
    return 1
  }

  if (values.help) {
    io.stdout(HELP)
    return 0
  }

  let files: string[]
  try {
    files = await expandGlobs(positionals)
    if (!files.length) throw new Error('Give at least one PNG or JPG.')
    const optimiseOff = values['no-optimise'] === true || values['no-optimize'] === true
    const optimise = optimiseOff ? undefined : (values.optimise ?? values.optimize)
    const poster = values.posterise ?? values.posterize
    const options = {
      threshold: flagNumber(values.threshold, '--threshold'),
      turdSize: flagNumber(values['turd-size'], '--turd-size'),
      smoothing: flagNumber(values.smoothing, '--smoothing'),
      optimise: optimiseOff ? false : optimise === undefined ? undefined : flagNumber(optimise, '--optimise'),
      invert: values.invert === true,
      color: values.color ?? values.colour,
      posterise: poster === undefined ? false : flagNumber(poster, '--posterise'),
      transparent: values.transparent !== false,
      background: values.background,
      maxDimension: flagNumber(values['max-dimension'], '--max-dimension'),
    }
    const output = values.output
    const many = files.length > 1
    const directory = output ? (output.endsWith(path.sep) || (await isDirectory(output))) : false
    if (many && output && !directory) throw new Error('With several images, --output must be a directory.')
    if (directory && output) await mkdir(output, { recursive: true })

    for (const file of files) {
      const result = await trace(file, options)
      if (!output && !many) {
        io.stdout(result.svg.endsWith('\n') ? result.svg : `${result.svg}\n`)
        continue
      }
      const destination = directory && output
        ? path.join(output, svgFileName(path.basename(file)))
        : (output ?? file.replace(/\.(png|jpe?g|webp)$/i, '') + '.svg')
      await mkdir(path.dirname(destination), { recursive: true })
      await writeFile(destination, result.svg)
      io.stderr(`${file} → ${destination} (${result.paths.length} paths)\n`)
    }
  } catch (error) {
    io.stderr(`${error instanceof Error ? error.message : 'Tracing failed.'}\n`)
    return 1
  }
  return 0
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invoked) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code
  })
}
