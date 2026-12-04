import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/home.page';

// These tests start already logged in, with the session saved by tests/auth.setup.ts.
// They only look and navigate: nothing is bought, paid or changed on the account.

const phone = process.env.CLARO_PHONE ?? '';

test.describe('Home - Mi Claro (authenticated)', () => {
  let home: HomePage;

  test.beforeEach(async ({ page }) => {
    home = new HomePage(page);
    await home.goto();
  });

  test('TC005 - Home page loads with the user and the main line', async ({ page }) => {
    await expect(page).toHaveURL(HomePage.url);
    await expect(page).toHaveTitle(HomePage.title);
    await expect(home.userName).toBeVisible();
    await expect(home.userName).toHaveText(/\S/);
    if (phone) await expect(home.lineNumber).toHaveText(HomePage.formatPhone(phone));
    await expect(home.lineStatus).toBeVisible();
    await expect(home.planDetailsButton).toBeVisible();
  });

  test('TC006 - "Ver detalles del plan" opens and closes the plan details', async ({ page }) => {
    const modalTitle = page.getByText('Detalles del plan', { exact: true });
    await expect(modalTitle).toBeHidden();

    await home.planDetailsButton.click();
    await expect(modalTitle).toBeVisible();
    await expect(page.getByRole('link', { name: /Países roaming incluidos en mi plan/ })).toBeVisible();

    await home.planDetailsCloseButton.click();
    await expect(modalTitle).toBeHidden();
  });

  test('TC007 - Internet and Cambiazo tabs switch their content', async ({ page }) => {
    // The active tab has the "active" class (aria-selected only appears after a click).
    const active = /\bactive\b/;
    await expect(home.internetTab).toHaveClass(active);

    await home.cambiazoTab.click();
    await expect(home.cambiazoTab).toHaveClass(active);
    await expect(home.internetTab).not.toHaveClass(active);
    await expect(page.getByText('Consulta de Cambiazo')).toBeVisible();

    await home.internetTab.click();
    await expect(home.internetTab).toHaveClass(active);
    await expect(page.getByText('Consulta de Cambiazo')).toBeHidden();
  });

  test('TC008 - Choosing another line in "Administrar servicios" shows that line', async () => {
    await expect(home.manageServicesHeading).toBeVisible();
    const count = await home.lineLinks.count();
    test.skip(count < 2, 'The account has only one line');

    const current = (await home.lineNumber.textContent())?.trim() ?? '';
    const other = home.lineLinks.filter({ hasNotText: current }).first();
    const otherNumber = ((await other.textContent()) ?? '').match(/\(\d{3}\) \d{3}-\d{4}/)?.[0];
    expect(otherNumber, 'each line link shows its number').toBeTruthy();

    await other.click();
    await expect(home.lineNumber).toHaveText(otherNumber!);
  });

  test('TC009 - Side menu shows the main options and the Consultas submenu', async ({ page }) => {
    const options = ['Pagos', 'Recargas', 'Averías', 'Roaming', 'Comprar Internet', 'Consultas'];
    await expect(home.sideMenuLink('Pagos')).not.toBeInViewport();

    await home.sideMenuButton.click();
    for (const name of options) {
      await expect(home.sideMenuLink(name), `"${name}" in the side menu`).toBeInViewport();
    }

    await home.sideMenuLink('Consultas').click();
    for (const name of ['Facturas', 'Llamadas salientes', 'Solicitudes', 'Equipos en reparación']) {
      await expect(page.getByText(name, { exact: true }), `"${name}" in Consultas`).toBeInViewport();
    }
  });

  test('TC010 - "Servicios de tercero" tab opens the third-party services page', async ({ page }) => {
    await home.thirdPartyServicesTab.click();
    await expect(page).toHaveURL(/#\/Servicios-Terceros/);
    await expect(page.getByRole('button', { name: '+ Agregar servicios' })).toBeVisible();
  });
});
