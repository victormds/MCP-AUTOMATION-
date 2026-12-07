import { test, expect } from '../../fixtures/mi-claro';
import { PAYMENTS_ENDPOINT, fakeBills, fakeCards, money, patchApi, type FakeCard } from '../../fixtures/mocks';
import { guardPayments } from '../../fixtures/payment-guard';
import { PaymentMethodPage } from '../../pages/more.page';
import { PaymentsPage } from '../../pages/payments.page';
import { RechargePage } from '../../pages/recharge.page';
import { openScreen } from '../../pages/screen';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { notApplicable, observation, simulated } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 28 - Payments and cards with FICTITIOUS data. The answers of the
// payments API are replaced in the browser by made-up cards and bills (built
// on the real format): no real card, amount or line of a third party is used.
//
// SAFETY: "Pagar" and "Comprar recarga" are never pressed, and guardPayments()
// answers locally any request that would send something to the payments API
// or portal, so nothing can reach the server. Each case checks nothing was
// sent unless it says otherwise.

const CARDS: FakeCard[] = [
  { last4: '1111', network: 'VISA', expiry: '1230' },
  { last4: '4444', network: 'MASTERCARD', expiry: '0631' },
  { last4: '0005', network: 'AMEX', expiry: '0120', expired: true },
];
const nextMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return `15/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};
const lastMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `15/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};
const amount = (s: string) => Number(s.replace(/[$,]/g, ''));

test.describe('28. Payments with fictitious data (simulated)', () => {
  test('TC-213 - Pagos shows the default card masked, with its last 4 digits only', tagsFor('TC-213'), async ({ page, home, context }) => {
    void home;
    simulated('payment/method: three fictitious cards (Visa 1111, Mastercard 4444, expired Amex 0005).');
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await expect(pay.summary).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect.poll(() => pay.paymentMethodLast4(), { message: 'the first card is the payment method' }).toBe('1111');
    expect(await pay.summary.innerText(), 'no more than the last 4 digits').not.toMatch(/\d{5,}/);
    expect(sent).toEqual([]);
  });

  test('TC-214 - The card selection lists every card masked; an expired card cannot be chosen', tagsFor('TC-214'), async ({ page, home, context }) => {
    void home;
    simulated('payment/method: three fictitious cards, one of them expired.');
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await openScreen(page, PaymentsPage.path);
    await page.getByRole('link', { name: 'Cambiar', exact: true }).click();
    await expect(page).toHaveURL(PaymentMethodPage.url);
    const m = new PaymentMethodPage(page);
    await expect(m.title).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(m.cards).toHaveCount(CARDS.length);
    // Number and expiry are separate elements: read them from the page text.
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    for (const c of CARDS) {
      expect(text, `card •••• ${c.last4} listed with its expiry (MM/YY)`).toContain(`•••• ${c.last4} ${c.expiry.slice(0, 2)}/${c.expiry.slice(2)}`);
    }
    expect(await m.radios.count(), 'only the cards in force can be chosen').toBe(CARDS.filter((c) => !c.expired).length);
    await expect(m.editExpired, 'the expired card offers "Editar tarjeta"').toBeVisible();
    expect(sent).toEqual([]);
  });

  test('TC-215 - Another card can be chosen as the payment method in Pagos', tagsFor('TC-215'), async ({ page, home, context }) => {
    void home;
    simulated('payment/method: fictitious cards; any request the choice sends is answered locally.');
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await openScreen(page, PaymentsPage.path);
    await page.getByRole('link', { name: 'Cambiar', exact: true }).click();
    const m = new PaymentMethodPage(page);
    await expect(m.radios.first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await m.radios.nth(1).check(); // stability-ok: the second card in a list built by this test
    await m.choose.click();
    await expect(page, 'back to Pagos').toHaveURL(/#\/Pagos$/, { timeout: PAGE_LOAD_TIMEOUT });
    await expect.poll(() => new PaymentsPage(page).paymentMethodLast4(), { message: 'the chosen card is the payment method' }).toBe('4444');
    if (sent.length) observation(`Choosing the card sent (answered locally, never reached the server): ${sent.join(', ')}.`);
  });

  test('TC-216 - A pending bill of an own line is listed and selected with its amount', tagsFor('TC-216'), async ({ page, home, services, api, context }) => {
    void home;
    const own = services.find((s) => s.kind !== 'prepaid');
    if (!own) notApplicable('The account has no billed line.');
    // Pagos matches own bills to own lines by billing account (ban): the bill
    // carries the line's account; its amount and due date are made up.
    const grouped = [...api.bodies.entries()].find(([p]) => p.endsWith('/subscription/grouped'))?.[1] as { msisdn: unknown; ban?: string }[] | undefined;
    const ban = grouped?.find((g) => String(g.msisdn) === own.msisdn)?.ban;
    const bill = { msisdn: own.msisdn, amount: 1500.25, dueDate: nextMonth(), thirdParty: false, ban };
    simulated(`invoices: a fictitious bill of ${money(bill.amount)} due ${bill.dueDate} for an own line.`);
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await patchApi(page, PAYMENTS_ENDPOINT.invoices, fakeBills([bill]));
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await pay.ownTab.click();
    await expect(pay.panel, 'the own line is listed').toContainText(own.display, { timeout: PAGE_LOAD_TIMEOUT });
    await expect(pay.panel).toContainText(money(bill.amount));
    await expect(pay.panel).toContainText(bill.dueDate);
    await pay.checkboxes.first().check();
    expect(amount(await pay.total()), 'total = the bill').toBe(bill.amount);
    await expect(pay.payLink, '"Pagar" offered (never pressed)').toBeVisible();
    expect(sent).toEqual([]);
  });

  test('TC-217 - Several fictitious bills add up when all are selected', tagsFor('TC-217'), async ({ page, home, context }) => {
    void home;
    const bills = [
      { msisdn: '8090000001', amount: 1234.56, dueDate: nextMonth(), thirdParty: true },
      { msisdn: '8090000002', amount: 99.99, dueDate: nextMonth(), thirdParty: true },
      { msisdn: '8090000003', amount: 0.45, dueDate: nextMonth(), thirdParty: true },
    ];
    simulated(`invoices: three fictitious third-party bills (${bills.map((b) => money(b.amount)).join(', ')}).`);
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await patchApi(page, PAYMENTS_ENDPOINT.invoices, fakeBills(bills));
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await pay.thirdPartyTab.click();
    await expect(pay.checkboxes).toHaveCount(bills.length, { timeout: PAGE_LOAD_TIMEOUT });
    expect((await pay.lineAmounts()).map(amount).sort((a, b) => a - b), 'each fictitious amount listed').toEqual(bills.map((b) => b.amount).sort((a, b) => a - b));
    await pay.selectAll.click();
    expect(await pay.selectedCount()).toEqual({ selected: bills.length, of: bills.length });
    const sum = Math.round(bills.reduce((t, b) => t + b.amount, 0) * 100) / 100;
    expect(amount(await pay.total()), `total = ${money(sum)} (to the cent)`).toBe(sum);
    await pay.checkboxes.first().uncheck();
    expect(amount(await pay.total()), 'unselecting one subtracts it').toBeCloseTo(sum - (await pay.lineAmounts()).map(amount)[0], 2);
    expect(sent).toEqual([]);
  });

  test('TC-218 - An overdue fictitious bill is listed with its past due date', tagsFor('TC-218'), async ({ page, home, context }) => {
    void home;
    const bill = { msisdn: '8090000004', amount: 750, dueDate: lastMonth(), thirdParty: true };
    simulated(`invoices: a fictitious third-party bill of ${money(bill.amount)} that was due ${bill.dueDate}.`);
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await patchApi(page, PAYMENTS_ENDPOINT.invoices, fakeBills([bill]));
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await pay.thirdPartyTab.click();
    await expect(pay.panel).toContainText(bill.dueDate, { timeout: PAGE_LOAD_TIMEOUT });
    await expect(pay.panel).toContainText(money(bill.amount));
    const text = await pay.panel.innerText();
    observation(/vencid|atrasad|overdue/i.test(text) ? 'The overdue bill is marked as overdue.' : 'The overdue bill shows its past date but no "vencida" label.');
    expect(sent).toEqual([]);
  });

  test('TC-219 - With a card chosen, Recargas offers "Comprar recarga" only for a valid amount', tagsFor('TC-219'), async ({ page, home, services, context }) => {
    void home;
    simulated('payment/method: fictitious cards; Recargas uses the card chosen in it.');
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, fakeCards(CARDS));
    await openScreen(page, RechargePage.path);
    const r = new RechargePage(page);
    await expect(r.amount).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    // Choose the fictitious Visa as payment method.
    await page.getByRole('link', { name: 'Seleccionar', exact: true }).click();
    const m = new PaymentMethodPage(page);
    await expect(m.radios.first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await m.radios.first().check();
    await m.choose.click();
    await expect(page, 'back to Recargas').toHaveURL(/#\/Recarga$/, { timeout: PAGE_LOAD_TIMEOUT });
    await expect(page.getByText('•••• 1111').first(), 'the chosen card is the payment method').toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(r.noPaymentMethod).toHaveCount(0);

    const own = services.find((s) => s.kind === 'prepaid') ?? services[0];
    await r.number.click();
    await r.number.pressSequentially(own.msisdn, { delay: 40 });
    await r.number.blur();
    const { min, max } = await r.limitsStated();
    for (const [value, ok] of [[min - 1, false], [min, true], [max, true], [max + 1, false]] as const) {
      await test.step(`$${value}`, async () => {
        await r.amount.fill(String(value));
        await r.amount.blur();
        if (ok) await expect(r.buy, `$${value} is within $${min}-$${max}: "Comprar recarga" offered (never pressed)`).toBeEnabled();
        else await expect(r.buy, `$${value} is outside $${min}-$${max}: cannot be bought`).toBeDisabled();
      });
    }
    if (sent.length) observation(`Choosing the card sent (answered locally, never reached the server): ${sent.join(', ')}.`);
  });

  test('TC-220 - Pagos with no saved card asks for one', tagsFor('TC-220'), async ({ page, home, context }) => {
    void home;
    simulated('payment/method: no card at all.');
    const sent = await guardPayments(context);
    await patchApi(page, PAYMENTS_ENDPOINT.cards, () => []);
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await expect(pay.summary).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    expect(await pay.paymentMethodLast4(), 'no card shown as payment method').toBe('');
    observation(`Pagos without cards shows: "${(await pay.summary.innerText()).replace(/\s+/g, ' ').trim().slice(0, 160)}"`);
    expect(sent).toEqual([]);
  });
});
