import { test, expect } from '../../fixtures/mi-claro';
import { PaymentsPage } from '../../pages/payments.page';
import { CardsPage } from '../../pages/account.page';
import { openScreen } from '../../pages/screen';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { MONEY_FORMAT } from '../../utils/format';
import { notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 13 - Payments screen (Pagos). Lines are selected and unselected to
// check the summary; "Pagar" is never pressed.

const money = (s: string) => Number(s.replace(/[$,]/g, ''));

async function openPayments(page: import('@playwright/test').Page): Promise<PaymentsPage> {
  await openScreen(page, PaymentsPage.path);
  const pay = new PaymentsPage(page);
  await expect(pay.summary).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  return pay;
}

test.describe('13. Payments', () => {
  test('TC-119 - "Mis servicios" in Pagos matches what the account owes', tagsFor('TC-119'), async ({ page, home, services, api }) => {
    void home;
    // The billing data of every billed service, read from the API.
    const billed = services.filter((s) => s.kind !== 'prepaid');
    for (const s of billed) await home.selectService(s);
    const owed = billed.filter((s) => Number(api.billing.get(s.msisdn)?.billingBalance ?? 0) > 0);
    const pay = await openPayments(page);
    await pay.ownTab.click();
    if (!owed.length) {
      await expect(pay.noOwnPending, 'nothing owed: no own service pending').toBeVisible();
    } else {
      for (const s of owed) await expect(pay.panel, `${s.display} owes money: listed`).toContainText(s.display);
    }
  });

  test('TC-120 - Selecting a third-party line updates the counter and the total', tagsFor('TC-120'), async ({ page, home }) => {
    void home;
    const pay = await openPayments(page);
    await pay.thirdPartyTab.click();
    const boxes = pay.checkboxes;
    if (!(await boxes.count())) notApplicable('No third-party line pending in Pagos.');
    const amounts = await pay.lineAmounts();
    for (const a of amounts) expect(a, 'line amount format').toMatch(MONEY_FORMAT);
    expect(await pay.total(), 'nothing selected: total is $0.00').toBe('$0.00');

    await boxes.first().check();
    expect((await pay.selectedCount())?.selected, 'one line selected').toBe(1);
    expect(money(await pay.total()), 'total = amount of the selected line').toBe(money(amounts[0]));
    await expect(pay.payLink, '"Pagar" is offered (not pressed)').toBeVisible();

    await boxes.first().uncheck();
    expect((await pay.selectedCount())?.selected).toBe(0);
    expect(await pay.total(), 'unselected again: total back to $0.00').toBe('$0.00');
  });

  test('TC-121 - "Seleccionar todo" selects every line and "Deseleccionar todo" clears them', tagsFor('TC-121'), async ({ page, home }) => {
    void home;
    const pay = await openPayments(page);
    await pay.thirdPartyTab.click();
    const n = await pay.checkboxes.count();
    if (!n) notApplicable('No third-party line pending in Pagos.');
    const sum = (await pay.lineAmounts()).reduce((t, a) => t + money(a), 0);
    await pay.selectAll.click();
    expect(await pay.selectedCount(), 'every line selected').toEqual({ selected: n, of: n });
    expect(money(await pay.total()), 'total = sum of every line').toBeCloseTo(sum, 2);
    await pay.unselectAll.click();
    expect((await pay.selectedCount())?.selected).toBe(0);
    expect(await pay.total()).toBe('$0.00');
  });

  test('TC-122 - The payment method in Pagos is one of the saved cards', tagsFor('TC-122'), async ({ page, home }) => {
    const pay = await openPayments(page);
    const last4 = await pay.paymentMethodLast4();
    if (!last4) notApplicable('Pagos shows no payment method.');
    await home.reloadHome();
    await home.openUserMenu();
    await home.cardsLink.click();
    const cards = new CardsPage(page);
    await expect(cards.heading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    const saved = (await cards.cards.allInnerTexts()).map((t) => /(\d{4})/.exec(t)?.[1]);
    expect(saved, `the payment method •••• ${last4} is a saved card`).toContain(last4);
    observation(`Pagos uses the saved card •••• ${last4}.`);
  });
});
