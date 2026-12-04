import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { DeviceValidationPage } from '../pages/device-validation.page';
import { tagsFor } from '../utils/tags';

const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';

test.describe('Login - Mi Claro', () => {
  let loginPage: LoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    await loginPage.goto();
  });

  // On failure: attach a screenshot with the credential fields masked, then empty
  // those fields. Playwright saves a text snapshot of the page (error-context.md)
  // after this hook runs, and it would otherwise include the typed values.
  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status === testInfo.expectedStatus) return;
    const screenshot = await page.screenshot({
      fullPage: true,
      mask: [loginPage.usernameInput, loginPage.passwordInput],
    });
    await testInfo.attach('failure-screenshot', { body: screenshot, contentType: 'image/png' });
    for (const field of [loginPage.usernameInput, loginPage.passwordInput]) {
      if (await field.isVisible()) await field.clear();
    }
  });

  test('LOGIN-001 - Login page loads correctly', tagsFor('LOGIN-001'), async ({ page }) => {
    await expect(page).toHaveURL(HomePage.loginUrl);
    await expect(page).toHaveTitle('Portal Único Claro');
    await expect(loginPage.logo).toBeVisible();
    await expect(loginPage.heading).toBeVisible();
  });

  test('LOGIN-002 - Username, password and login button are displayed', tagsFor('LOGIN-002'), async () => {
    await expect(loginPage.usernameInput).toBeVisible();
    await expect(loginPage.usernameInput).toBeEditable();
    await expect(loginPage.usernameInput).toBeEmpty();

    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeEditable();
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');

    await expect(loginPage.loginButton).toBeVisible();
    await expect(loginPage.loginButton).toBeEnabled();
  });

  test('LOGIN-003 - Login with valid credentials opens Mi Claro', tagsFor('LOGIN-003'), async ({ page }) => {
    test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');

    await loginPage.login(username, password);

    // This test starts in a new browser, which Mi Claro does not trust yet, so a
    // valid login lands on the device validation page (SMS code) instead of the
    // home page. Both are protected Mi Claro routes. The SMS step is covered by
    // tests/auth.setup.ts.
    // waitForURL rather than expect(page).toHaveURL(): a failing page-level matcher
    // writes a snapshot of the whole page, typed password included, to the report.
    const afterLogin = (url: URL) => HomePage.url.test(url.href) || DeviceValidationPage.url.test(url.href);
    await page.waitForURL(afterLogin, { timeout: 30_000 });
    await expect(loginPage.heading).toBeHidden();

    if (DeviceValidationPage.url.test(page.url())) {
      const validation = new DeviceValidationPage(page);
      await expect(validation.serviceTypeText).toBeVisible();
      await expect(validation.selectServiceTypeButton).toBeDisabled();
    }
    // Still on a protected route a moment later shows the session is valid.
    expect(afterLogin(new URL(page.url()))).toBe(true);
  });

  // A made-up account that does not exist: the real test account is never
  // used with a wrong password, so it cannot get locked.
  const UNKNOWN_USER = 'usuario.inexistente.qa.000';
  const WRONG_PASSWORD = 'ClaveInvalida#2026';

  test('LOGIN-006 - Wrong credentials show an error and stay on the login page', tagsFor('LOGIN-006'), async ({ page }) => {
    await loginPage.login(UNKNOWN_USER, WRONG_PASSWORD);
    await expect(page.getByText('El usuario y/o la contraseña son incorrectos')).toBeVisible({ timeout: 30_000 });
    await expect(loginPage.heading).toBeVisible();
    await expect(page).toHaveURL(HomePage.loginUrl);
  });

  test('LOGIN-007 - The password can be shown and hidden', tagsFor('LOGIN-007'), async () => {
    await loginPage.passwordInput.fill(WRONG_PASSWORD);
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
    await loginPage.passwordToggle.click();
    await expect(loginPage.passwordInput, 'shown as text').toHaveAttribute('type', 'text');
    await loginPage.passwordToggle.click();
    await expect(loginPage.passwordInput, 'hidden again').toHaveAttribute('type', 'password');
  });

  for (const [id, name, url, title] of [
    ['LOGIN-008', 'Olvidé mi usuario/contraseña', /\/account\/access-recovery\//, 'Recuperar cuenta Claro'],
    ['LOGIN-009', 'Regístrate', /\/account\/register\//, 'Registro Claro'],
  ] as const) {
    test(`${id} - "${name}" opens its page with an empty form that cannot be sent`, tagsFor(id), async ({ page, context }) => {
      const popup = context.waitForEvent('page', { timeout: 5_000 }).catch(() => null);
      await (name === 'Regístrate' ? loginPage.registerLink : loginPage.forgotCredentialsButton).click();
      const target = (await popup) ?? page;
      await target.waitForURL(url, { timeout: 30_000 });
      await expect(target).toHaveTitle(title);
      await expect(target.getByRole('radio', { name: 'Cédula' }), '"Cédula" chosen by default').toBeChecked();
      await expect(target.getByRole('textbox', { name: 'Número de documento' })).toBeEmpty();
      await expect(target.getByRole('button', { name: 'Enviar solicitud' }), 'empty form: cannot be sent').toBeDisabled();
    });
  }

  test('LOGIN-004 - Validation when required fields are empty', tagsFor('LOGIN-004'), async ({ page }) => {
    // The portal shows no text message: it blocks submission and highlights
    // the invalid fields with the "wrong-value" class (red border).
    await test.step('Submitting an empty form sends no login request and stays on the login page', async () => {
      const loginRequests: string[] = [];
      page.on('request', (req) => {
        if (req.method() === 'POST') loginRequests.push(req.url());
      });

      await loginPage.loginButton.click();

      await expect(loginPage.heading).toBeVisible();
      await expect(page).toHaveURL(HomePage.loginUrl);
      await expect(loginPage.usernameInput).toBeEmpty();
      await expect(loginPage.passwordInput).toBeEmpty();
      expect(loginRequests, 'no POST request should be sent with empty fields').toHaveLength(0);
    });

    await test.step('Fields left empty after being edited are highlighted as invalid', async () => {
      await loginPage.usernameInput.fill('x');
      await loginPage.usernameInput.clear();
      await loginPage.passwordInput.fill('x');
      await loginPage.passwordInput.clear();
      await loginPage.loginButton.click();

      await expect(loginPage.usernameInput).toHaveClass(/\bwrong-value\b/);
      await expect(loginPage.passwordInput).toHaveClass(/\bwrong-value\b/);
      await expect(page).toHaveURL(HomePage.loginUrl);
    });
  });
});
