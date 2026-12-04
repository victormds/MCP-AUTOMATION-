import { type Page } from '@playwright/test';

/**
 * Mi Claro home page (miclaro.claro.com.do/#/Pagina-Inicio).
 *
 * This route is protected: an unauthenticated visit redirects to the SSO login
 * page. Arriving here after login and staying here therefore shows that the
 * session is authenticated.
 *
 * TODO: the authenticated DOM has not been inspected yet because no test
 * account was available. Once there is one, add a visible element unique to
 * the home page (for example the user's greeting or the main menu) and assert
 * on it in addition to the URL.
 */
export class HomePage {
  static readonly url = /^https:\/\/miclaro\.claro\.com\.do\/.*#\/Pagina-Inicio/;

  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }
}
