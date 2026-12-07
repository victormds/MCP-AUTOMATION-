import { expect, type Locator, type Page } from '@playwright/test';
import type { MiClaroService } from '../utils/services';
import { APP_URL, PAGE_LOAD_TIMEOUT, SSO_URL, escapeRegExp } from '../utils/env';
import { defect } from '../utils/results';
import { clickOutsideMenu } from './side-menu.component';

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
 *     service's link has the class "active". The page renders two copies of
 *     this list: the desktop one (#web-sidemenu, visible) and a mobile one
 *     (#mobile-sidemenu, hidden, items without id). Locators use the desktop one.
 *
 * Known defect D-07: after choosing another service, clicking the default
 * (postpaid) service again does nothing (the switch stops on the TypeError of
 * D-01). selectService() reloads the page in that case so tests that only need
 * to look at a service can go on; switchService() does not, for the tests that
 * check the switch itself.
 *
 * Side menu links are always in the DOM, off screen until the menu opens.
 * Going to the same #/ route with page.goto() does not reload the app.
 */
export class HomePage {
  static readonly address = `${APP_URL}#/Pagina-Inicio`;
  static readonly url = new RegExp(`^${escapeRegExp(APP_URL)}.*#/Pagina-Inicio`);
  static readonly title = 'Mis Servicios - Mi Claro';
  static readonly loginUrl = new RegExp(`${escapeRegExp(SSO_URL)}login`);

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

    const servicesPanel = page.locator('#web-sidemenu');
    this.manageServicesHeading = servicesPanel.getByRole('heading', { name: 'Administrar servicios', level: 5 });
    this.serviceItems = servicesPanel.locator('li.service-list-item');
  }

  /** msisdn of the service selected when the page loaded. */
  defaultMsisdn?: string;

  /** True when the element is really on screen: it is the topmost element at its center. */
  async isOnTop(locator: Locator): Promise<boolean> {
    return locator.evaluate((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!top && (top === e || e.contains(top));
    });
  }

  // ---------- navigation and waits ----------

  async goto(): Promise<void> {
    await this.page.goto(HomePage.address);
    await this.waitForDashboard();
  }

  /**
   * Opens the home page with a full reload. page.goto() to the same #/ route
   * does not reload the app, so it cannot recover a broken or blank page (D-09).
   */
  async reloadHome(): Promise<void> {
    await this.page.goto(HomePage.address);
    await this.page.reload();
    await this.waitForDashboard();
  }

  /**
   * Waits until the dashboard has its data, up to PAGE_LOAD_TIMEOUT. Right
   * after loading, the usage card shows "No tienes paquete de Internet vigente"
   * (no Internet package) for a moment before the real data arrives, so
   * waiting for the card alone is not enough.
   */
  async waitForDashboard(): Promise<void> {
    await expect(this.lineNumber).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await this.page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    await expect(this.activePanel).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    if (!this.defaultMsisdn) {
      const id = await this.serviceItems.filter({ has: this.page.locator('a.active') }).first().getAttribute('id');
      this.defaultMsisdn = id?.replace('service-list-item-id-', '');
    }
  }

  topTab(name: 'Mis servicios' | 'Servicios de tercero'): Locator {
    return this.banner.getByText(name, { exact: true });
  }

  /** Side menu option (a.navbar-link): the usage card also has a "Comprar Internet" link. */
  sideMenuLink(name: string): Locator {
    return this.page.locator('a.navbar-link').filter({ hasText: new RegExp(`^\\s*${name}\\s*(chevron_right)?\\s*$`, 'i') }).first();
  }

  async closeSideMenu(): Promise<void> {
    // The menu closes with a click outside it (Escape does not close it).
    await clickOutsideMenu(this.page);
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

  private async settle(): Promise<void> {
    await this.page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    await expect(this.activePanel).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  }

  /**
   * The bill card ("Factura", or "Balance" for prepaid) loads on its own,
   * after the rest of the dashboard: wait until it shows its title. Found by
   * npm run test:flaky (TC-010, TC-065 failed now and then on a slow backend).
   * Only the cases that check the bill wait for it: when the billing backend
   * is slow or down, the other cases must not depend on it.
   */
  async waitForBilling(): Promise<void> {
    await expect(this.billingTitle).toHaveText(/^\s*(Factura|Balance)\s*$/, { timeout: PAGE_LOAD_TIMEOUT });
  }

  async isSelected(s: MiClaroService): Promise<boolean> {
    const active = /\bactive\b/.test((await this.serviceLink(s).getAttribute('class')) ?? '');
    return active && (await this.lineNumber.innerText()).trim() === s.display;
  }

  /**
   * Shows a service, for tests that need to look at it. If clicking it does not
   * switch back to the default service (defect D-07), reloads the page, which
   * opens the default service, and notes it in the report.
   */
  async selectService(s: MiClaroService): Promise<void> {
    if (await this.isSelected(s)) return;
    await this.serviceLink(s).click();
    const switched = await expect(this.lineNumber)
      .toHaveText(s.display, { timeout: 10_000 })
      .then(() => true, () => false);
    if (!switched) {
      if (s.msisdn !== this.defaultMsisdn) {
        throw new Error(`Selecting ${s.display} in "Administrar servicios" did not show that service.`);
      }
      defect('D-07', 'the default service could not be chosen again in "Administrar servicios"; the page was reloaded to show it.');
      await this.page.reload();
      await this.waitForDashboard();
      await expect(this.lineNumber).toHaveText(s.display);
    }
    await this.settle();
  }

  /** Switches service by clicking it, with no workaround: for the tests that check switching. */
  async switchService(s: MiClaroService): Promise<void> {
    if (await this.isSelected(s)) return;
    await this.serviceLink(s).click({ timeout: 10_000 });
    if (s.msisdn === this.defaultMsisdn) {
      // Going back to the default service is where D-07 shows: note it so the
      // failure below is attributed to the defect.
      const switched = await expect(this.lineNumber).toHaveText(s.display, { timeout: 15_000 }).then(() => true, () => false);
      if (!switched) defect('D-07');
    }
    await expect(this.lineNumber,`"Administrar servicios" shows ${s.display} after choosing it`).toHaveText(s.display, { timeout: 15_000 });
    await this.settle();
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
