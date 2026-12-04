import { expect, type Locator, type Page } from '@playwright/test';
import type { MiClaroService } from '../utils/services';

/**
 * Mi Claro home page / main menu, "Mis servicios" (miclaro.claro.com.do/#/Pagina-Inicio).
 *
 * The route is protected: without a session it redirects to the SSO login page.
 *
 * Layout (taken from the real DOM):
 *   - Header: side-menu button, logo (a.branding-logo), user name with a hover
 *     dropdown (Perfil, Mis Tarjetas, Cerrar sesión), tabs "Mis servicios" /
 *     "Servicios de tercero" (the current one has the class "active").
 *   - Service card: number (h4.card-title), status (.card-status), plan,
 *     "Ver detalles del plan" (not for prepaid), "Fecha de corte:" (postpaid)
 *     or "Fecha de suspensión:" (prepaid).
 *   - Usage card (#nav-tab / #nav-tabContent): tabs that depend on the service
 *     (postpaid: Internet, Minutos, SMS, Cambiazo; prepaid: Internet, Cambiazo;
 *     multiplan: Minutos, Internet, Claro tv). The active tab and panel have
 *     the class "active".
 *   - Billing card (#mcp-sc-dashboard-subcrition): "Factura" or, for prepaid, "Balance".
 *   - "Administrar servicios": li#service-list-item-id-<msisdn>; the selected
 *     service's link has the class "active".
 *
 * Side menu links are always in the DOM, off screen until the menu opens.
 * Going to the same #/ route with page.goto() does not reload the app.
 */
export class HomePage {
  static readonly address = 'https://miclaro.claro.com.do/#/Pagina-Inicio';
  static readonly url = /^https:\/\/miclaro\.claro\.com\.do\/.*#\/Pagina-Inicio/;
  static readonly title = 'Mis Servicios - Mi Claro';
  static readonly loginUrl = /usuario\.claro\.com\.do\/login/;

  readonly page: Page;

  // Header
  readonly banner: Locator;
  readonly logoLink: Locator;
  readonly logoImage: Locator;
  readonly userName: Locator;
  readonly sideMenuButton: Locator;
  readonly profileLink: Locator;
  readonly cardsLink: Locator;
  readonly logoutLink: Locator;

  // Service card
  readonly lineNumber: Locator;
  readonly lineStatus: Locator;
  readonly planName: Locator;
  readonly planDetailsButton: Locator;
  readonly dateLabel: Locator;
  readonly dateValue: Locator;

  // Plan details modal
  readonly planModal: Locator;
  readonly planModalOpen: Locator;
  readonly planModalTitle: Locator;
  readonly planModalPlanName: Locator;
  readonly planModalItems: Locator;
  readonly planModalClose: Locator;

  // Usage card
  readonly usageTabs: Locator;
  readonly activeUsageTab: Locator;
  readonly activePanel: Locator;
  readonly moreButton: Locator;
  readonly moreContent: Locator;

  // Billing card
  readonly billingCard: Locator;
  readonly billingTitle: Locator;
  readonly billingPane: Locator;
  readonly upToDateMessage: Locator;
  readonly upToDateImage: Locator;

  // Administrar servicios
  readonly manageServicesHeading: Locator;
  readonly serviceItems: Locator;

  constructor(page: Page) {
    this.page = page;

    this.banner = page.getByRole('banner');
    this.logoLink = page.locator('a.branding-logo');
    this.logoImage = this.logoLink.locator('img');
    // The name opens the dropdown on hover; its icon is covered by the tab bar.
    this.userName = this.banner.locator('.user-settings-username');
    this.sideMenuButton = page.getByRole('button', { name: 'menu' });
    this.profileLink = page.getByRole('link', { name: /Perfil/ });
    this.cardsLink = page.getByRole('link', { name: /Mis Tarjetas/ });
    this.logoutLink = page.getByRole('link', { name: /Cerrar sesión/ });

    this.lineNumber = page.locator('h4.card-title');
    this.lineStatus = page.locator('.card-status');
    this.planName = page.locator('p').filter({ hasText: /^\s*Plan\s*$/ }).locator('xpath=following-sibling::p[1]');
    this.planDetailsButton = page.getByRole('button', { name: 'Ver detalles del plan' });
    this.dateLabel = page.locator('p').filter({ hasText: /^\s*Fecha de (corte|suspensión):\s*$/ });
    this.dateValue = this.dateLabel.locator('xpath=following-sibling::p[1]');

    this.planModal = page.locator('#sidecard-modal');
    this.planModalOpen = page.locator('#sidecard-modal.show');
    this.planModalTitle = this.planModal.getByText('Detalles del plan', { exact: true });
    this.planModalPlanName = this.planModal.locator('.modal-header p');
    this.planModalItems = this.planModal.locator('li');
    this.planModalClose = this.planModal.locator('button.modal-close');

    this.usageTabs = page.locator('#nav-tab [role="tab"]');
    this.activeUsageTab = page.locator('#nav-tab [role="tab"].active');
    this.activePanel = page.locator('#nav-tabContent > [role="tabpanel"].active');
    this.moreButton = this.activePanel.locator('button[id$="-hide-detail"]');
    this.moreContent = this.activePanel.locator('.multi-collapse');

    this.billingCard = page.locator('#mcp-sc-dashboard-subcrition');
    this.billingTitle = this.billingCard.locator('.nav-link.single-active');
    this.billingPane = this.billingCard.locator('.tab-content > .tab-pane.active');
    this.upToDateMessage = this.billingPane.getByText('¡Tu servicio está al día!');
    this.upToDateImage = this.billingPane.locator('img[src*="service_up_to_date"]');

    this.manageServicesHeading = page.getByRole('heading', { name: 'Administrar servicios', level: 5 });
    this.serviceItems = page.locator('li.service-list-item');
  }

  // ---------- navigation and waits ----------

  async goto(): Promise<void> {
    await this.page.goto(HomePage.address);
    await this.waitForDashboard();
  }

  /**
   * Waits until the dashboard has its data. Right after loading, the usage
   * card shows "No tienes paquete de Internet vigente" for a moment before
   * the real data arrives, so waiting for the card alone is not enough.
   */
  async waitForDashboard(): Promise<void> {
    await expect(this.lineNumber).toBeVisible({ timeout: 30_000 });
    await this.page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    await expect(this.activePanel).toBeVisible();
  }

  topTab(name: 'Mis servicios' | 'Servicios de tercero'): Locator {
    return this.banner.getByText(name, { exact: true });
  }

  sideMenuLink(name: string): Locator {
    return this.page.getByRole('link', { name: new RegExp(`^${name}`) });
  }

  async closeSideMenu(): Promise<void> {
    // The menu closes with a click outside it (Escape does not close it).
    await this.page.mouse.click(1000, 600);
  }

  async openUserMenu(): Promise<void> {
    await this.userName.hover();
  }

  // ---------- services ----------

  serviceItem(s: MiClaroService): Locator {
    return this.page.locator(`#service-list-item-id-${s.msisdn}`);
  }

  serviceLink(s: MiClaroService): Locator {
    return this.serviceItem(s).locator('a');
  }

  async selectService(s: MiClaroService): Promise<void> {
    await this.serviceLink(s).click();
    await expect(this.lineNumber).toHaveText(s.display);
    await this.page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    await expect(this.activePanel).toBeVisible();
  }

  /** msisdn of every service in "Administrar servicios", in screen order. */
  async listedMsisdns(): Promise<string[]> {
    const ids = await this.serviceItems.evaluateAll((els) => els.map((e) => e.id));
    return ids.map((id) => id.replace('service-list-item-id-', ''));
  }

  // ---------- plan details ----------

  async openPlanDetails(timeout = 10_000): Promise<boolean> {
    await this.planDetailsButton.click();
    return this.planModalOpen.waitFor({ timeout }).then(() => true, () => false);
  }

  // ---------- usage card ----------

  usageTab(name: string): Locator {
    return this.page.locator('#nav-tab').getByRole('tab', { name, exact: true });
  }

  async usageTabNames(): Promise<string[]> {
    return (await this.usageTabs.allInnerTexts()).map((t) => t.trim());
  }

  async openUsageTab(name: string): Promise<void> {
    await this.usageTab(name).click();
    await expect(this.usageTab(name)).toHaveClass(/\bactive\b/);
    await expect(this.activePanel).toBeVisible();
  }

  /** Header figures of the active usage panel: { Total: "1.00 GB", Consumido: ..., Disponible: ... }. */
  async readSummary(): Promise<Record<string, string>> {
    return this.activePanel.locator('.grid-info-container .grid-item').evaluateAll((items) => {
      const out: Record<string, string> = {};
      for (const item of items) {
        const label = item.querySelector('.grid-item-label')?.textContent?.replace(/\s+/g, ' ').trim();
        const value = item.querySelector('.grid-item-data')?.textContent?.replace(/\s+/g, ' ').trim();
        if (label && value) out[label] = value;
      }
      return out;
    });
  }

  /** Detail blocks under "Ver más" (read from the DOM, expanded or not). */
  async readDetails(): Promise<{ title: string; items: Record<string, string> }[]> {
    return this.activePanel.locator('.multi-collapse h5.grid-info-title').evaluateAll((titles) =>
      titles.map((h5) => {
        const items: Record<string, string> = {};
        for (const item of Array.from(h5.parentElement?.querySelectorAll('.grid-item') ?? [])) {
          const label = item.querySelector('.grid-item-label')?.textContent?.replace(/\s+/g, ' ').trim();
          const value = item.querySelector('.grid-item-data')?.textContent?.replace(/\s+/g, ' ').trim();
          if (label && value) items[label] = value;
        }
        return { title: (h5.textContent ?? '').replace(/\s+/g, ' ').trim(), items };
      }),
    );
  }

  /** Visible text of the active usage panel, normalized. */
  async panelText(): Promise<string> {
    return (await this.activePanel.innerText()).replace(/\s+/g, ' ').trim();
  }

  // Internet panel
  get buyInternetLink(): Locator {
    return this.activePanel.locator('#buy-internet-dashboard');
  }
  get noInternetPackage(): Locator {
    return this.activePanel.getByText('No tienes paquete de Internet vigente');
  }
  get buyInternetNoPackageButton(): Locator {
    return this.activePanel.locator('#mcp-btn-dashboard-internet-usage-purshe-internet-down');
  }

  // Cambiazo panel
  get cambiazoSection(): Locator {
    return this.activePanel.locator('#mcp-sc-cambiazo');
  }

  // ---------- billing card ----------

  /** Label/value pairs of the active billing pane (prepaid "Balance"). */
  async readBillingItems(): Promise<Record<string, string>> {
    return this.billingPane.locator('.grid-item').evaluateAll((items) => {
      const out: Record<string, string> = {};
      for (const item of items) {
        const label = item.querySelector('.grid-item-label')?.textContent?.replace(/\s+/g, ' ').trim();
        const value = item.querySelector('.grid-item-data')?.textContent?.replace(/\s+/g, ' ').trim();
        if (label && value) out[label] = value;
      }
      return out;
    });
  }
}
