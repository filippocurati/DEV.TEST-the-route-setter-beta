import { defineConfig } from 'vite';

/** Porta del server di sviluppo e porta dell'API di Holds Splitter (§8 del piano). */
const frontendPort = 5174;
const backendPort = 5090;

export default defineConfig({
  server: {
    port: frontendPort,
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${backendPort}`,
    },
  },
  preview: {
    port: frontendPort,
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${backendPort}`,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // three.js (visualizzatore delle prese, fase 3) da solo supera i 500 kB minimizzati: soglia dell'avviso alzata.
    chunkSizeWarningLimit: 900,
  },
});
