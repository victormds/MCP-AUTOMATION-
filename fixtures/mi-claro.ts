import { expect, type Page } from '@playwright/test';
import { test as base } from './evidence';
import { HomePage } from '../pages/home.page';
import { toService, type MiClaroService, type ServiceKind } from '../utils/services';
import { PAGE_LOAD_TIMEOUT } from '../utils/env';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Data the app received from its API while the test ran. */
export interface ApiData {
  /** GET /mcpuaa/api/account (has fullName). */
  account?: any;
  /** GET /mcpbilling/api/info/<msisdn>, by msisdn. */
  billing: Map<string, any>;
  /** "<status> <METHOD> <path>" of every XHR/fetch call to /services/. */
  calls: string[];
  /** Body of every successful JSON GET to /services/, by path (latest wins). */
  bodies: Map<string, any>;
  /** Response time (ms) of every call to /services/, by "<METHOD> <path>". */
  timings: { call: string; ms: number }[];
}

export interface ConsoleLog {
  /** console.error messages and uncaught page errors. */
  errors: string[];
}

interface Fixtures {
  api: ApiData;
  consoleLog: ConsoleLog;
  /** Services of the account, read from the subscription/grouped response. */
  services: MiClaroService[];
  /** Home page opened and loaded. */
  home: HomePage;
}

export const test = base.extend<Fixtures>({
  api: [
    async ({ page }, use) => {
      const data: ApiData = { billing: new Map(), calls: [], bodies: new Map(), timings: [] };
      page.on('response', async (r) => {
        const url = r.url();
        if (!url.includes('/services/')) return;
        const path = new URL(url).pathname;
        data.calls.push(`${r.status()} ${r.request().method()} ${path}`);
        if (!r.ok()) return;
        try {
          if (r.request().method() === 'GET' && /json/.test(r.headers()['content-type'] ?? '')) data.bodies.set(path, await r.json());
          if (/\/mcpuaa\/api\/account$/.test(path)) data.account = await r.json();
          const billing = url.match(/\/mcpbilling\/api\/info\/(\d+)/);
          if (billing) data.billing.set(billing[1], await r.json());
        } catch {
          /* body not available (navigation) */
        }
      });
      // The full timing is known once the request has finished.
      page.on('requestfinished', (req) => {
        if (!req.url().includes('/services/')) return;
        const t = req.timing();
        if (t.responseEnd > 0) data.timings.push({ call: `${req.method()} ${new URL(req.url()).pathname}`, ms: Math.round(t.responseEnd) });
      });
      await use(data);
    },
    { auto: true },
  ],

  consoleLog: [
    async ({ page }, use) => {
      const log: ConsoleLog = { errors: [] };
      page.on('console', (m) => {
        if (m.type() === 'error') log.errors.push(m.text().split('\n')[0]);
      });
      page.on('pageerror', (e) => log.errors.push(`Uncaught ${e.name}: ${e.message}`));
      await use(log);
    },
    { auto: true },
  ],

  services: async ({ page }, use) => {
    await use(await openHomeAndReadServices(page));
  },

  home: async ({ page, services }, use) => {
    void services; // loads the page and the service list first
    const home = new HomePage(page);
    await home.waitForDashboard();
    await use(home);
  },
});

export { expect };

/** Opens the home page and returns the services of the account, read from subscription/grouped. */
export async function openHomeAndReadServices(page: Page): Promise<MiClaroService[]> {
  const grouped = page.waitForResponse(
    (r) => r.url().includes('/customer/subscription/grouped') && r.request().method() === 'GET',
    { timeout: PAGE_LOAD_TIMEOUT },
  );
  await page.goto(HomePage.address);
  const response = await grouped;
  expect(response.ok(), 'the services API (subscription/grouped) answers').toBe(true);
  const raw = await response.json();
  return (Array.isArray(raw) ? raw : []).map(toService);
}

/**
 * Opens the home page and waits for the dashboard. For tests that must
 * register API mocks first (the home fixture loads the page before the test).
 */
export async function openHome(page: Page): Promise<{ home: HomePage; services: MiClaroService[] }> {
  const services = await openHomeAndReadServices(page);
  const home = new HomePage(page);
  await home.waitForDashboard();
  return { home, services };
}

/** First service of the given kind, or undefined. */
export function serviceOfKind(services: MiClaroService[], kind: ServiceKind): MiClaroService | undefined {
  return services.find((s) => s.kind === kind);
}

/** True when a call to an endpoint for this msisdn was seen, e.g. endpoint "/consumption/voice/". */
export function calledFor(api: ApiData, endpoint: string, msisdn: string): boolean {
  return api.calls.some((c) => c.includes(endpoint) && c.includes(msisdn));
}

/** Console error of defect D-09 (blank page when going back to "Mis servicios"). */
export const D09_ERROR = /TypeError: Cannot convert undefined or null to object/;

/** Console errors that point to a broken page: exceptions, not network noise or warnings. */
export function criticalErrors(log: ConsoleLog): string[] {
  return [...new Set(log.errors.filter((e) => /TypeError|ReferenceError|SyntaxError|RangeError|Uncaught/.test(e)))];
}
