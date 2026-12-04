import fs from 'fs';
import { test as setup, expect } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { DeviceValidationPage } from '../pages/device-validation.page';
import { PortalPage } from '../pages/portal.page';
import { authFile } from '../utils/auth';
import { ALL_TAGS } from '../utils/tags';

const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';
const phone = process.env.CLARO_PHONE ?? '';

// How long to wait for a person to type the SMS code in the browser window.
const SMS_CODE_WAIT_MS = 5 * 60_000;

// Start from the saved session when there is one: it keeps the browser
// trusted, so Mi Claro does not ask for a new SMS code on every run.
setup.use({ storageState: fs.existsSync(authFile) ? authFile : { cookies: [], origins: [] } });

// Every group (smoke, critical...) needs the session: the setup carries every tag.
setup('Log in and save the authenticated session', ALL_TAGS, async ({ page }) => {
  setup.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');
  setup.setTimeout(SMS_CODE_WAIT_MS + 60_000);

  // Saved session still valid: the protected home page opens without a redirect.
  if (fs.existsSync(authFile)) {
    await page.goto(HomePage.address);
    const stillLoggedIn = await page
      .waitForURL(HomePage.loginUrl, { timeout: 10_000 })
      .then(() => false, () => HomePage.url.test(page.url()));
    if (stillLoggedIn) {
      await page.context().storageState({ path: authFile });
      return;
    }
  }

  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.login(username, password);

  // After login the SSO opens Mi Claro (home page or, on an untrusted browser,
  // the device validation page), or stays on its portal page, where "Mi Claro"
  // has to be chosen (this happens when the browser had expired-session cookies).
  const isMiClaro = (href: string) => HomePage.url.test(href) || DeviceValidationPage.url.test(href);
  await page.waitForURL((url) => isMiClaro(url.href) || PortalPage.url.test(url.href), { timeout: 30_000 });

  let app = page;
  if (PortalPage.url.test(page.url())) {
    const portal = new PortalPage(page);
    await expect(portal.miClaroLink).toBeVisible();
    app = await portal.openMiClaro();
    await app.waitForURL((url) => isMiClaro(url.href), { timeout: 30_000 });
  }

  if (DeviceValidationPage.url.test(app.url())) {
    expect(phone, 'CLARO_PHONE must be set in .env for device validation').not.toBe('');
    const validation = new DeviceValidationPage(app);
    await validation.chooseServiceType('Móvil');
    await validation.sendCodeTo(phone);

    console.log(
      '\n>>> An SMS code was sent to the phone. Type it in the browser window ' +
        `(waiting up to ${SMS_CODE_WAIT_MS / 60_000} minutes).\n`,
    );
    await app.waitForURL(HomePage.url, { timeout: SMS_CODE_WAIT_MS });
  }

  expect(app.url()).toMatch(HomePage.url);
  await app.context().storageState({ path: authFile });
});
