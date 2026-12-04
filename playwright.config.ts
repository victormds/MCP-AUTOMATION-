import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';
import { authFile } from './utils/auth';

dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true });

// Turn off the page text snapshot Playwright adds to failure reports
// (error-context.md): it includes the values typed into fields, the password among them.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: process.env.BASE_URL || 'https://usuario.claro.com.do',
    locale: 'es-DO',
    viewport: { width: 1366, height: 900 },
    // Failure screenshots are taken in tests/login.spec.ts with the credential
    // fields masked. Traces and videos are off because traces record the values
    // typed into fields, which would expose the password in the report.
    screenshot: 'off',
    trace: 'off',
    video: 'off',
  },

  projects: [
    // Logs in once (device validation included) and saves the session.
    // Run it with --headed the first time: a person types the SMS code.
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
    // Login page tests: they start without a session.
    {
      name: 'login',
      testMatch: /login\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
    // Tests that start already logged in, reusing the session saved by setup.
    {
      name: 'authenticated',
      testIgnore: [/login\.spec\.ts/, /auth\.setup\.ts/],
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1366, height: 900 },
        storageState: authFile,
      },
    },
  ],
});
