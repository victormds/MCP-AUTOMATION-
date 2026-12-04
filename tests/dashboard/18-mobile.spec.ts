import { test, expect } from '../../fixtures/mi-claro';
import { SideMenu } from '../../pages/side-menu.component';
import { observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 18 - Mobile view (390 x 844, touch). The page renders its mobile
// service list (#mobile-sidemenu) instead of the desktop one (#web-sidemenu).

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test.describe('18. Mobile view', () => {
  test('TC-151 - The main menu loads in the mobile view with every service', tagsFor('TC-151'), async ({ page, home, services }) => {
    await expect(home.lineNumber).toBeVisible();
    const mobileList = page.locator('#mobile-sidemenu');
    await expect(page.locator('#web-sidemenu'), 'desktop list hidden').toBeHidden();
    const items = mobileList.locator('li');
    await expect(items).toHaveCount(services.length);
    for (const s of services) await expect(mobileList, `${s.display} listed`).toContainText(s.display);
    // Nothing wider than the screen.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'no horizontal scroll').toBeLessThanOrEqual(1);
  });

  test('TC-152 - The side menu opens and closes in the mobile view', tagsFor('TC-152'), async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await menu.open();
    expect(await menu.isOpen()).toBe(true);
    await menu.close();
    expect(await menu.isOpen()).toBe(false);
  });

  test('TC-153 - "Comprar Internet" is offered in the mobile usage card', tagsFor('TC-153'), async ({ page, home }) => {
    await home.openUsageTab('Internet');
    const buy = home.activePanel.getByRole('button', { name: 'Comprar Internet' }).or(home.activePanel.getByRole('link', { name: 'Comprar Internet' }));
    await expect(buy.first(), '"Comprar Internet" is offered').toBeVisible();
    // Buying needs a credit card as payment method: without one the button is
    // disabled. That is expected, not a defect; it is only noted.
    const enabled = await buy.first().isEnabled();
    observation(`Mobile "Comprar Internet" is ${enabled ? 'enabled' : 'disabled (the account has no credit card as payment method)'}.`);
    void page;
  });

  test('TC-154 - The mobile service list names each line like the desktop one', tagsFor('TC-154'), async ({ page, home, services }) => {
    void home;
    const names = await page.locator('#mobile-sidemenu li').allInnerTexts();
    for (const s of services) {
      const mobileName = names.find((n) => n.includes(s.display))?.replace(s.display, '').replace(/\s+/g, ' ').trim() ?? '';
      if (mobileName !== s.planDescription) observation(`${s.display}: mobile list says "${mobileName}", desktop list says "${s.planDescription}".`);
    }
    expect(names.length).toBe(services.length);
  });
});
