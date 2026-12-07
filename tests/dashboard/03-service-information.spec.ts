import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label, type MiClaroService } from '../../utils/services';
import { PHONE_FORMAT, parseDayMonth } from '../../utils/format';
import { blocked, defect, expectedFailure, notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 3 - Service information. Every check runs for every service of the account.

const withPlanDetails = (services: MiClaroService[]) => services.filter((s) => s.kind !== 'prepaid');

test.describe('3. Service information', () => {
  test('TC-019 - The phone number is shown', tagsFor('TC-019'), async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineNumber).toBeVisible();
        expect(await home.lineNumber.innerText()).toMatch(PHONE_FORMAT);
        await expect(home.lineNumber).toHaveText(s.display);
      });
    }
  });

  test('TC-020 - The service status is shown', tagsFor('TC-020'), async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineStatus).toBeVisible();
        await expect(home.lineStatus).toHaveText(s.status);
        if (s.status === 'Activo') await expect(home.lineStatus).toHaveClass(/text-success/);
      });
    }
  });

  test('TC-021 - The name of the plan is shown', tagsFor('TC-021'), async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.planName).toBeVisible();
        await expect(home.planName).toHaveText(s.planName);
      });
    }
  });

  test('TC-022 - "Ver detalles del plan" opens the plan details', tagsFor('TC-022'), async ({ home, services }) => {
    const list = withPlanDetails(services);
    if (!list.length) notApplicable('No service has "Ver detalles del plan" (prepaid services do not show it).');
    expectedFailure('D-02');
    for (const s of list) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.planDetailsButton).toBeVisible();
        expect(await home.openPlanDetails(), 'the plan details open after clicking "Ver detalles del plan"').toBe(true);
        await expect(home.planModalTitle).toBeVisible();
        await home.planModalClose.click();
        await expect(home.planModalOpen).toHaveCount(0);
      });
    }
    for (const s of services.filter((x) => x.kind === 'prepaid')) {
      await home.selectService(s);
      await expect(home.planDetailsButton, `${label(s)} has no "Ver detalles del plan"`).toBeHidden();
    }
  });

  test('TC-023 - Information shown in the plan details', tagsFor('TC-023'), async ({ home, services }) => {
    const list = withPlanDetails(services);
    if (!list.length) notApplicable('No service has "Ver detalles del plan".');
    for (const s of list) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        if (!(await home.openPlanDetails())) blocked('The plan details do not open (defect D-02).');
        await expect(home.planModalTitle).toBeVisible();
        await expect(home.planModalPlanName, 'the modal names the plan of the selected service').toHaveText(s.planName);
        const count = await home.planModalItems.count();
        if (s.kind === 'multiplan') defect('D-06');
        expect.soft(count, `plan details of ${label(s)} list the plan features`).toBeGreaterThan(0);
        for (const text of await home.planModalItems.allInnerTexts()) {
          expect.soft(text.trim(), 'no empty feature line').not.toBe('');
        }
        await home.planModalClose.click();
      });
    }
  });

  test('TC-024 - The cut-off date is shown with the right format', tagsFor('TC-024'), async ({ home, services, api }) => {
    let checked = 0;
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        if (!(await home.dateLabel.isVisible())) return;
        const labelText = (await home.dateLabel.innerText()).trim();
        const value = (await home.dateValue.innerText()).trim();
        const parsed = parseDayMonth(value);
        expect(parsed, `"${labelText}" "${value}" has the format "<day> de <month>"`).not.toBeNull();
        checked++;
        if (labelText.startsWith('Fecha de corte')) {
          const cutoff = String(api.billing.get(s.msisdn)?.cutoffDate ?? '');
          const iso = cutoff.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (iso) {
            expect(parsed, `cut-off date matches the billing API (${cutoff})`).toEqual({ day: Number(iso[3]), month: Number(iso[2]) });
          } else {
            observation(`${label(s)}: the API did not return cutoffDate in ISO format; not compared.`);
          }
          const month = value.split(' de ')[1];
          if (month && month !== month.toLowerCase()) {
            observation(`${label(s)}: the month is capitalized ("${value}"); the SMS details show it in lower case.`);
          }
        }
      });
    }
    if (!checked) notApplicable('No service shows a cut-off date.');
  });

  test('TC-025 - Going back to the main menu from the plan details', tagsFor('TC-025'), async ({ page, home, services }) => {
    const s = withPlanDetails(services)[0];
    if (!s) notApplicable('No service has "Ver detalles del plan".');
    await home.selectService(s);
    const urlBefore = page.url();
    if (!(await home.openPlanDetails())) blocked('The plan details do not open (defect D-02).');
    await home.planModalClose.click();
    await expect(home.planModalOpen).toHaveCount(0);
    await expect(home.planModalTitle).toBeHidden();
    expect(page.url()).toBe(urlBefore);
    // The menu responds again: a usage tab can be changed.
    const tabs = await home.usageTabNames();
    await home.openUsageTab(tabs[tabs.length - 1]);
    await expect(home.lineNumber).toHaveText(s.display);
  });

  test('TC-026 - The general information belongs to the selected service', tagsFor('TC-026'), async ({ home, services, api }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineNumber).toHaveText(s.display);
        await expect(home.lineStatus).toHaveText(s.status);
        await expect(home.planName).toHaveText(s.planName);
        await home.waitForBilling(); // the bill card loads after the rest
        await expect(home.billingTitle).toHaveText(s.kind === 'prepaid' ? 'Balance' : 'Factura');
        expect(calledFor(api, '/mcpbilling/api/info/', s.msisdn), 'billing data was requested for this service').toBe(true);
      });
    }
  });
});
