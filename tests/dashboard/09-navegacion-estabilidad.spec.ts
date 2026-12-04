import { test, expect, criticalErrors } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { LoginPage } from '../../pages/login.page';
import { label } from '../../utils/services';
import { authFile } from '../../utils/auth';
import { defect, notApplicable, observation, simulated } from '../../utils/results';

// Section 9 - Navegación y estabilidad.

test.describe('9. Navegación y estabilidad', () => {
  test('TC-074 - Navegación consecutiva entre Internet, Minutos, SMS y Cambiazo', async ({ home, services }) => {
    const wanted = ['Internet', 'Minutos', 'SMS', 'Cambiazo'];
    // The service with most of these tabs.
    let best = services[0];
    let bestTabs: string[] = [];
    for (const s of services) {
      await home.selectService(s);
      const tabs = (await home.usageTabNames()).filter((t) => wanted.includes(t));
      if (tabs.length > bestTabs.length) [best, bestTabs] = [s, tabs];
    }
    if (bestTabs.length < 2) notApplicable('Ningún servicio tiene al menos dos de estas pestañas.');
    if (bestTabs.length < wanted.length) observation(`Pestañas disponibles en ${label(best)}: ${bestTabs.join(', ')}.`);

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

  test('TC-075 - Cambio rápido entre servicios y pestañas', async ({ page, home, services }) => {
    if (services.length < 2) notApplicable('La cuenta tiene un solo servicio.');
    // Reference: the tabs each service shows when loaded calmly.
    const reference = new Map<string, string[]>();
    for (const s of services) {
      await home.selectService(s); // reference only; D-07 is checked by the fast switching below
      reference.set(s.msisdn, await home.usageTabNames());
    }
    // Fast clicks, without waiting for the data.
    const order = [...services, ...[...services].reverse(), ...services];
    for (const s of order) {
      await home.serviceLink(s).click({ timeout: 10_000 });
      const firstTab = page.locator('#nav-tab [role="tab"]').last();
      await firstTab.click({ timeout: 5_000 }).catch(() => {});
    }
    const last = order[order.length - 1];
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page).toHaveURL(HomePage.url);
    await expect(home.lineNumber).toHaveText(last.display);
    await expect(home.serviceLink(last)).toHaveClass(/\bactive\b/);
    expect(await home.usageTabNames(), 'tabs belong to the last selected service').toEqual(reference.get(last.msisdn));
    await expect(home.activePanel).toHaveCount(1);
  });

  test('TC-076 - Recarga de la página principal', async ({ page, home, services }) => {
    const before = (await home.lineNumber.innerText()).trim();
    await page.reload();
    await home.waitForDashboard();
    await expect(page).toHaveURL(HomePage.url);
    await expect(home.userName).toBeVisible();
    await expect(home.lineNumber).toHaveText(before);
    await expect(home.serviceItems).toHaveCount(services.length);
  });

  test('TC-077 - Acceso al menú principal sin autenticación', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    try {
      await page.goto(HomePage.address);
      await page.waitForURL(HomePage.loginUrl, { timeout: 30_000 });
      await expect(new LoginPage(page).heading).toBeVisible();
      await expect(page.locator('h4.card-title')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('TC-078 - Comportamiento ante una sesión expirada', async ({ page, home, services }) => {
    await expect(home.lineNumber).toBeVisible();
    await test.step('Sin cookies de sesión, al recargar vuelve al login', async () => {
      await page.context().clearCookies();
      // The redirect to login aborts the reload navigation, so poll the URL.
      await page.reload().catch(() => {});
      await expect.poll(() => page.url(), { timeout: 30_000 }).toMatch(HomePage.loginUrl);
      await expect(new LoginPage(page).heading).toBeVisible();
    });
    await test.step('Si la API responde 401 durante el uso, vuelve al login', async () => {
      simulated('Respuestas 401 de /services/ para simular el token vencido.');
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

  test('TC-079 - Comportamiento ante errores de consulta de consumos', async ({ page }) => {
    simulated('Respuestas 500 de las consultas de consumo (/consumption/internet y /consumption/voice).');
    const pattern = /\/services\/mcp(internet|voice)\/api\/consumption\//;
    await page.route(pattern, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await page.goto(HomePage.address);
    // Observed behaviour: the app opens its error page.
    await page.waitForURL(/#\/internal-server-error/, { timeout: 30_000 });
    await expect(page.getByText('Ha ocurrido un error.')).toBeVisible();
    await expect(page.getByText(/Error 500\. En estos momentos no es posible acceder al servicio/)).toBeVisible();
    observation('Un error en la consulta de consumos reemplaza todo el menú principal por la página de error.');

    // When the service works again, "Volver al inicio" brings the user back.
    await page.unroute(pattern);
    await page.getByText('Volver al inicio').click();
    const home = new HomePage(page);
    await home.waitForDashboard();
    await expect(page).toHaveURL(HomePage.url);
  });

  test('TC-080 - Comportamiento ante errores de consulta de facturación', async ({ page }) => {
    simulated('Respuestas 500 de la consulta de facturación (/mcpbilling/api/info).');
    defect('D-05', 'Si la consulta de facturación falla, la sección Factura muestra «¡Tu servicio está al día!» aunque no se sabe si hay deuda.');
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

  test('TC-081 - Menú para un usuario sin servicios asociados', async ({ page }) => {
    simulated('La consulta de servicios (subscription/grouped) devuelve una lista vacía; no hay una cuenta real sin servicios.');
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

  test('TC-082 - Sin errores críticos en la consola durante la navegación', async ({ home, services, api, consoleLog }) => {
    for (const s of services) {
      await home.selectService(s);
      for (const tab of await home.usageTabNames()) await home.openUsageTab(tab);
    }
    await home.topTab('Servicios de tercero').click();
    await home.topTab('Mis servicios').click();
    await home.waitForDashboard();

    const serverErrors = [...new Set(api.calls.filter((c) => /^5\d\d /.test(c)).map((c) => c.replace(/\d{10}/, '<número>')))];
    if (serverErrors.length) {
      defect('D-01', `La API responde con error 5xx: ${serverErrors.join('; ')}`);
    }
    const critical = criticalErrors(consoleLog);
    expect.soft(serverErrors, 'no API call fails with 5xx').toEqual([]);
    expect(critical, 'no JavaScript errors in the console').toEqual([]);
  });
});
