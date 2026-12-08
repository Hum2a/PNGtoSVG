# Contributing to PNGtoSVG

Thanks for helping improve the PNG to SVG converter. The app is a Vite site in this repository. Tracing runs in the browser with Potrace compiled to WebAssembly. There is no API server.

## Before you start

- Open an issue for anything beyond a typo or a tiny doc fix, so the change can be discussed first.
- Read the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

You need Node.js 20 or later and npm. No environment variables are required.

```bash
git clone https://github.com/Hum2a/PNGtoSVG.git
cd PNGtoSVG
npm install
npm run dev
```

The UI is at http://localhost:4173.

## What to change

- Keep tracing in the browser. Do not send images to a server.
- The public behaviour is the page itself: file input, paste, drop, the controls in `src/settings.ts`, and SVG download. There is no `POST /convert` endpoint anymore.
- Do not commit `node_modules/`, `dist/`, `.wrangler/`, or secrets.
- `esm-potrace-wasm` is GPL-2.0. Do not replace the MIT `LICENSE` file with the Potrace licence. Do mention Potrace’s licence if you change how the tracer is shipped.

## Checks

```bash
npm test
npm run lint
npm run build
```

`npm run build` typechecks and writes `dist/`.

## Pull requests

1. Branch from `master`.
2. Keep the diff focused.
3. Describe what changed and how you tried it. For a tracing change, say which image you used and what the SVG did.
4. Fill in the pull request template.

Humza Butt ([@Hum2a](https://github.com/Hum2a)) reviews changes. See [SUPPORT.md](SUPPORT.md) if you need help rather than a code change.
