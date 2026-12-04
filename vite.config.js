import { defineConfig } from 'vite';

// Relative base. GitHub Pages project sites (https://<user>.github.io/<repo>/)
// and any other subpath resolve ./assets and ./models without a hardcoded prefix.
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
