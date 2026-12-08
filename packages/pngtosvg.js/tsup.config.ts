import { defineConfig } from 'tsup'

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      browser: 'src/browser.ts',
      'node-decode': 'src/node-decode.ts',
    },
    format: ['esm', 'cjs'],
    dts: { entry: { index: 'src/index.ts', browser: 'src/browser.ts' } },
    splitting: false,
    sourcemap: true,
    clean: true,
    target: 'es2022',
    outDir: 'dist',
    esbuildOptions(options) {
      options.external = [...(options.external ?? []), './node-decode.js']
    },
  },
  {
    entry: { cli: 'src/cli.ts' },
    format: ['esm'],
    dts: false,
    splitting: false,
    sourcemap: true,
    target: 'es2022',
    outDir: 'dist',
    banner: { js: '#!/usr/bin/env node' },
  },
])
