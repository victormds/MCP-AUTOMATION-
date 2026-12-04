import type { Page } from '@playwright/test';
import { test, expect, criticalErrors } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS, SideMenu, type MenuDestination } from '../../pages/side-menu.component';
import { defect, observation } from '../../utils/results';

// Section 10 - Navegación del menú lateral (hamburguesa).
// Opening the menu, seeing its options and closing it with a click outside are
// covered by TC-004; these cases continue from TC-083. Navigation and
// consultation only: no payment, top-up, purchase or fault report is submitted.

const BASE = 'https://miclaro.claro.com.do/';
const D08 = 'D-08: con la página ya cargada, "Consultas" no abre su submenú (TypeError de D-01).';

/** Checks the screen of a destination: route, title, main elements, session and no error page. */
async function expectScreen(page: Page, dest: MenuDestination, where: string): Promise<void> {
  await expect(page, `${where}: opens its screen`).toHaveURL(dest.route);
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
  await expect(page, `${where}: page title`).toHaveTitle(dest.title);
  for (const element of dest.ready(page)) {
    await expect(element, `${where}: main content of the screen`).toBeVisible({ timeout: 20_000 });
  }
  await expect(page, `${where}: still logged in`).not.toHaveURL(HomePage.loginUrl);
  await expect(page.getByText('Ha ocurrido un error.'), `${where}: no error page`).toHaveCount(0);
}

async function goByMenu(page: Page, dest: MenuDestination): Promise<void> {
  const menu = new SideMenu(page);
  await menu.open();
  await menu.option(dest.name).click();
  await expectScreen(page, dest, `Menú > ${dest.name}`);
}

/**
 * Opens a Consultas option through the menu. When the submenu does not open
 * (defect D-08) the case is marked failed (soft) and the screen is opened by
 * its route, so its content is still validated.
 */
async function goByConsultas(page: Page, dest: MenuDestination): Promise<void> {
  const menu = new SideMenu(page);
  const opened = await menu.openConsultas();
  const where = `Menú > Consultas > ${dest.name}`;
  if (opened) {
    await menu.option(dest.name).click();
  } else {
    defect('D-08', D08);
    expect.soft(opened, `${where}: the Consultas submenu opens`).toBe(true);
    await menu.close().catch(() => page.keyboard.press('Escape'));
    await page.goto(BASE + dest.path);
  }
  await expectScreen(page, dest, where);
}

const ALL = [
  ...SIDE_MENU_OPTIONS.map((d) => ({ d, go: goByMenu, label: d.name })),
  ...CONSULTAS_OPTIONS.map((d) => ({ d, go: goByConsultas, label: `Consultas > ${d.name}` })),
];

test.describe('10. Navegación del menú lateral', () => {
  test('TC-083 - Se visualiza el botón de menú hamburguesa', async ({ page, home }) => {
    const menu = new SideMenu(page);
    await expect(menu.button).toBeVisible();
    await expect(menu.button).toBeEnabled();
    await expect(menu.button).toHaveText('menu');
    const box = (await menu.button.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.x, 'button is on the left').toBeLessThan(viewport.width / 4);
    expect(box.y, 'button is at the top').toBeLessThan(120);
    await expect(home.banner).toBeVisible();
  });

  test('TC-084 - Apertura y cierre consecutivo del menú', async ({ page, home }) => {
    const menu = new SideMenu(page);
    for (let i = 1; i <= 5; i++) {
      await test.step(`Ciclo ${i}`, async () => {
        await menu.open();
        expect(await menu.isOpen()).toBe(true);
        await menu.close();
        expect(await menu.isOpen()).toBe(false);
      });
    }
    await expect(home.lineNumber, 'the page still works').toBeVisible();
  });

  // TC-085 to TC-091: each main option opens its screen.
  const mainIds = ['TC-085', 'TC-086', 'TC-087', 'TC-088', 'TC-089', 'TC-090', 'TC-091'];
  SIDE_MENU_OPTIONS.forEach((dest, i) => {
    test(`${mainIds[i]} - Navegación hacia ${dest.name}`, async ({ page, home }) => {
      if (dest.name === 'Mis servicios') {
        // Start elsewhere so the navigation actually changes the screen.
        await home.topTab('Servicios de tercero').click();
        await expect(page).toHaveURL(/#\/Servicios-Terceros/);
      }
      await goByMenu(page, dest);
    });
  });

  test('TC-092 - Apertura del submenú Consultas', async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await menu.open();
    await expect(menu.option('Consultas')).toContainText('chevron_right');
    defect('D-08', D08);
    expect(await menu.openConsultas(), 'the Consultas submenu opens').toBe(true);
    for (const o of CONSULTAS_OPTIONS) {
      await expect(menu.option(o.name), `"${o.name}" in Consultas`).toBeInViewport();
    }
    await expect(menu.consultasBack).toBeVisible();
    await expect(menu.option('Recargas'), 'the submenu replaces the main options').toHaveCount(0);
  });

  // TC-093 to TC-097: each Consultas option opens its screen.
  const consultasIds = ['TC-093', 'TC-094', 'TC-095', 'TC-096', 'TC-097'];
  CONSULTAS_OPTIONS.forEach((dest, i) => {
    test(`${consultasIds[i]} - Navegación hacia Consultas > ${dest.name}`, async ({ page, home }) => {
      void home;
      await goByConsultas(page, dest);
    });
  });

  test('TC-098 - Regreso desde el submenú Consultas al menú principal', async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    defect('D-08', D08);
    expect(await menu.openConsultas(), 'the Consultas submenu opens').toBe(true);
    await menu.consultasBack.click();
    for (const o of SIDE_MENU_OPTIONS) {
      await expect(menu.option(o.name), `"${o.name}" is back`).toBeInViewport();
    }
    await expect(menu.consultasBack).toHaveCount(0);
  });

  test('TC-099 - La opción seleccionada se resalta, cuando corresponde', async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    const activeOptions = async () =>
      (await menu.links.evaluateAll((els) => els.filter((e) => e.classList.contains('active')).map((e) => (e.textContent ?? '').trim())));

    await menu.open();
    expect(await activeOptions(), 'on the home page "Mis servicios" is highlighted').toEqual(['Mis servicios']);
    const color = (name: string) => menu.option(name).evaluate((e) => getComputedStyle(e).color);
    expect(await color('Mis servicios'), 'the highlight is visible').not.toBe(await color('Pagos'));
    await menu.close();

    for (const dest of SIDE_MENU_OPTIONS.filter((o) => o.name !== 'Mis servicios')) {
      await test.step(dest.name, async () => {
        await goByMenu(page, dest);
        await menu.open();
        const active = await activeOptions();
        if (!active.length) observation(`${dest.name}: ninguna opción del menú aparece resaltada.`);
        else expect(active, `${dest.name}: only the current option is highlighted`).toEqual([dest.name]);
        await menu.close();
      });
    }
  });

  test('TC-100 - El menú se puede abrir de nuevo después de navegar a otra sección', async ({ page, home }) => {
    void home;
    for (const dest of [...SIDE_MENU_OPTIONS].reverse()) {
      await test.step(dest.name, async () => {
        await goByMenu(page, dest);
        const menu = new SideMenu(page);
        await menu.open();
        for (const o of SIDE_MENU_OPTIONS) await expect(menu.option(o.name)).toBeInViewport();
        await menu.close();
      });
    }
  });

  test('TC-101 - Navegación consecutiva entre todas las opciones del menú', async ({ page, home }) => {
    void home;
    for (const { d, go, label } of ALL) {
      await test.step(label, async () => go(page, d));
    }
  });

  test('TC-102 - Regreso a Mis servicios desde las diferentes secciones', async ({ page, home, services }) => {
    const misServicios = SIDE_MENU_OPTIONS.find((o) => o.name === 'Mis servicios')!;
    for (const { d, go, label } of ALL.filter((x) => x.d !== misServicios)) {
      await test.step(label, async () => {
        await go(page, d);
        await goByMenu(page, misServicios);
        await home.waitForDashboard();
        await expect(home.serviceItems).toHaveCount(services.length);
      });
    }
  });

  test('TC-103 - La sesión permanece activa durante la navegación', async ({ page, home, api }) => {
    for (const { d, go, label } of ALL) {
      await test.step(label, async () => {
        await go(page, d);
        await expect(home.userName, `${label}: the user is still shown`).toBeVisible();
      });
    }
    const unauthorized = api.calls.filter((c) => /^(401|403) /.test(c));
    expect(unauthorized, 'no request was rejected as unauthenticated').toEqual([]);
    await page.goto(HomePage.address);
    await page.reload();
    await home.waitForDashboard();
    await expect(page).toHaveURL(HomePage.url);
  });

  test('TC-104 - Sin errores críticos durante la navegación del menú', async ({ page, home, consoleLog, api }) => {
    void home;
    // Errors already there when the home page loads belong to TC-082 (D-01);
    // here only new ones count.
    const baseline = new Set(criticalErrors(consoleLog));
    const callsBefore = api.calls.length;
    for (const { d, go } of ALL) await go(page, d);

    const fresh = criticalErrors(consoleLog).filter((e) => !baseline.has(e));
    const serverErrors = [...new Set(api.calls.slice(callsBefore).filter((c) => /^5\d\d /.test(c)).map((c) => c.replace(/\d{10}/, '<número>')))];
    if (serverErrors.length) observation(`Errores 5xx durante la navegación: ${serverErrors.join('; ')}`);
    expect(fresh, 'no new JavaScript errors while navigating').toEqual([]);
  });
});
