# Changelog

All notable changes to PNGtoSVG are recorded here. The project has no tagged releases; entries follow the commit history on `master`. Dates are the commit dates.

## Unreleased

- Repository documentation: README aligned with the code, MIT licence file, and GitHub community files.

## 2025-03-21

- Added the project README.

## 2025-01-22

- Adjusted the production build.
- Added `frontend/src/_redirects` so static hosts can serve the app as a single page.
- Restored the previous layout after those build updates.

## 2025-01-05

- Initial commit: Angular 19 frontend, Express API, and Potrace conversion on `POST /convert`.
- Converter UI: file picker, SVG preview, and show/copy source.
- Dev-server proxy from `/api` to the API on port 3000.
