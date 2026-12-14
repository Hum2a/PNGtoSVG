# PNGtoSVG

Turn a PNG, JPG, or WebP into an SVG in the browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Live site: [https://pngtosvg.humza.website](https://pngtosvg.humza.website)

PNGtoSVG traces bitmaps in the browser with [`pngtosvg.js`](packages/pngtosvg.js). The image never leaves the device. The site is a static-assets Cloudflare Worker, so there is no Node server to host. The same package traces files from the command line.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [How conversion works](#how-conversion-works)
- [Deployment](#deployment)
- [Releasing](#releasing)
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
- Several images at once, with per-file trace progress and a cancel button, then a zip of the SVGs
- Light and dark theme, and a layout that works on a phone

## Tech stack

| Area | What the app uses |
| --- | --- |
| UI | Vite, TypeScript, and CSS. No framework. |
| Tracing | [`pngtosvg.js`](packages/pngtosvg.js), which uses [`@homotope/engine`](https://www.npmjs.com/package/@homotope/engine) (MIT) |
| Zip | [`fflate`](https://github.com/101arrowz/fflate) |
| Hosting | Cloudflare Workers static assets (`wrangler.jsonc`) |

The first version of this repo was an Angular 19 interface and an Express API. Images were uploaded and traced with the Node `potrace` package. That server cannot run on a static Worker, and the page did not expose Potrace’s controls. Both were replaced by the in-browser app.

## Getting started

### Prerequisites

- Node.js 22.18 or later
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
├── index.html                 # Page shell
├── public/                    # Favicon and the sample image
├── src/                       # The page
├── packages/pngtosvg.js/      # The published tracer and CLI
├── wrangler.jsonc             # Worker name, assets, route, observability
├── package.json
└── LICENSE
```

`npm run build` writes the deployable site to `dist/`. That directory is gitignored.

## How conversion works

1. The browser decodes the file and draws it at the trace size (256–2000 px on the longest edge).
2. A module Web Worker (`src/trace-worker.ts`) reads the pixels with an `OffscreenCanvas` and calls `trace` from `pngtosvg.js` with the controls, posting progress back per image. **Cancel trace** stops the running trace, and moving a control cancels the stale trace and retraces after a short debounce. If module workers or `OffscreenCanvas` are unavailable, the same tracing code runs on the main thread instead.
3. Monochrome mode thresholds luminance. Colour mode posterises. A transparent background drops the paper colour. The package returns the SVG and the path list.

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

## Releasing

`pngtosvg.js` is published from GitHub Actions, not from a laptop. On GitHub, open **Actions**, choose **Release**, and run the workflow. Pick `patch`, `minor`, or `major` (the default is `patch`). Leave **dry run** off to publish. A dry run installs, tests, lints, builds, and bumps the version in the runner only.

The workflow checks out `master`, bumps `packages/pngtosvg.js`, publishes that package to npm with provenance, pushes the version commit and `v` tag to `master`, and opens a GitHub Release with generated notes.

One-time setup on npmjs.com, before the first publish: open the package **Settings**, then **Trusted publisher**, then **GitHub Actions**. Owner `Hum2a`, repository `PNGtoSVG`, workflow filename `release.yml`. Leave the environment empty. No npm token is required. A repository secret named `NPM_TOKEN` is only a fallback for the period before that trusted publisher exists.

## Limitations

- Colour mode posterises flat colours. Photographs stay usable as posters, not as hand-drawn reconstructions.
- Tracing runs in a Web Worker, so the page stays responsive; the fallback for browsers without module workers or `OffscreenCanvas` traces on the main thread and can pause the page. Batch traces are one at a time (each file shows its own progress), and moving a control retraces the image you are looking at. **Retrace all** updates the rest. Progress is stage-based (reading pixels, tracing, done): the engine reports no finer progress inside a trace.
- The longest edge on the page is capped at 2000 px. The package allows up to 4096.
- A colour trace with a transparent background removes the posterised colour nearest the corners. A foreground shape that quantises to that same colour is removed with it.
- GIF, AVIF, and SVG are not accepted as input. The command line reads PNG and JPG. WebP is decoded in the browser.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities through [GitHub Security Advisories](https://github.com/Hum2a/PNGtoSVG/security/advisories/new). Details are in [SECURITY.md](SECURITY.md).

## Licence

The application source and [`pngtosvg.js`](packages/pngtosvg.js) are [MIT](LICENSE) © 2026 Humza Butt.

The tracer uses [`@homotope/engine`](https://www.npmjs.com/package/@homotope/engine), which is MIT, instead of Potrace. Potrace is GPL-2.0, and this site does not ship it. Outfit and Fraunces are used under the SIL Open Font License. Publishing `pngtosvg.js` is the [Releasing](#releasing) workflow. This repository does not publish it from a laptop.

## Contact

Humza Butt — [GitHub @Hum2a](https://github.com/Hum2a)

## Acknowledgements

- [@homotope/engine](https://www.npmjs.com/package/@homotope/engine)
- [fflate](https://github.com/101arrowz/fflate)
