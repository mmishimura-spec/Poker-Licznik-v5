import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    browserName: 'chromium',
    launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --mode test',
    url: 'http://localhost:5173/tests/browser/harness.html',
    timeout: 15_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 2000 },
  },
});
