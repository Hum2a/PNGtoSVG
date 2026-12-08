# Contributing to PNGtoSVG

Thanks for helping improve the PNG to SVG converter. The app is small: an Angular UI in `frontend/` and an Express API in `backend/`.

## Before you start

- Open an issue for anything beyond a typo or a tiny doc fix, so the change can be discussed first.
- Read the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

You need Node.js 18 or later and npm. No environment variables are required.

```bash
git clone https://github.com/Hum2a/PNGtoSVG.git
cd PNGtoSVG

cd backend && npm install
cd ../frontend && npm install
```

In one terminal, from `backend/`:

```bash
node server.js
```

In another, from `frontend/`:

```bash
npm start
```

The UI is at http://localhost:4200 and calls `POST /api/convert`, which the dev proxy forwards to http://localhost:3000/convert.

## What to change

- Match the behaviour you see in `backend/server.js` and `frontend/src/app/features/file-upload/`.
- Keep the public API stable unless the issue says otherwise: `POST /convert` with multipart field `image`, SVG body on success.
- Do not commit `node_modules/`, `dist/`, `uploads/`, or secrets.
- Prefer the existing stack. `sharp` and `jimp` are installed but unused; do not build new behaviour on them without saying so in the pull request.

## Checks

From `frontend/`:

```bash
npm test
npm run build
```

Karma needs a browser that the Chrome launcher can start. The backend has no test suite (`npm test` there is a placeholder).

## Pull requests

1. Branch from `master`.
2. Keep the diff focused.
3. Describe what changed and how you tried it (a PNG that traces cleanly, and one that should fail, if you touched conversion).
4. Fill in the pull request template.

Humza Butt ([@Hum2a](https://github.com/Hum2a)) reviews changes. See [SUPPORT.md](SUPPORT.md) if you need help rather than a code change.
