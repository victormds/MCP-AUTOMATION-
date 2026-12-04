import { test, expect } from '../../fixtures/mi-claro';
import type { Page, Response } from '@playwright/test';
import { HomePage } from '../../pages/home.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS } from '../../pages/side-menu.component';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 24 - Assets and performance of each screen: files that do not load
// (images, scripts, styles, fonts) and the Core Web Vitals the browser
// measures (LCP: when the main content is painted; CLS: how much the layout
// jumps). Thresholds are Google's "poor" limits: LCP 4 s, CLS 0.25.

const SCREENS = [
  { name: 'Mis servicios', path: '#/Pagina-Inicio' },
  ...[...SIDE_MENU_OPTIONS.filter((o) => o.name !== 'Mis servicios'), ...CONSULTAS_OPTIONS].map((d) => ({ name: d.name, path: d.path })),
];
const STATIC = /\.(js|css|png|jpe?g|svg|gif|webp|woff2?|ttf|ico)(\?|$)/i;
const LCP_POOR_MS = 4_000;
const CLS_POOR = 0.25;
/** Clearly broken: twice Google's "poor" limits. Between "poor" and this it is only noted. */
const LCP_BROKEN_MS = 2 * LCP_POOR_MS;
const CLS_BROKEN = 2 * CLS_POOR;

/** Opens a screen with a full load and collects the static files that failed. */
async function load(page: Page, path: string): Promise<{ own: string[]; others: string[] }> {
  const own: string[] = [];
  const others: string[] = [];
  const onResponse = (r: Response) => {
    if (!STATIC.test(r.url()) || r.status() < 400) return;
    (new URL(r.url()).hostname.endsWith('claro.com.do') ? own : others).push(`${r.status()} ${r.url().split('?')[0]}`);
  };
  const onFailed = (req: import('@playwright/test').Request) => {
    if (!STATIC.test(req.url()) || /ERR_ABORTED/.test(req.failure()?.errorText ?? '')) return;
    (new URL(req.url()).hostname.endsWith('claro.com.do') ? own : others).push(`${req.failure()?.errorText ?? 'failed'} ${req.url().split('?')[0]}`);
  };
  // Listen only to the full reload: the first goto's requests are cancelled
  // by the reload itself (net::ERR_ABORTED), which is not a broken file.
  await page.goto(APP_URL + path);
  page.on('response', onResponse);
  page.on('requestfailed', onFailed);
  await page.reload();
  await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
  page.off('response', onResponse);
  page.off('requestfailed', onFailed);
  return { own: [...new Set(own)], others: [...new Set(others)] };
}

/** LCP and CLS of the current page, as the browser measured them. */
async function webVitals(page: Page): Promise<{ lcp: number; cls: number }> {
  return page.evaluate(
    () =>
      new Promise<{ lcp: number; cls: number }>((resolve) => {
        let lcp = 0;
        let cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) lcp = Math.max(lcp, e.startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => resolve({ lcp: Math.round(lcp), cls: Math.round(cls * 1000) / 1000 }), 1_500);
      }),
  );
}

test.describe('24. Assets and performance', () => {
  test('TC-188 - Every screen loads its images, scripts, styles and fonts', tagsFor('TC-188'), async ({ page, home }) => {
    test.setTimeout(6 * 60_000);
    void home;
    const ownBroken: string[] = [];
    for (const s of SCREENS) {
      await test.step(s.name, async () => {
        const { own, others } = await load(page, s.path);
        ownBroken.push(...own.map((f) => `${s.name}: ${f}`));
        if (others.length) observation(`${s.name}: third-party files that did not load: ${others.join(', ')}.`);
        // Images shown on the screen are really loaded.
        const brokenImgs = await page.evaluate(() =>
          Array.from(document.images)
            .filter((i) => i.offsetParent !== null && i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith('data:'))
            .map((i) => i.src.split('?')[0]),
        );
        ownBroken.push(...brokenImgs.map((src) => `${s.name}: broken image ${src}`));
      });
    }
    expect(ownBroken, 'no Mi Claro file fails to load').toEqual([]);
  });

  test('TC-189 - Every screen paints its main content in time and does not jump (Core Web Vitals)', tagsFor('TC-189'), async ({ page, home }) => {
    test.setTimeout(6 * 60_000);
    void home;
    const rows: string[] = [];
    const poor: string[] = [];
    const broken: string[] = [];
    // "Solicitudes" is checked by TC-191 (known defect D-18).
    for (const s of SCREENS.filter((x) => x.name !== 'Solicitudes')) {
      await test.step(s.name, async () => {
        await load(page, s.path);
        const { lcp, cls } = await webVitals(page);
        rows.push(`${s.name} LCP ${(lcp / 1000).toFixed(1)} s, CLS ${cls}`);
        if (lcp > LCP_POOR_MS) poor.push(`${s.name}: LCP ${(lcp / 1000).toFixed(1)} s`);
        if (cls > CLS_POOR) poor.push(`${s.name}: CLS ${cls}`);
        if (lcp > LCP_BROKEN_MS) broken.push(`${s.name}: LCP ${(lcp / 1000).toFixed(1)} s`);
        if (cls > CLS_BROKEN) broken.push(`${s.name}: CLS ${cls}`);
      });
    }
    observation(`Core Web Vitals: ${rows.join('; ')}.`);
    if (poor.length) observation(`In Google's "poor" range (LCP > ${LCP_POOR_MS / 1000} s or CLS > ${CLS_POOR}): ${poor.join('; ')}.`);
    expect(broken, `no screen clearly broken (LCP > ${LCP_BROKEN_MS / 1000} s or CLS > ${CLS_BROKEN})`).toEqual([]);
  });

  test('TC-191 - "Solicitudes" paints its content in time', tagsFor('TC-191'), async ({ page, home }) => {
    void home;
    const s = SCREENS.find((x) => x.name === 'Solicitudes')!;
    await load(page, s.path);
    const { lcp, cls } = await webVitals(page);
    observation(`Solicitudes: LCP ${(lcp / 1000).toFixed(1)} s, CLS ${cls}.`);
    expectedFailure('D-18');
    expect(lcp, `LCP under ${LCP_POOR_MS / 1000} s`).toBeLessThanOrEqual(LCP_POOR_MS);
  });

  test('TC-190 - The app does not keep personal data in the URL or in local storage', tagsFor('TC-190'), async ({ page, home, services, api }) => {
    void home;
    const name = String(api.account?.fullName ?? '').trim();
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(page.url(), 'no phone number in the URL').not.toMatch(/\d{10}/);
    if (name) expect(storage.toUpperCase(), 'the user name is not kept in browser storage').not.toContain(name.toUpperCase());
    const stored = services.filter((s) => storage.includes(s.msisdn)).map((s) => s.display);
    if (stored.length) observation(`Phone numbers kept in browser storage: ${stored.length} line(s).`);
    const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    const tokenKeys = keys.filter((k) => /token|jwt|password/i.test(k));
    expect(tokenKeys, 'no token or password kept in browser storage').toEqual([]);
    void HomePage;
  });
});
