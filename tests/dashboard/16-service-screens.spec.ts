import fs from 'fs';
import { test, expect } from '../../fixtures/mi-claro';
import { BuyInternetPage, FaultsPage, RoamingPage, ThirdPartyPage } from '../../pages/services.page';
import { PaymentsPage } from '../../pages/payments.page';
import { openScreen } from '../../pages/screen';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { expectedFailure, notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 16 - Service screens: fault report creation, Roaming, buying
// Internet from the menu and third-party services. Nothing is sent: no fault
// report, no roaming change (its checkboxes are never touched), no purchase,
// no third-party line added.

const mobile = (kind: string) => kind !== 'multiplan';

test.describe('16. Service screens', () => {
  test('TC-139 - "+ Crear reporte de avería" opens the creation page without sending anything', tagsFor('TC-139'), async ({ page, home }) => {
    void home;
    await openScreen(page, FaultsPage.path);
    const f = new FaultsPage(page);
    await f.create.click();
    await expect(page).toHaveURL(FaultsPage.createUrl);
    await expect(f.createHeading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    for (const type of ['Voz Residencial', 'Claro tv', 'Internet']) await expect(f.serviceType(type), `service type "${type}"`).toBeVisible();
    if (await f.onlyVoiceNote.isVisible()) observation('Fault reports can only be created for "Voz Residencial" right now.');
    // Back without choosing a service.
    await f.createBack.click();
    await expect(page).toHaveURL(/#\/Aver(í|%C3%AD)a$/);
    await expect(f.heading).toBeVisible();
  });

  test('TC-140 - Roaming offers the mobile lines of the account', tagsFor('TC-140'), async ({ page, home, services }) => {
    void home;
    await openScreen(page, RoamingPage.path);
    const r = new RoamingPage(page);
    const offered = await r.picker.offered();
    const expected = services.filter((s) => mobile(s.kind)).map((s) => s.display);
    expect([...offered].sort(), 'mobile lines only (no Multiplan)').toEqual([...expected].sort());
  });

  test('TC-141 - Choosing a line shows its roaming settings (read only)', tagsFor('TC-141'), async ({ page, home, services }) => {
    void home;
    const s = services.find((x) => mobile(x.kind));
    if (!s) notApplicable('The account has no mobile line.');
    await openScreen(page, RoamingPage.path);
    const r = new RoamingPage(page);
    await r.picker.choose(s.display);
    await expect(r.settingsTitle).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(page.getByText(s.display, { exact: true }).first()).toBeVisible();
    const options = (await r.options.allInnerTexts()).map((t) => t.trim());
    expect(options.length, 'roaming options listed').toBeGreaterThan(0);
    expect(await r.checkboxes.count(), 'one switch per option').toBe(options.length);
    const states = await r.checkboxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked));
    observation(`Roaming of ${s.display}: ${options.map((o, i) => `${o} = ${states[i] ? 'on' : 'off'}`).join('; ')}.`);
    await expect(r.includedCountries).toBeVisible();
  });

  test('TC-142 - The roaming prices and terms links open their Claro content', tagsFor('TC-142'), async ({ page, home }) => {
    void home;
    await openScreen(page, RoamingPage.path);
    const r = new RoamingPage(page);
    await test.step('"Precios y coberturas" opens the Claro rates page', async () => {
      if ((await r.pricesLink.getAttribute('href')) === 'null') observation('"Precios y coberturas" has href="null": it only works through JavaScript.');
      const popup = page.context().waitForEvent('page', { timeout: PAGE_LOAD_TIMEOUT });
      await r.pricesLink.click();
      const p = await popup;
      await p.waitForURL(/^https?:\/\//, { timeout: PAGE_LOAD_TIMEOUT });
      expect(new URL(p.url()).hostname, 'a claro.com.do page').toMatch(/(^|\.)claro\.com\.do$/);
      await p.close();
    });
    await test.step('"Términos y Condiciones" gives the terms document (PDF)', async () => {
      if ((await r.termsLink.getAttribute('href')) === 'null') observation('"Términos y Condiciones" has href="null": it opens an empty window that downloads the PDF.');
      const download = page.waitForEvent('download', { timeout: PAGE_LOAD_TIMEOUT });
      const popup = page.context().waitForEvent('page', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => null);
      await r.termsLink.click();
      const file = await download;
      expect(file.suggestedFilename(), 'the terms come as a PDF').toMatch(/\.pdf$/i);
      const head = fs.readFileSync(await file.path()).subarray(0, 5).toString('latin1');
      expect(head, 'a real PDF').toBe('%PDF-');
      await (await popup)?.close();
    });
  });

  test('TC-143 - "Comprar Internet" from the menu: choose a line, see package types, leave without buying', tagsFor('TC-143'), async ({ page, home, services }) => {
    void home;
    await openScreen(page, BuyInternetPage.path);
    const b = new BuyInternetPage(page);
    await expect(b.selectService).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    expect(await b.radios.count(), 'one option per mobile line').toBe(services.filter((s) => mobile(s.kind)).length);
    await expect(b.selectService, 'disabled until a line is chosen').toBeDisabled();
    const first = (await page.getByText(/\(\d{3}\) \d{3}-\d{4}/).first().innerText()).match(/\(\d{3}\) \d{3}-\d{4}/)![0];
    await b.radios.first().check();
    await expect(b.selectService).toBeEnabled();
    await b.selectService.click();
    await expect(page).toHaveURL(BuyInternetPage.packagesUrl);
    await expect(page.getByRole('heading', { level: 4 }).filter({ hasText: first }), 'packages for the chosen line').toBeVisible();
    await expect(b.packageTypeText).toBeVisible();
    await expect(b.next, 'no package chosen: cannot go on').toBeDisabled();
    await b.cancel.click();
    await expect(page).not.toHaveURL(BuyInternetPage.packagesUrl);
  });

  test('TC-144 - "Servicios de tercero" shows the due date and amount of each third-party line', tagsFor('TC-144'), async ({ page, home }) => {
    void home;
    await openScreen(page, ThirdPartyPage.path);
    const t = new ThirdPartyPage(page);
    await expect(t.add).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    const lines = await t.lineTexts();
    if (!lines.length) notApplicable('The account has no third-party lines.');
    expectedFailure('D-12');
    // Pagos shows the same lines with their amounts: compare.
    for (const line of lines) {
      expect.soft(line, 'due date shown').toMatch(/Fecha límite de pago\s*\d{2}\/\d{2}\/\d{4}/);
      expect.soft(line, 'amount shown').toMatch(/Total a pagar\s*(RD)?\s*\$?\s*[\d,]+\.\d{2}/);
    }
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await pay.thirdPartyTab.click();
    observation(`Pagos shows these third-party amounts: ${(await pay.lineAmounts()).join(', ') || 'none'}.`);
  });

  test('TC-145 - The add third-party form needs every field before it can be sent', tagsFor('TC-145'), async ({ page, home }) => {
    void home;
    await openScreen(page, ThirdPartyPage.path);
    const t = new ThirdPartyPage(page);
    await t.add.click();
    await expect(page).toHaveURL(ThirdPartyPage.addUrl);
    await expect(t.addNumber).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(t.idCard, '"Cédula" chosen by default').toBeChecked();
    await expect(t.passport).not.toBeChecked();
    await expect(t.addSubmit, 'empty form: cannot be sent').toBeDisabled();
    await t.addNumber.fill('8090000000');
    await expect(t.addSubmit, 'without the document: cannot be sent').toBeDisabled();
    // Nothing is sent: leave the form.
    await t.back.click();
    await expect(page).not.toHaveURL(ThirdPartyPage.addUrl);
  });
});
