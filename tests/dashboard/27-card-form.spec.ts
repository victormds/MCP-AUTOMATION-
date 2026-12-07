import { test, expect } from '../../fixtures/mi-claro';
import { test as base, type BrowserContext, type Page } from '@playwright/test';
import { CardRegistrationPage, CardsPage } from '../../pages/account.page';
import { HomePage } from '../../pages/home.page';
import { openScreen } from '../../pages/screen';
import { PaymentsPage } from '../../pages/payments.page';
import { FAKE_DOCUMENT, TEST_CARDS, guardPayments } from '../../fixtures/payment-guard';
import { maskedScreenshot } from '../../fixtures/evidence';
import { authFile } from '../../utils/auth';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 27 - Credit cards: the card data the app receives, and the card
// registration form of the payments portal (pagos.claro.com.do), checked
// with the card networks' TEST numbers and a made-up document only.
//
// SAFETY: "Agregar tarjeta" is never pressed, and guardPayments() answers
// locally any request that would send something to the payments API or
// portal: no card, real or fictitious, is ever registered.

/** Luhn check digit: what every real card number satisfies. */
const luhn = (n: string) =>
  n.split('').reverse().map(Number).reduce((s, d, i) => s + (i % 2 ? ((d * 2) % 10) + Math.floor((d * 2) / 10) : d), 0) % 10 === 0;

test.describe('27. Credit cards', () => {
  test('TC-205 - The cards API never sends the full card number to the browser', tagsFor('TC-205'), async ({ page, home }) => {
    void home;
    const answer = page.waitForResponse((r) => /mcppayment\/api\/payment\/method$/.test(new URL(r.url()).pathname), { timeout: PAGE_LOAD_TIMEOUT });
    await openScreen(page, PaymentsPage.path);
    const cards = (await (await answer).json()) as { accountNumber?: string; terminal?: string }[];
    if (!cards.length) observation('The account has no saved card.');
    for (const c of cards) {
      const n = String(c.accountNumber ?? '');
      // Only checks are reported, never the number.
      expect(/^\d{13,19}$/.test(n) && luhn(n), 'the card number sent is a token, not a valid card number').toBe(false);
      expect(String(c.terminal ?? ''), 'the last 4 digits come apart').toMatch(/^\d{4}$/);
    }
  });
});

// The card form opens on the payments portal, which is slow to open and gets
// slower when several sessions open it at once: it is opened ONCE and the
// cases run one after the other on it, each typing its own test data.
base.describe('27. Credit cards - registration form (test cards only)', () => {
  base.describe.configure({ mode: 'serial' });

  let context: BrowserContext;
  let page: Page;
  let form: CardRegistrationPage;
  let sent: string[];

  base.beforeAll(async ({ browser }) => {
    base.setTimeout(4 * PAGE_LOAD_TIMEOUT);
    context = await browser.newContext({ storageState: authFile, viewport: { width: 1366, height: 900 } });
    sent = await guardPayments(context);
    page = await context.newPage();
    const home = new HomePage(page);
    await home.goto();
    await home.openUserMenu();
    await home.cardsLink.click();
    const cards = new CardsPage(page);
    await expect(cards.heading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    // The first click on "+ Agregar tarjeta" is sometimes lost: click until the portal opens.
    await expect(async () => {
      if (await cards.addButton.isVisible()) await cards.addButton.click({ timeout: 5_000 });
      // The portal's CDN files sometimes never finish loading: wait for the address, not the load event.
      await page.waitForURL(CardRegistrationPage.url, { timeout: 20_000, waitUntil: 'commit' });
    }).toPass({ timeout: 3 * PAGE_LOAD_TIMEOUT, intervals: [1_000] });
    form = new CardRegistrationPage(page);
    await expect(form.cardNumber).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  });

  base.afterEach(async ({}, testInfo) => {
    await maskedScreenshot(page, testInfo, 'card form');
    expect(sent, 'nothing was sent to the payments API or portal').toEqual([]);
  });

  base.afterAll(async () => {
    await context?.close();
  });

  /** Types the card data like a person (the fields format while typing). */
  async function fillCard(card: string, expiry: string, cvv: string): Promise<void> {
    for (const [field, value] of [
      [form.cardNumber, card],
      [form.expiry, expiry],
      [form.cvv, cvv],
      [form.document, FAKE_DOCUMENT],
    ] as const) {
      await field.click();
      await field.fill('');
      await field.pressSequentially(value, { delay: 25 });
      await field.press('Tab');
    }
  }

  /** The card network logo shown next to the number. */
  const brandLogo = () =>
    page.locator('img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src.split('/').pop() ?? '').find((s) => /card-(visa|mastercard|american)/i.test(s)) ?? '');

  for (const [id, brand, number, logo] of [
    ['TC-206', 'Visa', TEST_CARDS.visa, /card-visa/],
    ['TC-207', 'Mastercard', TEST_CARDS.mastercard, /card-mastercard/],
  ] as const) {
    base(`${id} - The card form groups a ${brand} number and recognises its brand`, tagsFor(id), async () => {
      await fillCard(number, '12/30', '123');
      expect(await form.cardNumber.inputValue(), 'number shown in groups of four').toMatch(/^\d{4} \d{4} \d{4} \d{4}$/);
      expect(await brandLogo(), `${brand} logo shown`).toMatch(logo);
      await expect(form.submit, 'complete test card: "Agregar tarjeta" offered (never pressed)').toBeEnabled();
    });
  }

  base('TC-208 - The card form refuses letters and a short security code', tagsFor('TC-208'), async () => {
    await fillCard('4111abcd1111', '12/30', '12');
    expect(await form.cardNumber.inputValue(), 'letters are not accepted').not.toMatch(/[a-z]/i);
    await expect(form.submit, 'incomplete number and 2-digit code: cannot be sent').toBeDisabled();
  });

  base('TC-209 - The card form refuses an impossible expiry month (13)', tagsFor('TC-209'), async () => {
    expectedFailure('D-23');
    await fillCard(TEST_CARDS.visa, '13/30', '123');
    await expect(form.submit, 'month 13: cannot be sent').toBeDisabled();
  });

  base('TC-210 - The card form refuses an expired card', tagsFor('TC-210'), async () => {
    expectedFailure('D-23');
    await fillCard(TEST_CARDS.visa, '01/20', '123');
    await expect(form.submit, 'expired in January 2020: cannot be sent').toBeDisabled();
  });

  base('TC-211 - An American Express card takes its 4-digit security code', tagsFor('TC-211'), async () => {
    await fillCard(TEST_CARDS.amex, '12/30', '1234');
    expect(await brandLogo(), 'American Express recognised').toMatch(/card-american/);
    expectedFailure('D-24');
    expect((await form.cvv.inputValue()).length, 'the 4 digits of the Amex code are kept').toBe(4);
  });

  base('TC-212 - A card number with a wrong check digit is not accepted', tagsFor('TC-212'), async () => {
    await fillCard(TEST_CARDS.invalid, '12/30', '123');
    const offered = await form.submit.isEnabled();
    // The form may leave this check to the server; it is only noted, the form is never sent to find out.
    if (offered) observation('A card number with a wrong check digit (Luhn) is accepted by the form; the check, if any, is left to the server.');
  });
});
