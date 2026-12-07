import fs from 'fs';
import { test, expect } from '../../fixtures/mi-claro';
import type { Locator, Page } from '@playwright/test';
import { FaultsPage, FaultWizard, guardFaults, ThirdPartyPage } from '../../pages/services.page';
import { CallHistoryPage, InvoicesPage } from '../../pages/history.page';
import { PaymentsPage } from '../../pages/payments.page';
import { RechargePage } from '../../pages/recharge.page';
import { HomePage } from '../../pages/home.page';
import { LoginPage } from '../../pages/login.page';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS, SideMenu, type MenuDestination } from '../../pages/side-menu.component';
import { openScreen, SHOWN_PHONE } from '../../pages/screen';
import { guardSends } from '../../fixtures/payment-guard';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 30 - More side menu flows: what section 29 did not reach.
//
//   - Averías: every optional service, the third-party line of the account,
//     and the rules of the contact numbers. Never confirmed (guardFaults()).
//   - Llamadas salientes of a prepaid line: the date range calendar and a query.
//   - Facturas: a download for every invoice, PDFs of every service.
//   - Pagos and Recargas: tabs, payment method selection and number rules,
//     without paying or recharging ("Pagar", "Seleccionar tarjeta" and
//     "Comprar recarga" are never pressed).
//   - Roaming: the help panel and the settings of each line, read only (the
//     roaming switches are never touched).
//   - Servicios de tercero: the line menu (never "Eliminar") and the add form.
//   - Every screen of the menu needs a session; keyboard use; mobile view.
//
// guardSends() answers locally any request other than GET to the Mi Claro
// APIs or the payments portal; the cases that could change something check
// nothing was sent. Numbers typed are made up (809-555-01xx).

const FAKE_NUMBER = '8095550100';
const FAKE_NUMBER_2 = '8095550101';
const DESCRIPTION = 'Prueba automatizada - no procesar';
const nothingSent = (sent: string[]) => expect(sent, 'nothing was sent').toEqual([]);

/** The close ("x") button that belongs to an element: the nearest block holding both. */
const closeOf = (page: Page, of: Locator) =>
  page.locator('div').filter({ has: of }).filter({ has: page.getByRole('button', { name: 'close' }) }).last().getByRole('button', { name: 'close' }).first();

/** Day cells of the open calendar that can be chosen, as dates. */
async function enabledDays(page: Page): Promise<Date[]> {
  const labels = await page.getByRole('gridcell').evaluateAll((cells) =>
    cells.filter((c) => c.getAttribute('aria-disabled') !== 'true' && c.getAttribute('aria-label')).map((c) => c.getAttribute('aria-label')!),
  );
  return labels.map((l) => new Date(l));
}

const dayLabel = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const startOfToday = () => {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
};

test.describe('30. More side menu flows', () => {
  // ---------------------------------------------------------------- Averías
  test.describe('Averías (never confirmed)', () => {
    FaultWizard.optionalServices
      .filter((s) => s !== 'Buzón de voz')
      .forEach((service, i) => {
        const id = `TC-${245 + i}`;
        test(`${id} - Optional service "${service}": goes straight to the contact data, without a technician visit`, tagsFor(id), async ({ page, home, context }) => {
          void home;
          const sent = await guardFaults(context);
          await openScreen(page, FaultsPage.path);
          const w = new FaultWizard(page);
          await w.toFaultTypes();
          await page.getByRole('heading', { name: 'Servicios opcionales', level: 4 }).click();
          await w.choice(service).click();
          await expect(w.step('Número(s) de contacto')).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
          await expect(w.visitWarning, 'no technician visit').toHaveCount(0);
          await w.back.click();
          await expect(w.step('Servicios opcionales').or(w.step('Tipos de averías')), 'back in the wizard, nothing created').toBeVisible();
          nothingSent(sent);
        });
      });

    test('TC-254 - The third-party line of the account can be reported up to the summary (not confirmed)', tagsFor('TC-254'), async ({ page, home, context }) => {
      void home;
      const sent = await guardFaults(context);
      await openScreen(page, FaultsPage.path);
      const w = new FaultWizard(page);
      await w.toServices();
      const lines = page.getByRole('heading', { name: 'Voz Residencial', level: 4 });
      if ((await lines.count()) < 2) notApplicable('The account has no third-party Voz Residencial line.');
      const third = lines.last();
      const number = (await third.locator('xpath=..').innerText()).match(SHOWN_PHONE)?.[0];
      await third.click();
      await expect(w.step('Tipos de averías')).toBeVisible();
      await w.choice(FaultWizard.faultTypes[1]).click();
      await w.yes.click();
      await w.contact.fill(FAKE_NUMBER);
      await w.description.fill(DESCRIPTION);
      await w.next.click();
      await expect(w.step('Resumen')).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      if (number) await expect(page.getByText(number, { exact: true }).first(), 'the third-party line is the one reported').toBeVisible();
      await expect(w.confirm, 'ready, NOT pressed').toBeEnabled();
      nothingSent(sent);
    });

    test('TC-255 - The reported number cannot be given as contact number', tagsFor('TC-255'), async ({ page, home, context }) => {
      void home;
      const sent = await guardFaults(context);
      await openScreen(page, FaultsPage.path);
      const w = new FaultWizard(page);
      await w.toServices();
      const own = (await w.ownLine.locator('xpath=..').innerText()).match(SHOWN_PHONE)?.[0];
      if (!own) notApplicable('The number of the own line is not shown.');
      await w.ownLine.click();
      await w.choice(FaultWizard.faultTypes[1]).click();
      await w.yes.click();
      await w.contact.fill(own.replace(/\D/g, ''));
      await w.description.fill(DESCRIPTION);
      await w.next.click();
      await expect(page.getByText('El número de contacto debe ser diferente al reportado.')).toBeVisible();
      await expect(w.step('Resumen')).toHaveCount(0);
      nothingSent(sent);
    });

    test('TC-256 - The same contact number given twice', tagsFor('TC-256'), async ({ page, home, context }) => {
      void home;
      const sent = await guardFaults(context);
      await openScreen(page, FaultsPage.path);
      const w = new FaultWizard(page);
      await w.toContact(FaultWizard.faultTypes[2]);
      await w.contact.fill(FAKE_NUMBER);
      await w.addContact.click();
      await w.extraContacts.first().fill(FAKE_NUMBER);
      await w.description.fill(DESCRIPTION);
      await w.next.click();
      await page.waitForLoadState('networkidle').catch(() => {});
      if (await w.step('Resumen').isVisible()) {
        // Accepted: the summary must not list the number twice as if they were two.
        const times = (await page.locator('body').innerText()).split('(809) 555-0100').length - 1;
        observation(`The same contact number given twice is accepted; the summary shows it ${times} time(s).`);
        await expect(w.confirm, 'NOT pressed').toBeEnabled();
      } else {
        await expect(w.step('Número(s) de contacto'), 'stays to correct the numbers').toBeVisible();
        observation('The same contact number given twice is not accepted.');
      }
      nothingSent(sent);
    });
  });

  // ------------------------------------------------ Llamadas salientes (prepaid)
  test.describe('Llamadas salientes of a prepaid line', () => {
    async function openPrepaid(page: Page, services: { kind: string; display: string }[]) {
      const s = services.find((x) => x.kind === 'prepaid');
      if (!s) notApplicable('The account has no prepaid service.');
      await openScreen(page, CallHistoryPage.path);
      const ch = new CallHistoryPage(page);
      await ch.picker.choose(s.display);
      await expect(ch.startLabel).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      return { ch, start: ch.dateFields.first(), end: ch.dateFields.nth(1), s };
    }

    test('TC-257 - The calendar does not offer future dates', tagsFor('TC-257'), async ({ page, home, services }) => {
      void home;
      const { start } = await openPrepaid(page, services);
      await start.click();
      await expect(page.getByRole('button', { name: 'Next month' }), 'no next month').toBeDisabled();
      const days = await enabledDays(page);
      expect(days.length, 'days offered this month').toBeGreaterThan(0);
      const today = startOfToday();
      for (const d of days) expect(d.getTime(), `${dayLabel(d)} is not after today`).toBeLessThanOrEqual(today.getTime());
      await expect(page.getByRole('gridcell', { name: dayLabel(today) }), 'today can be chosen').not.toHaveAttribute('aria-disabled', 'true');
    });

    test('TC-258 - The calendar goes back three months at most', tagsFor('TC-258'), async ({ page, home, services }) => {
      void home;
      const { start } = await openPrepaid(page, services);
      await start.click();
      const prev = page.getByRole('button', { name: 'Previous month' });
      let months = 0;
      while (await prev.isEnabled()) {
        await prev.click();
        months++;
        expect(months, 'no more than three months back').toBeLessThanOrEqual(3);
      }
      const days = await enabledDays(page);
      expect(days.length, 'days offered in the oldest month').toBeGreaterThan(0);
      const oldest = Math.min(...days.map((d) => d.getTime()));
      const ninetyThreeDaysAgo = startOfToday().getTime() - 93 * 24 * 3600 * 1000;
      expect(oldest, `oldest date offered (${dayLabel(new Date(oldest))}) is within the last three months`).toBeGreaterThanOrEqual(ninetyThreeDaysAgo);
    });

    test('TC-259 - The end date cannot be before the start date', tagsFor('TC-259'), async ({ page, home, services }) => {
      void home;
      const { start, end } = await openPrepaid(page, services);
      const today = startOfToday();
      await start.click();
      await page.getByRole('gridcell', { name: dayLabel(today) }).click();
      await page.keyboard.press('Escape');
      await end.click();
      const days = await enabledDays(page);
      expect(days.length, 'end dates offered').toBeGreaterThan(0);
      for (const d of days) expect(d.getTime(), `${dayLabel(d)} is not before the start (${dayLabel(today)})`).toBeGreaterThanOrEqual(today.getTime());
    });

    test('TC-260 - Querying a date range shows the calls or a clear empty message', tagsFor('TC-260'), async ({ page, home, services }) => {
      void home;
      const { start, end, s } = await openPrepaid(page, services);
      await start.click();
      const first = (await enabledDays(page))[0];
      await page.getByRole('gridcell', { name: dayLabel(first) }).click();
      await page.keyboard.press('Escape');
      await end.click();
      await page.getByRole('gridcell', { name: dayLabel(startOfToday()) }).click();
      await page.keyboard.press('Escape');
      const empty = page.getByText('No se encontraron registros para este periodo', { exact: true }).filter({ visible: true }).first();
      const callTimes = async () => (await page.locator('body').innerText()).match(/\b\d{1,2}:\d{2}\b/g)?.length ?? 0;
      await expect.poll(async () => (await empty.isVisible()) || (await callTimes()) > 0, { message: 'calls or "No se encontraron registros"', timeout: PAGE_LOAD_TIMEOUT }).toBe(true);
      observation(`Outgoing calls of ${s.display} from ${dayLabel(first)} to today: ${(await empty.isVisible()) ? 'none' : `${await callTimes()} calls`}.`);
    });

    test('TC-261 - Clearing the number removes the date fields', tagsFor('TC-261'), async ({ page, home, services }) => {
      void home;
      const { ch } = await openPrepaid(page, services);
      await closeOf(page, ch.picker.input).click();
      await expect(ch.picker.input).toHaveValue('');
      await expect(ch.startLabel, 'no date fields without a number').toBeHidden();
      await expect(ch.endLabel).toBeHidden();
    });
  });

  // --------------------------------------------------------------- Facturas
  test.describe('Facturas', () => {
    test('TC-262 - Every invoice listed has its own download button', tagsFor('TC-262'), async ({ page, home, services }) => {
      void home;
      const billed = services.filter((s) => s.kind !== 'prepaid');
      if (!billed.length) notApplicable('The account has no billed service.');
      await openScreen(page, InvoicesPage.path);
      const inv = new InvoicesPage(page);
      for (const s of billed) {
        await expect(inv.downloadButtons(s.display).first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
        const list = await inv.invoices(s.display);
        expect(list.length, `${s.display}: invoices`).toBeGreaterThan(0);
        await expect(inv.downloadButtons(s.display), `${s.display}: one download per invoice`).toHaveCount(list.length);
      }
    });

    test('TC-263 - The latest invoice of every billed service downloads as a PDF', tagsFor('TC-263'), async ({ page, home, services }) => {
      void home;
      const billed = services.filter((s) => s.kind !== 'prepaid');
      if (!billed.length) notApplicable('The account has no billed service.');
      await openScreen(page, InvoicesPage.path);
      const inv = new InvoicesPage(page);
      for (const s of billed) {
        await expect(inv.downloadButtons(s.display).first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
        const download = page.waitForEvent('download', { timeout: PAGE_LOAD_TIMEOUT });
        await inv.downloadButtons(s.display).first().click();
        const file = await download;
        expect(file.suggestedFilename(), `${s.display}: a PDF`).toMatch(/\.pdf$/i);
        expect(fs.readFileSync(await file.path()).subarray(0, 5).toString('latin1'), `${s.display}: a real PDF`).toBe('%PDF-');
      }
    });

    test('TC-264 - The oldest invoice listed also downloads as a PDF', tagsFor('TC-264'), async ({ page, home, services }) => {
      void home;
      const s = services.find((x) => x.kind !== 'prepaid');
      if (!s) notApplicable('The account has no billed service.');
      await openScreen(page, InvoicesPage.path);
      const inv = new InvoicesPage(page);
      await expect(inv.downloadButtons(s.display).first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const download = page.waitForEvent('download', { timeout: PAGE_LOAD_TIMEOUT });
      await inv.downloadButtons(s.display).last().click();
      const file = await download;
      expect(fs.readFileSync(await file.path()).subarray(0, 5).toString('latin1'), 'a real PDF').toBe('%PDF-');
    });
  });

  // ------------------------------------------------------------------ Pagos
  test.describe('Pagos (nothing is paid)', () => {
    test('TC-265 - The "Mis servicios" and "Servicios de Tercero" tabs switch their lists', tagsFor('TC-265'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, PaymentsPage.path);
      const p = new PaymentsPage(page);
      await expect(p.thirdPartyTab).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const addThirdParty = p.panel.getByRole('button', { name: '+ Agregar servicio' });
      await p.ownTab.click();
      await expect(p.noOwnPending.or(p.panel.filter({ visible: true }).getByRole('checkbox').first()), 'own services or "no pending"').toBeVisible();
      await expect(addThirdParty, 'not the third-party list').toBeHidden();
      await p.thirdPartyTab.click();
      await expect(addThirdParty, 'the third-party list').toBeVisible();
      await expect(p.noOwnPending, 'not the own list').toBeHidden();
      nothingSent(sent);
    });

    test('TC-266 - "Cambiar" opens "Mis tarjetas" and going back keeps the same card', tagsFor('TC-266'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, PaymentsPage.path);
      const p = new PaymentsPage(page);
      await expect(p.thirdPartyTab).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const before = await p.paymentMethodLast4();
      await page.getByRole('link', { name: 'Cambiar' }).click();
      await expect(page).toHaveURL(/#\/Cambiar-Metodo-Pago/);
      await expect(page.getByText('Mis tarjetas', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Seleccionar tarjeta' }), 'offered (NOT pressed)').toBeVisible();
      await page.getByRole('button', { name: 'arrow_back' }).click();
      await expect(page).toHaveURL(/#\/Pagos$/);
      await expect.poll(() => p.paymentMethodLast4(), { message: 'same card as before' }).toBe(before);
      nothingSent(sent);
    });

    test('TC-267 - With nothing selected the total is $0.00 and "Pagar" is disabled', tagsFor('TC-267'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, PaymentsPage.path);
      const p = new PaymentsPage(page);
      await expect(p.thirdPartyTab).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const count = await p.selectedCount();
      if (count && count.selected > 0) await p.unselectAll.click();
      await expect.poll(() => p.total()).toBe('$0.00');
      await expect(p.payLink, '"Pagar" disabled (NOT pressed)').toHaveClass(/\bdisabled\b/);
      nothingSent(sent);
    });
  });

  // --------------------------------------------------------------- Recargas
  test.describe('Recargas (nothing is bought)', () => {
    test('TC-268 - The number list offers the own prepaid lines, formatted like the rest of the app', tagsFor('TC-268'), async ({ page, home, services }) => {
      void home;
      const prepaid = services.filter((s) => s.kind === 'prepaid');
      if (!prepaid.length) notApplicable('The account has no prepaid line.');
      await openScreen(page, RechargePage.path);
      const r = new RechargePage(page);
      await r.number.click();
      const offered = (await page.locator('.select-dropdown-item').filter({ visible: true }).allInnerTexts()).map((t) => t.trim());
      expect(offered.length, 'own lines offered').toBe(prepaid.length);
      for (const s of prepaid) expect(offered.map((o) => o.replace(/\D/g, '')), `${s.display} offered`).toContain(s.display.replace(/\D/g, ''));
      // Shown as "(809) -465-3030" instead of "(809) 465-3030".
      expectedFailure('D-15');
      for (const o of offered) expect(o, 'same format as the rest of the app').toMatch(/^\(\d{3}\) \d{3}-\d{4}$/);
    });

    test('TC-269 - "Seleccionar" opens "Mis tarjetas" and going back buys nothing', tagsFor('TC-269'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, RechargePage.path);
      const r = new RechargePage(page);
      await expect(r.amount).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const select = page.getByRole('link', { name: 'Seleccionar' });
      if (!(await select.isVisible())) notApplicable('A payment method is already assigned to recharges.');
      await select.click();
      await expect(page).toHaveURL(/#\/Cambiar-Metodo-Pago/);
      await expect(page.getByRole('button', { name: 'Seleccionar tarjeta' }), 'offered (NOT pressed)').toBeVisible();
      await page.getByRole('button', { name: 'arrow_back' }).click();
      await expect(page).toHaveURL(/#\/Recarga$/);
      if (await r.noPaymentMethod.isVisible()) observation('Going back without choosing a card keeps "No tienes método asignado."');
      else observation('Going back from "Mis tarjetas" without pressing "Seleccionar tarjeta" shows the card already assigned to the recharge.');
      nothingSent(sent);
    });

    test('TC-270 - "Comprar recarga" needs a complete number: incomplete keeps it disabled', tagsFor('TC-270'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, RechargePage.path);
      const r = new RechargePage(page);
      await expect(r.amount).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      // A payment method is needed for the button to depend on the number.
      const select = page.getByRole('link', { name: 'Seleccionar' });
      if (await select.isVisible()) {
        await select.click();
        await page.getByRole('button', { name: 'arrow_back' }).click();
        await expect(page).toHaveURL(/#\/Recarga$/);
      }
      if (await r.noPaymentMethod.isVisible()) notApplicable('No payment method: "Comprar recarga" is disabled whatever the number (no credit card).');
      await r.amount.fill('100');
      await r.number.fill('80955');
      await r.number.blur();
      await expect(r.buy, 'incomplete number: cannot buy').toBeDisabled();
      await r.number.fill(FAKE_NUMBER);
      await r.number.blur();
      await expect(r.buy, 'complete number: can buy (NOT pressed)').toBeEnabled();
      nothingSent(sent);
    });
  });

  // ---------------------------------------------------------------- Roaming
  test.describe('Roaming (read only)', () => {
    const lineBox = (page: Page) => page.getByRole('textbox', { name: 'Seleccione o digita un número propio' });

    async function chooseLine(page: Page, display: string) {
      await openScreen(page, '#/Roaming');
      await lineBox(page).click();
      await page.getByText(display, { exact: true }).last().click();
      await expect(page.getByText(/^Roaming - Voz/).first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    }

    test('TC-271 - The roaming help panel explains Postpago and Control/Prepago and can be closed', tagsFor('TC-271'), async ({ page, home }) => {
      void home;
      await openScreen(page, '#/Roaming');
      const prepaidHelp = page.getByText('Control o Prepago', { exact: true });
      await expect(page.getByText('Postpago', { exact: true }).first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await expect(prepaidHelp).toBeInViewport();
      await expect(page.getByText(/más de 55 destinos/)).toBeVisible();
      await expect(page.getByText(/más de 20 destinos/)).toBeVisible();
      await closeOf(page, prepaidHelp).click();
      await expect(prepaidHelp, 'the panel left the screen').not.toBeInViewport();
      await page.getByRole('button', { name: 'error_outline' }).click();
      await expect(prepaidHelp, 'opens again').toBeInViewport();
    });

    test('TC-272 - A prepaid line shows its own roaming options (not touched)', tagsFor('TC-272'), async ({ page, home, context, services }) => {
      void home;
      const sent = await guardSends(context);
      const s = services.find((x) => x.kind === 'prepaid');
      if (!s) notApplicable('The account has no prepaid line.');
      await chooseLine(page, s.display);
      const options = (await page.getByText(/^Roaming - /).allInnerTexts()).map((t) => t.trim());
      expect(options.length, 'roaming options').toBeGreaterThan(0);
      await expect(page.getByRole('checkbox'), 'one switch per option').toHaveCount(options.length);
      observation(`Roaming options of the prepaid line: ${options.join('; ')}.`);
      nothingSent(sent);
    });

    test('TC-273 - Clearing the line hides its roaming settings', tagsFor('TC-273'), async ({ page, home, services }) => {
      void home;
      const s = services.find((x) => x.kind !== 'multiplan');
      if (!s) notApplicable('The account has no mobile line.');
      await chooseLine(page, s.display);
      await closeOf(page, page.getByText(/^Roaming - /).first()).click();
      await expect(page.getByRole('checkbox'), 'no settings without a line').toHaveCount(0);
      await expect(lineBox(page), 'the line can be chosen again').toBeVisible();
    });

    test('TC-274 - Roaming reminds to restart the phone when already abroad', tagsFor('TC-274'), async ({ page, home, services }) => {
      void home;
      const s = services.find((x) => x.kind !== 'multiplan');
      if (!s) notApplicable('The account has no mobile line.');
      await chooseLine(page, s.display);
      await expect(page.getByText(/es necesario que reinicies tu teléfono móvil para utilizar el servicio Roaming/)).toBeVisible();
    });
  });

  // --------------------------------------------------- Servicios de tercero
  test.describe('Servicios de tercero (nothing added or deleted)', () => {
    test('TC-275 - The line menu (⋮) offers "Eliminar" and closes without deleting', tagsFor('TC-275'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, ThirdPartyPage.path);
      const t = new ThirdPartyPage(page);
      const more = page.getByRole('button', { name: 'more_vert' });
      await expect(t.add).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      if (!(await more.count())) notApplicable('The account has no third-party lines.');
      const lines = (await t.lineTexts()).length;
      // The menu is always in the page; its block gets "show-more-menu" while open.
      const actions = page.locator('.table-actions').filter({ has: more.first() }).first();
      const remove = actions.locator('button.more-menu-item').filter({ hasText: 'Eliminar' });
      await expect(actions, 'closed at first').not.toHaveClass(/show-more-menu/);
      await more.first().click();
      await expect(actions, 'the menu opens').toHaveClass(/show-more-menu/);
      await expect(actions.locator('button.more-menu-item'), 'only "Eliminar" (NOT pressed)').toHaveText(['Eliminar']);
      await expect(remove).toBeVisible();
      // The open menu covers the ⋮ button: it closes with a click outside it.
      await page.getByText('Servicio de tercero', { exact: true }).click();
      await expect(actions, 'the menu closes').not.toHaveClass(/show-more-menu/);
      expect((await t.lineTexts()).length, 'no line removed').toBe(lines);
      nothingSent(sent);
    });

    test('TC-276 - An incomplete identity card is flagged and the line cannot be added', tagsFor('TC-276'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, ThirdPartyPage.path);
      const t = new ThirdPartyPage(page);
      await t.add.click();
      await expect(page).toHaveURL(ThirdPartyPage.addUrl);
      await t.addNumber.fill(FAKE_NUMBER_2);
      await t.addDocument.fill('123');
      await t.addDocument.blur();
      await expect(page.getByText('Documento incompleto')).toBeVisible();
      await expect(t.addSubmit, 'cannot be added').toBeDisabled();
      nothingSent(sent);
    });

    test('TC-277 - The identity card takes digits only; the passport takes letters and digits', tagsFor('TC-277'), async ({ page, home, context }) => {
      void home;
      const sent = await guardSends(context);
      await openScreen(page, ThirdPartyPage.path);
      const t = new ThirdPartyPage(page);
      await t.add.click();
      await expect(t.idCard).toBeChecked();
      await t.addDocument.pressSequentially('abc');
      expect(await t.addDocument.inputValue(), 'no letters in an identity card').not.toMatch(/[a-z]/i);
      await t.passport.check({ force: true });
      await expect(t.passport).toBeChecked();
      await t.addDocument.fill('');
      await t.addDocument.pressSequentially('AB12345');
      await expect(t.addDocument, 'a passport with letters').toHaveValue('AB12345');
      await expect(t.addSubmit, 'nothing submitted').toBeDisabled();
      nothingSent(sent);
    });
  });

  // ------------------------------------------------ Every screen needs a session
  test.describe('Without a session', () => {
    const routes: MenuDestination[] = [...SIDE_MENU_OPTIONS.filter((d) => d.name !== 'Mis servicios'), ...CONSULTAS_OPTIONS];
    routes.forEach((dest, i) => {
      const id = `TC-${278 + i}`;
      const label = CONSULTAS_OPTIONS.includes(dest) ? `Consultas > ${dest.name}` : dest.name;
      test(`${id} - "${label}" opened by its address without a session goes to the login`, tagsFor(id), async ({ browser }) => {
        const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
        const page = await context.newPage();
        try {
          await page.goto(APP_URL + dest.path);
          await page.waitForURL(HomePage.loginUrl, { timeout: PAGE_LOAD_TIMEOUT });
          await expect(new LoginPage(page).heading).toBeVisible();
          for (const el of dest.ready(page)) await expect(el, 'the screen is not shown').toHaveCount(0);
        } finally {
          await context.close();
        }
      });
    });
  });

  // ---------------------------------------------------------------- Keyboard
  test('TC-289 - The side menu can be used with the keyboard', tagsFor('TC-289'), async ({ page, home }) => {
    void home;
    const menu = new SideMenu(page);
    await menu.button.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => menu.isOpen(), { message: 'Enter opens the menu' }).toBe(true);
    const target = 'Servicios de tercero';
    const hiddenStops: string[] = [];
    let reached = false;
    for (let i = 0; i < 20 && !reached; i++) {
      await page.keyboard.press('Tab');
      const el = await page.evaluate(() => {
        const a = document.activeElement as HTMLElement | null;
        return { text: (a?.textContent ?? '').trim(), nav: !!a?.classList.contains('navbar-link'), shown: !!a && a.getBoundingClientRect().width > 0 && getComputedStyle(a).visibility !== 'hidden' && !a.closest('.dropdown-menu:not(.show)') };
      });
      if (!el.shown && el.text) hiddenStops.push(el.text.replace(/\s+/g, ' '));
      reached = el.nav && el.text === target;
    }
    expect(reached, `Tab reaches "${target}"`).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/Servicios-Terceros/);
    if (hiddenStops.length) observation(`Tab also stops on options of the closed profile menu: ${hiddenStops.join(', ')}.`);
  });

  // ------------------------------------------------------------- Mobile view
  test.describe('Mobile view', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    SIDE_MENU_OPTIONS.forEach((dest, i) => {
      const id = `TC-${290 + i}`;
      test(`${id} - Mobile: "${dest.name}" opens from the side menu`, tagsFor(id), async ({ page, home }) => {
        void home;
        const menu = new SideMenu(page);
        await menu.open();
        await menu.option(dest.name).click();
        await expect(page).toHaveURL(dest.route, { timeout: PAGE_LOAD_TIMEOUT });
        await expect(page).toHaveTitle(dest.title, { timeout: PAGE_LOAD_TIMEOUT });
        // The desktop markers of section 10 are not all on the mobile layout: the
        // screen is checked by its content being painted and the menu closing.
        await expect.poll(async () => (await page.locator('body').innerText()).trim().length, { message: `${dest.name} painted`, timeout: PAGE_LOAD_TIMEOUT }).toBeGreaterThan(50);
        await expect.poll(() => menu.isOpen(), { message: 'the menu closed' }).toBe(false);
        await expect(page, 'still logged in').not.toHaveURL(HomePage.loginUrl);
      });
    });
  });
});
