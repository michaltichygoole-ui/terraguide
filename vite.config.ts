import { defineConfig } from 'vitest/config'
import preact from '@preact/preset-vite'
export default defineConfig({
  base: process.env.BASE_PATH || './',
  plugins: [preact()],
  test: { include: ['tests/**/*.test.ts'] },
  build: { chunkSizeWarningLimit: 1300 },
})
