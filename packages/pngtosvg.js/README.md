# pngtosvg.js

Trace a PNG or JPG into an SVG. The same function runs in the browser and in Node. Nothing is uploaded.

The tracer is [`@homotope/engine`](https://www.npmjs.com/package/@homotope/engine) (MIT). It is not Potrace. Potrace is GPL-2.0, so this package does not use it.

```bash
npm install pngtosvg.js
```

Node.js 22.18 or later.

## Trace

```ts
import { readFileSync, writeFileSync } from 'node:fs'
import { trace } from 'pngtosvg.js'

const { svg, paths, width, height } = await trace(readFileSync('in.png'), {
  threshold: 160,
  turdSize: 2,
  smoothing: 1,
  optimise: 1,
  invert: false,
  color: '#111111',
  transparent: true,
})
writeFileSync('out.svg', svg)
console.log(width, height, paths.length)
```

`trace` accepts:

| Input | Where |
| --- | --- |
| `ImageData`, or `{ width, height, data }` | Browser and Node |
| `Blob` or `File` | Browser (and Node, for PNG and JPG bytes) |
| `Uint8Array` / `Buffer` | Node. PNG or JPG |
| File path or `data:image/...;base64` | Node. PNG or JPG |

WebP is decoded by the browser when you pass a `Blob`, `File`, or `ImageData`. The Node decoder reads PNG and JPG.

### Options

| Option | Default | Meaning |
| --- | --- | --- |
| `threshold` | `160` | Monochrome cutoff, 0–255. Darker pixels become ink. |
| `turdSize` | `2` | Drop regions smaller than this many pixels. |
| `smoothing` | `1` | `0` keeps corners. `1.33` rounds them. |
| `optimise` | `1` | Curve tolerance in pixels. `false` keeps the outline. Higher simplifies. |
| `invert` | `false` | Trace light pixels. |
| `color` or `colour` | `#000000` | Ink for a monochrome trace. |
| `posterise` or `posterize` | `false` | `false` is one ink colour. `2`–`32` is that many colours. |
| `transparent` | `true` | Drop the background. |
| `background` | `#ffffff` | Used when `transparent` is false. |
| `maxDimension` | `1000` | Longest edge before tracing. |

The result is `{ svg, width, height, paths }`. Each path is `{ d, fill }`.

## Command line

```bash
npx pngtosvg.js in.png -o out.svg
npx pngtosvg.js art/*.png -o ./svg
npx pngtosvg.js photo.jpg --posterise 8 --turd-size 6 -o photo.svg
```

`--no-optimise` keeps more of the pixel outline. `--no-transparent` paints `--background`. A single image with no `--output` is printed to stdout.

## Licence

MIT © 2026 Humza Butt. See [LICENSE](LICENSE).

`@homotope/engine` is MIT. `pngjs` is MIT. `jpeg-js` is BSD-3-Clause. Those notices stay with the copies bundled into the published build.

## Publish

This package is published with npm trusted publishing. Do not create an npm token.

1. On npmjs.com, sign in as the account that should own `pngtosvg.js`.
2. Add a trusted publisher for a new package:
   - Package: `pngtosvg.js`
   - Organization or user: that account
   - Repository: `Hum2a/PNGtoSVG`
   - Workflow filename: `release.yml`
3. On GitHub, open a Release whose tag matches the `version` in `package.json` (the first one is `v1.0.0`). Publishing the Release runs `.github/workflows/release.yml`, which runs `npm publish --provenance --access public`.

To see the tarball without publishing:

```bash
npm run build -w pngtosvg.js
npm pack -w pngtosvg.js --dry-run
```
