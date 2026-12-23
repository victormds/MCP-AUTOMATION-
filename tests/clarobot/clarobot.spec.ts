import { test, expect } from '../../fixtures/evidence';
import { ClaroBotPage } from '../../pages/clarobot.page';
import { observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';
import { ENV_NAME } from '../../utils/env';

// ClaroBot - the Aivo chat of the public Claro site, opened from Ayuda → Web
// (no login). Each case starts in a clean browser, so the bot does not recall
// earlier conversations.
//
// These cases talk to the production bot: every message is a real
// conversation. They use the menu options (fixed answers) and a few short
// queries, and never ask for a human agent or type personal data.

/** Longest acceptable wait for the chat to open and for each answer. */
const MAX_OPEN_MS = 10_000;
const MAX_ANSWER_MS = 10_000;

// ClaroBot lives only on the public production site.
test.skip(ENV_NAME !== 'default', 'ClaroBot runs in production only.');

test.describe('ClaroBot', () => {
  let bot: ClaroBotPage;

  test.beforeEach(async ({ page }) => {
    bot = new ClaroBotPage(page);
    await bot.goto();
  });

  test.describe('Ayuda menu', () => {
    test('CB-001 - "Ayuda" offers the WhatsApp and Web channels', tagsFor('CB-001'), async () => {
      await bot.helpButton.click();
      await expect(bot.whatsappOption).toBeVisible();
      await expect(bot.whatsappOption).toContainText('WhatsApp');
      await expect(bot.webOption).toBeVisible();
      await expect(bot.webOption).toContainText('Web');
      await expect(bot.webOption).toContainText(/Asistencia en l[ií]nea/i);
    });

    test('CB-002 - The WhatsApp channel opens a wa.me chat', tagsFor('CB-002'), async () => {
      await bot.helpButton.click();
      // The link is checked, not followed: it would leave the site for WhatsApp.
      await expect(bot.whatsappOption).toHaveAttribute('href', /^https:\/\/wa\.me\/\S+/);
    });

    test('CB-003 - "Web" opens ClaroBot with its greeting and text box', tagsFor('CB-003'), async () => {
      const ms = await bot.open();
      expect(ms, `the chat opens within ${MAX_OPEN_MS / 1000} s`).toBeLessThan(MAX_OPEN_MS);
      await expect(bot.title).toContainText('ClaroBot');
      await expect(bot.botMessages.first()).toContainText('ClaroBot');
      await expect(bot.botMessages.first()).toContainText('Claro Dominicana');
      await expect(bot.textBox).toHaveAttribute('placeholder', 'Escribe tu consulta');
      observation(`The chat opened in ${(ms / 1000).toFixed(1)} s.`);
    });
  });

  test.describe('Menus', () => {
    test.beforeEach(async () => {
      await bot.open();
    });

    test('CB-004 - The main menu shows every option', tagsFor('CB-004'), async () => {
      expect(await bot.lastOptionTexts()).toEqual(ClaroBotPage.MAIN_MENU);
    });

    test('CB-005 - "Productos y Servicios" opens its submenu', tagsFor('CB-005'), async () => {
      const ms = await bot.choose('Productos y Servicios');
      expect(ms, 'answer time').toBeLessThan(MAX_ANSWER_MS);
      expect(await bot.answer()).toMatch(/Productos y Servicios/i);
      expect(await bot.lastOptionTexts()).toEqual(['Planes Móviles', 'Planes Hogar', 'Internet', 'Roaming', 'Entretenimiento', 'Menú Principal']);
    });

    test('CB-006 - "Ayuda" lists the support topics', tagsFor('CB-006'), async () => {
      await bot.choose('Ayuda');
      const options = await bot.lastOptionTexts();
      for (const topic of ['Ayuda Servicio Hogar', 'Ayuda Servicio Móvil', 'Ayuda Portabilidad', 'Ayuda App Mi Claro', 'Ayuda Tienda en Línea', 'Cambia tu Contraseña']) {
        expect(options, `support topic "${topic}"`).toContain(topic);
      }
      expect(options.map((o) => o.toLowerCase()), 'a way back to the main menu').toContain('menú principal');
    });

    test('CB-007 - "Ofertas y Promociones" links to the current offers', tagsFor('CB-007'), async () => {
      await bot.choose('Ofertas y Promociones');
      expect(await bot.answer()).toMatch(/promociones|ofertas/i);
      const link = bot.botMessages.locator('a[href]').filter({ hasText: /aqu[ií]|detalles/i }).last();
      await expect(link, 'link to the offers').toHaveAttribute('href', /^https:\/\/([\w-]+\.)*claro\.com\.do\//);
    });

    test('CB-008 - "Menú Principal" brings the main menu back', tagsFor('CB-008'), async () => {
      await bot.choose('Productos y Servicios');
      await bot.choose('Menú Principal');
      expect(await bot.lastOptionTexts()).toEqual(ClaroBotPage.MAIN_MENU);
    });
  });

  test.describe('Queries in free text', () => {
    test.beforeEach(async () => {
      await bot.open();
    });

    test('CB-009 - A recharge question asks to log in to Mi Claro', tagsFor('CB-009'), async () => {
      const ms = await bot.ask('¿Cómo hago una recarga?');
      expect(ms, 'answer time').toBeLessThan(MAX_ANSWER_MS);
      expect(await bot.answer()).toMatch(/recarga/i);
      const options = await bot.lastOptionTexts();
      expect(options).toContain('Iniciar sesión');
      expect(options).toContain('Quiero registrarme');
    });

    test('CB-010 - A bill question asks to log in to Mi Claro', tagsFor('CB-010'), async () => {
      await bot.ask('¿Dónde pago mi factura?');
      expect(await bot.answer()).toMatch(/pago|factura/i);
      expect(await bot.lastOptionTexts()).toContain('Iniciar sesión');
    });

    test('CB-011 - A one-word query gets an answer', tagsFor('CB-011'), async () => {
      await bot.ask('recargas');
      const answer = await bot.answer();
      expect(answer.length, 'the bot answers something').toBeGreaterThan(0);
      // Seen on 22-Dec: "recargas" alone gets the steps to become a Claro distributor.
      if (!/recarga/i.test(answer)) observation(`"recargas" alone is answered with another topic: "${answer.slice(0, 120)}".`);
    });
  });

  test.describe('Chat window', () => {
    test.beforeEach(async () => {
      await bot.open();
    });

    test('CB-012 - Minimizing hides the conversation and reopening keeps it', tagsFor('CB-012'), async () => {
      await bot.choose('Ofertas y Promociones');
      const messages = await bot.botMessages.count();
      await bot.minimizeButton.click();
      // Minimized, the whole chat is hidden; only the "Ayuda" button of the page stays.
      await expect(bot.textBox, 'minimized: the chat is hidden').toBeHidden();
      await expect(bot.helpButton, 'minimized: "Ayuda" stays').toBeVisible();
      await bot.open();
      expect(await bot.botMessages.count(), 'reopened: the conversation is kept').toBe(messages);
    });

    test('CB-013 - Maximizing enlarges the chat window', tagsFor('CB-013'), async () => {
      const before = await bot.root.boundingBox();
      await bot.maximizeButton.click();
      await expect.poll(async () => (await bot.root.boundingBox())?.width ?? 0, { message: 'wider window' }).toBeGreaterThan(before?.width ?? 0);
    });

    test('CB-014 - Closing the chat leaves "Ayuda" ready to open it again', tagsFor('CB-014'), async () => {
      await bot.closeButton.click();
      // The chat may ask to confirm that the conversation ends.
      if (await bot.confirmButton.isVisible().catch(() => false)) await bot.confirmButton.click();
      await expect(bot.textBox, 'closed').toBeHidden();
      await bot.open();
      await expect(bot.textBox, 'opened again').toBeVisible();
    });
  });

  test.describe('Mobile view', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('CB-015 - On a phone the chat opens and fits the screen', tagsFor('CB-015'), async ({ page }) => {
      await bot.open();
      const box = await bot.root.boundingBox();
      expect(box, 'chat window on screen').not.toBeNull();
      expect(box!.x, 'starts inside the screen').toBeGreaterThanOrEqual(-1);
      expect(box!.x + box!.width, 'no wider than the screen').toBeLessThanOrEqual(page.viewportSize()!.width + 1);
      await expect(bot.textBox).toBeVisible();
    });
  });
});
