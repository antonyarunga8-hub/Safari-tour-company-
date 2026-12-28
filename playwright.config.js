const { defineConfig } = require('@playwright/test');

// Runs against the emulators. `npm run test:e2e` starts them; with `npm run dev`
// already running, `npx playwright test` reuses it (and resets the demo data).
module.exports = defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/setup.js',
  workers: 1, // tests share one database
  timeout: 120000, // the first call to each function starts it, which is slow
  expect: { timeout: 30000 },
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:5200',
    // Installed Chrome locally; the bundled Chromium in CI.
    channel: process.env.CI ? undefined : 'chrome',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
