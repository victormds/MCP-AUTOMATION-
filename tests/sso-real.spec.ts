import fs from 'fs';
import { expect, type Page } from '@playwright/test';
import { maskedScreenshot, test } from '../fixtures/evidence';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { PortalPage } from '../pages/portal.page';
import { DeviceValidationPage } from '../pages/device-validation.page';
import { authFile } from '../utils/auth';
import { PAGE_LOAD_TIMEOUT } from '../utils/env';
import { blocked, expectedFailure, observation } from '../utils/results';
import { tagsFor } from '../utils/tags';

// SSO cases with the REAL test account (correct password only, so no failed
// attempt counts towards the lock after 3). The other SSO cases, with a
// made-up user, are in sso.spec.ts.
//
// The real password is typed here: no trace (a trace records typed values)
// and no video, for the whole file. Screenshots cover the credential fields.
test.use({ trace: 'off', video: 'off' });

// Real-account logins run one at a time: several logins of the same user at
// once make the SSO slow (seen in full runs).
test.describe.configure({ mode: 'serial' });

const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';

/** A context that keeps only the trusted-device id (no session), so a real login needs no SMS. */
async function deviceOnlyContext(page: Page) {
  test.skip(!fs.existsSync(authFile), 'No saved session: run "npm run auth" first (a new device would ask for an SMS code).');
  const saved = JSON.parse(fs.readFileSync(authFile, 'utf8'));
  return page.context().browser()!.newContext({ storageState: { cookies: [], origins: saved.origins } });
}

test.describe('SSO - with the real account', () => {
  test('LOGIN-021 - After login the SSO does not send the user to a foreign site', tagsFor('LOGIN-021'), async ({ page }) => {
    test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');
    // Correct password only: no failed attempt on the real account.
    const context = await deviceOnlyContext(page);
    const p = await context.newPage();
    // The foreign site is answered locally: nothing ever reaches it.
    let reachedForeign = '';
    await context.route(/^https?:\/\/evil\.example\.com\//, (route) => {
      reachedForeign = route.request().url().replace(/([?#&](code|token|access_token|jwt)=)[^&#]+/gi, '$1<hidden>');
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>foreign</h1>' });
    });
    try {
      const l = new LoginPage(p);
      await p.goto(LoginPage.path.replace(/redirectUri=[^#&]+/, 'redirectUri=https:%2F%2Fevil.example.com%2F'));
      await l.login(username, password);
      await p.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
      // Wait until the SSO decided: left the login page, reached the foreign
      // site, or showed a message on the login page.
      await expect
        .poll(async () => reachedForeign !== '' || !/\/login/.test(new URL(p.url()).pathname) || (await p.getByText(/incorrect|inválid|no permitid|error/i).first().isVisible()), {
          timeout: PAGE_LOAD_TIMEOUT,
        })
        .toBe(true)
        .catch(() => {});
      if (reachedForeign) observation(`The SSO redirected to the foreign site: ${reachedForeign}`);
      expect(reachedForeign, 'no redirect to a site that is not Claro (open redirect)').toBe('');
      expect(new URL(p.url()).hostname, 'stays on a Claro site').toMatch(/(^|\.)claro\.com\.do$/);
    } finally {
      // Screenshot of this test's own tab, with the credential fields covered.
      await maskedScreenshot(p, test.info(), 'login tab');
      await context.close();
    }
  });

  test('LOGIN-022 - After logout the old session cannot be used again', tagsFor('LOGIN-022'), async ({ page }) => {
    test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');
    const context = await deviceOnlyContext(page);
    const p = await context.newPage();
    let reuse: Awaited<ReturnType<typeof deviceOnlyContext>> | undefined;
    try {
      const l = new LoginPage(p);
      await l.goto();
      await l.login(username, password);
      // After login the SSO may stop on its portal page ("Mi Claro" has to be
      // chosen) or, on an untrusted device, ask for an SMS code.
      await p.waitForURL((u) => HomePage.url.test(u.href) || PortalPage.url.test(u.href) || DeviceValidationPage.url.test(u.href), { timeout: PAGE_LOAD_TIMEOUT });
      let app = p;
      if (PortalPage.url.test(p.url())) {
        app = await new PortalPage(p).openMiClaro();
        await app.waitForURL((u) => HomePage.url.test(u.href) || DeviceValidationPage.url.test(u.href), { timeout: PAGE_LOAD_TIMEOUT });
      }
      if (DeviceValidationPage.url.test(app.url())) blocked('Mi Claro asks for an SMS code on this device: run "npm run auth" again.');
      const before = await context.storageState(); // the session as it was before logging out
      const home = new HomePage(app);
      await home.waitForDashboard();
      await home.openUserMenu();
      await home.logoutLink.click();
      await app.waitForURL(HomePage.loginUrl, { timeout: PAGE_LOAD_TIMEOUT });

      // A copy of the old cookies must not open the account any more.
      reuse = await context.browser()!.newContext({ storageState: before });
      const q = await reuse.newPage();
      await q.goto(HomePage.address).catch(() => {});
      const reopened = await q.locator('h4.card-title').waitFor({ timeout: 20_000 }).then(() => true, () => false);
      expectedFailure('D-17');
      expect(reopened, 'the copied session no longer opens the account').toBe(false);
      await expect.poll(() => q.url(), { timeout: PAGE_LOAD_TIMEOUT }).toMatch(HomePage.loginUrl);
    } finally {
      await maskedScreenshot(p, test.info(), 'login tab');
      await reuse?.close();
      await context.close();
    }
  });
});
