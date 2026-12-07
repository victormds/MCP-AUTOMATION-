import { test as base, type Page, type TestInfo } from '@playwright/test';

/**
 * Evidence for the HTML report, for every test that uses the `page` fixture:
 *   - a screenshot at the end of the test, passed or failed, with the
 *     username and password fields covered (Playwright's own screenshot
 *     option cannot cover fields, so it is off in the config);
 *   - when the test fails: the browser console errors and the failed network
 *     requests (HTTP 4xx/5xx and requests that never got an answer), as text
 *     attachments. The trace and the video come from the config.
 *
 * The characters typed in the username field are also hidden on screen (CSS),
 * so videos do not show them; password fields already show dots.
 * Credentials never go into these attachments: request bodies are not
 * recorded, only method, status and URL.
 */

/** The login form's username and password fields, and any other password field. */
export const CREDENTIAL_FIELDS = [
  'input[type="password"]',
  'input[type="email"]',
  'input[placeholder*="usuario" i]',
  'input[placeholder*="contraseña" i]',
  'input[name*="user" i]',
  'input[name*="pass" i]',
  'input[autocomplete="username"]',
  'input[autocomplete*="password"]',
];

const HIDE_CREDENTIALS_CSS = `${CREDENTIAL_FIELDS.join(', ')} { -webkit-text-security: disc !important; }`;

/** Screenshot of the page with the credential fields covered. */
export async function maskedScreenshot(page: Page, testInfo: TestInfo, name = 'screenshot'): Promise<void> {
  if (page.isClosed()) return;
  const mask = CREDENTIAL_FIELDS.map((s) => page.locator(s));
  const body = await page.screenshot({ fullPage: true, mask, maskColor: '#1f2937', timeout: 15_000 }).catch(() => null);
  if (body) await testInfo.attach(name, { body, contentType: 'image/png' });
}

interface Evidence {
  console: string[];
  network: string[];
}

export const test = base.extend<{ evidence: Evidence }>({
  evidence: [
    async ({ page }, use, testInfo) => {
      const ev: Evidence = { console: [], network: [] };
      await page.addInitScript((css) => {
        const add = () => {
          const style = document.createElement('style');
          style.setAttribute('data-qa', 'hide-credentials');
          style.textContent = css;
          document.documentElement.appendChild(style);
        };
        if (document.documentElement) add();
        else document.addEventListener('DOMContentLoaded', add);
      }, HIDE_CREDENTIALS_CSS);
      page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning') ev.console.push(`[${m.type()}] ${m.text().split('\n')[0]}`);
      });
      page.on('pageerror', (e) => ev.console.push(`[uncaught] ${e.name}: ${e.message.split('\n')[0]}`));
      page.on('response', (r) => {
        if (r.status() >= 400) ev.network.push(`${r.status()} ${r.request().method()} ${r.url().split('?')[0]}`);
      });
      page.on('requestfailed', (r) => {
        const why = r.failure()?.errorText ?? 'failed';
        if (!/ERR_ABORTED/.test(why)) ev.network.push(`FAILED (${why}) ${r.method()} ${r.url().split('?')[0]}`);
      });

      await use(ev);

      await maskedScreenshot(page, testInfo, testInfo.status === testInfo.expectedStatus ? 'final screen' : 'screen at failure');
      if (testInfo.status !== testInfo.expectedStatus) {
        const lines = (title: string, list: string[]) => `${title} (${list.length})\n\n${[...new Set(list)].join('\n') || 'none'}\n`;
        await testInfo.attach('console errors', { body: lines('Browser console errors and warnings', ev.console), contentType: 'text/plain' });
        await testInfo.attach('network errors', { body: lines('Failed network requests (4xx/5xx or no answer)', ev.network), contentType: 'text/plain' });
      }
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
