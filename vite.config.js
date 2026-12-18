import { defineConfig } from 'vite';

// base './' = rutas relativas: el mismo dist/ sirve en Vercel, en GitHub Pages (subcarpeta) o abriéndolo en local
export default defineConfig({
  base: './',
  server: { host: true },
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
});
