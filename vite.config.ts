import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Pages of shared clips are made by the API.
  server: { proxy: { '/k/': 'http://localhost:4000' } },
  build: {
    // Opened from the Telegram bot: app.html by everyone, admin.html by the owner.
    rollupOptions: { input: ['index.html', 'app.html', 'admin.html'] },
  },
})
