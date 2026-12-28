import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5184 },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 },
});
