import { expect } from '@playwright/test';
import { test } from '../fixtures/evidence';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { DeviceValidationPage } from '../pages/device-validation.page';
import { tagsFor } from '../utils/tags';

// Login with the REAL test account (correct password only). The real password
// is typed here: no trace (a trace records typed values) and no video, for the
// whole file. The final screenshot covers the credential fields.
test.use({ trace: 'off', video: 'off' });

const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';

test.describe('Login - Mi Claro (real account)', () => {
  let loginPage: LoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    await loginPage.goto();
  });

  // On failure, empty the credential fields before Playwright saves its text
  // snapshot of the page (error-context.md).
  test.afterEach(async ({ page }, testInfo) => {
    void page;
    if (testInfo.status === testInfo.expectedStatus) return;
    for (const field of [loginPage.usernameInput, loginPage.passwordInput]) {
      if (await field.isVisible().catch(() => false)) await field.clear().catch(() => {});
    }
  });

  test('LOGIN-003 - Login with valid credentials opens Mi Claro', tagsFor('LOGIN-003'), async ({ page }) => {
    test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');

    await loginPage.login(username, password);

    // This test starts in a new browser, which Mi Claro does not trust yet, so a
    // valid login lands on the device validation page (SMS code) instead of the
    // home page. Both are protected Mi Claro routes. The SMS step is covered by
    // tests/auth.setup.ts.
    // waitForURL rather than expect(page).toHaveURL(): a failing page-level matcher
    // writes a snapshot of the whole page, typed password included, to the report.
    const afterLogin = (url: URL) => HomePage.url.test(url.href) || DeviceValidationPage.url.test(url.href);
    await page.waitForURL(afterLogin, { timeout: 30_000 });
    await expect(loginPage.heading).toBeHidden();

    if (DeviceValidationPage.url.test(page.url())) {
      const validation = new DeviceValidationPage(page);
      await expect(validation.serviceTypeText).toBeVisible();
      await expect(validation.selectServiceTypeButton).toBeDisabled();
    }
    // Still on a protected route a moment later shows the session is valid.
    expect(afterLogin(new URL(page.url()))).toBe(true);
  });
});
