import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Opened from the Telegram bot: app.html by everyone, admin.html by the owner.
    rollupOptions: { input: ['index.html', 'app.html', 'admin.html'] },
  },
})
