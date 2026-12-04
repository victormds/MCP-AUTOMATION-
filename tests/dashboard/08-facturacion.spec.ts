import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label, type MiClaroService } from '../../utils/services';
import { MONEY_FORMAT } from '../../utils/format';
import { blocked, notApplicable } from '../../utils/results';
import type { ApiData } from '../../fixtures/mi-claro';

// Section 8 - Consulta de facturación. Whether a service owes money is read from
// the billing API (billingBalance / pastDueAmount), not assumed.

const billed = (services: MiClaroService[]) => services.filter((s) => s.kind !== 'prepaid');

function debt(api: ApiData, s: MiClaroService): { balance: number; pastDue: number } | undefined {
  const b = api.billing.get(s.msisdn);
  if (!b) return undefined;
  return { balance: Number(b.billingBalance ?? 0), pastDue: Number(b.pastDueAmount ?? 0) };
}

test.describe('8. Consulta de facturación', () => {
  test('TC-065 - Se visualiza la sección Factura', async ({ home, services }) => {
    const list = billed(services);
    if (!list.length) notApplicable('La cuenta solo tiene servicios Prepago.');
    for (const s of list) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.billingCard).toBeVisible();
        await expect(home.billingTitle).toHaveText('Factura');
        await expect(home.billingPane).toBeVisible();
      });
    }
  });

  test('TC-066 - Mensaje «¡Tu servicio está al día!» para servicios sin deuda', async ({ home, services, api }) => {
    let found = 0;
    for (const s of billed(services)) {
      await home.selectService(s);
      const d = debt(api, s);
      if (!d || d.balance > 0 || d.pastDue > 0) continue;
      found++;
      await expect(home.upToDateMessage, `${label(s)} has no debt in the billing API`).toBeVisible();
    }
    if (!found) notApplicable('Ningún servicio está sin deuda según la API de facturación.');
  });

  test('TC-067 - Indicador visual de servicio al día', async ({ home, services, api }) => {
    let found = 0;
    for (const s of billed(services)) {
      await home.selectService(s);
      const d = debt(api, s);
      if (!d || d.balance > 0 || d.pastDue > 0) continue;
      found++;
      await expect(home.upToDateImage, `${label(s)}: "al día" image`).toBeVisible();
      const loaded = await home.upToDateImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
      expect(loaded, 'the image file loads').toBe(true);
      await expect(home.billingPane.locator('.callout')).toHaveClass(/hollow-success/);
    }
    if (!found) notApplicable('Ningún servicio está al día según la API de facturación.');
  });

  test('TC-068 - Información de un servicio con factura pendiente', async ({ home, services, api }) => {
    for (const s of billed(services)) await home.selectService(s);
    const pending = billed(services).filter((s) => (debt(api, s)?.balance ?? 0) > 0);
    if (!pending.length) blocked('Ningún servicio de la cuenta tiene factura pendiente; hace falta una cuenta con deuda para validar este caso.');
    for (const s of pending) {
      await home.selectService(s);
      await expect(home.upToDateMessage, `${label(s)} owes money: not shown as "al día"`).toHaveCount(0);
    }
  });

  test('TC-069 - Visualización del monto pendiente', async ({ home, services, api }) => {
    for (const s of billed(services)) await home.selectService(s);
    const pending = billed(services).filter((s) => (debt(api, s)?.balance ?? 0) > 0);
    if (!pending.length) blocked('Ningún servicio de la cuenta tiene monto pendiente; hace falta una cuenta con deuda.');
    for (const s of pending) {
      await home.selectService(s);
      const formatted = String(api.billing.get(s.msisdn)?.billingBalanceFormatted ?? '').trim();
      await expect(home.billingPane, `${label(s)}: shows the amount due`).toContainText(formatted);
    }
  });

  test('TC-070 - Formato monetario de los balances', async ({ home, services }) => {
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
    if (!checked) blocked('Ningún servicio muestra montos en la sección de facturación o balance.');
  });

  test('TC-071 - Información de un servicio con factura vencida', async ({ home, services, api }) => {
    for (const s of billed(services)) await home.selectService(s);
    const overdue = billed(services).filter((s) => (debt(api, s)?.pastDue ?? 0) > 0);
    if (!overdue.length) blocked('Ningún servicio de la cuenta tiene factura vencida; hace falta una cuenta con deuda vencida.');
    for (const s of overdue) {
      await home.selectService(s);
      await expect(home.upToDateMessage, `${label(s)} has an overdue bill: not shown as "al día"`).toHaveCount(0);
    }
  });

  test('TC-072 - Comportamiento de la sección Factura para servicios Prepago', async ({ home, services }) => {
    const prepaid = services.filter((s) => s.kind === 'prepaid');
    if (!prepaid.length) notApplicable('La cuenta no tiene servicios Prepago.');
    for (const s of prepaid) {
      await test.step(label(s), async () => {
        await home.selectService(s);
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

  test('TC-073 - La facturación se actualiza al cambiar de servicio', async ({ home, services, api }) => {
    if (services.length < 2) notApplicable('La cuenta tiene un solo servicio.');
    const first = new Map<string, string>();
    for (const round of [1, 2]) {
      for (const s of services) {
        await home.selectService(s);
        await expect(home.billingTitle).toHaveText(s.kind === 'prepaid' ? 'Balance' : 'Factura');
        const text = (await home.billingPane.innerText()).replace(/\s+/g, ' ').trim();
        if (round === 1) first.set(s.msisdn, text);
        else expect(text, `billing of ${label(s)} is the same when coming back to it`).toBe(first.get(s.msisdn));
        expect.soft(calledFor(api, '/mcpbilling/api/info/', s.msisdn), `billing was requested for ${label(s)}`).toBe(true);
      }
    }
  });
});
