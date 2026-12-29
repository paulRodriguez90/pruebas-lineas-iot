import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4010', trace: 'retain-on-failure' },
  webServer: {
    command: 'node servidor/app.js',
    url: 'http://127.0.0.1:4010/salud',
    reuseExistingServer: true,
  },
});
