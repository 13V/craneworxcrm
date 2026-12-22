import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ base: './', plugins: [react()], build: { rollupOptions: { input: ['index.html', 'q.html'] }, assetsInlineLimit: (file) => (file.endsWith('.woff2') ? true : false), chunkSizeWarningLimit: 2000 } })
