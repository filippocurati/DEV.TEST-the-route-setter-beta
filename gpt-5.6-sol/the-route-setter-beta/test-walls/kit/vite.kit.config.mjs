// Config Vite usata SOLO dal kit: stessi sorgenti del frontend, ma cache per-root (nessuna scrittura
// concorrente in source/frontend/node_modules/.vite quando piu stack girano in parallelo).
const env = process.env;

export default {
  root: env.TRS_FRONTEND_DIR,
  cacheDir: env.TRS_VITE_CACHE_DIR,
  clearScreen: false,
  server: {
    proxy: { '/api': `http://127.0.0.1:${env.TRS_BACKEND_PORT}` },
  },
};
