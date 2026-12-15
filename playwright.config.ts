import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 50000,
  expect: { timeout: 12000 },
  use: {
    launchOptions: {
      executablePath:
        process.env.CHROMIUM ||
        (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    },
    baseURL: 'http://127.0.0.1:4173/',
    locale: 'cs-CZ',
    viewport: { width: 1440, height: 920 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
  },
})
