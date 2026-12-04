import { type Locator, type Page } from '@playwright/test';
import { SSO_URL, escapeRegExp } from '../utils/env';

/**
 * Claro SSO portal (usuario.claro.com.do/), "Hola ¡Bienvenid@ a Claro!".
 *
 * After login, the SSO sometimes lands here instead of redirecting to Mi Claro,
 * for example when the browser still has cookies of an expired session. The
 * user then chooses the portal to open: "Mi Claro" or "Tienda en línea".
 */
export class PortalPage {
  static readonly url = new RegExp(`^${escapeRegExp(SSO_URL)}(#.*)?$`);

  readonly page: Page;
  readonly heading: Locator;
  readonly miClaroLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Bienvenid@ a Claro/, level: 1 });
    this.miClaroLink = page.getByRole('link', { name: 'Mi Claro', exact: true });
  }

  /** Opens Mi Claro from the portal. Returns the page Mi Claro opened in. */
  async openMiClaro(): Promise<Page> {
    const popup = this.page.context().waitForEvent('page', { timeout: 5_000 }).catch(() => null);
    await this.miClaroLink.click();
    return (await popup) ?? this.page;
  }
}
