import { test as base, expect } from '@playwright/test';
import { HomePage } from '../pages/home.page';
import { toService, type MiClaroService, type ServiceKind } from '../utils/services';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Data the app received from its API while the test ran. */
export interface ApiData {
  /** GET /mcpuaa/api/account (has fullName). */
  account?: any;
  /** GET /mcpbilling/api/info/<msisdn>, by msisdn. */
  billing: Map<string, any>;
  /** "<status> <METHOD> <path>" of every XHR/fetch call to /services/. */
  calls: string[];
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
      const data: ApiData = { billing: new Map(), calls: [] };
      page.on('response', async (r) => {
        const url = r.url();
        if (!url.includes('/services/')) return;
        data.calls.push(`${r.status()} ${r.request().method()} ${new URL(url).pathname}`);
        if (!r.ok()) return;
        try {
          if (/\/mcpuaa\/api\/account$/.test(new URL(url).pathname)) data.account = await r.json();
          const billing = url.match(/\/mcpbilling\/api\/info\/(\d+)/);
          if (billing) data.billing.set(billing[1], await r.json());
        } catch {
          /* body not available (navigation) */
        }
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
    const grouped = page.waitForResponse(
      (r) => r.url().includes('/customer/subscription/grouped') && r.request().method() === 'GET',
      { timeout: 30_000 },
    );
    await page.goto(HomePage.address);
    const response = await grouped;
    expect(response.ok(), 'the services API (subscription/grouped) answers').toBe(true);
    const raw = await response.json();
    await use((Array.isArray(raw) ? raw : []).map(toService));
  },

  home: async ({ page, services }, use) => {
    void services; // loads the page and the service list first
    const home = new HomePage(page);
    await home.waitForDashboard();
    await use(home);
  },
});

export { expect };

/** First service of the given kind, or undefined. */
export function serviceOfKind(services: MiClaroService[], kind: ServiceKind): MiClaroService | undefined {
  return services.find((s) => s.kind === kind);
}

/** True when a call to an endpoint for this msisdn was seen, e.g. endpoint "/consumption/voice/". */
export function calledFor(api: ApiData, endpoint: string, msisdn: string): boolean {
  return api.calls.some((c) => c.includes(endpoint) && c.includes(msisdn));
}

/** Console errors that point to a broken page: exceptions, not network noise or warnings. */
export function criticalErrors(log: ConsoleLog): string[] {
  return [...new Set(log.errors.filter((e) => /TypeError|ReferenceError|SyntaxError|RangeError|Uncaught/.test(e)))];
}
