import fs from 'fs';
import { test as setup, expect } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { DeviceValidationPage } from '../pages/device-validation.page';
import { PortalPage } from '../pages/portal.page';
import { authFile } from '../utils/auth';
import { ALL_TAGS } from '../utils/tags';
import { askSmsCode } from '../utils/sms-code-prompt';

const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';
const phone = process.env.CLARO_PHONE ?? '';

// How long the SMS code window waits for a person, and how many codes are tried.
const SMS_CODE_WAIT_MS = 5 * 60_000;
const SMS_CODE_ATTEMPTS = 3;

// Start from the saved session when there is one: it keeps the browser
// trusted, so Mi Claro does not ask for a new SMS code on every run.
// FRESH_LOGIN=1 (npm run login:fresh) starts like a new browser, to go through
// the device validation on purpose.
const fresh = process.env.FRESH_LOGIN === '1';
setup.use({ storageState: !fresh && fs.existsSync(authFile) ? authFile : { cookies: [], origins: [] } });

// Every group (smoke, critical...) needs the session: the setup carries every tag.
setup('Log in and save the authenticated session', ALL_TAGS, async ({ page }) => {
  setup.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');
  setup.setTimeout(SMS_CODE_ATTEMPTS * (SMS_CODE_WAIT_MS + 60_000));

  // Saved session still valid: the protected home page opens without a redirect.
  if (!fresh && fs.existsSync(authFile)) {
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

    // Only here, when Mi Claro does not let the session in straight away: a
    // window asks a person for the SMS code, the test types it and the run
    // goes on. A wrong code asks again, up to SMS_CODE_ATTEMPTS times.
    const phoneHint = `(***) ***-${phone.replace(/\D/g, '').slice(-4)}`;
    console.log(`\n>>> Mi Claro asks for device validation: an SMS code was sent to ${phoneHint}. Type it in the window that opened.\n`);
    let inside = false;
    for (let attempt = 1; attempt <= SMS_CODE_ATTEMPTS && !inside; attempt++) {
      const code = await askSmsCode({ phoneHint, attempt, timeoutMs: SMS_CODE_WAIT_MS });
      if (!code) throw new Error('No SMS code was typed (the window was cancelled, closed or timed out). Run again to get a new code.');
      await validation.enterCode(code);
      inside = await app.waitForURL(HomePage.url, { timeout: 30_000 }).then(() => true, () => false);
    }
    expect(inside, `Mi Claro accepted the SMS code within ${SMS_CODE_ATTEMPTS} attempts`).toBe(true);
  }

  expect(app.url()).toMatch(HomePage.url);
  await app.context().storageState({ path: authFile });
});
