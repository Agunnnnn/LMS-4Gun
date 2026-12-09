import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // .env ada di root repo, bukan di folder frontend.
  envDir: '..',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
})
