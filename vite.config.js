import { defineConfig } from 'vite';

// Relative base so the built site works at a domain root or any subpath.
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 47321, strictPort: true },
  preview: { host: '0.0.0.0', port: 47321, strictPort: true },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
  },
});
