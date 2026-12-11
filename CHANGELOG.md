# Changelog

All notable changes to PNGtoSVG are recorded here. The project has no tagged releases. Dates are the dates the work landed on `master`.

## Unreleased

- The tracer is the MIT package `pngtosvg.js` (`packages/pngtosvg.js`). The site imports it. Potrace is not shipped.
- `npx pngtosvg.js` traces one file or a glob. GitHub Actions runs tests on pull requests. The Release workflow publishes `pngtosvg.js`, with provenance, when someone runs it.
- Replaced the Angular UI and Express API with an in-browser tracer. Images are not uploaded.
- PNG, JPG, and WebP input by file picker, drag-and-drop, or paste.
- Side-by-side and compare previews, with pan and zoom.
- Tracing controls: threshold, turd size, smoothing, curve optimisation, invert, ink colour, posterise, and transparent or solid background.
- Download, copy, output size, and a zip for a batch.
- Light and dark theme.
- Cloudflare Worker config for https://pngtosvg.humza.website. Build output is `dist/`.

## 2026-12-08

- Repository documentation aligned with the code, MIT licence file, and GitHub community files.

## 2025-03-21

- Added the project README.

## 2025-01-22

- Adjusted the production build of the original Angular app.
- Added a static-host redirect so that app could be served as a single page.
- Restored the previous layout after those build updates.

## 2025-01-05

- Initial commit: Angular 19 frontend, Express API, and Potrace conversion on `POST /convert`.
