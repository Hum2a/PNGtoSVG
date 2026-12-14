import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
  server: {
    host: '0.0.0.0',
    port: 4173,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  // Tests import the workspace package from source so `npm test` works on a
  // fresh checkout, before `npm run build` has produced its dist. The site
  // build still consumes the built package.
  resolve:
    mode === 'test'
      ? {
          alias: {
            'pngtosvg.js': fileURLToPath(
              new URL('./packages/pngtosvg.js/src/browser.ts', import.meta.url),
            ),
          },
        }
      : undefined,
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'packages/**/*.test.ts'],
  },
}))
