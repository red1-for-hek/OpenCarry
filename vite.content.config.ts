import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      name: 'OpenCarryContent',
      entry: fileURLToPath(new URL('./src/content/main.ts', import.meta.url)),
      formats: ['iife'],
      fileName: () => 'content.js'
    }
  }
});
