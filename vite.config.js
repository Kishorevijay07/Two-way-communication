import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    proxy: {
      // Preserve the browser-facing Host so the server can validate Origin.
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
      '/ws': { target: 'ws://127.0.0.1:3001', ws: true, changeOrigin: false },
    },
  },
});
