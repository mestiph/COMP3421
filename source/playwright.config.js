const { defineConfig } = require('@playwright/test');
const fs = require('node:fs');
const useChrome = process.platform === 'win32' &&
  fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe');

module.exports = defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 35_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    channel: useChrome ? 'chrome' : undefined,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  }
});
