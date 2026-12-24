import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('./src/background/main.ts', import.meta.url)),
      formats: ['es'],
      fileName: () => 'background.js'
    }
  }
});
