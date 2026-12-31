import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // Lifecycle tests must not be interrupted by a library rebuild's HMR navigation.
  server: { host: '127.0.0.1', port: 4175, strictPort: true, hmr: false },
  // Serve the workspace library straight from dist so rebuilds are never masked
  // by a stale pre-bundle cache.
  optimizeDeps: { exclude: ['enceinte'] },
});
