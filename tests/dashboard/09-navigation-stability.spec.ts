import { test, expect, criticalErrors } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { LoginPage } from '../../pages/login.page';
import { label } from '../../utils/services';
import { authFile } from '../../utils/auth';
import { defect, expectedFailure, notApplicable, observation, simulated } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 9 - Navigation and stability.

test.describe('9. Navigation and stability', () => {
  test('TC-074 - Moving repeatedly between the Internet, Minutos, SMS and Cambiazo tabs', tagsFor('TC-074'), async ({ home, services }) => {
    const wanted = ['Internet', 'Minutos', 'SMS', 'Cambiazo'];
    // The service with most of these tabs.
    let best = services[0];
    let bestTabs: string[] = [];
    for (const s of services) {
      await home.selectService(s);
      const tabs = (await home.usageTabNames()).filter((t) => wanted.includes(t));
      if (tabs.length > bestTabs.length) [best, bestTabs] = [s, tabs];
    }
    if (bestTabs.length < 2) notApplicable('No service has at least two of these tabs.');
    if (bestTabs.length < wanted.length) observation(`Tabs available on ${label(best)}: ${bestTabs.join(', ')}.`);

    await home.selectService(best);
    const content = new Map<string, string>();
    for (const round of [1, 2, 3]) {
      for (const tab of round === 2 ? [...bestTabs].reverse() : bestTabs) {
        await home.openUsageTab(tab);
        await expect(home.activeUsageTab).toHaveCount(1);
        await expect(home.activeUsageTab).toHaveText(tab);
        await expect(home.activePanel).toHaveCount(1);
        const text = await home.panelText();
        if (!content.has(tab)) content.set(tab, text);
        else expect(text, `${tab} shows the same content every time`).toBe(content.get(tab));
      }
    }
    await expect(home.lineNumber).toHaveText(best.display);
  });

  test('TC-075 - Switching quickly between services and tabs', tagsFor('TC-075'), async ({ page, home, services }) => {
    if (services.length < 2) notApplicable('The account has a single service.');
    expectedFailure('D-10');
    // Reference: the tabs each service shows when loaded calmly.
    const reference = new Map<string, string[]>();
    for (const s of services) {
      await home.selectService(s); // reference only; D-07 is checked by the fast switching below
      reference.set(s.msisdn, await home.usageTabNames());
    }
    // Fast clicks, without waiting for the data.
    const order = [...services, ...[...services].reverse(), ...services];
    for (const s of order) {
      // The fast switching can end on the error page (D-10): stop clicking then.
      if (await page.getByText('Ha ocurrido un error.').isVisible()) break;
      // While switching fast the list re-renders and an item may never be
      // stable enough to click: skip that click; the checks below decide.
      const clicked = await home.serviceLink(s).click({ timeout: 10_000 }).then(() => true, () => false);
      if (!clicked) observation(`${label(s)}: could not be clicked during the fast switching (the service list kept re-rendering).`);
      const firstTab = page.locator('#nav-tab [role="tab"]').last();
      await firstTab.click({ timeout: 5_000 }).catch(() => {});
    }
    const last = order[order.length - 1];
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByText('Ha ocurrido un error.'), 'fast switching does not end on the error page').toHaveCount(0);
    await expect(page).toHaveURL(HomePage.url);
    await expect(home.lineNumber).toHaveText(last.display);
    await expect(home.serviceLink(last)).toHaveClass(/\bactive\b/);
    expect(await home.usageTabNames(), 'tabs belong to the last selected service').toEqual(reference.get(last.msisdn));
    await expect(home.activePanel).toHaveCount(1);
  });

  test('TC-076 - Reloading the main page', tagsFor('TC-076'), async ({ page, home, services }) => {
    const before = (await home.lineNumber.innerText()).trim();
    await page.reload();
    await home.waitForDashboard();
    await expect(page).toHaveURL(HomePage.url);
    await expect(home.userName).toBeVisible();
    await expect(home.lineNumber).toHaveText(before);
    await expect(home.serviceItems).toHaveCount(services.length);
  });

  test('TC-077 - Opening the main menu without logging in', tagsFor('TC-077'), async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    try {
      await page.goto(HomePage.address);
      await page.waitForURL(HomePage.loginUrl, { timeout: 30_000 });
      await expect(new LoginPage(page).heading).toBeVisible();
      await expect(new HomePage(page).lineNumber).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('TC-078 - Behaviour with an expired session', tagsFor('TC-078'), async ({ page, home, services }) => {
    await expect(home.lineNumber).toBeVisible();
    await test.step('Without session cookies, reloading goes back to login', async () => {
      await page.context().clearCookies();
      // The redirect to login aborts the reload navigation, so poll the URL.
      await page.reload().catch(() => {});
      await expect.poll(() => page.url(), { timeout: 30_000 }).toMatch(HomePage.loginUrl);
      await expect(new LoginPage(page).heading).toBeVisible();
    });
    await test.step('If the API answers 401 while in use, the app goes back to login', async () => {
      simulated('401 responses from /services/ to simulate an expired token.');
      const context = await page.context().browser()!.newContext({ storageState: authFile });
      const p = await context.newPage();
      try {
        const h = new HomePage(p);
        await h.goto();
        await p.route(/\/services\//, (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
        await h.serviceLink(services[services.length - 1]).click();
        await expect.poll(() => p.url(), { timeout: 30_000 }).toMatch(HomePage.loginUrl);
      } finally {
        await context.close();
      }
    });
  });

  test('TC-079 - Behaviour when the usage requests fail', tagsFor('TC-079'), async ({ page }) => {
    simulated('500 responses from the usage requests (/consumption/internet and /consumption/voice).');
    const pattern = /\/services\/mcp(internet|voice)\/api\/consumption\//;
    await page.route(pattern, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await page.goto(HomePage.address);
    // Observed behaviour: the app opens its error page.
    await page.waitForURL(/#\/internal-server-error/, { timeout: 30_000 });
    await expect(page.getByText('Ha ocurrido un error.')).toBeVisible();
    await expect(page.getByText(/Error 500\. En estos momentos no es posible acceder al servicio/)).toBeVisible();
    observation('An error in the usage requests replaces the whole main menu with the error page.');

    // When the service works again, "Volver al inicio" brings the user back.
    await page.unroute(pattern);
    await page.getByText('Volver al inicio').click();
    const home = new HomePage(page);
    await home.waitForDashboard();
    await expect(page).toHaveURL(HomePage.url);
  });

  test('TC-080 - Behaviour when the billing request fails', tagsFor('TC-080'), async ({ page }) => {
    simulated('500 responses from the billing request (/mcpbilling/api/info).');
    expectedFailure('D-05');
    let failed = 0;
    await page.route(/\/services\/mcpbilling\/api\/info\//, (r) => {
      failed++;
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    });
    const home = new HomePage(page);
    await home.goto();
    expect(failed, 'the billing request was made and failed').toBeGreaterThan(0);
    await expect(home.lineNumber, 'the rest of the menu still works').toBeVisible();
    await expect(home.billingCard).toBeVisible();
    await expect(home.upToDateMessage, 'without billing data the page must not claim the service is up to date').toHaveCount(0);
  });

  test('TC-081 - Menu for a user without services', tagsFor('TC-081'), async ({ page }) => {
    simulated('The services request (subscription/grouped) returns an empty list; there is no real account without services.');
    await page.route(/\/customer\/subscription\/grouped/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto(HomePage.address);
    await expect(page.getByRole('heading', { name: 'Sin servicios', level: 2 })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Actualmente no tienes servicios disponibles para agregar.')).toBeVisible();
    const home = new HomePage(page);
    await expect(home.banner).toBeVisible();
    await expect(home.userName).toBeVisible();
    await expect(home.serviceItems).toHaveCount(0);
    await expect(home.lineNumber).toHaveCount(0);
  });

  test('TC-082 - No critical console errors while navigating', tagsFor('TC-082'), async ({ home, services, api, consoleLog }) => {
    expectedFailure('D-01');
    for (const s of services) {
      await home.selectService(s);
      for (const tab of await home.usageTabNames()) await home.openUsageTab(tab);
    }
    await home.topTab('Servicios de tercero').click();
    await home.topTab('Mis servicios').click();
    await home.waitForDashboard();

    const serverErrors = [...new Set(api.calls.filter((c) => /^5\d\d /.test(c)).map((c) => c.replace(/\d{10}/, '<number>')))];
    if (serverErrors.length) {
      defect('D-01', `the API answers with 5xx errors: ${serverErrors.join('; ')}`);
    }
    const critical = criticalErrors(consoleLog);
    expect.soft(serverErrors, 'no API call fails with 5xx').toEqual([]);
    expect(critical, 'no JavaScript errors in the console').toEqual([]);
  });
});
