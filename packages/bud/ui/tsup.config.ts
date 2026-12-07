import { vanillaExtractPlugin } from '@vanilla-extract/esbuild-plugin';
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  outDir: 'dist/runtime',
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  banner: { js: "'use client';" },
  esbuildPlugins: [
    vanillaExtractPlugin({
      identifiers: ({ debugId, hash }) => `bud_ui_${debugId ?? 'style'}_${hash}`,
    }),
  ],
});
