import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label, type MiClaroService } from '../../utils/services';
import { MONEY_FORMAT } from '../../utils/format';
import { blocked, expectedFailure, notApplicable } from '../../utils/results';
import type { ApiData } from '../../fixtures/mi-claro';
import { tagsFor } from '../../utils/tags';

// Section 8 - Billing. Whether a service owes money is read from
// the billing API (billingBalance / pastDueAmount), not assumed.

const billed = (services: MiClaroService[]) => services.filter((s) => s.kind !== 'prepaid');

function debt(api: ApiData, s: MiClaroService): { balance: number; pastDue: number } | undefined {
  const b = api.billing.get(s.msisdn);
  if (!b) return undefined;
  return { balance: Number(b.billingBalance ?? 0), pastDue: Number(b.pastDueAmount ?? 0) };
}

test.describe('8. Billing', () => {
  test('TC-065 - The "Factura" (bill) section is shown', tagsFor('TC-065'), async ({ home, services }) => {
    const list = billed(services);
    if (!list.length) notApplicable('The account only has prepaid services.');
    for (const s of list) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.billingCard).toBeVisible();
        await home.waitForBilling(); // the bill card loads after the rest
        await expect(home.billingTitle).toHaveText('Factura');
        await expect(home.billingPane).toBeVisible();
      });
    }
  });

  test('TC-066 - Message "¡Tu servicio está al día!" (up to date) for services without debt', tagsFor('TC-066'), async ({ home, services, api }) => {
    let found = 0;
    for (const s of billed(services)) {
      await home.selectService(s);
      const d = debt(api, s);
      if (!d || d.balance > 0 || d.pastDue > 0) continue;
      found++;
      await expect(home.upToDateMessage, `${label(s)} has no debt in the billing API`).toBeVisible();
    }
    if (!found) notApplicable('No service is free of debt according to the billing API.');
  });

  test('TC-067 - Visual indicator of an up-to-date service', tagsFor('TC-067'), async ({ home, services, api }) => {
    let found = 0;
    for (const s of billed(services)) {
      await home.selectService(s);
      const d = debt(api, s);
      if (!d || d.balance > 0 || d.pastDue > 0) continue;
      found++;
      await expect(home.upToDateImage, `${label(s)}: "up to date" image`).toBeVisible();
      const loaded = await home.upToDateImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
      expect(loaded, 'the image file loads').toBe(true);
      await expect(home.billingPane.locator('.callout')).toHaveClass(/hollow-success/);
    }
    if (!found) notApplicable('No service is up to date according to the billing API.');
  });

  test('TC-068 - Information of a service with a pending bill', tagsFor('TC-068'), async ({ home, services, api }) => {
    for (const s of billed(services)) await home.selectService(s);
    const pending = billed(services).filter((s) => (debt(api, s)?.balance ?? 0) > 0);
    if (!pending.length) blocked('No service of the account has a pending bill; an account with debt is needed to check this case.');
    for (const s of pending) {
      await home.selectService(s);
      await expect(home.upToDateMessage, `${label(s)} owes money: not shown as up to date`).toHaveCount(0);
    }
  });

  test('TC-069 - The amount due is shown', tagsFor('TC-069'), async ({ home, services, api }) => {
    for (const s of billed(services)) await home.selectService(s);
    const pending = billed(services).filter((s) => (debt(api, s)?.balance ?? 0) > 0);
    if (!pending.length) blocked('No service of the account has an amount due; an account with debt is needed.');
    for (const s of pending) {
      await home.selectService(s);
      const formatted = String(api.billing.get(s.msisdn)?.billingBalanceFormatted ?? '').trim();
      await expect(home.billingPane, `${label(s)}: shows the amount due`).toContainText(formatted);
    }
  });

  test('TC-070 - Money format of the balances', tagsFor('TC-070'), async ({ home, services }) => {
    let checked = 0;
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        const items = await home.readBillingItems();
        for (const [k, v] of Object.entries(items)) {
          if (!v.includes('$')) continue;
          checked++;
          expect.soft(v, `${label(s)}: ${k}`).toMatch(MONEY_FORMAT);
        }
      });
    }
    if (!checked) blocked('No service shows amounts in the billing or balance section.');
  });

  test('TC-071 - Information of a service with an overdue bill', tagsFor('TC-071'), async ({ home, services, api }) => {
    for (const s of billed(services)) await home.selectService(s);
    const overdue = billed(services).filter((s) => (debt(api, s)?.pastDue ?? 0) > 0);
    if (!overdue.length) blocked('No service of the account has an overdue bill; an account with overdue debt is needed.');
    for (const s of overdue) {
      await home.selectService(s);
      await expect(home.upToDateMessage, `${label(s)} has an overdue bill: not shown as up to date`).toHaveCount(0);
    }
  });

  test('TC-072 - The "Factura" section for prepaid services', tagsFor('TC-072'), async ({ home, services }) => {
    const prepaid = services.filter((s) => s.kind === 'prepaid');
    if (!prepaid.length) notApplicable('The account has no prepaid services.');
    for (const s of prepaid) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await home.waitForBilling(); // the bill card loads after the rest
        await expect(home.billingTitle, 'prepaid shows "Balance" instead of "Factura"').toHaveText('Balance');
        await expect(home.billingPane.getByText('Consulta de balances')).toBeVisible();
        const items = await home.readBillingItems();
        for (const name of ['Recarga', 'Pasatiempo', 'Balance promocional', 'Bono']) {
          expect.soft(items[name], `${label(s)}: "${name}"`).toMatch(MONEY_FORMAT);
        }
        await expect(home.billingPane.getByRole('button', { name: 'Recargar' })).toBeVisible();
        await expect(home.upToDateMessage).toHaveCount(0);
      });
    }
  });

  test('TC-073 - Billing updates when switching service', tagsFor('TC-073'), async ({ home, services, api }) => {
    if (services.length < 2) notApplicable('The account has a single service.');
    expectedFailure('D-07'); // going back to the default service
    const first = new Map<string, string>();
    for (const round of [1, 2]) {
      for (const s of services) {
        await home.switchService(s);
        await home.waitForBilling(); // the bill card loads after the rest
        await expect(home.billingTitle).toHaveText(s.kind === 'prepaid' ? 'Balance' : 'Factura');
        const text = (await home.billingPane.innerText()).replace(/\s+/g, ' ').trim();
        if (round === 1) first.set(s.msisdn, text);
        else expect(text, `billing of ${label(s)} is the same when coming back to it`).toBe(first.get(s.msisdn));
        expect.soft(calledFor(api, '/mcpbilling/api/info/', s.msisdn), `billing was requested for ${label(s)}`).toBe(true);
      }
    }
  });
});
