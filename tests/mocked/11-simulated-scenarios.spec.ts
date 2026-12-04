import { test, expect, openHome, criticalErrors } from '../../fixtures/mi-claro';
import {
  ENDPOINT,
  answerApi,
  cambiazoNotEligible,
  internetHalfAvailable,
  minutesUsedUp,
  money,
  patchApi,
  smsUsedUp,
  withDebt,
} from '../../fixtures/mocks';
import { SideMenu } from '../../pages/side-menu.component';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { label } from '../../utils/services';
import { notApplicable, observation, simulated } from '../../utils/results';
import { readSummary } from '../dashboard/helpers';
import type { HomePage } from '../../pages/home.page';
import type { MiClaroService } from '../../utils/services';
import { tagsFor } from '../../utils/tags';

// Section 11 - Simulated scenarios (API mocks). Scenarios the test account
// cannot provide today: debt, used-up balances, Internet available, a
// non-eligible Cambiazo. Each mock takes the real API response and changes
// only the fields the scenario needs (fixtures/mocks.ts). They check how the
// page shows the data, not the backend: the real-data cases stay in
// tests/dashboard. The case each one stands in for is named in the title.
//
// Checks run on the service shown when the page opens (the default one), so
// no service switching is needed (defect D-07).

const DEBT = 1250.5;
const PAST_DUE = 500;

/** The service shown when the page opens. */
function shown(home: HomePage, services: MiClaroService[]): MiClaroService {
  const s = services.find((x) => x.msisdn === home.defaultMsisdn);
  expect(s, 'the default service is one of the account services').toBeTruthy();
  return s!;
}

test.describe('11. Simulated scenarios (API mocks)', () => {
  test('TC-105 - A service with a pending bill is not shown as up to date (simulates TC-068)', tagsFor('TC-105'), async ({ page }) => {
    simulated(`mcpbilling/api/info: billingBalance = ${money(DEBT)}, pastDueAmount = 0.`);
    await patchApi(page, ENDPOINT.billing, withDebt(DEBT));
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (s.kind === 'prepaid') notApplicable('The default service is prepaid (no bill).');
    await expect(home.billingTitle).toHaveText('Factura', { timeout: PAGE_LOAD_TIMEOUT });
    await expect(home.upToDateMessage, `${label(s)} owes money: not shown as up to date`).toHaveCount(0);
    await expect(home.upToDateImage).toHaveCount(0);
  });

  test('TC-106 - The amount due is shown (simulates TC-069)', tagsFor('TC-106'), async ({ page }) => {
    simulated(`mcpbilling/api/info: billingBalance = ${money(DEBT)}.`);
    await patchApi(page, ENDPOINT.billing, withDebt(DEBT));
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (s.kind === 'prepaid') notApplicable('The default service is prepaid (no bill).');
    await expect(home.billingPane, `${label(s)}: shows the amount due`).toContainText(money(DEBT), { timeout: PAGE_LOAD_TIMEOUT });
    observation(`Bill section with debt: "${(await home.billingPane.innerText()).replace(/\s+/g, ' ').trim()}"`);
  });

  test('TC-107 - A service with an overdue bill is not shown as up to date (simulates TC-071)', tagsFor('TC-107'), async ({ page }) => {
    simulated(`mcpbilling/api/info: billingBalance = ${money(DEBT)}, pastDueAmount = ${money(PAST_DUE)}.`);
    await patchApi(page, ENDPOINT.billing, withDebt(DEBT, PAST_DUE));
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (s.kind === 'prepaid') notApplicable('The default service is prepaid (no bill).');
    await expect(home.upToDateMessage, `${label(s)} has an overdue bill: not shown as up to date`).toHaveCount(0);
    await expect(home.billingPane).toContainText(money(DEBT), { timeout: PAGE_LOAD_TIMEOUT });
    observation(`Bill section with an overdue bill: "${(await home.billingPane.innerText()).replace(/\s+/g, ' ').trim()}"`);
  });

  test('TC-108 - Balance when there is Internet available (simulates TC-035)', tagsFor('TC-108'), async ({ page }) => {
    simulated('mcpinternet/api/consumption/internet: half of every limited package is available.');
    await patchApi(page, ENDPOINT.internet, internetHalfAvailable);
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (!(await home.usageTabNames()).includes('Internet')) notApplicable(`${label(s)} has no Internet tab.`);
    await home.openUsageTab('Internet');
    const summary = await readSummary(home);
    if (!summary) notApplicable(`${label(s)}: the Internet tab shows no usage figures.`);
    expect(summary.available.value, `${label(s)}: Disponible > 0`).toBeGreaterThan(0);
    const free = home.activePanel.locator('.grid-info-container .grid-item').filter({ hasText: 'Disponible' }).locator('h4');
    await expect(free, 'available balance is not shown as used up (red)').not.toHaveClass(/text-red/);
    observation(`Internet figures: Total ${summary.total.raw} ${summary.total.unit}, Consumido ${summary.used.raw} ${summary.used.unit}, Disponible ${summary.available.raw} ${summary.available.unit}.`);
  });

  test('TC-109 - Used-up minutes are shown (simulates TC-049)', tagsFor('TC-109'), async ({ page }) => {
    simulated('mcpvoice/api/consumption/voice: every limited minutes block has consumed = total, available = 0.');
    await patchApi(page, ENDPOINT.voice, minutesUsedUp);
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (!(await home.usageTabNames()).includes('Minutos')) notApplicable(`${label(s)} has no "Minutos" tab.`);
    await home.openUsageTab('Minutos');
    const summary = await readSummary(home);
    expect(summary, `${label(s)}: Minutos shows Total / Consumido / Disponible`).not.toBeNull();
    expect(summary!.available.value, 'nothing available').toBe(0);
    expect(summary!.used.value, `${label(s)}: everything was used`).toBe(summary!.total.value);
  });

  test('TC-110 - Used-up SMS are shown (simulates TC-057)', tagsFor('TC-110'), async ({ page }) => {
    simulated('mcpvoice/api/consumption/voice: every limited SMS block has consumed = total, available = 0.');
    await patchApi(page, ENDPOINT.voice, smsUsedUp);
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (!(await home.usageTabNames()).includes('SMS')) notApplicable(`${label(s)} has no SMS tab.`);
    await home.openUsageTab('SMS');
    const summary = await readSummary(home);
    expect(summary, `${label(s)}: SMS shows Total / Consumido / Disponible`).not.toBeNull();
    expect(summary!.available.value, 'nothing available').toBe(0);
    expect(summary!.used.value, `${label(s)}: everything was used`).toBe(summary!.total.value);
  });

  test('TC-111 - Information for a service not eligible for Cambiazo (simulates TC-063)', tagsFor('TC-111'), async ({ page }) => {
    simulated('mcpsubscription/api/cambiazo: apply = false and the Cambiazo dates in the future.');
    await patchApi(page, ENDPOINT.cambiazo, cambiazoNotEligible);
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (!(await home.usageTabNames()).includes('Cambiazo')) notApplicable(`${label(s)} has no Cambiazo tab.`);
    await home.openUsageTab('Cambiazo');
    await expect(home.cambiazoSection.locator('.grid-item').first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    observation(`Cambiazo panel when not eligible: "${(await home.cambiazoSection.innerText()).replace(/\s+/g, ' ').trim()}"`);
    await expect(home.cambiazoSection.getByText('Aplicas para Cambiazo'), `${label(s)}: not shown as eligible`).toHaveCount(0);
  });

  test('TC-113 - Information shown in the plan details (simulates TC-023, blocked by D-02)', tagsFor('TC-113'), async ({ page }) => {
    simulated('mcpinternet/api/packets/summation answers 200 with { offers: [] } (D-01 out of the way, so D-02 does not block).');
    await answerApi(page, ENDPOINT.summation, 200, { offers: [] });
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (s.kind === 'prepaid') notApplicable('The default service is prepaid (no plan details).');
    expect(await home.openPlanDetails(), 'the plan details open').toBe(true);
    await expect(home.planModalTitle).toBeVisible();
    await expect(home.planModalPlanName, 'the modal names the plan of the selected service').toHaveText(s.planName);
    // The features arrive after the modal opens.
    await home.planModalItems.first().waitFor({ timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
    expect(await home.planModalItems.count(), `plan details of ${label(s)} list the plan features`).toBeGreaterThan(0);
    for (const text of await home.planModalItems.allInnerTexts()) {
      expect.soft(text.trim(), 'no empty feature line').not.toBe('');
    }
  });

  test('TC-114 - Going back to the main menu from the plan details (simulates TC-025, blocked by D-02)', tagsFor('TC-114'), async ({ page }) => {
    simulated('mcpinternet/api/packets/summation answers 200 with { offers: [] } (D-01 out of the way, so D-02 does not block).');
    await answerApi(page, ENDPOINT.summation, 200, { offers: [] });
    const { home, services } = await openHome(page);
    const s = shown(home, services);
    if (s.kind === 'prepaid') notApplicable('The default service is prepaid (no plan details).');
    const urlBefore = page.url();
    expect(await home.openPlanDetails(), 'the plan details open').toBe(true);
    await home.planModalClose.click();
    await expect(home.planModalOpen).toHaveCount(0);
    await expect(home.planModalTitle).toBeHidden();
    expect(page.url()).toBe(urlBefore);
    // The menu responds again: a usage tab can be changed.
    const tabs = await home.usageTabNames();
    await home.openUsageTab(tabs[tabs.length - 1]);
    await expect(home.lineNumber).toHaveText(s.display);
  });

  test('TC-112 - Diagnostic: defects D-02, D-07, D-08 and D-09 when packets/summation answers', tagsFor('TC-112'), async ({ page, consoleLog }) => {
    test.setTimeout(3 * 60_000);
    // Not a pass/fail case: it tells the Mi Claro team whether the 500 of
    // D-01 is the cause of the other defects. The answer is in the notes.
    simulated('mcpinternet/api/packets/summation answers 200 with { offers: [] } instead of the real 500 (D-01).');
    await answerApi(page, ENDPOINT.summation, 200, { offers: [] });
    const { home, services } = await openHome(page);
    const note = (id: string, ok: boolean, what: string) =>
      observation(`${id} ${ok ? 'does NOT reproduce' : 'still reproduces'} with packets/summation answering: ${what}.`);

    const offersError = criticalErrors(consoleLog).some((e) => /reading 'offers'/.test(e));
    observation(`The TypeError of D-01 (reading 'offers') ${offersError ? 'still shows' : 'no longer shows'} in the console.`);

    await test.step('D-02: "Ver detalles del plan"', async () => {
      if (!(await home.planDetailsButton.isVisible())) return;
      const opened = await home.openPlanDetails();
      note('D-02', opened, 'the plan details open');
      if (opened) await home.planModalClose.click();
    });

    await test.step('D-08: "Consultas" submenu', async () => {
      const menu = new SideMenu(page);
      const opened = await menu.openConsultas();
      note('D-08', opened, 'the Consultas submenu opens');
      await menu.close().catch(() => page.reload());
      await home.waitForDashboard();
    });

    await test.step('D-07: choosing the default service again', async () => {
      const other = services.find((x) => x.msisdn !== home.defaultMsisdn);
      const def = services.find((x) => x.msisdn === home.defaultMsisdn);
      if (!other || !def) return;
      await home.switchService(other);
      const back = await home.switchService(def).then(() => true, () => false);
      note('D-07', back, 'the default service can be chosen again');
      if (!back) await home.reloadHome();
    });

    await test.step('D-09: back to "Mis servicios"', async () => {
      await home.topTab('Servicios de tercero').click();
      await expect(page).toHaveURL(/#\/Servicios-Terceros/);
      await home.topTab('Mis servicios').click();
      const ok = await home.lineNumber.waitFor({ timeout: PAGE_LOAD_TIMEOUT }).then(() => true, () => false);
      note('D-09', ok, '"Mis servicios" shows its content again');
    });
  });
});
