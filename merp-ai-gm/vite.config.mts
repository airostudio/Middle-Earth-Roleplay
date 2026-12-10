import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The renderer (React UI) lives in ./ui and is served/bundled by Vite.
// Electron main/preload are compiled separately by tsc (tsconfig.electron.json).
export default defineConfig({
  root: 'ui',
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: { outDir: '../dist/ui', emptyOutDir: true },
});
