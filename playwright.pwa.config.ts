import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/pwa',
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  },
  webServer: {
    command: 'node tests/pwa/serve.mjs',
    url: 'http://localhost:5173/manifest.webmanifest',
    timeout: 15000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 2000 },
  },
});
