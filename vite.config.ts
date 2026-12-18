import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        monographs: resolve(__dirname, 'monographs.html'),
        video: resolve(__dirname, 'video.html'),
      },
    },
  },
});
