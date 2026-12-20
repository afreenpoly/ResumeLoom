import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  optimizeDeps: { include: ['fflate', 'fast-xml-parser', 'pdfjs-dist'] },
  plugins: [react(), tailwind()],
  worker: { format: 'es' },
})
