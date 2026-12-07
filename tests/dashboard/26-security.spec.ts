import { test, expect } from '../../fixtures/mi-claro';
import type { Response } from '@playwright/test';
import { HomePage } from '../../pages/home.page';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 26 - Security of the Mi Claro app, checked without attacking it:
// response headers, caching of personal data, CORS, HTTPS, third-party
// scripts, source maps, error details, URL script injection, the browser
// console and the session cookies. Only this account's own pages and answers
// are read; no other account or line is queried, nothing is brute-forced.
// Cookie values are never read or reported, only their attributes.

test.describe('26. Security of the app', () => {
  test('TC-194 - The app page sends the security headers', tagsFor('TC-194'), async ({ page, home }) => {
    void home;
    const doc = await page.reload();
    const h = doc!.headers();
    const missing: string[] = [];
    if (!/max-age=\d+/.test(h['strict-transport-security'] ?? '')) missing.push('Strict-Transport-Security');
    if (!/DENY|SAMEORIGIN/i.test(h['x-frame-options'] ?? '') && !/frame-ancestors/.test(h['content-security-policy'] ?? '')) missing.push('X-Frame-Options / CSP frame-ancestors');
    if (!h['content-security-policy']) missing.push('Content-Security-Policy');
    if (!h['referrer-policy']) missing.push('Referrer-Policy');
    if (h['x-content-type-options'] !== 'nosniff') missing.push('X-Content-Type-Options');
    observation(`App page headers missing: ${missing.join(', ') || 'none'}.`);
    expect(h['x-powered-by'], 'no technology banner').toBeUndefined();
    expectedFailure('D-19');
    expect(missing, 'every security header is sent').toEqual([]);
  });

  test('TC-195 - Another site cannot show the app inside a frame (clickjacking)', tagsFor('TC-195'), async ({ page, home, context }) => {
    void home;
    const attacker = await context.newPage();
    try {
      // A local page (never published) that frames the app.
      await attacker.setContent(`<iframe id="f" src="${HomePage.address}" width="1000" height="700"></iframe>`);
      // Wait until the frame has gone somewhere (the app, the SSO or the browser's "refused" page).
      const inner = () => attacker.frames().find((f) => f !== attacker.mainFrame());
      await expect
        .poll(() => inner()?.url() ?? '', { message: 'the frame navigates', timeout: PAGE_LOAD_TIMEOUT })
        .toMatch(/^(https?|chrome-error):/);
      await inner()?.waitForLoadState('load', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
      await attacker.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
      const frame = inner();
      const where = frame?.url() || '(nothing loaded)';
      const accountShown = frame ? await frame.locator('h4.card-title').isVisible().catch(() => false) : false;
      // The app page itself sends no anti-framing header (D-19). Today the
      // account is still not shown framed: from another site the session
      // cookies (SameSite=Lax) are not sent, the app goes to the SSO login,
      // and the SSO refuses to be framed (X-Frame-Options: DENY).
      observation(`Framed by another site, the frame ends on: ${where.replace(/\?.*$/, '')}.`);
      expect(accountShown, 'the account is never shown inside another site').toBe(false);
    } finally {
      await attacker.close();
    }
    void page;
  });

  test('TC-196 - Answers with personal data are not cached', tagsFor('TC-196'), async ({ page, home }) => {
    void home;
    const answers: { path: string; cc: string }[] = [];
    const onResponse = (r: Response) => {
      const u = new URL(r.url());
      if (!u.pathname.includes('/services/') || u.pathname.includes('/mcpcms/') || r.request().method() !== 'GET') return;
      answers.push({ path: u.pathname.replace(/\d{10}/, '<number>'), cc: r.headers()['cache-control'] ?? '' });
    };
    page.on('response', onResponse);
    await page.reload();
    await new HomePage(page).waitForDashboard();
    page.off('response', onResponse);
    expect(answers.length, 'API answers seen').toBeGreaterThan(0);
    const cached = [...new Set(answers.filter((a) => !/no-store/.test(a.cc)).map((a) => a.path))];
    observation(`API answers without "no-store": ${cached.join(', ') || 'none'}.`);
    expectedFailure('D-22');
    expect(cached, 'every API answer with personal data has Cache-Control: no-store').toEqual([]);
  });

  test('TC-197 - The API does not allow other sites to read it (CORS)', tagsFor('TC-197'), async ({ page, home }) => {
    void home;
    const open: string[] = [];
    const onResponse = (r: Response) => {
      if (!r.url().includes('/services/')) return;
      const h = r.headers();
      if (h['access-control-allow-origin'] === '*' || (h['access-control-allow-origin'] && h['access-control-allow-credentials'] === 'true' && !/claro\.com\.do/.test(h['access-control-allow-origin'])))
        open.push(`${new URL(r.url()).pathname} -> ${h['access-control-allow-origin']}`);
    };
    page.on('response', onResponse);
    await page.reload();
    await new HomePage(page).waitForDashboard();
    page.off('response', onResponse);
    expect(open, 'no API answer open to any origin').toEqual([]);
  });

  test('TC-198 - Everything is loaded over HTTPS (no mixed content)', tagsFor('TC-198'), async ({ page, home }) => {
    void home;
    const insecure: string[] = [];
    page.on('request', (r) => {
      if (r.url().startsWith('http://')) insecure.push(r.url());
    });
    await page.reload();
    await new HomePage(page).waitForDashboard();
    expect(insecure, 'no request over plain HTTP').toEqual([]);
  });

  test('TC-199 - Scripts from public CDNs are protected with Subresource Integrity', tagsFor('TC-199'), async ({ page, home }) => {
    void home;
    const external = await page.evaluate(() =>
      Array.from(document.querySelectorAll('script[src], link[rel="stylesheet"][href]')).map((e) => ({
        url: (e as HTMLScriptElement).src || (e as HTMLLinkElement).href,
        integrity: e.getAttribute('integrity') ?? '',
      })),
    );
    // Static files from public CDNs can carry a fixed hash; tag managers and
    // analytics change their code and cannot, so they are only listed.
    const cdn = external.filter((x) => /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com/.test(x.url));
    const dynamic = external.filter((x) => !x.url.includes('claro.com.do') && !cdn.includes(x));
    observation(`Third-party code loaded: ${[...new Set(dynamic.map((x) => new URL(x.url).hostname))].join(', ') || 'none'}.`);
    if (!cdn.length) notApplicable('No file from a public CDN.');
    const unprotected = cdn.filter((x) => !x.integrity).map((x) => x.url.split('?')[0]);
    expectedFailure('D-20');
    expect(unprotected, 'every CDN file has an integrity hash').toEqual([]);
  });

  test('TC-200 - The source code maps of the app are not public', tagsFor('TC-200'), async ({ page, home }) => {
    void home;
    const bundles = await page.evaluate(() =>
      Array.from(document.querySelectorAll('script[src]')).map((e) => (e as HTMLScriptElement).src).filter((s) => /\/app\/.*\.js$/.test(s)),
    );
    expect(bundles.length, 'app bundles found').toBeGreaterThan(0);
    for (const js of bundles) {
      const map = await page.request.get(`${js}.map`);
      expect(map.status(), `${js.split('/').pop()}.map is not served`).toBeGreaterThanOrEqual(400);
    }
  });

  test('TC-201 - Server errors do not reveal internal details', tagsFor('TC-201'), async ({ page, home }) => {
    void home;
    const errors: { path: string; body: string }[] = [];
    page.on('response', async (r) => {
      if (r.url().includes('/services/') && r.status() >= 500) {
        errors.push({ path: new URL(r.url()).pathname.replace(/\d{10}/, '<number>'), body: await r.text().catch(() => '') });
      }
    });
    await page.reload();
    await new HomePage(page).waitForDashboard();
    // Every answer received (and its body read) before looking at them.
    await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    if (!errors.length) notApplicable('No server error happened during this run.');
    const leaks = errors
      .filter((e) => /cloudapps|\.svc\b|internal|Exception|stack|<html|at [a-z]+\.[A-Za-z]+\(/i.test(e.body))
      .map((e) => `${e.path}: ${(/https?:\/\/[^\s/\]"]+/.exec(e.body)?.[0] ?? 'internal details').replace(/\/\/([^.]+)\./, '//$1.')}`);
    observation(`Server errors seen: ${[...new Set(errors.map((e) => e.path))].join(', ')}.`);
    expectedFailure('D-21');
    expect([...new Set(leaks)], 'error answers are generic, without hosts, stack traces or HTML').toEqual([]);
  });

  test('TC-202 - A script put in the app URL is not run', tagsFor('TC-202'), async ({ page, home }) => {
    void home;
    let dialogs = 0;
    page.on('dialog', async (d) => {
      dialogs++;
      await d.dismiss();
    });
    const blank: string[] = [];
    for (const payload of ['#/<img src=x onerror=alert(1)>', '#/Pagina-Inicio?q=<script>alert(2)</script>', '#/"><svg onload=alert(3)>']) {
      await page.goto(APP_URL + payload);
      // The app has processed the route (a script in it would have run by then).
      await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
      // An unknown route may leave the page blank: that is not a script running.
      if (!(await page.locator('body').innerText()).trim()) blank.push(payload);
    }
    if (blank.length) observation(`The app leaves a blank page for ${blank.length} of the 3 unknown routes (no error page).`);
    expect(dialogs, 'no script ran').toBe(0);
    expect(await page.locator('img[src="x"], svg[onload]').count(), 'the URL is not added to the page as HTML').toBe(0);
    await expect(page, 'still logged in').not.toHaveURL(HomePage.loginUrl);
  });

  test('TC-203 - The browser console does not show personal data', tagsFor('TC-203'), async ({ home, services, consoleLog, api }) => {
    for (const s of services) await home.selectService(s);
    const name = String(api.account?.fullName ?? '').trim().toUpperCase();
    const leaks = consoleLog.errors.filter(
      (e) => services.some((s) => e.includes(s.msisdn) || e.includes(s.display)) || (name && e.toUpperCase().includes(name)) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(e),
    );
    expect(leaks.length, 'no phone number, name or e-mail in the console').toBe(0);
  });

  test('TC-204 - The session cookies are only sent to Claro and their lifetime is known', tagsFor('TC-204'), async ({ home, context }) => {
    void home;
    const cookies = await context.cookies(APP_URL);
    const session = cookies.filter((c) => /TOKEN|JWT/i.test(c.name));
    expect(session.length, 'session cookies present').toBeGreaterThan(0);
    for (const c of session) {
      expect(['Lax', 'Strict'], `${c.name}: not sent along with requests from other sites (SameSite)`).toContain(c.sameSite);
      expect(c.domain, `${c.name}: limited to claro.com.do`).toMatch(/claro\.com\.do$/);
    }
    const lifetimes = session.map((c) => `${c.name} ${c.expires > 0 ? `${Math.round((c.expires * 1000 - Date.now()) / 86_400_000)} days` : 'until the browser closes'}`);
    observation(`Session cookie lifetime: ${lifetimes.join(', ')}.`);
    const longest = Math.max(0, ...session.map((c) => (c.expires > 0 ? c.expires * 1000 - Date.now() : 0)));
    if (longest > 7 * 86_400_000) {
      observation(`The access token stays in the browser for about ${Math.round(longest / 86_400_000)} days; together with D-17 (logout does not end the session) a copied token keeps working that long.`);
    }
    void PAGE_LOAD_TIMEOUT;
  });
});
