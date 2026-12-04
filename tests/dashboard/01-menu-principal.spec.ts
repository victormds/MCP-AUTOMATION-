import { test, expect } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { observation } from '../../utils/results';

// Section 1 - Menú principal. Starts logged in (session saved by tests/auth.setup.ts).

test.describe('1. Menú principal', () => {
  test('TC-001 - El menú principal carga correctamente después del inicio de sesión', async ({ page, home, services }) => {
    await expect(page).toHaveURL(HomePage.url);
    await expect(page).toHaveTitle(HomePage.title);
    await expect(home.banner).toBeVisible();
    await expect(home.topTab('Mis servicios')).toBeVisible();
    await expect(home.topTab('Servicios de tercero')).toBeVisible();
    await expect(home.lineNumber).toBeVisible();
    await expect(home.manageServicesHeading).toBeVisible();
    await expect(home.serviceItems).toHaveCount(services.length);
    // Still on the protected route a moment later: the session is valid.
    await page.waitForTimeout(1_000);
    await expect(page).toHaveURL(HomePage.url);
  });

  test('TC-002 - Se visualiza el logo de Mi Claro', async ({ home }) => {
    await expect(home.logoImage).toBeVisible();
    await expect(home.logoImage).toHaveAttribute('src', /mi-claro-logo/);
    const loaded = await home.logoImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
    expect(loaded, 'the logo image file loads').toBe(true);
    if (!(await home.logoImage.getAttribute('alt'))) {
      observation('El logo tiene alt="" y el enlace del logo no tiene nombre accesible.');
    }
  });

  test('TC-003 - Se visualiza el nombre del usuario autenticado', async ({ home, api }) => {
    await expect(home.userName).toBeVisible();
    const shown = (await home.userName.innerText()).trim();
    expect(shown, 'user name is not empty').not.toBe('');
    const fullName = String(api.account?.fullName ?? '').trim();
    expect(fullName, 'the account API returned fullName').not.toBe('');
    const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').toUpperCase().trim();
    expect(norm(shown), 'shown name is the authenticated user name').toBe(norm(fullName));
  });

  test('TC-004 - El menú hamburguesa abre y cierra', async ({ home }) => {
    const options = ['Mis servicios', 'Servicios de tercero', 'Pagos', 'Recargas', 'Averías', 'Roaming', 'Comprar Internet', 'Consultas'];
    await expect(home.sideMenuLink('Pagos')).not.toBeInViewport();

    await home.sideMenuButton.click();
    for (const name of options) {
      await expect(home.sideMenuLink(name), `"${name}" in the open menu`).toBeInViewport();
    }

    await home.closeSideMenu();
    for (const name of options) {
      await expect(home.sideMenuLink(name), `"${name}" hidden after closing`).not.toBeInViewport();
    }
    observation('El menú lateral se cierra con un clic fuera de él; la tecla Escape no lo cierra.');
  });

  test('TC-005 - El menú de perfil se abre', async ({ home }) => {
    // The dropdown is always in the DOM (and "visible" to Playwright), clipped
    // until the hover: check whether its links are really on screen.
    expect(await home.isOnTop(home.profileLink), '"Perfil" is not shown before the hover').toBe(false);
    await home.openUserMenu();
    for (const link of [home.profileLink, home.cardsLink, home.logoutLink]) {
      await expect.poll(() => home.isOnTop(link), `${link} is shown after the hover`).toBe(true);
    }
  });

  test('TC-006 - La pestaña Mis servicios está seleccionada por defecto', async ({ home }) => {
    await expect(home.topTab('Mis servicios')).toHaveClass(/\bactive\b/);
    await expect(home.topTab('Servicios de tercero')).not.toHaveClass(/\bactive\b/);
  });

  test('TC-007 - Navegación hacia Servicios de tercero', async ({ page, home }) => {
    await home.topTab('Servicios de tercero').click();
    await expect(page).toHaveURL(/#\/Servicios-Terceros/);
    await expect(home.topTab('Servicios de tercero')).toHaveClass(/\bactive\b/);
    await expect(home.topTab('Mis servicios')).not.toHaveClass(/\bactive\b/);
    await expect(page.getByText('Servicio de tercero', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Agregar servicios' })).toBeVisible();
    await expect(home.lineNumber).toBeHidden();
  });

  test('TC-008 - Regreso a Mis servicios', async ({ page, home, services }) => {
    const defaultNumber = (await home.lineNumber.innerText()).trim();
    await home.topTab('Servicios de tercero').click();
    await expect(page).toHaveURL(/#\/Servicios-Terceros/);

    await home.topTab('Mis servicios').click();
    await expect(page).toHaveURL(HomePage.url);
    await expect(home.topTab('Mis servicios')).toHaveClass(/\bactive\b/);
    await home.waitForDashboard();
    await expect(home.lineNumber).toHaveText(defaultNumber);
    await expect(home.serviceItems).toHaveCount(services.length);
  });
});
