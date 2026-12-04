import { test, expect, type ApiData } from '../../fixtures/mi-claro';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { MONEY_FORMAT } from '../../utils/format';
import { label, type MiClaroService } from '../../utils/services';
import { notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 21 - API contracts, checked passively: the tests read the answers
// the app itself receives for this account while it loads (no extra request
// is sent, and no other account or line is ever queried).

/* eslint-disable @typescript-eslint/no-explicit-any */

const body = (api: ApiData, suffix: string) => [...api.bodies.entries()].find(([p]) => p.endsWith(suffix))?.[1];

/** Visits every service so the app asks for its data. */
async function loadAll(home: import('../../pages/home.page').HomePage, services: MiClaroService[]): Promise<void> {
  for (const s of services) {
    await home.selectService(s);
    for (const tab of await home.usageTabNames()) await home.openUsageTab(tab);
  }
}

test.describe('21. API contracts (passive)', () => {
  test('TC-167 - The services API describes every line with the fields the app needs', tagsFor('TC-167'), async ({ home, api }) => {
    void home;
    const grouped = body(api, '/customer/subscription/grouped');
    const list: any[] = Array.isArray(grouped) ? grouped : [];
    expect(list.length, 'services returned').toBeGreaterThan(0);
    for (const s of list) {
      expect(String(s.msisdn), 'msisdn has 10 digits').toMatch(/^\d{10}$/);
      expect(typeof s.statusDescription, 'statusDescription is text').toBe('string');
      expect(String(s.commercialProductName ?? '').trim(), 'commercialProductName (plan) present').not.toBe('');
      expect(typeof s.subscriptionType, 'subscriptionType present').toBe('string');
    }
    const ids = list.map((s) => String(s.msisdn));
    expect(new Set(ids).size, 'no line twice').toBe(ids.length);
  });

  test('TC-168 - The account API returns the user name shown on screen', tagsFor('TC-168'), async ({ home, api }) => {
    const account = api.account;
    expect(account, 'account answered').toBeTruthy();
    expect(String(account.fullName ?? '').trim(), 'fullName present').not.toBe('');
    const shown = (await home.userName.innerText()).replace(/\s+/g, ' ').trim().toUpperCase();
    expect(shown.normalize('NFD').replace(/[̀-ͯ]/g, '')).toBe(String(account.fullName).replace(/\s+/g, ' ').trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  });

  test('TC-169 - The billing API amounts and dates are consistent', tagsFor('TC-169'), async ({ home, services, api }) => {
    const billed = services.filter((s) => s.kind !== 'prepaid');
    if (!billed.length) notApplicable('The account has no billed service.');
    for (const s of billed) {
      await home.selectService(s);
      // The billing request goes out after the card changes.
      await expect.poll(() => api.billing.has(s.msisdn), { message: `billing answered for ${label(s)}`, timeout: PAGE_LOAD_TIMEOUT }).toBe(true);
    }
    for (const s of billed) {
      await test.step(label(s), async () => {
        const b = api.billing.get(s.msisdn);
        expect(typeof b.billingBalance, 'billingBalance is a number').toBe('number');
        expect(String(b.billingBalanceFormatted), 'billingBalanceFormatted is money').toMatch(MONEY_FORMAT);
        const n = Number(String(b.billingBalanceFormatted).replace(/[$,]/g, ''));
        expect(n, 'formatted amount = billingBalance').toBeCloseTo(Number(b.billingBalance), 2);
        expect(Number(b.pastDueAmount ?? 0), 'overdue part not above the balance').toBeLessThanOrEqual(Number(b.billingBalance) + 0.001);
        expect(String(b.cutoffDate), 'cutoffDate is an ISO date').toMatch(/^\d{4}-\d{2}-\d{2}/);
        expect(String(b.msisdn ?? s.msisdn), 'answer is for the line asked').toBe(s.msisdn);
      });
    }
  });

  test('TC-170 - The usage APIs add up: consumed + available = total for every limited block', tagsFor('TC-170'), async ({ home, services, api }) => {
    test.setTimeout(3 * 60_000);
    await loadAll(home, services);
    let checked = 0;
    for (const s of services) {
      const voice = body(api, `/consumption/voice/${s.msisdn}`);
      const internet = body(api, `/consumption/internet/${s.msisdn}`);
      const blocks: any[] = [
        ...(voice?.minutesFeatureUsages ?? []),
        ...(voice?.smsFeatureUsages ?? []),
        ...(Array.isArray(internet) ? internet : []),
      ].filter((u) => !/UNLIMITED/.test(String(u.planType)) && Number(u.totalBalance) > 0);
      for (const u of blocks) {
        checked++;
        expect
          .soft(Number(u.consumedBalance) + Number(u.availableBalance), `${label(s)} ${u.featureType} "${u.description}": consumed + available = total`)
          .toBe(Number(u.totalBalance));
        expect.soft(Number(u.availableBalance), `${label(s)} ${u.featureType} "${u.description}": available not negative`).toBeGreaterThanOrEqual(0);
      }
    }
    if (!checked) notApplicable('No limited usage block was returned.');
  });

  test('TC-171 - Every API call of the main menu answers within the page load limit', tagsFor('TC-171'), async ({ home, services, api }) => {
    test.setTimeout(3 * 60_000);
    await loadAll(home, services);
    expect(api.timings.length, 'API calls measured').toBeGreaterThan(0);
    const slow = api.timings.filter((t) => t.ms > PAGE_LOAD_TIMEOUT / 3).map((t) => `${t.call.replace(/\d{10}/, '<number>')} ${(t.ms / 1000).toFixed(1)} s`);
    const slowest = [...api.timings].sort((a, b) => b.ms - a.ms).slice(0, 3).map((t) => `${t.call.replace(/\d{10}/, '<number>')} ${(t.ms / 1000).toFixed(1)} s`);
    observation(`Slowest API calls: ${slowest.join('; ')}.`);
    if (slow.length) observation(`Calls slower than ${PAGE_LOAD_TIMEOUT / 3000} s: ${[...new Set(slow)].join('; ')}.`);
    const tooSlow = api.timings.filter((t) => t.ms > PAGE_LOAD_TIMEOUT);
    expect(tooSlow.map((t) => t.call), `no call slower than ${PAGE_LOAD_TIMEOUT / 1000} s`).toEqual([]);
  });
});
