# PNGtoSVG

Turn a PNG into a scalable SVG in the browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Angular](https://img.shields.io/badge/Angular-19-dd0031?logo=angular&logoColor=white)](https://angular.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

PNGtoSVG is a small full-stack app: an Angular interface uploads a PNG, and an Express API traces it with [Potrace](https://potrace.sourceforge.net/) and returns SVG. You can preview the result and copy the markup.

There is no hosted demo in this repository. Run it locally with the steps below.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [How conversion works](#how-conversion-works)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [Security](#security)
- [Licence](#licence)
- [Contact](#contact)

## Features

- Pick a PNG and send it to the converter
- Preview the traced SVG in the page
- Show or hide the SVG source
- Copy the SVG markup to the clipboard
- Short status messages after select, convert, and copy
- Dev-server proxy so the UI can call the API on the same origin

The upload control is a file picker. `ngx-file-drop` is listed in the frontend dependencies but is not wired into the upload component.

## Tech stack

| Area | What the app uses |
| --- | --- |
| Frontend | Angular 19, TypeScript, SCSS, RxJS |
| UI extras | Angular Material rose-red theme and Material icons are loaded. The converter screen is custom markup, not Material components. |
| Backend | Node.js, Express 4, Multer, CORS |
| Tracing | [`potrace`](https://www.npmjs.com/package/potrace) (`color: 'black'`) |
| Present but unused in `server.js` | `sharp` and `jimp` are installed. The `/convert` handler does not call them. |

The frontend is also set up for Angular SSR (`@angular/ssr`). Day-to-day development uses `ng serve`.

## Getting started

### Prerequisites

- Node.js 18 or later
- npm

### Install

```bash
git clone https://github.com/Hum2a/PNGtoSVG.git
cd PNGtoSVG

cd backend
npm install

cd ../frontend
npm install
```

### Environment

No environment variables are required. The API port is fixed at `3000` in `backend/server.js`. The Angular dev server proxies `/api` to `http://localhost:3000` and strips the `/api` prefix (`frontend/src/proxy.conf.json`).

Do not commit `.env` files. This app does not read one today.

### Run

Start the API:

```bash
cd backend
node server.js
```

The API listens on port 3000. In a second terminal:

```bash
cd frontend
npm start
```

Open [http://localhost:4200](http://localhost:4200), choose a PNG, and click **Convert to SVG**.

Uploaded files and generated SVGs are written under `backend/uploads/`. That directory is gitignored.

## Scripts

### Frontend (`frontend/`)

| Command | Purpose |
| --- | --- |
| `npm start` | Dev server on port 4200, with the API proxy |
| `npm run build` | Production build into `frontend/dist/frontend` |
| `npm run watch` | Development build in watch mode |
| `npm test` | Unit tests with Karma (needs a Chrome-compatible browser) |
| `npm run serve:ssr:frontend` | Serve a production SSR build (`node dist/frontend/server/server.mjs`) |
| `npx ng generate component <name>` | Scaffold a component (see `frontend/README.md`) |

`ng e2e` is the Angular CLI placeholder. No end-to-end runner is configured.

### Backend (`backend/`)

| Command | Purpose |
| --- | --- |
| `node server.js` | Start the converter API |
| `npx nodemon server.js` | Restart the API when `server.js` changes (`nodemon` is a dev dependency; there is no npm script for it) |

`npm test` in `backend/` is a stub and exits with an error.

## Project structure

```
.
├── backend/
│   ├── server.js          # Express app: POST /convert
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── app.component.*
│   │   │   └── features/file-upload/   # Picker, preview, copy
│   │   ├── proxy.conf.json             # /api → localhost:3000
│   │   ├── server.ts                   # SSR server
│   │   └── _redirects                  # SPA fallback for static hosts
│   ├── angular.json
│   └── package.json
├── LICENSE
└── README.md
```

`uploads/` is created at runtime next to the backend and is not part of the tree you clone.

## How conversion works

1. The file input stores the chosen file.
2. **Convert to SVG** posts it as multipart field `image` to `POST /api/convert`.
3. The dev proxy rewrites that to `POST /convert` on the Express server.
4. Multer saves the PNG under `uploads/`.
5. Potrace traces the bitmap to black SVG. The handler responds with `image/svg+xml` and also writes a copy under `uploads/`.
6. The page renders the SVG, and can show or copy the source.

A failed trace returns HTTP 500 and `{ "error": "Conversion failed" }`. The UI shows a short error message.

Potrace works best on high-contrast artwork (logos, icons, line drawings). Photographs become large, noisy paths.

## Deployment

This repository does not define a production host, domain, or process manager.

- Run the API as a long-lived Node process and keep `uploads/` writable. The filesystem on many hosts is ephemeral, so treat `uploads/` as scratch space.
- Serve the Angular app so browser calls to `/api/*` reach the API with the `/api` prefix removed (the same rewrite as `proxy.conf.json`). The page calls a relative `/api/convert` URL.
- `frontend/src/_redirects` (`/* /index.html 200`) is a static-host fallback (for example Netlify) so client routes resolve. It does not start the API.
- A production `npm run build` emits a server bundle. `npm run serve:ssr:frontend` expects that build to exist first. The SSR server is separate from `backend/server.js`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities through [GitHub Security Advisories](https://github.com/Hum2a/PNGtoSVG/security/advisories/new) for this repository. Details are in [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © 2026 Humza Butt

## Contact

Humza Butt — [GitHub @Hum2a](https://github.com/Hum2a)

## Acknowledgements

- [node-potrace](https://github.com/tooolbox/node-potrace) for bitmap tracing
- [Angular](https://angular.dev/) and [Express](https://expressjs.com/)
