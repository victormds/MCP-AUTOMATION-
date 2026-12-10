import { test, expect } from '../../fixtures/mi-claro';
import { RechargePage } from '../../pages/recharge.page';
import { PaymentsPage } from '../../pages/payments.page';
import { openScreen } from '../../pages/screen';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 14 - Recharges (Recargas). The fields are filled to check them;
// "Comprar recarga" is never pressed.

async function openRecharge(page: import('@playwright/test').Page): Promise<RechargePage> {
  await openScreen(page, RechargePage.path);
  const r = new RechargePage(page);
  await expect(r.amount).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  return r;
}

test.describe('14. Recharges', () => {
  test('TC-123 - The recharge limits and quick amounts are shown', tagsFor('TC-123'), async ({ page, home }) => {
    void home;
    const r = await openRecharge(page);
    await expect(r.limits).toBeVisible();
    const { min, max } = await r.limitsStated();
    expect(min, 'minimum below maximum').toBeLessThan(max);
    await r.amount.click();
    for (const quick of ['$50', '$100', '$150', '$200']) {
      await expect(r.quickAmount(quick), `quick amount ${quick}`).toBeVisible();
    }
    observation(`Recharge limits stated: $${min} to $${max}.`);
  });

  test('TC-124 - The amount field accepts only numbers', tagsFor('TC-124'), async ({ page, home }) => {
    void home;
    const r = await openRecharge(page);
    await r.amount.fill('abc');
    expect(await r.amount.inputValue(), 'letters are not accepted').not.toMatch(/[a-z]/i);
    await r.amount.fill('150');
    expect(await r.amount.inputValue(), 'a number is accepted (shown as money)').toMatch(/^\$?\s*150(\.00)?$/);
  });

  test('TC-125 - Choosing a quick amount fills the amount field', tagsFor('TC-125'), async ({ page, home }) => {
    void home;
    const r = await openRecharge(page);
    await r.amount.click();
    await r.quickAmount('$100').click();
    expect(await r.amount.inputValue()).toMatch(/^\$?\s*100(\.00)?$/);
  });

  test('TC-126 - Amounts outside the limits cannot be bought', tagsFor('TC-126'), async ({ page, home }) => {
    void home;
    const r = await openRecharge(page);
    const { min, max } = await r.limitsStated();
    for (const amount of [Math.floor(min / 5), max + 1000]) {
      await test.step(`$${amount}`, async () => {
        await r.amount.fill(String(amount));
        await r.amount.blur();
        await expect(r.buy, `$${amount} is outside $${min}-$${max}: "Comprar recarga" disabled`).toBeDisabled();
      });
    }
    observation('No message explains that an amount is outside the limits; only the limits text is shown.');
  });

  test('TC-127 - The service number field formats the number', tagsFor('TC-127'), async ({ page, home, services }) => {
    void home;
    const r = await openRecharge(page);
    const s = services[0];
    // Typed key by key, as a person does: the field formats while typing.
    expectedFailure('D-15');
    await r.number.click();
    await r.number.pressSequentially(s.msisdn, { delay: 60 });
    await r.number.blur();
    expect(await r.number.inputValue(), 'typed number shown as (809) 555-0101').toBe(s.display);
  });

  test('TC-128 - Recargas shows the payment method state', tagsFor('TC-128'), async ({ page, home }) => {
    void home;
    const r = await openRecharge(page);
    const none = await r.noPaymentMethod.isVisible();
    await expect(r.buy, 'without amount "Comprar recarga" is disabled').toBeDisabled();
    if (none) {
      await openScreen(page, PaymentsPage.path);
      const last4 = await new PaymentsPage(page).paymentMethodLast4().catch(() => '');
      if (last4) observation(`Recargas says "No tienes método asignado" while Pagos uses the saved card •••• ${last4}.`);
    }
  });
});
