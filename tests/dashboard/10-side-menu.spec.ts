import type { Page } from '@playwright/test';
import { test, expect, criticalErrors, D09_ERROR } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS, SideMenu, type MenuDestination } from '../../pages/side-menu.component';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { defect, expectedFailure, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 10 - Side menu (hamburger) navigation.
// Opening the menu, seeing its options and closing it with a click outside are
// covered by TC-004; these cases continue from TC-083. Navigation and
// consultation only: no payment, top-up, purchase or fault report is submitted.
//
// Pagos, Recargas and Comprar Internet open full-screen flows without the side
// menu: the walks leave them with their back button before using the menu again.

/** Time for the cases that walk through every screen. */
const WALK_TIMEOUT = 5 * 60_000;

const MY_SERVICES = SIDE_MENU_OPTIONS.find((o) => o.name === 'Mis servicios')!;

/** Checks the screen of a destination: route, title, main elements, layout, session and no error page. */
async function expectScreen(page: Page, dest: MenuDestination, where: string): Promise<void> {
  const menu = new SideMenu(page);
  await expect(page, `${where}: opens its screen`).toHaveURL(dest.route);
  await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
  await expect(page, `${where}: page title`).toHaveTitle(dest.title);
  for (const element of dest.ready(page)) {
    await expect(element, `${where}: main content of the screen`).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  }
  if (dest.fullScreen) {
    await expect(menu.backButton, `${where}: full-screen flow with a back button`).toBeVisible();
    await expect(menu.button, `${where}: no side menu in the full-screen flow`).toBeHidden();
  } else {
    await expect(menu.button, `${where}: the side menu is available`).toBeVisible();
  }
  await expect(page, `${where}: still logged in`).not.toHaveURL(HomePage.loginUrl);
  await expect(page.getByText('Ha ocurrido un error.'), `${where}: no error page`).toHaveCount(0);
}

/** Makes the side menu available: leaves a full-screen flow with its back button. */
async function menuReady(page: Page): Promise<SideMenu> {
  const menu = new SideMenu(page);
  if (!(await menu.leaveFullScreen())) {
    defect('D-09', 'the back button of a full-screen flow leads to a blank home page; the home page was reloaded.');
  }
  return menu;
}

async function goByMenu(page: Page, dest: MenuDestination): Promise<void> {
  const menu = await menuReady(page);
  await menu.open();
  await menu.option(dest.name).click();
  await expectScreen(page, dest, `Menu > ${dest.name}`);
}

/**
 * Opens a Consultas option through the menu. When the submenu does not open
 * (defect D-08, whose failure is reported by TC-092) the defect is noted and
 * the screen is opened by its route, so its content is still validated.
 */
async function goByConsultas(page: Page, dest: MenuDestination): Promise<void> {
  const menu = await menuReady(page);
  const opened = await menu.openConsultas();
  if (opened) {
    await menu.option(dest.name).click();
  } else {
    defect('D-08', `the submenu did not open; "${dest.name}" was opened by its route.`);
    await menu.close().catch(() => {});
    await page.goto(APP_URL + dest.path);
  }
  await expectScreen(page, dest, `Menu > Consultas > ${dest.name}`);
}

/**
 * Runs one step per item and keeps going when one fails: the failure is
 * recorded (soft) and the home page is reloaded for the next item. Long walks
 * through every screen then report every broken screen, not only the first.
 */
async function eachSoft<T>(page: Page, items: T[], name: (x: T) => string, fn: (x: T) => Promise<void>): Promise<void> {
  for (const x of items) {
    const failure = await test.step(name(x), () => fn(x)).then(
      () => undefined,
      (e: unknown) => (e instanceof Error ? e.message : String(e)).split('\n')[0],
    );
    expect.soft(failure, `${name(x)}`).toBeUndefined();
    if (failure) await new HomePage(page).reloadHome().catch(() => {});
  }
}

const ALL = [
  ...SIDE_MENU_OPTIONS.map((d) => ({ d, go: goByMenu, label: d.name })),
  ...CONSULTAS_OPTIONS.map((d) => ({ d, go: goByConsultas, label: `Consultas > ${d.name}` })),
];

test.describe('10. Side menu navigation', () => {
  test('TC-083 - The hamburger menu button is shown', tagsFor('TC-083'), async ({ page, home }) => {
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

  test('TC-084 - Opening and closing the menu repeatedly', tagsFor('TC-084'), async ({ page, home }) => {
    const menu = new SideMenu(page);
    for (let i = 1; i <= 5; i++) {
      await test.step(`Cycle ${i}`, async () => {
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
    test(`${mainIds[i]} - Navigating to "${dest.name}"`, tagsFor(mainIds[i]), async ({ page, home }) => {
      void home;
      if (dest === MY_SERVICES) {
        // Start elsewhere so the navigation actually changes the screen.
        // Going back to "Mis servicios" leaves a blank page: defect D-09.
        await goByMenu(page, SIDE_MENU_OPTIONS.find((o) => o.name === 'Averías')!);
        expectedFailure('D-09');
      }
      await goByMenu(page, dest);
    });
  });

  test('TC-092 - Opening the "Consultas" submenu', tagsFor('TC-092'), async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await menu.open();
    await expect(menu.option('Consultas')).toContainText('chevron_right');
    await menu.close();
    expectedFailure('D-08');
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
    test(`${consultasIds[i]} - Navigating to "Consultas > ${dest.name}"`, tagsFor(consultasIds[i]), async ({ page, home }) => {
      void home;
      await goByConsultas(page, dest);
    });
  });

  test('TC-098 - Going back from the "Consultas" submenu to the main menu', tagsFor('TC-098'), async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    expectedFailure('D-08');
    expect(await menu.openConsultas(), 'the Consultas submenu opens').toBe(true);
    await menu.consultasBack.click();
    for (const o of SIDE_MENU_OPTIONS) {
      await expect(menu.option(o.name), `"${o.name}" is back`).toBeInViewport();
    }
    await expect(menu.consultasBack).toHaveCount(0);
  });

  test('TC-099 - The current option is highlighted, when it applies', tagsFor('TC-099'), async ({ page, home }) => {
    test.setTimeout(WALK_TIMEOUT);
    void home;
    const menu = new SideMenu(page);
    const activeOptions = async () =>
      (await menu.links.evaluateAll((els) => els.filter((e) => e.classList.contains('active')).map((e) => (e.textContent ?? '').trim())));

    await menu.open();
    expect(await activeOptions(), 'on the home page "Mis servicios" is highlighted').toEqual(['Mis servicios']);
    const color = (name: string) => menu.option(name).evaluate((e) => getComputedStyle(e).color);
    expect(await color('Mis servicios'), 'the highlight is visible').not.toBe(await color('Pagos'));
    await menu.close();

    await eachSoft(page, SIDE_MENU_OPTIONS.filter((o) => o !== MY_SERVICES), (d) => d.name, async (dest) => {
      await goByMenu(page, dest);
      if (dest.fullScreen) {
        observation(`${dest.name}: full-screen flow without the side menu, so no option can be highlighted there.`);
        return;
      }
      await menu.open();
      const active = await activeOptions();
      if (!active.length) observation(`${dest.name}: no menu option is highlighted.`);
      else expect(active, `${dest.name}: only the current option is highlighted`).toEqual([dest.name]);
      await menu.close();
    });
  });

  test('TC-100 - The menu opens again after moving to another section', tagsFor('TC-100'), async ({ page, home }) => {
    test.setTimeout(WALK_TIMEOUT);
    void home;
    // "Mis servicios" is left out: going back to it leaves a blank page (D-09, TC-085).
    await eachSoft(page, SIDE_MENU_OPTIONS.filter((o) => o !== MY_SERVICES), (d) => d.name, async (dest) => {
      await goByMenu(page, dest);
      // From a full-screen flow the menu comes back through the back button.
      const menu = await menuReady(page);
      await menu.open();
      for (const o of SIDE_MENU_OPTIONS) await expect(menu.option(o.name)).toBeInViewport();
      await menu.close();
    });
  });

  test('TC-101 - Moving through every menu option in a row', tagsFor('TC-101'), async ({ page, home }) => {
    test.setTimeout(WALK_TIMEOUT);
    void home;
    await eachSoft(page, ALL, (x) => x.label, ({ d, go }) => go(page, d));
  });

  test('TC-102 - Going back to "Mis servicios" from every section', tagsFor('TC-102'), async ({ page, home, services }) => {
    test.setTimeout(WALK_TIMEOUT);
    // Every step goes back to "Mis servicios", which leaves a blank page (D-09).
    expectedFailure('D-09');
    await eachSoft(page, ALL.filter((x) => x.d !== MY_SERVICES), (x) => x.label, async ({ d, go }) => {
      await go(page, d);
      await goByMenu(page, MY_SERVICES);
      await home.waitForDashboard();
      await expect(home.serviceItems).toHaveCount(services.length);
    });
  });

  test('TC-103 - The session stays active while navigating', tagsFor('TC-103'), async ({ page, home, api }) => {
    test.setTimeout(WALK_TIMEOUT);
    await eachSoft(page, ALL, (x) => x.label, async ({ d, go, label }) => {
      await go(page, d);
      // Full-screen flows show no user name; the session is checked by the
      // screen loading without a redirect to login (expectScreen).
      if (!d.fullScreen) await expect(home.userName, `${label}: the user is still shown`).toBeVisible();
    });
    // 401 = the session is no longer valid. 403 (no access to a resource) is
    // not a session problem: the Pagos screen asks for the billing data of
    // third-party lines and gets 403; it is noted, not failed.
    const forbidden = [...new Set(api.calls.filter((c) => /^403 /.test(c)).map((c) => c.replace(/\d{10}/, '<number>')))];
    if (forbidden.length) observation(`403 answers while navigating: ${forbidden.join('; ')}`);
    const unauthorized = api.calls.filter((c) => /^401 /.test(c));
    expect(unauthorized, 'no request was rejected as unauthenticated (401)').toEqual([]);
    await home.reloadHome();
    await expect(page).toHaveURL(HomePage.url);
  });

  test('TC-104 - No critical errors while navigating the menu', tagsFor('TC-104'), async ({ page, home, consoleLog, api }) => {
    test.setTimeout(WALK_TIMEOUT);
    void home;
    // Errors already there when the home page loads belong to TC-082 (D-01);
    // here only new ones count.
    const baseline = new Set(criticalErrors(consoleLog));
    const callsBefore = api.calls.length;
    await eachSoft(page, ALL, (x) => x.label, ({ d, go }) => go(page, d));

    // The error of D-09 (reported by TC-008 and TC-085) shows when a flow's back
    // button returns to "Mis servicios": noted, not counted as a new error.
    const all = criticalErrors(consoleLog).filter((e) => !baseline.has(e));
    if (all.some((e) => D09_ERROR.test(e))) defect('D-09');
    const fresh = all.filter((e) => !D09_ERROR.test(e));
    const serverErrors = [...new Set(api.calls.slice(callsBefore).filter((c) => /^5\d\d /.test(c)).map((c) => c.replace(/\d{10}/, '<number>')))];
    if (serverErrors.length) observation(`5xx errors while navigating: ${serverErrors.join('; ')}`);
    expect(fresh, 'no new JavaScript errors while navigating').toEqual([]);
  });
});
