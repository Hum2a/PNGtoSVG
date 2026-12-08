# PNGtoSVG

Turn a PNG, JPG, or WebP into an SVG in the browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Live site: [https://pngtosvg.humza.website](https://pngtosvg.humza.website)

PNGtoSVG traces bitmaps with [Potrace](https://potrace.sourceforge.net/) compiled to WebAssembly. The image never leaves the device. The site is a static-assets Cloudflare Worker, so there is no Node server to host.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [How conversion works](#how-conversion-works)
- [Deployment](#deployment)
- [Limitations](#limitations)
- [Contributing](#contributing)
- [Security](#security)
- [Licence](#licence)
- [Contact](#contact)

## Features

- Choose, drop, or paste PNG, JPG, and WebP files
- Side-by-side preview and a compare slider, with shared pan and zoom
- Monochrome tracing: threshold, turd size (noise), corner smoothing, curve optimisation, invert, ink colour
- Colour tracing: posterise levels, flat or smooth steps, and the same noise and curve controls
- Transparent background, or a solid background colour
- Download the SVG, copy the markup, and see the output size and path count
- Several images at once, then a zip of the SVGs
- Light and dark theme, and a layout that works on a phone

## Tech stack

| Area | What the app uses |
| --- | --- |
| UI | Vite, TypeScript, and CSS. No framework. |
| Tracing | [`esm-potrace-wasm`](https://github.com/tomayac/esm-potrace-wasm), a browser build of Potrace |
| Zip | [`fflate`](https://github.com/101arrowz/fflate) |
| Hosting | Cloudflare Workers static assets (`wrangler.jsonc`) |

The first version of this repo was an Angular 19 interface and an Express API. Images were uploaded and traced with the Node `potrace` package. That server cannot run on a static Worker, and the page did not expose Potrace’s controls. Both were replaced by the in-browser app.

## Getting started

### Prerequisites

- Node.js 20 or later
- npm

### Install and run

```bash
git clone https://github.com/Hum2a/PNGtoSVG.git
cd PNGtoSVG
npm install
npm run dev
```

Open http://localhost:4173. `npm start` is the same dev server.

No environment variables are required. Do not commit `.env` files.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on port 4173 |
| `npm run build` | Typecheck and write the production site to `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run deploy` | `npm run build`, then `wrangler deploy` |

## Project structure

```
.
├── index.html              # Page shell
├── public/                 # Favicon and the sample image
├── src/                    # UI, tracing, and tests
├── wrangler.jsonc          # Worker name, assets, route, observability
├── package.json
└── LICENSE
```

`npm run build` writes the deployable site to `dist/`. That directory is gitignored.

## How conversion works

1. The browser decodes the file and scales the longest edge to the trace size (256–2000 px).
2. Monochrome mode thresholds luminance. Transparent pixels stay background, including when invert is on. Colour mode posterises the bitmap and, when the background is transparent, drops the posterised colour nearest the corners (or the flat colour used to stand in for real transparency).
3. Potrace builds the paths in WebAssembly.
4. The page recolours a monochrome trace, optionally paints a background rectangle, and strips anything other than SVG drawing elements before showing or downloading the file.

Presets (Logo, Line art, Poster, Photo) only change tracing settings. Ink and background colours stay as they are.

## Deployment

The Worker is assets only. `wrangler.jsonc` sets:

- name `pngtosvg`
- assets from `./dist` with single-page not-found handling
- route `pngtosvg.humza.website` as a custom domain
- observability, including traces

From a machine that is logged into the Cloudflare account that owns `humza.website`:

```bash
npm install
npm run deploy
```

`npm run deploy` builds `dist/` and runs `wrangler deploy`. The custom domain has to already be on that account. This repository does not contain Cloudflare credentials, and a deploy from CI will fail until they are provided there.

To check the package without publishing, run `npx wrangler deploy --dry-run`. It reads `dist/` and exits before upload. `npm run build` is the check that does not need Wrangler at all.

## Limitations

- Potrace posterises flat colours. Photographs stay usable as posters, not as hand-drawn reconstructions.
- Tracing runs on the main thread. A large trace size, or a long batch, will pause the page until each image finishes. Batch traces are one at a time, and moving a control retraces the image you are looking at. **Retrace all** updates the rest.
- The longest edge is capped at 2000 px.
- A colour trace with a transparent background removes one posterised background colour. A foreground shape that quantises to that same colour is removed with it.
- GIF, AVIF, and SVG are not accepted as input.
- The random turn policy is not stable between traces.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities through [GitHub Security Advisories](https://github.com/Hum2a/PNGtoSVG/security/advisories/new). Details are in [SECURITY.md](SECURITY.md).

## Licence

The application source in this repository is [MIT](LICENSE) © 2026 Humza Butt.

The tracing engine is not MIT. [`esm-potrace-wasm`](https://github.com/tomayac/esm-potrace-wasm) is GPL-2.0 because it contains [Potrace](https://potrace.sourceforge.net/) by Peter Selinger, which is GPL-2.0. A built copy of this site includes that program. If you distribute the built site or a modified tracer, follow GPL-2.0 for the Potrace portion. Outfit and Fraunces are used under the SIL Open Font License.

## Contact

Humza Butt — [GitHub @Hum2a](https://github.com/Hum2a)

## Acknowledgements

- [Potrace](https://potrace.sourceforge.net/) by Peter Selinger
- [esm-potrace-wasm](https://github.com/tomayac/esm-potrace-wasm) by Thomas Steiner
- [fflate](https://github.com/101arrowz/fflate)
