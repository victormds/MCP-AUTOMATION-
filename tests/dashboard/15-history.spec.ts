import fs from 'fs';
import { test, expect } from '../../fixtures/mi-claro';
import { CallHistoryPage, InvoicesPage, PaymentHistoryPage } from '../../pages/history.page';
import { FaultsPage } from '../../pages/services.page';
import { openScreen } from '../../pages/screen';
import { CONSULTAS_OPTIONS } from '../../pages/side-menu.component';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { MONEY_FORMAT, SPANISH_MONTHS } from '../../utils/format';
import { label } from '../../utils/services';
import { notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 15 - Consultas in detail: invoices, payments, outgoing calls,
// requests, devices in repair and fault reports. Read only (an invoice PDF
// is downloaded to check it).

const monthIndex = (name: string) => SPANISH_MONTHS.indexOf(name.toLowerCase());
const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

test.describe('15. Consultas in detail', () => {
  test('TC-129 - "Historial de factura" lists the invoices of every billed service, monthly', tagsFor('TC-129'), async ({ page, home, services }) => {
    void home;
    await openScreen(page, InvoicesPage.path);
    const inv = new InvoicesPage(page);
    const billed = services.filter((s) => s.kind !== 'prepaid');
    if (!billed.length) notApplicable('The account has no billed service.');
    for (const s of billed) {
      await test.step(label(s), async () => {
        await expect(page.getByText(s.display, { exact: true }).first(), `${label(s)} has a block`).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
        const list = await inv.invoices(s.display);
        expect(list.length, `${label(s)}: invoices listed`).toBeGreaterThan(0);
        for (const i of list) {
          expect(monthIndex(i.month), `"${i.month}" is a month`).toBeGreaterThanOrEqual(0);
          expect(i.amount, 'amount format').toMatch(MONEY_FORMAT);
        }
        // Newest first, one per month, same billing day.
        const keys = list.map((i) => i.year * 12 + monthIndex(i.month));
        for (let k = 1; k < keys.length; k++) expect.soft(keys[k - 1] - keys[k], `${label(s)}: consecutive months, newest first`).toBe(1);
        expect.soft(new Set(list.map((i) => i.day)).size, `${label(s)}: same billing day every month`).toBe(1);
        const newest = new Date(list[0].year, monthIndex(list[0].month), list[0].day);
        expect(newest.getTime(), 'the newest invoice is not in the future').toBeLessThanOrEqual(Date.now());
      });
    }
    for (const s of services.filter((x) => x.kind === 'prepaid')) {
      await expect(page.getByText(s.display, { exact: true }), `${label(s)} (prepaid) has no invoices`).toHaveCount(0);
    }
  });

  test('TC-130 - An invoice can be downloaded as a PDF', tagsFor('TC-130'), async ({ page, home, services }) => {
    void home;
    await openScreen(page, InvoicesPage.path);
    const inv = new InvoicesPage(page);
    const s = services.find((x) => x.kind !== 'prepaid');
    if (!s) notApplicable('The account has no billed service.');
    await expect(inv.downloadButtons(s.display).first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    const download = page.waitForEvent('download', { timeout: PAGE_LOAD_TIMEOUT });
    await inv.downloadButtons(s.display).first().click();
    const file = await download;
    expect(file.suggestedFilename(), 'file named after the service').toContain(s.display);
    expect(file.suggestedFilename()).toMatch(/\.pdf$/i);
    const head = fs.readFileSync(await file.path()).subarray(0, 5).toString('latin1');
    expect(head, 'the file is a real PDF').toBe('%PDF-');
  });

  test('TC-131 - "Historial de pagos" offers only the billed services', tagsFor('TC-131'), async ({ page, home, services }) => {
    void home;
    await openScreen(page, PaymentHistoryPage.path);
    const ph = new PaymentHistoryPage(page);
    const offered = await ph.picker.offered();
    const billed = services.filter((s) => s.kind !== 'prepaid').map((s) => s.display);
    expect([...offered].sort(), 'billed services only (prepaid has no payments to list)').toEqual([...billed].sort());
  });

  test('TC-132 - "Historial de pagos" shows the payments or a clear empty message for each service', tagsFor('TC-132'), async ({ page, home, services }) => {
    void home;
    for (const s of services.filter((x) => x.kind !== 'prepaid')) {
      await test.step(label(s), async () => {
        await openScreen(page, PaymentHistoryPage.path);
        const ph = new PaymentHistoryPage(page);
        await ph.picker.choose(s.display);
        // The history loads after the choice (a loading logo spins meanwhile).
        const answered = async () =>
          (await ph.noPayments.isVisible()) || /\$[\d,]+\.\d{2}/.test(await page.locator('body').innerText());
        await expect.poll(answered, { message: `${label(s)}: payments listed or "no payments" message`, timeout: PAGE_LOAD_TIMEOUT }).toBe(true);
        const empty = await ph.noPayments.isVisible();
        await expect(page.getByText('Ha ocurrido un error.')).toHaveCount(0);
        if (empty) observation(`${label(s)}: no payments in the last 12 months.`);
      });
    }
  });

  test('TC-133 - Outgoing calls of a postpaid line are offered by its last three billing periods', tagsFor('TC-133'), async ({ page, home, services, api }) => {
    const s = services.find((x) => x.kind === 'postpaid' && x.msisdn === home.defaultMsisdn) ?? services.find((x) => x.kind === 'postpaid');
    if (!s) notApplicable('The account has no postpaid service.');
    await home.selectService(s);
    const cutoff = String(api.billing.get(s.msisdn)?.cutoffDate ?? '');
    await openScreen(page, CallHistoryPage.path);
    const ch = new CallHistoryPage(page);
    await ch.picker.choose(s.display);
    await expect(ch.period).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await ch.period.click();
    const periods = (await ch.periodOptions.allInnerTexts()).map((t) => t.trim());
    expect(periods.length, 'the last three billing periods').toBe(3);
    const parsed = periods.map((p) => {
      const [d, m, y] = p.replace('.', '').split('/');
      return { day: Number(d), month: SHORT_MONTHS.indexOf(m), year: Number(y) };
    });
    for (const p of parsed) expect(p.month, 'month is valid').toBeGreaterThanOrEqual(0);
    const keys = parsed.map((p) => p.year * 12 + p.month);
    for (let k = 1; k < keys.length; k++) expect(keys[k - 1] - keys[k], 'consecutive periods, newest first').toBe(1);
    const iso = /^\d{4}-\d{2}-(\d{2})/.exec(cutoff);
    if (iso) expect(parsed[0].day, `period day = cut-off day of the billing API (${cutoff})`).toBe(Number(iso[1]));
  });

  test('TC-134 - Outgoing calls of a prepaid line are offered by a date range', tagsFor('TC-134'), async ({ page, home, services }) => {
    void home;
    const s = services.find((x) => x.kind === 'prepaid');
    if (!s) notApplicable('The account has no prepaid service.');
    await openScreen(page, CallHistoryPage.path);
    const ch = new CallHistoryPage(page);
    expect(await ch.picker.offered(), 'every line of the account is offered').toEqual(expect.arrayContaining(services.map((x) => x.display)));
    await ch.picker.choose(s.display);
    await expect(ch.startLabel).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(ch.endLabel).toBeVisible();
    await expect(ch.dateFields.filter({ visible: true }), 'a start and an end date field').toHaveCount(2);
    await expect(ch.period.filter({ visible: true }), 'no billing periods for prepaid').toHaveCount(0);
  });

  test('TC-135 - The help panel of outgoing calls can be closed', tagsFor('TC-135'), async ({ page, home }) => {
    void home;
    await openScreen(page, CallHistoryPage.path);
    const ch = new CallHistoryPage(page);
    await expect(ch.helpTitle).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(ch.helpTitle).toBeInViewport();
    await ch.helpClose.click();
    // The panel slides out of the screen (it stays in the page).
    await expect(ch.helpTitle, 'the help panel is no longer on screen').not.toBeInViewport();
  });

  for (const [id, name, empty] of [
    ['TC-136', 'Solicitudes', /no tienes ninguna solicitud/],
    ['TC-137', 'Equipos en reparación', /no tienes ningún equipo en reparación/],
  ] as const) {
    test(`${id} - "${name}" shows its list or a clear empty message`, tagsFor(id), async ({ page, home }) => {
      void home;
      const dest = CONSULTAS_OPTIONS.find((o) => o.name === name)!;
      await openScreen(page, dest.path);
      for (const element of dest.ready(page)) await expect(element).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const isEmpty = await page.getByText(empty).isVisible();
      if (isEmpty) observation(`"${name}": the account has none right now.`);
      else expect((await page.locator('body').innerText()).length, `"${name}": items listed`).toBeGreaterThan(200);
      await expect(page.getByText('Ha ocurrido un error.')).toHaveCount(0);
    });
  }

  test('TC-138 - "Averías" shows its reports or a clear empty message', tagsFor('TC-138'), async ({ page, home }) => {
    void home;
    await openScreen(page, FaultsPage.path);
    const f = new FaultsPage(page);
    await expect(f.heading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(f.create).toBeVisible();
    if (await f.empty.isVisible()) observation('"Averías": no fault reports right now.');
    await expect(page.getByText('Ha ocurrido un error.')).toHaveCount(0);
  });
});
