import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 8910,
    strictPort: true,
  },
  build: {
    // Output directly into backend/public so Express can serve it
    outDir: '../backend/public',
    emptyOutDir: true,
  },
})
