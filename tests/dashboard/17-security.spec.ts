import { test, expect } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { LoginPage } from '../../pages/login.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS } from '../../pages/side-menu.component';
import { openScreen } from '../../pages/screen';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 17 - Security and session: every protected screen needs a session,
// and each screen keeps its state when reloaded.

const SCREENS = [...SIDE_MENU_OPTIONS, ...CONSULTAS_OPTIONS];
const PROTECTED = [...SCREENS.map((d) => d.path), '#/Mis-tarjetas'];

test.describe('17. Security and session', () => {
  test('TC-146 - Every protected screen sends a visitor without a session to the login page', tagsFor('TC-146'), async ({ browser }) => {
    test.setTimeout(5 * 60_000);
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    try {
      for (const path of PROTECTED) {
        await test.step(path, async () => {
          await page.goto(APP_URL + path).catch(() => {});
          await expect.poll(() => page.url(), { message: `${path} redirects to login`, timeout: PAGE_LOAD_TIMEOUT }).toMatch(HomePage.loginUrl);
          await expect(new LoginPage(page).heading).toBeVisible();
          await expect(page.locator('h4.card-title'), 'no account data shown').toHaveCount(0);
        });
      }
    } finally {
      await context.close();
    }
  });

  test('TC-147 - Each screen keeps its content and the session after a reload', tagsFor('TC-147'), async ({ page, home }) => {
    test.setTimeout(5 * 60_000);
    void home;
    for (const dest of SCREENS) {
      await test.step(dest.name, async () => {
        await openScreen(page, dest.path);
        await page.reload();
        await expect(page).toHaveURL(dest.route);
        await expect(page).toHaveTitle(dest.title);
        for (const element of dest.ready(page)) await expect(element).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
        await expect(page).not.toHaveURL(HomePage.loginUrl);
      });
    }
  });

  test('TC-148 - The session survives closing the tab and opening the app again', tagsFor('TC-148'), async ({ page, home, context }) => {
    void home;
    const second = await context.newPage();
    await page.close();
    const again = new HomePage(second);
    await again.goto();
    await expect(second).toHaveURL(HomePage.url);
    await expect(again.userName).toBeVisible();
  });

  test('TC-149 - The session cookies are sent only over HTTPS', tagsFor('TC-149'), async ({ page, home, context }) => {
    void home;
    void page;
    // Only cookie names are reported, never their values.
    const cookies = await context.cookies(APP_URL);
    const auth = cookies.filter((c) => /SSO|TOKEN|JWT|SESSION/i.test(c.name));
    expect(auth.length, 'the app keeps its session in cookies').toBeGreaterThan(0);
    const others = cookies.filter((c) => !auth.includes(c) && !c.secure).map((c) => c.name);
    if (others.length) observation(`Other cookies without the Secure flag: ${others.join(', ')}.`);
    const readable = auth.filter((c) => !c.httpOnly).map((c) => c.name);
    if (readable.length) observation(`Session cookies readable by JavaScript (no HttpOnly): ${readable.join(', ')}.`);
    expectedFailure('D-14');
    const insecure = auth.filter((c) => !c.secure).map((c) => c.name);
    expect(insecure, 'every session cookie has the Secure flag').toEqual([]);
  });

  test('TC-150 - An unknown route inside the app does not show account data from a broken page', tagsFor('TC-150'), async ({ page, home }) => {
    void home;
    await page.goto(`${APP_URL}#/Ruta-Inexistente-QA`);
    await page.reload();
    await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    const shown = page.url();
    observation(`Unknown route ends on: ${shown.replace(APP_URL, '/')}`);
    await expect(page, 'still logged in').not.toHaveURL(HomePage.loginUrl);
    // The app either goes to a known screen or shows its error page; not a blank page.
    const text = (await page.locator('body').innerText()).trim();
    expect(text.length, 'the page is not blank').toBeGreaterThan(0);
  });
});
