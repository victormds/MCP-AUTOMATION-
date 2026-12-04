import { type Locator, type Page } from '@playwright/test';
import { APP_URL } from '../utils/env';

/**
 * Login page of the Claro single sign-on portal (BASE_URL, usuario.claro.com.do).
 *
 * Locators were taken from the real DOM. The visible <label> elements are not
 * linked to the inputs (no for/id), so getByLabel() does not work here; the
 * accessible name of each textbox comes from its placeholder.
 */
export class LoginPage {
  /**
   * SSO login route for the Mi Claro client; it redirects to Mi Claro (APP_URL)
   * after authentication. The clientId belongs to this environment.
   */
  static readonly path =
    `/login?clientId=72cbcbbf-d394-4df8-aa86-d3c1922cb59d&redirectUri=${APP_URL.replace(/\//g, '%2F')}#/Pagina-Inicio`;

  readonly page: Page;
  readonly logo: Locator;
  readonly heading: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly forgotCredentialsButton: Locator;
  readonly registerLink: Locator;
  /** Eye button that shows / hides the password. */
  readonly passwordToggle: Locator;

  constructor(page: Page) {
    this.page = page;
    this.logo = page.getByRole('img', { name: 'Logo de Claro' });
    this.heading = page.getByRole('heading', { name: 'Iniciar sesión', level: 1 });
    this.usernameInput = page.getByRole('textbox', { name: 'Nombre de usuario' });
    this.passwordInput = page.getByRole('textbox', { name: 'Introduzca su contraseña' });
    this.loginButton = page.getByRole('button', { name: 'Acceder', exact: true });
    this.forgotCredentialsButton = page.getByRole('button', { name: 'Olvidé mi usuario/contraseña' });
    this.registerLink = page.getByRole('link', { name: 'Regístrate' });
    // Two toggles are stacked; the one on top (the last) receives the click.
    this.passwordToggle = page.getByRole('button', { name: /^visibility(_off)?$/ }).filter({ visible: true }).last();
  }

  async goto(): Promise<void> {
    await this.page.goto(LoginPage.path);
  }

  async login(username: string, password: string): Promise<void> {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
  }
}
