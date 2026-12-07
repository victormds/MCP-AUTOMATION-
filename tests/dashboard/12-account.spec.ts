import { test, expect } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { CardRegistrationPage, CardsPage } from '../../pages/account.page';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 12 - Account: "Perfil" and "Mis Tarjetas" in the user menu.
// Read only: no card is added, edited or deleted.

async function openCards(home: HomePage): Promise<CardsPage> {
  await home.openUserMenu();
  await home.cardsLink.click();
  const cards = new CardsPage(home.page);
  await expect(home.page).toHaveURL(CardsPage.url);
  await expect(cards.heading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  return cards;
}

test.describe('12. Account', () => {
  test('TC-115 - "Perfil" opens the user profile', tagsFor('TC-115'), async ({ page, home }) => {
    expectedFailure('D-11');
    await home.openUserMenu();
    await home.profileLink.click();
    await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    // Either another route or a profile panel with the user's name in it.
    await expect.poll(() => page.url(), { message: '"Perfil" leaves the home page', timeout: 10_000 }).not.toMatch(HomePage.url);
  });

  test('TC-116 - "Mis Tarjetas" lists the saved cards masked', tagsFor('TC-116'), async ({ page, home }) => {
    const cards = await openCards(home);
    await expect(page).toHaveTitle(CardsPage.title);
    await expect(cards.addButton).toBeVisible();
    const count = await cards.cards.count();
    if (!count) notApplicable('The account has no saved cards.');
    for (const text of await cards.cards.allInnerTexts()) {
      const clean = text.replace(/\s+/g, ' ').trim();
      expect(clean, 'card shown masked with its last 4 digits').toMatch(/^••••\s*\d{4}(\s+\d{2}\/\d{2})?$/);
    }
    // No full card number anywhere on the page.
    const body = (await page.locator('body').innerText()).replace(/[\s-]/g, '');
    expect(body, 'no full card number on the page').not.toMatch(/\d{13,19}/);
    // Expiry as MM/YY next to each card.
    const expiries = (await page.locator('body').innerText()).match(/\b(0[1-9]|1[0-2])\/\d{2}\b/g) ?? [];
    expect(expiries.length, 'each card shows its expiry (MM/YY)').toBeGreaterThanOrEqual(count);
  });

  test('TC-117 - The card options offer "Editar" and "Eliminar"', tagsFor('TC-117'), async ({ home }) => {
    const cards = await openCards(home);
    if (!(await cards.optionsButtons.count())) notApplicable('The account has no saved cards.');
    await cards.optionsButtons.first().click();
    await expect(cards.editOption).toBeVisible();
    await expect(cards.deleteOption).toBeVisible();
    // Neither option is chosen: nothing is changed.
    await home.page.keyboard.press('Escape');
  });

  test('TC-118 - "+ Agregar tarjeta" opens the secure card registration without saving anything', tagsFor('TC-118'), async ({ page, home }) => {
    const cards = await openCards(home);
    // Under load the button can be clicked before the screen is ready and
    // nothing happens: wait for the screen, and click again if needed. The
    // external payments portal also gets more time.
    await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    await cards.addButton.click();
    // Click again only if the click was lost (the button is still there).
    const moved = await page.waitForURL(CardRegistrationPage.url, { timeout: 20_000 }).then(() => true, () => false);
    if (!moved && (await cards.addButton.isVisible())) await cards.addButton.click({ timeout: 5_000 }).catch(() => {});
    await page.waitForURL(CardRegistrationPage.url, { timeout: 2 * PAGE_LOAD_TIMEOUT });
    const form = new CardRegistrationPage(page);
    expect(new URL(page.url()).protocol, 'the card form is served over HTTPS').toBe('https:');
    for (const field of [form.cardNumber, form.expiry, form.cvv, form.document]) await expect(field).toBeVisible();
    await expect(form.submit, '"Agregar tarjeta" stays disabled while the form is empty').toBeDisabled();
    observation('Card registration opens on the external payments portal (pagos.claro.com.do).');
  });
});
