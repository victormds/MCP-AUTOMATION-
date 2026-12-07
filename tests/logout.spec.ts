import fs from 'fs';
import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { authFile } from '../utils/auth';
import { tagsFor } from '../utils/tags';
import { maskedScreenshot } from '../fixtures/evidence';

const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';

// This test types the password: no trace or screenshot, which would record it.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('LOGIN-005 - "Cerrar sesión" ends the session and goes back to the login page', tagsFor('LOGIN-005'), async ({ browser }) => {
  test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');

  // Log in with a session of its own, so logging out does not end the session
  // the other tests share. Only localStorage is kept from the saved state: it
  // holds the trusted-device id, so Mi Claro does not ask for an SMS code.
  const saved = JSON.parse(fs.readFileSync(authFile, 'utf8'));
  const context = await browser.newContext({ storageState: { cookies: [], origins: saved.origins } });
  const page = await context.newPage();

  try {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(username, password);
    await page.waitForURL(HomePage.url, { timeout: 30_000 });

    const home = new HomePage(page);
    await home.openUserMenu();
    await home.logoutLink.click();

    await page.waitForURL(HomePage.loginUrl, { timeout: 30_000 });
    await expect(loginPage.heading).toBeVisible();

    // The browser no longer keeps the session tokens (only names are reported).
    const kept = (await context.cookies()).filter((c) => /TOKEN|JWT/i.test(c.name) && c.value).map((c) => c.name);
    expect(kept, 'session tokens removed from the browser after logout').toEqual([]);

    // The browser's Back button does not bring the account back.
    await page.goBack().catch(() => {});
    await expect.poll(() => page.url(), { message: 'Back after logout ends on login', timeout: 30_000 }).toMatch(HomePage.loginUrl);
    await expect(page.locator('h4.card-title'), 'no account data after Back').toHaveCount(0);

    // The protected home page no longer opens: it redirects to login.
    await page.goto(HomePage.address);
    await page.waitForURL(HomePage.loginUrl, { timeout: 30_000 });
    await expect(loginPage.heading).toBeVisible();
  } finally {
    // Screenshot of this test's own tab, with the credential fields covered.
    await maskedScreenshot(page, test.info(), 'final screen');
    await context.close();
  }
});
