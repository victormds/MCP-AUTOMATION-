import { test, expect } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS } from '../../pages/side-menu.component';
import { openScreen } from '../../pages/screen';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 19 - Quality: load time and basic accessibility. Accessibility
// findings are recorded as observations for the Mi Claro team; the cases fail
// only on what blocks a user (no page title, images that are content without
// a text alternative is noted, not failed).

const ICON_NAME = /^[a-z]+(_[a-z]+)*$/; // material icon ligature used as a name: "more_vert", "arrow_back"

test.describe('19. Quality', () => {
  test('TC-155 - The main menu loads within the page load limit', tagsFor('TC-155'), async ({ page }) => {
    const started = Date.now();
    await page.goto(HomePage.address);
    const home = new HomePage(page);
    await home.waitForDashboard();
    const ms = Date.now() - started;
    observation(`Main menu ready in ${(ms / 1000).toFixed(1)} s.`);
    expect(ms, `ready in under ${PAGE_LOAD_TIMEOUT / 1000} s`).toBeLessThan(PAGE_LOAD_TIMEOUT);
  });

  test('TC-156 - Every screen has a page title and its controls have names', tagsFor('TC-156'), async ({ page, home }) => {
    test.setTimeout(5 * 60_000);
    void home;
    const findings: string[] = [];
    for (const dest of [...SIDE_MENU_OPTIONS, ...CONSULTAS_OPTIONS]) {
      await test.step(dest.name, async () => {
        await openScreen(page, dest.path);
        await expect(page, `${dest.name} has a page title`).toHaveTitle(/\S/);
        const audit = await page.evaluate((iconPattern) => {
          const icon = new RegExp(iconPattern);
          const visible = (e: Element) => (e as HTMLElement).offsetParent !== null;
          const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(visible);
          const unnamed = buttons.filter((b) => !(b.getAttribute('aria-label') || (b.textContent ?? '').trim())).length;
          const iconNamed = buttons.filter((b) => !b.getAttribute('aria-label') && icon.test((b.textContent ?? '').trim())).map((b) => (b.textContent ?? '').trim());
          const imgs = Array.from(document.querySelectorAll('img')).filter(visible);
          const noAlt = imgs.filter((i) => !i.hasAttribute('alt')).length;
          const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]), textarea, select')).filter(visible);
          const unlabeled = inputs.filter((i) => !(i.getAttribute('aria-label') || i.getAttribute('placeholder') || (i.id && document.querySelector(`label[for="${i.id}"]`)))).length;
          return { unnamed, iconNamed: [...new Set(iconNamed)], noAlt, unlabeled };
        }, ICON_NAME.source);
        if (audit.unnamed) findings.push(`${dest.name}: ${audit.unnamed} button(s) without a name`);
        if (audit.iconNamed.length) findings.push(`${dest.name}: buttons named only by their icon (${audit.iconNamed.join(', ')})`);
        if (audit.noAlt) findings.push(`${dest.name}: ${audit.noAlt} image(s) without alt`);
        if (audit.unlabeled) findings.push(`${dest.name}: ${audit.unlabeled} field(s) without a label`);
      });
    }
    for (const f of findings) observation(`Accessibility: ${f}.`);
  });
});
