import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Side menu of Mi Claro (opened with the "menu" button, top left).
 *
 * Confirmed in the app (4 Dec 2026):
 *   - Main options: Mis servicios, Servicios de tercero | Pagos, Recargas,
 *     Averías, Roaming, Comprar Internet, Consultas (>).
 *   - "Consultas" opens a submenu with a back header "← Consultas" and the
 *     options Pagos, Facturas, Llamadas salientes, Solicitudes, Equipos en reparación.
 *   - Links are a.navbar-link, always in the DOM and off screen while the menu is closed.
 *   - The menu closes with a click outside it; Escape does not close it.
 *   - On the home page, "Mis servicios" is shown highlighted (red, with a bar).
 *
 * NOT confirmed yet (the backend was down): which screen each option opens.
 * Fill in `route` and `ready` in SIDE_MENU_OPTIONS / CONSULTAS_OPTIONS once the
 * app is inspected; until then the tests run only generic checks and mark the
 * case "Pendiente de inspección".
 */

export interface MenuDestination {
  /** Option text in the menu. */
  name: string;
  /** Expected URL after choosing it. undefined = not inspected yet. */
  route?: RegExp;
  /** A main element of the destination screen. undefined = not inspected yet. */
  ready?: (page: Page) => Locator;
}

export const SIDE_MENU_OPTIONS: MenuDestination[] = [
  {
    name: 'Mis servicios',
    route: /#\/Pagina-Inicio/,
    ready: (p) => p.getByRole('heading', { name: 'Administrar servicios', level: 5 }),
  },
  {
    name: 'Servicios de tercero',
    route: /#\/Servicios-Terceros/,
    ready: (p) => p.getByRole('button', { name: '+ Agregar servicios' }),
  },
  { name: 'Pagos' },
  { name: 'Recargas' },
  { name: 'Averías' },
  { name: 'Roaming' },
  // The "Comprar Internet" link of the usage card opens #/Seleccion-Paquetes/...;
  // not confirmed that the side menu option does the same.
  { name: 'Comprar Internet' },
];

export const CONSULTAS_OPTIONS: MenuDestination[] = [
  { name: 'Pagos' },
  { name: 'Facturas' },
  { name: 'Llamadas salientes' },
  { name: 'Solicitudes' },
  { name: 'Equipos en reparación' },
];

export class SideMenu {
  readonly page: Page;
  readonly button: Locator;
  readonly links: Locator;

  constructor(page: Page) {
    this.page = page;
    this.button = page.getByRole('button', { name: 'menu' });
    this.links = page.locator('a.navbar-link');
  }

  /** Main menu option (first match: "Pagos" also exists in the Consultas submenu). */
  option(name: string): Locator {
    return this.links.filter({ hasText: new RegExp(`^\\s*${name}\\s*(chevron_right)?\\s*$`) }).first();
  }

  /** Option of the Consultas submenu: the copy that is on screen. */
  consultasOption(name: string): Locator {
    return this.page
      .locator('a, button, li, span')
      .filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) })
      .filter({ visible: true })
      .last();
  }

  /** "← Consultas" header of the submenu. */
  get consultasBack(): Locator {
    return this.page
      .locator('a, button, div, span')
      .filter({ hasText: /^\s*(arrow_back|keyboard_backspace|←)?\s*Consultas\s*$/ })
      .filter({ hasNotText: 'chevron_right' })
      .filter({ visible: true })
      .last();
  }

  async open(): Promise<void> {
    await this.button.click();
    await expect(this.option('Pagos')).toBeInViewport();
  }

  async close(): Promise<void> {
    await this.page.mouse.click(1000, 600);
    await expect(this.option('Pagos')).not.toBeInViewport();
  }

  async isOpen(): Promise<boolean> {
    return this.option('Pagos').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.right > 0 && r.left < window.innerWidth && r.width > 0;
    });
  }

  async openConsultas(): Promise<void> {
    await this.open();
    await this.option('Consultas').click();
    await expect(this.consultasOption('Facturas')).toBeInViewport();
  }
}
