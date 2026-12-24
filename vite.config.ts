import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // admin.html is the owner's panel, opened from the Telegram bot.
    rollupOptions: { input: ['index.html', 'admin.html'] },
  },
})
