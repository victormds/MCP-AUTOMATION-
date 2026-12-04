import { expect, type Locator, type Page } from '@playwright/test';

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
  /** Main elements of the screen. */
  ready: (page: Page) => Locator[];
}

export const SIDE_MENU_OPTIONS: MenuDestination[] = [
  {
    name: 'Mis servicios',
    path: '#/Pagina-Inicio',
    route: /#\/Pagina-Inicio/,
    title: 'Mis Servicios - Mi Claro',
    ready: (p) => [p.locator('#web-sidemenu').getByRole('heading', { name: 'Administrar servicios', level: 5 }), p.locator('h4.card-title')],
  },
  {
    name: 'Servicios de tercero',
    path: '#/Servicios-Terceros',
    route: /#\/Servicios-Terceros/,
    title: 'Servicios Terceros - Mi Claro',
    ready: (p) => [p.getByText('Servicio de tercero', { exact: true }), p.getByRole('button', { name: '+ Agregar servicios' })],
  },
  {
    name: 'Pagos',
    path: '#/Pagos',
    route: /#\/Pagos$/,
    title: 'Pagos - Mi Claro',
    ready: (p) => [p.getByRole('heading', { name: 'Seleccionados', level: 5 }), p.getByRole('heading', { name: 'Método de pago', level: 5 })],
  },
  {
    name: 'Recargas',
    path: '#/Recarga',
    route: /#\/Recarga$/,
    title: 'Recargas - Mi Claro',
    ready: (p) => [p.getByText('Compra de recarga'), p.getByRole('textbox', { name: 'Digita un monto' })],
  },
  {
    name: 'Averías',
    path: '#/Avería',
    route: /#\/Aver(í|%C3%AD)a$/,
    title: 'Consulta de Averias - Mi Claro',
    ready: (p) => [p.getByRole('heading', { name: 'Averías', level: 2 }), p.getByRole('button', { name: '+ Crear reporte de avería' })],
  },
  {
    name: 'Roaming',
    path: '#/Roaming',
    route: /#\/Roaming$/,
    title: 'Roaming - Mi Claro',
    ready: (p) => [p.getByText('Ajustes Roaming'), p.getByRole('textbox', { name: 'Seleccione o digita un número propio' })],
  },
  {
    name: 'Comprar Internet',
    path: '#/Compra-Paquetes',
    route: /#\/Compra-Paquetes$/,
    title: 'Compra de Internet - Mi Claro',
    ready: (p) => [p.getByText('Internet móvil', { exact: true }), p.getByRole('button', { name: 'Seleccionar servicio' })],
  },
];

export const CONSULTAS_OPTIONS: MenuDestination[] = [
  {
    name: 'Pagos',
    path: '#/Historial-pagos',
    route: /#\/Historial-pagos$/,
    title: 'Historico de pagos - Mi Claro',
    ready: (p) => [p.getByText('Historial de pagos'), p.getByRole('textbox', { name: 'Digita un número' })],
  },
  {
    name: 'Facturas',
    path: '#/Historial-facturas',
    route: /#\/Historial-facturas$/,
    title: 'Historico de facturas - Mi Claro',
    ready: (p) => [p.getByText('Historial de factura', { exact: true })],
  },
  {
    name: 'Llamadas salientes',
    path: '#/Historial-llamadas',
    route: /#\/Historial-llamadas$/,
    title: 'Historico de llamadas - Mi Claro',
    ready: (p) => [p.getByText('Historial de llamadas salientes'), p.getByRole('textbox', { name: 'Digita un número' })],
  },
  {
    name: 'Solicitudes',
    path: '#/Ordenes',
    route: /#\/Ordenes$/,
    title: 'Ordenes - Mi Claro',
    ready: (p) => [p.getByRole('heading', { name: 'Solicitudes', level: 2 })],
  },
  {
    name: 'Equipos en reparación',
    path: '#/Equipos-Reparacion',
    route: /#\/Equipos-Reparacion$/,
    title: 'Equipos en reparación - Mi Claro',
    ready: (p) => [p.getByRole('heading', { name: 'Equipos en reparación', level: 2 })],
  },
];

export class SideMenu {
  readonly page: Page;
  readonly button: Locator;
  readonly links: Locator;
  readonly consultasBack: Locator;

  constructor(page: Page) {
    this.page = page;
    this.button = page.getByRole('button', { name: 'menu' });
    this.links = page.locator('a.navbar-link');
    this.consultasBack = page.locator('button.drill-nav-btn').filter({ hasText: 'Consultas' });
  }

  /** Menu option. With the Consultas submenu open, the submenu options replace the main ones. */
  option(name: string): Locator {
    return this.links.filter({ hasText: new RegExp(`^\\s*${name}\\s*(chevron_right)?\\s*$`) }).first();
  }

  async open(): Promise<void> {
    await this.button.click();
    await expect(this.option('Consultas')).toBeInViewport();
  }

  async close(): Promise<void> {
    await this.page.mouse.click(1000, 600);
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
