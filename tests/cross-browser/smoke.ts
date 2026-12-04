import { test, expect } from '../../fixtures/mi-claro';
import { LoginPage } from '../../pages/login.page';
import { SideMenu, CONSULTAS_OPTIONS } from '../../pages/side-menu.component';
import { openScreen } from '../../pages/screen';
import { SSO_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { tagsFor } from '../../utils/tags';

/**
 * Cross-browser smoke: the login page, the main menu with every service, the
 * side menu and a Consultas screen, in one browser engine. Used by
 * firefox.spec.ts and webkit.spec.ts (one case id per browser).
 */
export function smoke(id: string, browser: string): void {
  test(`${id} - ${browser}: login page, main menu, side menu and a Consultas screen work`, tagsFor(id), async ({ page, home, services, browser: b }) => {
    await test.step('Login page (no session)', async () => {
      const context = await b.newContext({ storageState: { cookies: [], origins: [] }, baseURL: SSO_URL });
      const p = await context.newPage();
      const login = new LoginPage(p);
      await login.goto();
      await expect(login.heading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await expect(login.usernameInput).toBeEditable();
      await expect(login.passwordInput).toHaveAttribute('type', 'password');
      await expect(login.loginButton).toBeEnabled();
      await context.close();
    });

    await test.step('Main menu with every service', async () => {
      await expect(home.lineNumber).toBeVisible();
      await expect(home.serviceItems).toHaveCount(services.length);
      await expect(home.activePanel).toBeVisible();
      await expect(home.userName).toBeVisible();
    });

    await test.step('Side menu opens and closes', async () => {
      const menu = new SideMenu(page);
      await menu.open();
      expect(await menu.isOpen()).toBe(true);
      await menu.close();
      expect(await menu.isOpen()).toBe(false);
    });

    await test.step('A Consultas screen loads', async () => {
      const dest = CONSULTAS_OPTIONS.find((o) => o.name === 'Facturas')!;
      await openScreen(page, dest.path);
      await expect(page).toHaveTitle(dest.title);
      for (const element of dest.ready(page)) await expect(element).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    });
  });
}
