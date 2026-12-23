import { defineConfig, devices } from '@playwright/test';
import path from 'path';
import { authFile } from './utils/auth';
import { PAGE_LOAD_TIMEOUT, SSO_URL } from './utils/env'; // also loads .env
import fs from 'fs';

const firefoxCanStart =
  process.platform !== 'win32' || fs.existsSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'msvcp140_1.dll'));

// Turn off the page text snapshot Playwright adds to failure reports
// (error-context.md): it includes the values typed into fields, the password among them.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry for the slowness of the production backend; the summary shows
  // such cases apart ("Passed on retry"), so nothing is hidden.
  retries: 1,
  // Per test. Room for a few page loads of up to PAGE_LOAD_TIMEOUT each.
  timeout: Math.max(120_000, 3 * PAGE_LOAD_TIMEOUT),
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }], ['./reporters/summary-reporter.ts', { outputFile: 'reports/summary.md' }]],

  use: {
    baseURL: SSO_URL,
    locale: 'es-DO',
    viewport: { width: 1366, height: 900 },
    // Page loads and clicks wait at most PAGE_LOAD_TIMEOUT (.env, default 30 s)
    // and go on as soon as the page is ready. Without a limit, a click on an
    // element that never appears waits until the whole test times out.
    navigationTimeout: PAGE_LOAD_TIMEOUT,
    actionTimeout: PAGE_LOAD_TIMEOUT,
    // Evidence in the HTML report (npx playwright show-report):
    //   - every test: its steps, and a screenshot at the end with the
    //     username and password fields covered (fixtures/evidence.ts; the
    //     built-in screenshot option cannot cover fields, so it is off);
    //   - a failed test also keeps its trace (steps, DOM, network), its video
    //     and its console and network errors.
    // Where the real password is typed (setup, LOGIN-003, LOGIN-005,
    // LOGIN-021, LOGIN-022) trace and video are off: a trace records typed
    // values. npm run check:secrets confirms no report contains the password.
    screenshot: 'off',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    // Logs in once (device validation included) and saves the session.
    // When Mi Claro asks for device validation, a window asks for the SMS code.
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      // The real password is typed: no trace, no video.
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 }, trace: 'off', video: 'off' },
    },
    // Login page and SSO tests: they start without a session. They type a
    // made-up user; the cases with the real account turn trace and video off.
    {
      name: 'login',
      testMatch: /(login|sso|register)(-real)?\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
    // Tests that start already logged in, reusing the session saved by setup.
    {
      name: 'authenticated',
      testIgnore: [/(login|sso|register)(-real)?\.spec\.ts/, /auth\.setup\.ts/, /[\\/]mocked[\\/]/, /[\\/]cross-browser[\\/]/, /[\\/]clarobot[\\/]/],
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1366, height: 900 },
        storageState: authFile,
        // Traces and videos hold the session cookies and account data: they stay
        // in test-results/ and playwright-report/, both ignored by git.
      },
    },
    // Cross-browser smoke: the same session in Firefox and WebKit (Safari engine).
    {
      name: 'firefox',
      testMatch: /cross-browser[\\/]firefox\.spec\.ts/,
      dependencies: ['setup'],
      // Without the Visual C++ runtime (Windows) Firefox cannot start: the case
      // then only reports itself as blocked and needs no browser.
      use: firefoxCanStart
        ? { ...devices['Desktop Firefox'], viewport: { width: 1366, height: 900 }, storageState: authFile }
        : { ...devices['Desktop Chrome'] },
    },
    {
      name: 'webkit',
      testMatch: /cross-browser[\\/]webkit\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Safari'], viewport: { width: 1366, height: 900 }, storageState: authFile },
    },
    // ClaroBot, the Aivo chat of the public Claro site: no login, no session.
    {
      name: 'clarobot',
      testMatch: /[\\/]clarobot[\\/].*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
    // Scenarios the account cannot provide, with the API responses partly
    // mocked (fixtures/mocks.ts). Logged in like "authenticated".
    {
      name: 'mocked',
      testMatch: /[\\/]mocked[\\/].*\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1366, height: 900 },
        storageState: authFile,
      },
    },
  ],
});
