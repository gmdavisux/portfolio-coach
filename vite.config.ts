import { defineConfig } from 'vite';

// base './' so the built app works from any GitHub Pages sub-path or a local folder.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', emptyOutDir: true },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
