import { test, expect, openHome } from '../../fixtures/mi-claro';
import type { Page } from '@playwright/test';
import { HomePage } from '../../pages/home.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS, type MenuDestination } from '../../pages/side-menu.component';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { observation, simulated } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 23 - Resilience: how each screen behaves when the backend fails,
// is slow or the connection drops. The failures are simulated in the browser
// (page.route / offline mode): the server and the account are not touched.
//
// Expected: the user is told something went wrong (the app's error page or a
// message on the screen), or the screen keeps its structure. Never a blank
// page, a loading logo that never ends, or a page that claims data it has not
// received.

const ERROR_PAGE = 'Ha ocurrido un error.';
/** Calls the app needs to open at all: the session and the list of services. */
const ESSENTIAL = /\/(mcpuaa\/api\/account|customer\/subscription\/grouped|mcpcms\/)/;

/** Makes every backend call fail with 500, except the essential ones. */
async function failBackend(page: Page): Promise<string[]> {
  const failed: string[] = [];
  await page.route(/\/services\//, (route) => {
    const url = route.request().url();
    if (ESSENTIAL.test(url)) return route.continue();
    failed.push(new URL(url).pathname.replace(/\d{10}/, '<number>'));
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  });
  return failed;
}

/** What the user sees once the page has settled. */
async function outcome(page: Page, dest?: MenuDestination): Promise<'error page' | 'screen' | 'blank' | 'still loading'> {
  await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
  // Wait (without a fixed pause) until the page shows the error page or the
  // screen; if it never does, the last state seen is the outcome.
  await expect
    .poll(() => seen(page, dest), { timeout: PAGE_LOAD_TIMEOUT / 2 })
    .toMatch(/^(error page|screen)$/)
    .catch(() => {});
  return seen(page, dest);
}

async function seen(page: Page, dest?: MenuDestination): Promise<'error page' | 'screen' | 'blank' | 'still loading'> {
  if (await page.getByText(ERROR_PAGE).isVisible()) return 'error page';
  const text = (await page.locator('body').innerText()).trim();
  if (!text) return 'blank';
  if (dest) {
    const ready = await Promise.all(dest.ready(page).map((l) => l.first().isVisible()));
    if (ready.some(Boolean)) return 'screen';
  } else if (await page.locator('h4.card-title').isVisible()) {
    return 'screen';
  }
  // The Mi Claro loading logo is an image with no text around it.
  return text.length < 40 ? 'still loading' : 'screen';
}

test.describe('23. Resilience (simulated failures)', () => {
  test('TC-174 - The main menu tells the user when the backend fails', tagsFor('TC-174'), async ({ page }) => {
    simulated('Every /services/ call answers 500, except the session and the list of services.');
    const failed = await failBackend(page);
    await page.goto(HomePage.address);
    const seen = await outcome(page);
    observation(`Main menu with the backend failing: ${seen}. Calls failed: ${[...new Set(failed)].slice(0, 8).join(', ')}.`);
    expect(['error page', 'screen'], 'error page or the screen, never blank or loading forever').toContain(seen);
    if (seen === 'screen') {
      // With every data call failing, the page must not claim the account is up to date (D-05 covers billing alone).
      const home = new HomePage(page);
      await expect.soft(home.upToDateMessage, 'no "al día" without billing data').toHaveCount(0);
    }
  });

  const screens = [
    ...SIDE_MENU_OPTIONS.filter((o) => o.name !== 'Mis servicios').map((d) => ({ dest: d, title: d.name })),
    ...CONSULTAS_OPTIONS.map((d) => ({ dest: d, title: `Consultas > ${d.name}` })),
  ];
  screens.forEach(({ dest, title }, i) => {
    const id = `TC-${175 + i}`;
    test(`${id} - "${title}" tells the user when the backend fails`, tagsFor(id), async ({ page }) => {
      simulated('Every /services/ call of the screen answers 500, except the session and the list of services.');
      await openHome(page);
      const failed = await failBackend(page);
      await page.goto(APP_URL + dest.path);
      await page.reload();
      const seen = await outcome(page, dest);
      observation(`"${title}" with the backend failing: ${seen}. Calls failed: ${[...new Set(failed)].slice(0, 6).join(', ') || 'none'}.`);
      expect(['error page', 'screen'], `"${title}": error page or the screen, never blank or loading forever`).toContain(seen);
      if (seen === 'screen' && failed.length) {
        const told = /error|no es posible|int[eé]ntalo|problema|no pudimos|no se pudo/i.test(await page.locator('body').innerText());
        if (!told) observation(`"${title}": its data failed to load but the screen shows no message about it (it looks empty instead).`);
      }
      await expect(page, 'still logged in').not.toHaveURL(HomePage.loginUrl);
    });
  });

  test('TC-186 - A slow backend shows the data once it arrives', tagsFor('TC-186'), async ({ page }) => {
    simulated('Every /services/ data call is delayed 8 seconds.');
    await page.route(/\/services\//, async (route) => {
      if (!ESSENTIAL.test(route.request().url())) await new Promise((r) => setTimeout(r, 8_000)); // stability-ok: simulates a slow backend, not a wait of the test
      await route.continue();
    });
    const started = Date.now();
    await page.goto(HomePage.address);
    const home = new HomePage(page);
    await home.waitForDashboard();
    observation(`Main menu ready after ${((Date.now() - started) / 1000).toFixed(1)} s with an 8 s delay on every data call.`);
    await expect(home.lineNumber).toBeVisible();
    await expect(page.getByText(ERROR_PAGE), 'a slow answer is not treated as an error').toHaveCount(0);
  });

  test('TC-187 - Losing the connection does not leave a broken page', tagsFor('TC-187'), async ({ page, context }) => {
    simulated('The browser goes offline after the main menu loaded.');
    const { home, services } = await openHome(page);
    await context.setOffline(true);
    try {
      // Choosing another service needs the backend.
      const other = services.find((s) => s.msisdn !== home.defaultMsisdn);
      if (other) await home.serviceLink(other).click().catch(() => {});
      // Offline, every request fails at once: wait until none is pending.
      await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
      const text = (await page.locator('body').innerText()).trim();
      expect(text.length, 'the page is not blank while offline').toBeGreaterThan(0);
      await expect(page, 'not sent to login because of the lost connection').not.toHaveURL(HomePage.loginUrl);
      observation(`Offline: ${(await page.getByText(ERROR_PAGE).isVisible()) ? 'the error page is shown' : 'the page stays as it was, with no message about the connection'}.`);
    } finally {
      await context.setOffline(false);
    }
    // Back online: the app works again after a reload.
    await page.reload();
    await home.waitForDashboard();
    await expect(home.serviceItems).toHaveCount(services.length);
  });
});
