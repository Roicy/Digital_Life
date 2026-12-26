import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxy = {
  '/socket.io': { target: 'http://127.0.0.1:8000', ws: true, changeOrigin: true },
}

export default defineConfig({
  plugins: [react()],
  build: { manifest: true },
  server: { proxy },
  preview: { proxy },
})
