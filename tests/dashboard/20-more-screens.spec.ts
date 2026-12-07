import { test, expect } from '../../fixtures/mi-claro';
import { HomePage } from '../../pages/home.page';
import { BuyInternetPage, RoamingPage, ThirdPartyPage } from '../../pages/services.page';
import { PaymentsPage } from '../../pages/payments.page';
import { RechargePage } from '../../pages/recharge.page';
import { PackagesPage, PaymentMethodPage, RoamingCountriesPage } from '../../pages/more.page';
import { openScreen } from '../../pages/screen';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { MONEY_FORMAT } from '../../utils/format';
import { label } from '../../utils/services';
import { notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 20 - More screens: Multiplan tabs, store link, logo and browser
// navigation, Internet packages, payment method selection, roaming countries.
// Read only: no package is bought, no card is chosen as payment method.

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

test.describe('20. More screens', () => {
  for (const [id, tab, what] of [
    ['TC-157', 'Claro tv', 'TV'],
    ['TC-158', 'Internet', 'fixed Internet'],
  ] as const) {
    test(`${id} - Multiplan "${tab}" shows the contracted ${what} plan of the service`, tagsFor(id), async ({ page, home, services, api }) => {
      const m = services.find((s) => s.kind === 'multiplan');
      if (!m) notApplicable('The account has no Multiplan service.');
      await home.selectService(m);
      if (!(await home.usageTabNames()).includes(tab)) notApplicable(`${label(m)} has no "${tab}" tab.`);
      await home.openUsageTab(tab);
      const heading = home.activePanel.getByRole('heading', { level: 5 }).filter({ hasText: 'Plan contratado:' });
      await expect(heading).toBeVisible();
      const plan = (await heading.innerText()).replace(/^.*Plan contratado:\s*/s, '').trim();
      expect(plan, 'a plan is named').not.toBe('');
      // The plan is one of the features of the subscription, as the API returns them.
      const info = [...api.bodies.entries()].find(([p]) => p.endsWith(`/mcpsubscription/api/info/${m.msisdn}`))?.[1];
      if (!info) {
        observation(`${label(m)}: the subscription details were not requested; "${plan}" not compared.`);
        return;
      }
      const features: string[] = (info.featureDetails ?? []).map((f: { description?: string }) => norm(String(f.description ?? '')));
      expect(features.some((f) => f.includes(norm(plan))), `"${plan}" is a feature of the subscription`).toBe(true);
      void page;
    });
  }

  test('TC-159 - "Ir a Tienda en Línea" opens the Claro online store', tagsFor('TC-159'), async ({ page, home }) => {
    if (!(await home.usageTabNames()).includes('Cambiazo')) notApplicable('The default service has no Cambiazo tab.');
    await home.openUsageTab('Cambiazo');
    const popup = page.context().waitForEvent('page', { timeout: PAGE_LOAD_TIMEOUT });
    await home.cambiazoSection.getByRole('button', { name: 'Ir a Tienda en Línea' }).click();
    const store = await popup;
    await store.waitForURL(/^https:\/\//, { timeout: PAGE_LOAD_TIMEOUT });
    expect(new URL(store.url()).hostname, 'the Claro online store').toBe('tienda.claro.com.do');
    await expect(page, 'Mi Claro stays open in its tab').toHaveURL(HomePage.url);
    await store.close();
  });

  test('TC-160 - The Mi Claro logo goes back to "Mis servicios" from another section', tagsFor('TC-160'), async ({ page, home, services }) => {
    for (const path of [RoamingPage.path, '#/Ordenes']) {
      await test.step(path, async () => {
        await openScreen(page, path);
        await home.logoLink.click();
        await expect(page).toHaveURL(HomePage.url);
        await home.waitForDashboard();
        await expect(home.serviceItems, 'the page is not blank (unlike D-09)').toHaveCount(services.length);
      });
    }
  });

  test('TC-161 - The browser Back and Forward buttons move between sections', tagsFor('TC-161'), async ({ page, home }) => {
    void home;
    await openScreen(page, '#/Ordenes');
    await page.goto(`${APP_URL}#/Historial-facturas`);
    await expect(page).toHaveTitle('Historico de facturas - Mi Claro');
    await page.goBack();
    await expect(page).toHaveURL(/#\/Ordenes$/);
    await expect(page).toHaveTitle('Ordenes - Mi Claro');
    await expect(page.getByRole('heading', { name: 'Solicitudes', level: 2 })).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await page.goForward();
    await expect(page).toHaveURL(/#\/Historial-facturas$/);
    await expect(page.getByText('Historial de factura', { exact: true })).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  });

  test('TC-162 - The Internet packages list sizes, validity and prices; nothing is bought', tagsFor('TC-162'), async ({ page, home }) => {
    void home;
    await openScreen(page, BuyInternetPage.path);
    const b = new BuyInternetPage(page);
    await b.radios.first().check();
    await b.selectService.click();
    await expect(b.packageTypeText).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await b.radios.first().check();
    await expect(b.next, 'a package type chosen: can go on').toBeEnabled();
    await b.next.click();

    const p = new PackagesPage(page);
    await expect(p.radios.first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    const list = await p.packages();
    expect(list.length, 'packages listed').toBeGreaterThan(0);
    expect(await p.radios.count(), 'one choice per package').toBe(list.length);
    for (const k of list) {
      expect(k.price, `${k.size}: price format`).toMatch(MONEY_FORMAT);
      expect(k.days, `${k.size}: validity in days`).toBeGreaterThan(0);
    }
    // Bigger packages cost more.
    const mb = (s: string) => parseFloat(s) * (/GB/i.test(s) ? 1024 : 1);
    const sorted = [...list].sort((a, z) => mb(a.size) - mb(z.size));
    for (let i = 1; i < sorted.length; i++) {
      expect.soft(Number(sorted[i].price.replace(/[$,]/g, '')), `${sorted[i].size} costs more than ${sorted[i - 1].size}`).toBeGreaterThan(Number(sorted[i - 1].price.replace(/[$,]/g, '')));
    }
    await expect(p.validityNote).toBeVisible();
    await expect(p.next, 'no package chosen: cannot go on').toBeDisabled();
    await p.radios.first().check();
    await expect(p.next, 'a package chosen: "Siguiente" enabled (not pressed)').toBeEnabled();
    // Back to the package types, never to "Confirmación".
    await p.back.click();
    await expect(b.packageTypeText).toBeVisible();
    observation(`Packages offered: ${list.map((k) => `${k.size} ${k.days}d ${k.price}`).join(', ')}.`);
  });

  for (const [id, from, open] of [
    ['TC-163', 'Pagos', 'Cambiar'],
    ['TC-164', 'Recargas', 'Seleccionar'],
  ] as const) {
    test(`${id} - "${open}" in ${from} opens the card selection; nothing is changed`, tagsFor(id), async ({ page, home }) => {
      void home;
      await openScreen(page, from === 'Pagos' ? PaymentsPage.path : RechargePage.path);
      await page.getByRole('link', { name: open, exact: true }).click();
      await expect(page).toHaveURL(PaymentMethodPage.url);
      const m = new PaymentMethodPage(page);
      await expect(m.title).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await expect(m.add).toBeVisible();
      const cards = await m.cards.count();
      if (!cards) {
        observation(`${from}: no saved card to choose.`);
        return;
      }
      expect(await m.radios.count(), 'one choice per saved card').toBe(cards);
      for (const text of await m.cards.allInnerTexts()) expect(text.replace(/\s+/g, ' ').trim()).toMatch(/^••••\s*\d{4}(\s+\d{2}\/\d{2})?$/);
      await expect(m.choose, '"Seleccionar tarjeta" offered (not pressed)').toBeVisible();
      await m.back.click();
      await expect(page).not.toHaveURL(PaymentMethodPage.url);
    });
  }

  test('TC-165 - "+ Agregar servicio" in Pagos opens the add third-party form', tagsFor('TC-165'), async ({ page, home }) => {
    void home;
    await openScreen(page, PaymentsPage.path);
    const pay = new PaymentsPage(page);
    await pay.thirdPartyTab.click();
    await page.getByRole('button', { name: '+ Agregar servicio' }).click();
    await expect(page).toHaveURL(ThirdPartyPage.addUrl);
    const t = new ThirdPartyPage(page);
    await expect(t.addNumber).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await expect(t.addSubmit, 'empty: cannot be sent').toBeDisabled();
  });

  test('TC-166 - The roaming countries are grouped by continent and can be searched', tagsFor('TC-166'), async ({ page, home, services }) => {
    void home;
    const s = services.find((x) => x.kind !== 'multiplan');
    if (!s) notApplicable('The account has no mobile line.');
    await openScreen(page, RoamingPage.path);
    const r = new RoamingPage(page);
    await r.picker.choose(s.display);
    await r.includedCountries.click();
    await expect(page).toHaveURL(RoamingCountriesPage.url);
    const c = new RoamingCountriesPage(page);
    await expect(c.search).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    for (const name of RoamingCountriesPage.continents) await expect(c.continent(name), name).toBeVisible();

    // Open a continent: its countries appear.
    const beforeText = await page.locator('body').innerText();
    const before = new Set(beforeText.split('\n').map((l) => l.trim()).filter(Boolean));
    await c.continent('América').click();
    // Wait until the countries are on the page (the text grows).
    await expect.poll(async () => (await page.locator('body').innerText()).length, { message: 'countries of America shown' }).toBeGreaterThan(beforeText.length);
    // The countries come as one comma-separated line.
    const added = (await page.locator('body').innerText())
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !before.has(l) && !/expand_|search/.test(l))
      .flatMap((l) => l.split(',').map((x) => x.trim()))
      .filter(Boolean);
    expect(added.length, 'countries of America listed').toBeGreaterThan(0);
    observation(`Roaming countries in America (${added.length}): ${added.slice(0, 6).join(', ')}...`);

    // Search one of them.
    const country = added[Math.floor(added.length / 2)];
    const shown = () => page.getByText(country).filter({ visible: true });
    await c.search.fill(country);
    await expect(shown().first(), `"${country}" found by the search`).toBeVisible();
    await c.search.fill('Paisinexistentexyz');
    await expect(shown(), 'a made-up name finds nothing').toHaveCount(0);
  });
});
