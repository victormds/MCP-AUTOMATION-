import { test, type Locator, type Page } from '@playwright/test';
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

  /**
   * Logs in. The credentials are put in the fields without Playwright's
   * fill(), whose step title ("Fill \"...\"") shows the value in the HTML
   * report and in traces. The same input and change events a person's typing
   * fires are sent, so the form behaves the same.
   */
  async login(username: string, password: string): Promise<void> {
    await test.step('Type the username and password (hidden)', async () => {
      await this.typeHidden(this.usernameInput, username);
      await this.typeHidden(this.passwordInput, password);
    });
    await this.loginButton.click();
  }

  /** Puts a value in a field without the value appearing in any report. */
  private async typeHidden(field: Locator, value: string): Promise<void> {
    await field.click();
    await field.evaluate((el, v) => {
      const input = el as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) setter.call(input, v);
      else input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('blur'));
    }, value);
  }
}
