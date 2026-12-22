import { expect, type Locator, type Page } from '@playwright/test';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../utils/env';

/**
 * Side menu of Mi Claro (opened with the "menu" button, top left).
 * Inspected in the app on 4 Dec 2026.
 *
 *   - Options are a.navbar-link, always in the DOM and off screen while the menu
 *     is closed: Mis servicios, Servicios de tercero | Pagos, Recargas, Averías,
 *     Roaming, Comprar Internet, Consultas (>). The current section has the
 *     class "active" (on the home page, "Mis servicios").
 *   - The menu closes with a click outside it; Escape does not close it.
 *   - "Consultas" replaces the options with a submenu: a back button
 *     (button.drill-nav-btn "arrow_back Consultas") and Pagos, Facturas,
 *     Llamadas salientes, Solicitudes, Equipos en reparación.
 *
 * Pagos, Recargas and Comprar Internet open full-screen flows: their own
 * header with a back button (button.btn-back) and no side menu or user name.
 * To go on from them, use the back button (leaveFullScreen()).
 *
 * Defect D-08: once the home page has finished loading, "Consultas" does not
 * open its submenu (the click hits the TypeError of D-01). It only opens if
 * clicked while the page is still loading.
 *
 * Each destination is described by its route, page title and a main element
 * that shows the screen loaded. The elements are labels and controls of the
 * screen, never account data.
 */

export interface MenuDestination {
  /** Option text in the menu. */
  name: string;
  /** Hash route of the screen, to open it directly. */
  path: string;
  /** URL of the screen. */
  route: RegExp;
  /** Browser tab title of the screen. */
  title: string;
  /**
   * Full-screen flow (Pagos, Recargas, Comprar Internet): its own header with
   * a back button (button.btn-back), without the side menu or the user name.
   */
  fullScreen: boolean;
  /** Main elements of the screen. */
  ready: (page: Page) => Locator[];
}

export const SIDE_MENU_OPTIONS: MenuDestination[] = [
  {
    name: 'Mis servicios',
    path: '#/Pagina-Inicio',
    route: /#\/Pagina-Inicio/,
    title: 'Mis Servicios - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.locator('#web-sidemenu').getByRole('heading', { name: 'Administrar servicios', level: 5 }), p.locator('h4.card-title')],
  },
  {
    name: 'Servicios de tercero',
    path: '#/Servicios-Terceros',
    route: /#\/Servicios-Terceros/,
    title: 'Servicios Terceros - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByText('Servicio de tercero', { exact: true }), p.getByRole('button', { name: '+ Agregar servicios' })],
  },
  {
    name: 'Pagos',
    path: '#/Pagos',
    route: /#\/Pagos$/,
    title: 'Pagos - Mi Claro',
    fullScreen: true,
    // "Seleccionados" with lines pending; "Sin servicios" when the account owes nothing.
    ready: (p) => [
      p.getByRole('heading', { name: 'Seleccionados', level: 5 }).or(p.getByText('Sin servicios', { exact: true })).first(),
      p.getByRole('heading', { name: 'Método de pago', level: 5 }),
    ],
  },
  {
    name: 'Recargas',
    path: '#/Recarga',
    route: /#\/Recarga$/,
    title: 'Recargas - Mi Claro',
    fullScreen: true,
    ready: (p) => [p.getByText('Compra de recarga'), p.getByRole('textbox', { name: 'Digita un monto' })],
  },
  {
    name: 'Averías',
    path: '#/Avería',
    route: /#\/Aver(í|%C3%AD)a$/,
    title: 'Consulta de Averias - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByRole('heading', { name: 'Averías', level: 2 }), p.getByRole('button', { name: '+ Crear reporte de avería' })],
  },
  {
    name: 'Roaming',
    path: '#/Roaming',
    route: /#\/Roaming$/,
    title: 'Roaming - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByText('Ajustes Roaming'), p.getByRole('textbox', { name: 'Seleccione o digita un número propio' })],
  },
  {
    name: 'Comprar Internet',
    path: '#/Compra-Paquetes',
    route: /#\/Compra-Paquetes$/,
    title: 'Compra de Internet - Mi Claro',
    fullScreen: true,
    ready: (p) => [p.getByText('Internet móvil', { exact: true }), p.getByRole('button', { name: 'Seleccionar servicio' })],
  },
];

export const CONSULTAS_OPTIONS: MenuDestination[] = [
  {
    name: 'Pagos',
    path: '#/Historial-pagos',
    route: /#\/Historial-pagos$/,
    title: 'Historico de pagos - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByText('Historial de pagos'), p.getByRole('textbox', { name: 'Digita un número' })],
  },
  {
    name: 'Facturas',
    path: '#/Historial-facturas',
    route: /#\/Historial-facturas$/,
    title: 'Historico de facturas - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByText('Historial de factura', { exact: true })],
  },
  {
    name: 'Llamadas salientes',
    path: '#/Historial-llamadas',
    route: /#\/Historial-llamadas$/,
    title: 'Historico de llamadas - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByText('Historial de llamadas salientes'), p.getByRole('textbox', { name: 'Digita un número' })],
  },
  {
    name: 'Solicitudes',
    path: '#/Ordenes',
    route: /#\/Ordenes$/,
    title: 'Ordenes - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByRole('heading', { name: 'Solicitudes', level: 2 })],
  },
  {
    name: 'Equipos en reparación',
    path: '#/Equipos-Reparacion',
    route: /#\/Equipos-Reparacion$/,
    title: 'Equipos en reparación - Mi Claro',
    fullScreen: false,
    ready: (p) => [p.getByRole('heading', { name: 'Equipos en reparación', level: 2 })],
  },
];

/**
 * Closes the side menu with a click outside it (Escape does not close it).
 * Picks a point on the right part of the window (the menu opens on the left)
 * that is not a link, button or field, so the click only closes the menu,
 * whatever the window size.
 */
export async function clickOutsideMenu(page: Page): Promise<void> {
  const point = await page.evaluate(() => {
    const candidates = [[0.73, 0.67], [0.9, 0.5], [0.6, 0.9], [0.95, 0.95], [0.8, 0.3], [0.97, 0.6]];
    const interactive = 'a, button, input, select, textarea, label, [role="button"], [role="tab"], [role="link"], [onclick]';
    // Right edge of the open menu: on narrow (mobile) windows it covers most of the width.
    const menuRight = Math.max(0, ...Array.from(document.querySelectorAll('a.navbar-link')).map((e) => e.getBoundingClientRect().right));
    for (const [fx, fy] of candidates) {
      const x = Math.round(window.innerWidth * fx);
      const y = Math.round(window.innerHeight * fy);
      if (x <= menuRight + 8) continue;
      const el = document.elementFromPoint(x, y);
      if (el && !el.closest(interactive)) return { x, y };
    }
    return { x: window.innerWidth - 5, y: Math.round(window.innerHeight * 0.67) };
  });
  await page.mouse.click(point.x, point.y);
}

export class SideMenu {
  readonly page: Page;
  readonly button: Locator;
  readonly links: Locator;
  readonly consultasBack: Locator;
  /** Back button of the full-screen flows (Pagos, Recargas, Comprar Internet). */
  readonly backButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.button = page.getByRole('button', { name: 'menu' });
    this.links = page.locator('a.navbar-link');
    this.consultasBack = page.locator('button.drill-nav-btn').filter({ hasText: 'Consultas' });
    this.backButton = page.locator('button.btn-back');
  }

  /**
   * Leaves a full-screen flow with its back button, so the side menu is
   * available again. Does nothing when the menu button is already shown.
   * Returns false if the back button did not bring the menu back (it leads to
   * the home page, which stays blank: defect D-09); the home page is then
   * reloaded.
   */
  async leaveFullScreen(): Promise<boolean> {
    if (await this.button.isVisible()) return true;
    await this.backButton.click();
    const back = await this.button.waitFor({ timeout: PAGE_LOAD_TIMEOUT }).then(() => true, () => false);
    if (!back) {
      await this.page.goto(`${APP_URL}#/Pagina-Inicio`);
      await this.page.reload();
      await this.button.waitFor({ timeout: PAGE_LOAD_TIMEOUT });
    }
    return back;
  }

  /**
   * Menu option. With the Consultas submenu open, the submenu options replace
   * the main ones. Case-insensitive: on "Servicios de tercero" the menu says
   * "Comprar internet", elsewhere "Comprar Internet".
   */
  option(name: string): Locator {
    return this.links.filter({ hasText: new RegExp(`^\\s*${name}\\s*(chevron_right)?\\s*$`, 'i') }).first();
  }

  /** Left edge of the menu: 0 when fully open, negative while it slides. */
  private async menuLeft(): Promise<number> {
    return this.links.first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  }

  async open(): Promise<void> {
    // After choosing an option the menu slides closed; a click while it is
    // still closing is lost. Wait for it to finish closing first.
    if (await this.isOpen()) {
      const closed = await expect(this.option('Consultas')).not.toBeInViewport({ timeout: 3_000 }).then(() => true, () => false);
      if (!closed) return; // it is really open
    }
    await this.button.click();
    await expect(this.option('Consultas')).toBeInViewport();
    // Wait until it has finished sliding in.
    await expect.poll(() => this.menuLeft(), { message: 'the side menu is fully open' }).toBeGreaterThanOrEqual(0);
  }

  async close(): Promise<void> {
    await clickOutsideMenu(this.page);
    await expect(this.option('Consultas')).not.toBeInViewport();
  }

  async isOpen(): Promise<boolean> {
    return this.links.first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.right > 0 && r.left < window.innerWidth && r.width > 0;
    });
  }

  /** Opens the menu and Consultas. Returns false when the submenu does not open (defect D-08). */
  async openConsultas(): Promise<boolean> {
    await this.open();
    await this.option('Consultas').click();
    return this.consultasBack.waitFor({ timeout: 5_000 }).then(() => true, () => false);
  }
}
