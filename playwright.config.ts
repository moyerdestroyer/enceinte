import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['tests/**/*.spec.ts'],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  projects: [
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /(host-themes|lettering-(typography|groups)|reader-(progress|modes|inspector|transitions|audit))\.spec\.ts$/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Behavioral coverage only: pixel baselines stay Chromium-owned so an
    // intentional visual change never needs dual-engine snapshot review.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: '**/visual/**' },
  ],
  webServer: [
    // Never reuse servers: a stale dev server or pre-bundle cache once served
    // outdated builds and baselines during the M0 spike. Fresh servers are cheap.
    { command: 'npm run preview', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
    { command: 'npx vite --config fixtures/vite.config.ts', url: 'http://127.0.0.1:4175', reuseExistingServer: false },
  ],
});
