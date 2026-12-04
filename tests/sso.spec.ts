import fs from 'fs';
import { test, expect, type Page, type Request } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { HomePage } from '../pages/home.page';
import { DocumentFormPage } from '../pages/sso.page';
import { PortalPage } from '../pages/portal.page';
import { DeviceValidationPage } from '../pages/device-validation.page';
import { authFile } from '../utils/auth';
import { PAGE_LOAD_TIMEOUT, SSO_URL } from '../utils/env';
import { blocked, expectedFailure, observation } from '../utils/results';
import { tagsFor } from '../utils/tags';

// SSO (usuario.claro.com.do): security and negative cases.
//
// ACCOUNT SAFETY: the SSO locks a user after 3 failed logins. Every negative
// case uses a MADE-UP user that does not exist; the real test account is
// only used with its correct password (LOGIN-021, LOGIN-022). The recovery
// and registration forms are validated client-side only and never sent.

const UNKNOWN_USER = 'usuario.inexistente.qa.000';
const WRONG_PASSWORD = 'ClaveInvalida#2026';
const AUTH_API = /\/services\/ssouaa\/api\/authenticate/;
const GENERIC_ERROR = 'El usuario y/o la contraseña son incorrectos';
const username = process.env.CLARO_USERNAME ?? '';
const password = process.env.CLARO_PASSWORD ?? '';

/** Submits the login with a made-up user and returns the authenticate request, if one was sent. */
async function fakeLogin(page: Page, login: LoginPage, user = UNKNOWN_USER): Promise<Request | null> {
  const sent = page.waitForRequest((r) => AUTH_API.test(r.url()) && r.method() === 'POST', { timeout: 8_000 }).catch(() => null);
  await login.usernameInput.fill(user);
  await login.passwordInput.fill(WRONG_PASSWORD);
  await login.loginButton.click();
  return sent;
}

/** Names of the session cookies (tokens) that hold a value. CLARO_SSO_CLIENT_ID is not a session. */
async function sessionCookies(context: import('@playwright/test').BrowserContext): Promise<string[]> {
  return (await context.cookies()).filter((c) => /TOKEN|JWT/i.test(c.name) && c.value).map((c) => c.name);
}

/** A context that keeps only the trusted-device id (no session), so a real login needs no SMS. */
async function deviceOnlyContext(page: Page) {
  test.skip(!fs.existsSync(authFile), 'No saved session: run "npm run auth" first (a new device would ask for an SMS code).');
  const saved = JSON.parse(fs.readFileSync(authFile, 'utf8'));
  return page.context().browser()!.newContext({ storageState: { cookies: [], origins: saved.origins } });
}

test.describe('SSO - security and negative cases', () => {
  let login: LoginPage;

  test.beforeEach(async ({ page }) => {
    login = new LoginPage(page);
    await login.goto();
  });

  // Like login.spec.ts: never leave typed values in a failure report.
  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status === testInfo.expectedStatus) return;
    for (const field of [login.usernameInput, login.passwordInput]) {
      if (await field.isVisible().catch(() => false)) await field.clear().catch(() => {});
    }
    void page;
  });

  test('LOGIN-010 - The login page sends the security headers', tagsFor('LOGIN-010'), async ({ page }) => {
    // Same URL as beforeEach: page.goto would not reload it, so reload to get the response.
    const response = await page.reload();
    const h = response!.headers();
    expect(h['strict-transport-security'], 'HSTS').toMatch(/max-age=\d+/);
    const frameBlocked = /DENY|SAMEORIGIN/i.test(h['x-frame-options'] ?? '') || /frame-ancestors/.test(h['content-security-policy'] ?? '');
    expect(frameBlocked, 'the login page cannot be framed (clickjacking)').toBe(true);
    expect(h['x-content-type-options'], 'no MIME sniffing').toBe('nosniff');
    expect(h['content-security-policy'], 'a Content-Security-Policy is set').toBeTruthy();
    expect(h['x-powered-by'], 'no technology banner').toBeUndefined();
    if (/unsafe-inline|unsafe-eval/.test(h['content-security-policy'] ?? '')) {
      observation("The CSP allows 'unsafe-inline' and 'unsafe-eval' in script-src, which weakens its protection against XSS.");
    }
  });

  test('LOGIN-011 - The login is not served over plain HTTP', tagsFor('LOGIN-011'), async ({ request }) => {
    const httpUrl = `${SSO_URL.replace(/^https:/, 'http:')}login`;
    const answer = await request.get(httpUrl, { maxRedirects: 0, timeout: 10_000 }).then(
      (r) => ({ status: r.status(), location: r.headers()['location'] ?? '' }),
      () => null,
    );
    if (!answer) {
      observation('Port 80 does not answer: the SSO is only reachable over HTTPS.');
      return;
    }
    expect(answer.status, 'plain HTTP redirects').toBeGreaterThanOrEqual(300);
    expect(answer.location, 'to HTTPS').toMatch(/^https:/);
  });

  test('LOGIN-012 - Credentials travel only in the body of an HTTPS POST', tagsFor('LOGIN-012'), async ({ page }) => {
    const req = await fakeLogin(page, login);
    expect(req, 'the login sends a request').not.toBeNull();
    expect(req!.method()).toBe('POST');
    expect(new URL(req!.url()).protocol, 'over HTTPS').toBe('https:');
    expect(req!.url(), 'no credential in the URL').not.toContain(WRONG_PASSWORD);
    expect(req!.url()).not.toContain(UNKNOWN_USER);
    const body = JSON.parse(req!.postData() ?? '{}');
    expect(Object.keys(body).sort(), 'JSON body with the credentials').toEqual(expect.arrayContaining(['password', 'username']));
  });

  test('LOGIN-013 - Wrong credentials give no session', tagsFor('LOGIN-013'), async ({ page, context }) => {
    const req = await fakeLogin(page, login);
    const res = await req!.response();
    expect(res!.status(), 'rejected').toBe(401);
    expect(res!.headers()['set-cookie'], 'no cookie set').toBeUndefined();
    await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
    const sso = await sessionCookies(context);
    expect(sso, 'no session cookie').toEqual([]);
    await page.goto(HomePage.address);
    await expect.poll(() => page.url(), { timeout: PAGE_LOAD_TIMEOUT }).toMatch(HomePage.loginUrl);
  });

  test('LOGIN-014 - The login does not reveal whether a user exists', tagsFor('LOGIN-014'), async ({ page }) => {
    const req = await fakeLogin(page, login);
    const body = (await (await req!.response())!.text()).toLowerCase();
    // The page shows a generic message for every failure...
    await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
    // ...but the API answer must be generic too.
    expectedFailure('D-16');
    expect(body, 'the API answer does not say the user was not found').not.toMatch(/no encontrado|not found|no existe/);
  });

  test('LOGIN-015 - A username of only spaces is not sent', tagsFor('LOGIN-015'), async ({ page }) => {
    const req = await fakeLogin(page, login, '   ');
    expect(req, 'no login request with a blank username').toBeNull();
    await expect(login.usernameInput).toHaveClass(/\bwrong-value\b/);
    await expect(page).toHaveURL(HomePage.loginUrl);
  });

  test('LOGIN-016 - Injection-like input does not log in or break the page', tagsFor('LOGIN-016'), async ({ page, context }) => {
    for (const user of ["' OR '1'='1' --", 'admin"; DROP TABLE users; --']) {
      await test.step(user, async () => {
        await login.goto();
        const req = await fakeLogin(page, login, user);
        const status = (await req?.response())?.status();
        if (status !== 401) observation(`Username "${user}": the login API answers ${status ?? 'nothing'} with an empty body (a web application firewall seems to stop it) and the page shows no message, only the red border.`);
        expect(status ?? 0, 'not a server error').toBeLessThan(500);
        await expect(login.heading, 'still on the login page').toBeVisible();
        await expect(page.getByText(/error interno|internal server error/i)).toHaveCount(0);
        expect(await sessionCookies(context), 'no session cookie').toEqual([]);
      });
    }
  });

  test('LOGIN-017 - A script typed as username is not run', tagsFor('LOGIN-017'), async ({ page }) => {
    let dialogs = 0;
    page.on('dialog', async (d) => {
      dialogs++;
      await d.dismiss();
    });
    await fakeLogin(page, login, '<img src=x onerror=alert(1)><script>alert(2)</script>');
    await page.waitForTimeout(2_000);
    expect(dialogs, 'no script ran').toBe(0);
    expect(await page.locator('img[src="x"]').count(), 'the input is not added to the page as HTML').toBe(0);
    await expect(login.heading).toBeVisible();
  });

  test('LOGIN-018 - A very long username is rejected without a server error', tagsFor('LOGIN-018'), async ({ page }) => {
    const req = await fakeLogin(page, login, 'a'.repeat(300));
    const status = (await req?.response())?.status() ?? 0;
    expect(status, 'rejected, not a server error').toBe(401);
    await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
    const max = await login.usernameInput.evaluate((e: HTMLInputElement) => e.maxLength);
    if (max < 0) observation('The username field has no length limit (maxlength).');
  });

  test('LOGIN-019 - Enter in the password field submits the login', tagsFor('LOGIN-019'), async ({ page }) => {
    const sent = page.waitForRequest((r) => AUTH_API.test(r.url()) && r.method() === 'POST', { timeout: 8_000 }).catch(() => null);
    await login.usernameInput.fill(UNKNOWN_USER);
    await login.passwordInput.fill(WRONG_PASSWORD);
    await login.passwordInput.press('Enter');
    expect(await sent, 'Enter sends the login').not.toBeNull();
    await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
    const kept = await login.passwordInput.inputValue();
    if (kept) observation('After a failed login the typed password stays in the field.');
  });

  test('LOGIN-020 - An unknown application id is not accepted for login', tagsFor('LOGIN-020'), async ({ page }) => {
    await page.goto(LoginPage.path.replace(/clientId=[^&]+/, 'clientId=00000000-0000-0000-0000-000000000000'));
    const sent = page.waitForRequest((r) => AUTH_API.test(r.url()) && r.method() === 'POST', { timeout: 8_000 }).catch(() => null);
    await login.usernameInput.fill(UNKNOWN_USER);
    await login.passwordInput.fill(WRONG_PASSWORD);
    await login.loginButton.click();
    const res = await (await sent)?.response();
    expect(res?.status() ?? 401, 'no session for an unknown application').toBeGreaterThanOrEqual(400);
    observation('The login page opens normally with an unknown clientId; it is only rejected when the login is sent.');
  });

  // Real-account logins run one at a time: several logins of the same user
  // at once make the SSO slow (seen in full runs).
  test.describe('with the real account (one at a time)', () => {
  test.describe.configure({ mode: 'serial' });

  test('LOGIN-021 - After login the SSO does not send the user to a foreign site', tagsFor('LOGIN-021'), async ({ page }) => {
    test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');
    // Correct password only: no failed attempt on the real account.
    const context = await deviceOnlyContext(page);
    const p = await context.newPage();
    // The foreign site is answered locally: nothing ever reaches it.
    let reachedForeign = '';
    await context.route(/^https?:\/\/evil\.example\.com\//, (route) => {
      reachedForeign = route.request().url().replace(/([?#&](code|token|access_token|jwt)=)[^&#]+/gi, '$1<hidden>');
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>foreign</h1>' });
    });
    try {
      const l = new LoginPage(p);
      await p.goto(LoginPage.path.replace(/redirectUri=[^#&]+/, 'redirectUri=https:%2F%2Fevil.example.com%2F'));
      await l.login(username, password);
      await p.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
      await p.waitForTimeout(3_000);
      if (reachedForeign) observation(`The SSO redirected to the foreign site: ${reachedForeign}`);
      expect(reachedForeign, 'no redirect to a site that is not Claro (open redirect)').toBe('');
      expect(new URL(p.url()).hostname, 'stays on a Claro site').toMatch(/(^|\.)claro\.com\.do$/);
    } finally {
      await context.close();
    }
  });

  test('LOGIN-022 - After logout the old session cannot be used again', tagsFor('LOGIN-022'), async ({ page }) => {
    test.skip(!username || !password, 'CLARO_USERNAME / CLARO_PASSWORD are not set in .env');
    const context = await deviceOnlyContext(page);
    const p = await context.newPage();
    let reuse: Awaited<ReturnType<typeof deviceOnlyContext>> | undefined;
    try {
      const l = new LoginPage(p);
      await l.goto();
      await l.login(username, password);
      // After login the SSO may stop on its portal page ("Mi Claro" has to be
      // chosen) or, on an untrusted device, ask for an SMS code.
      await p.waitForURL((u) => HomePage.url.test(u.href) || PortalPage.url.test(u.href) || DeviceValidationPage.url.test(u.href), { timeout: PAGE_LOAD_TIMEOUT });
      let app = p;
      if (PortalPage.url.test(p.url())) {
        app = await new PortalPage(p).openMiClaro();
        await app.waitForURL((u) => HomePage.url.test(u.href) || DeviceValidationPage.url.test(u.href), { timeout: PAGE_LOAD_TIMEOUT });
      }
      if (DeviceValidationPage.url.test(app.url())) blocked('Mi Claro asks for an SMS code on this device: run "npm run auth" again.');
      const before = await context.storageState(); // the session as it was before logging out
      const home = new HomePage(app);
      await home.waitForDashboard();
      await home.openUserMenu();
      await home.logoutLink.click();
      await app.waitForURL(HomePage.loginUrl, { timeout: PAGE_LOAD_TIMEOUT });

      // A copy of the old cookies must not open the account any more.
      reuse = await context.browser()!.newContext({ storageState: before });
      const q = await reuse.newPage();
      await q.goto(HomePage.address).catch(() => {});
      const reopened = await q.locator('h4.card-title').waitFor({ timeout: 20_000 }).then(() => true, () => false);
      expectedFailure('D-17');
      expect(reopened, 'the copied session no longer opens the account').toBe(false);
      await expect.poll(() => q.url(), { timeout: PAGE_LOAD_TIMEOUT }).toMatch(HomePage.loginUrl);
    } finally {
      await reuse?.close();
      await context.close();
    }
  });

  });

  // ---------- account recovery and registration (never sent) ----------

  for (const [form, open, url] of [
    ['recovery', 'Olvidé mi usuario/contraseña', DocumentFormPage.recoveryUrl],
    ['registration', 'Regístrate', DocumentFormPage.registerUrl],
  ] as const) {
    const openForm = async (page: Page) => {
      await (open === 'Regístrate' ? login.registerLink : login.forgotCredentialsButton).click();
      await page.waitForURL(url, { timeout: PAGE_LOAD_TIMEOUT });
      const f = new DocumentFormPage(page);
      await f.document.waitFor({ timeout: PAGE_LOAD_TIMEOUT });
      return f;
    };
    const id = form === 'recovery' ? ['LOGIN-023', 'LOGIN-024', 'LOGIN-025'] : ['LOGIN-026', 'LOGIN-027', 'LOGIN-028'];

    test(`${id[0]} - ${form}: the cédula field takes only digits and formats them`, tagsFor(id[0]), async ({ page }) => {
      const f = await openForm(page);
      await expect(f.idCard).toBeChecked();
      await f.type('abcdefghijk');
      expect(await f.document.inputValue(), 'letters are not accepted').toBe('');
      await f.type('00112345678');
      expect(await f.document.inputValue(), 'shown as 000-0000000-0').toBe('001-1234567-8');
      await f.type('0011234567890123');
      expect(await f.document.inputValue(), 'no more than 11 digits').toBe('001-1234567-8');
    });

    test(`${id[1]} - ${form}: an incomplete cédula cannot be sent`, tagsFor(id[1]), async ({ page }) => {
      const f = await openForm(page);
      await expect(f.send, 'empty: cannot be sent').toBeDisabled();
      await f.type('12345');
      await expect(f.send, 'incomplete: cannot be sent').toBeDisabled();
      if (!(await f.markedWrong())) observation(`${form}: an incomplete cédula blocks the request but the field is not marked in red.`);
      await f.type('00112345678');
      await expect(f.send, 'complete: can be sent (it is not sent)').toBeEnabled();

    });

    test(`${id[2]} - ${form}: passport numbers drop spaces and dashes; back returns to login`, tagsFor(id[2]), async ({ page }) => {
      const f = await openForm(page);
      await f.passport.check();
      await f.type('A B-1');
      expect(await f.document.inputValue(), 'spaces and dashes removed').toBe('AB1');
      await f.type('12');
      if (await f.send.isEnabled()) observation(`${form}: a passport number of only 2 characters ("12") can be sent; there is no minimum length.`);
      await f.back.click();
      await expect(page).toHaveURL(/\/login/);
      await expect(login.heading).toBeVisible();
    });
  }
});

