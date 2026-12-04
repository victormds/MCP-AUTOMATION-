import type { Page } from '@playwright/test';
import { test, expect, criticalErrors } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS, SideMenu, type MenuDestination } from '../../pages/side-menu.component';
import { observation } from '../../utils/results';

// Section 10 - Navegación del menú lateral (hamburguesa).
// Opening the menu, seeing its options and closing it with a click outside are
// covered by TC-004; these cases continue from TC-083. Navigation and
// consultation only: no payment, top-up, purchase or fault report is submitted.

/**
 * Chooses a menu option and checks the screen it opens:
 * the app leaves the menu, is still logged in, shows no error page and shows
 * content. When the destination is in the table (route / ready) it is checked
 * too; otherwise the case is marked "Pendiente de inspección" and the URL reached is noted.
 * Returns the page the option opened (the same page, or a new tab).
 */
async function chooseAndCheck(page: Page, dest: MenuDestination, click: () => Promise<void>, where: string): Promise<Page> {
  const before = page.url();
  const popup = page.context().waitForEvent('page', { timeout: 8_000 }).catch(() => null);
  await click();
  const opened = await Promise.race([
    popup,
    page.waitForURL((u) => u.href !== before, { timeout: 8_000 }).then(() => null, () => null),
  ]);
  const target = opened ?? page;
  await target.waitForLoadState('domcontentloaded');
  await target.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});

  await expect(target, `${where}: still logged in`).not.toHaveURL(HomePage.loginUrl);
  await expect(target, `${where}: no error page`).not.toHaveURL(/internal-server-error/);
  await expect(target.getByText('Ha ocurrido un error.'), `${where}: no error message`).toHaveCount(0);

  if (dest.route) await expect(target, `${where}: opens its screen`).toHaveURL(dest.route);
  if (dest.ready) {
    await expect(dest.ready(target), `${where}: main content of the screen`).toBeVisible({ timeout: 20_000 });
  } else {
    // Generic: the screen shows a title or a dialog with content.
    const content = target.locator('h1, h2, h3, h4, h5, .modal.show').filter({ visible: true });
    await expect(content.first(), `${where}: the screen shows content`).toBeVisible({ timeout: 20_000 });
  }
  if (!dest.route || !dest.ready) {
    const kind = opened ? 'nueva pestaña' : 'misma pestaña';
    observation(`Pendiente de inspección - ${where}: abre ${target.url()} (${kind}); confirmar la pantalla y completar SIDE_MENU_OPTIONS/CONSULTAS_OPTIONS.`);
  }
  if (!opened && target.url() === before && !dest.route) {
    observation(`${where}: la URL no cambió al elegir la opción.`);
  }
  return target;
}

async function goByMenu(page: Page, dest: MenuDestination): Promise<Page> {
  const menu = new SideMenu(page);
  await menu.open();
  return chooseAndCheck(page, dest, () => menu.option(dest.name).click(), `Menú > ${dest.name}`);
}

async function goByConsultas(page: Page, dest: MenuDestination): Promise<Page> {
  const menu = new SideMenu(page);
  await menu.openConsultas();
  return chooseAndCheck(page, dest, () => menu.consultasOption(dest.name).click(), `Menú > Consultas > ${dest.name}`);
}

/** Closes a tab the option opened, if any, and returns to the main page. */
async function back(page: Page, target: Page): Promise<void> {
  if (target !== page) await target.close();
}

/** Color of every main option, to tell which one is highlighted. */
async function highlighted(menu: SideMenu): Promise<string[]> {
  const colors: Record<string, string> = {};
  for (const o of SIDE_MENU_OPTIONS) colors[o.name] = await menu.option(o.name).evaluate((e) => getComputedStyle(e).color);
  const counts = new Map<string, number>();
  for (const c of Object.values(colors)) counts.set(c, (counts.get(c) ?? 0) + 1);
  const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return Object.entries(colors).filter(([, c]) => c !== usual).map(([n]) => n);
}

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
      void home;
      if (dest.name === 'Mis servicios') {
        // Start elsewhere so the navigation actually changes the screen.
        await new HomePage(page).topTab('Servicios de tercero').click();
        await expect(page).toHaveURL(/#\/Servicios-Terceros/);
      }
      const target = await goByMenu(page, dest);
      await back(page, target);
    });
  });

  test('TC-092 - Apertura del submenú Consultas', async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await menu.open();
    await expect(menu.option('Consultas')).toContainText('chevron_right');
    await menu.option('Consultas').click();
    for (const o of CONSULTAS_OPTIONS) {
      await expect(menu.consultasOption(o.name), `"${o.name}" in Consultas`).toBeInViewport();
    }
    await expect(menu.consultasBack, '"← Consultas" header').toBeVisible();
    await expect(menu.option('Recargas'), 'the main options are replaced by the submenu').not.toBeInViewport();
  });

  // TC-093 to TC-097: each Consultas option opens its screen.
  const consultasIds = ['TC-093', 'TC-094', 'TC-095', 'TC-096', 'TC-097'];
  CONSULTAS_OPTIONS.forEach((dest, i) => {
    test(`${consultasIds[i]} - Navegación hacia Consultas > ${dest.name}`, async ({ page, home }) => {
      void home;
      const target = await goByConsultas(page, dest);
      await back(page, target);
    });
  });

  test('TC-098 - Regreso desde el submenú Consultas al menú principal', async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await menu.openConsultas();
    await menu.consultasBack.click();
    for (const o of SIDE_MENU_OPTIONS) {
      await expect(menu.option(o.name), `"${o.name}" is back`).toBeInViewport();
    }
    await expect(menu.consultasOption('Facturas')).not.toBeInViewport();
  });

  test('TC-099 - La opción seleccionada se resalta, cuando corresponde', async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await test.step('En Mis servicios se resalta "Mis servicios"', async () => {
      await menu.open();
      expect(await highlighted(menu)).toEqual(['Mis servicios']);
      await menu.close();
    });
    for (const dest of SIDE_MENU_OPTIONS.filter((o) => o.name !== 'Mis servicios')) {
      await test.step(dest.name, async () => {
        const target = await goByMenu(page, dest);
        if (target !== page) {
          observation(`${dest.name} abre otra pestaña; no aplica el resaltado.`);
          await back(page, target);
          return;
        }
        const reopened = new SideMenu(page);
        if (!(await reopened.button.isVisible())) {
          observation(`${dest.name}: la pantalla no tiene botón de menú.`);
          return;
        }
        await reopened.open();
        const marked = await highlighted(reopened);
        if (!marked.length) observation(`${dest.name}: ninguna opción aparece resaltada.`);
        else expect(marked, `${dest.name}: only the current option is highlighted`).toEqual([dest.name]);
        await reopened.close();
      });
    }
  });

  test('TC-100 - El menú se puede abrir de nuevo después de navegar a otra sección', async ({ page, home }) => {
    void home;
    for (const dest of [...SIDE_MENU_OPTIONS].reverse()) {
      await test.step(dest.name, async () => {
        const target = await goByMenu(page, dest);
        await back(page, target);
        const menu = new SideMenu(page);
        await menu.open();
        for (const o of SIDE_MENU_OPTIONS) await expect(menu.option(o.name)).toBeInViewport();
        await menu.close();
      });
    }
  });

  test('TC-101 - Navegación consecutiva entre todas las opciones del menú', async ({ page, home }) => {
    void home;
    for (const dest of SIDE_MENU_OPTIONS) {
      await test.step(`Menú > ${dest.name}`, async () => back(page, await goByMenu(page, dest)));
    }
    for (const dest of CONSULTAS_OPTIONS) {
      await test.step(`Consultas > ${dest.name}`, async () => back(page, await goByConsultas(page, dest)));
    }
  });

  test('TC-102 - Regreso a Mis servicios desde las diferentes secciones', async ({ page, home, services }) => {
    const misServicios = SIDE_MENU_OPTIONS.find((o) => o.name === 'Mis servicios')!;
    const sections = [
      ...SIDE_MENU_OPTIONS.filter((o) => o.name !== 'Mis servicios').map((d) => ({ d, go: goByMenu })),
      ...CONSULTAS_OPTIONS.map((d) => ({ d, go: goByConsultas })),
    ];
    for (const { d, go } of sections) {
      await test.step(d.name, async () => {
        const target = await go(page, d);
        await back(page, target);
        await goByMenu(page, misServicios);
        await expect(page).toHaveURL(HomePage.url);
        await home.waitForDashboard();
        await expect(home.serviceItems).toHaveCount(services.length);
      });
    }
  });

  test('TC-103 - La sesión permanece activa durante la navegación', async ({ page, home, api }) => {
    const sections = [
      ...SIDE_MENU_OPTIONS.map((d) => ({ d, go: goByMenu })),
      ...CONSULTAS_OPTIONS.map((d) => ({ d, go: goByConsultas })),
    ];
    for (const { d, go } of sections) {
      await test.step(d.name, async () => {
        const target = await go(page, d);
        await expect(target).not.toHaveURL(HomePage.loginUrl);
        await back(page, target);
      });
    }
    const unauthorized = api.calls.filter((c) => /^(401|403) /.test(c));
    expect(unauthorized, 'no request was rejected as unauthenticated').toEqual([]);
    // The protected home page still opens without a new login.
    await page.goto(HomePage.address);
    await page.reload();
    await home.waitForDashboard();
    await expect(page).toHaveURL(HomePage.url);
    await expect(home.userName).toBeVisible();
  });

  test('TC-104 - Sin errores críticos durante la navegación del menú', async ({ page, home, consoleLog, api }) => {
    void home;
    // Errors already there when the home page loads belong to TC-082 (D-01);
    // here only the new ones count.
    const baseline = new Set(criticalErrors(consoleLog));
    const callsBefore = api.calls.length;
    for (const dest of SIDE_MENU_OPTIONS) await back(page, await goByMenu(page, dest));
    for (const dest of CONSULTAS_OPTIONS) await back(page, await goByConsultas(page, dest));

    const fresh = criticalErrors(consoleLog).filter((e) => !baseline.has(e));
    const serverErrors = [...new Set(api.calls.slice(callsBefore).filter((c) => /^5\d\d /.test(c)).map((c) => c.replace(/\d{10}/, '<número>')))];
    expect.soft(serverErrors, 'no API call fails with 5xx while navigating').toEqual([]);
    expect(fresh, 'no new JavaScript errors while navigating').toEqual([]);
  });
});
