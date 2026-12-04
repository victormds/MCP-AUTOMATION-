import { type Locator, type Page } from '@playwright/test';

/**
 * Mi Claro home page, "Mis servicios" (miclaro.claro.com.do/#/Pagina-Inicio).
 *
 * The route is protected: without a session it redirects to the SSO login page.
 *
 * Layout:
 *   - Header: side-menu button, user name with a dropdown (Perfil, Mis Tarjetas,
 *     Cerrar sesión) and the "Mis servicios" / "Servicios de tercero" tabs.
 *   - Line card: selected number (h4), status, plan and "Ver detalles del plan".
 *   - Internet / Cambiazo tabs, plus a Factura (postpaid) or Balance (prepaid) panel.
 *   - "Administrar servicios": the account's lines; clicking one selects it.
 *
 * The side menu links are always in the DOM, off screen until the menu opens.
 */
export class HomePage {
  static readonly address = 'https://miclaro.claro.com.do/#/Pagina-Inicio';
  static readonly url = /^https:\/\/miclaro\.claro\.com\.do\/.*#\/Pagina-Inicio/;
  static readonly title = 'Mis Servicios - Mi Claro';

  readonly page: Page;
  readonly banner: Locator;
  readonly userName: Locator;
  readonly logoutLink: Locator;
  readonly sideMenuButton: Locator;
  readonly thirdPartyServicesTab: Locator;

  readonly lineNumber: Locator;
  readonly lineStatus: Locator;
  readonly planDetailsButton: Locator;
  readonly planDetailsCloseButton: Locator;

  readonly internetTab: Locator;
  readonly cambiazoTab: Locator;
  readonly tabPanel: Locator;

  readonly manageServicesHeading: Locator;
  readonly lineLinks: Locator;

  constructor(page: Page) {
    this.page = page;
    this.banner = page.getByRole('banner');
    // The user name opens the dropdown on hover. Its icon is covered by the
    // tab bar, so hovering the icon does not work.
    this.userName = this.banner.locator('.user-settings-username');
    this.logoutLink = page.getByRole('link', { name: /Cerrar sesión/ });
    this.sideMenuButton = page.getByRole('button', { name: 'menu' });
    this.thirdPartyServicesTab = this.banner.getByText('Servicios de tercero', { exact: true });

    this.lineNumber = page.getByRole('heading', { level: 4 });
    this.lineStatus = page.getByText('Activo', { exact: true });
    this.planDetailsButton = page.getByRole('button', { name: 'Ver detalles del plan' });
    this.planDetailsCloseButton = page.getByRole('button', { name: 'close' });

    this.internetTab = page.getByRole('tab', { name: 'Internet' });
    this.cambiazoTab = page.getByRole('tab', { name: 'Cambiazo' });
    this.tabPanel = page.getByRole('tabpanel').first();

    this.manageServicesHeading = page.getByRole('heading', { name: 'Administrar servicios', level: 5 });
    this.lineLinks = page.getByRole('listitem').getByRole('link');
  }

  async goto(): Promise<void> {
    await this.page.goto(HomePage.address);
    await this.lineNumber.waitFor();
  }

  /** Side menu entry, e.g. "Pagos" or "Consultas". */
  sideMenuLink(name: string): Locator {
    return this.page.getByRole('link', { name: new RegExp(`^${name}`) });
  }

  /** Formats a 10-digit number the way Mi Claro shows it: 8099131515 -> "(809) 913-1515". */
  static formatPhone(phone: string): string {
    const d = phone.replace(/\D/g, '');
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  }

  async openUserMenu(): Promise<void> {
    await this.userName.hover();
  }
}
