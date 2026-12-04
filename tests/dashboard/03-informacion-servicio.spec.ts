import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label, type MiClaroService } from '../../utils/services';
import { PHONE_FORMAT, parseDayMonth } from '../../utils/format';
import { blocked, defect, notApplicable, observation } from '../../utils/results';

// Section 3 - Información del servicio. Every check runs for every service of the account.

const withPlanDetails = (services: MiClaroService[]) => services.filter((s) => s.kind !== 'prepaid');

test.describe('3. Información del servicio', () => {
  test('TC-019 - Se visualiza el número telefónico', async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineNumber).toBeVisible();
        expect(await home.lineNumber.innerText()).toMatch(PHONE_FORMAT);
        await expect(home.lineNumber).toHaveText(s.display);
      });
    }
  });

  test('TC-020 - Se visualiza el estado del servicio', async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineStatus).toBeVisible();
        await expect(home.lineStatus).toHaveText(s.status);
        if (s.status === 'Activo') await expect(home.lineStatus).toHaveClass(/text-success/);
      });
    }
  });

  test('TC-021 - Se visualiza el nombre del plan contratado', async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.planName).toBeVisible();
        await expect(home.planName).toHaveText(s.planName);
      });
    }
  });

  test('TC-022 - La funcionalidad Ver detalles del plan abre el detalle', async ({ home, services }) => {
    const list = withPlanDetails(services);
    if (!list.length) notApplicable('Ningún servicio tiene "Ver detalles del plan" (no se muestra en Prepago).');
    defect('D-02', '"Ver detalles del plan" no abre el detalle cuando la página ya terminó de cargar (TypeError en getPackageSummationOffers, ver D-01).');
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

  test('TC-023 - Información presentada en los detalles del plan', async ({ home, services }) => {
    const list = withPlanDetails(services);
    if (!list.length) notApplicable('Ningún servicio tiene "Ver detalles del plan".');
    for (const s of list) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        if (!(await home.openPlanDetails())) blocked('El detalle del plan no abre (defecto D-02).');
        await expect(home.planModalTitle).toBeVisible();
        await expect(home.planModalPlanName, 'the modal names the plan of the selected service').toHaveText(s.planName);
        const count = await home.planModalItems.count();
        if (s.kind === 'multiplan') defect('D-06', 'El detalle del plan Multiplan se abre sin contenido.');
        expect.soft(count, `plan details of ${label(s)} list the plan features`).toBeGreaterThan(0);
        for (const text of await home.planModalItems.allInnerTexts()) {
          expect.soft(text.trim(), 'no empty feature line').not.toBe('');
        }
        await home.planModalClose.click();
      });
    }
  });

  test('TC-024 - Visualización y formato de la fecha de corte', async ({ home, services, api }) => {
    let checked = 0;
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        if (!(await home.dateLabel.isVisible())) return;
        const labelText = (await home.dateLabel.innerText()).trim();
        const value = (await home.dateValue.innerText()).trim();
        const parsed = parseDayMonth(value);
        expect(parsed, `"${labelText}" "${value}" has the format "<día> de <mes>"`).not.toBeNull();
        checked++;
        if (labelText.startsWith('Fecha de corte')) {
          const cutoff = String(api.billing.get(s.msisdn)?.cutoffDate ?? '');
          const iso = cutoff.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (iso) {
            expect(parsed, `cut-off date matches the billing API (${cutoff})`).toEqual({ day: Number(iso[3]), month: Number(iso[2]) });
          } else {
            observation(`${label(s)}: la API no devolvió cutoffDate en formato ISO; no se comparó.`);
          }
          const month = value.split(' de ')[1];
          if (month && month !== month.toLowerCase()) {
            observation(`${label(s)}: el mes aparece con mayúscula ("${value}"); en el detalle de SMS aparece en minúscula.`);
          }
        }
      });
    }
    if (!checked) notApplicable('Ningún servicio muestra fecha de corte.');
  });

  test('TC-025 - Regreso al menú principal desde los detalles del plan', async ({ page, home, services }) => {
    const s = withPlanDetails(services)[0];
    if (!s) notApplicable('Ningún servicio tiene "Ver detalles del plan".');
    await home.selectService(s);
    const urlBefore = page.url();
    if (!(await home.openPlanDetails())) blocked('El detalle del plan no abre (defecto D-02).');
    await home.planModalClose.click();
    await expect(home.planModalOpen).toHaveCount(0);
    await expect(home.planModalTitle).toBeHidden();
    expect(page.url()).toBe(urlBefore);
    // The menu responds again: a usage tab can be changed.
    const tabs = await home.usageTabNames();
    await home.openUsageTab(tabs[tabs.length - 1]);
    await expect(home.lineNumber).toHaveText(s.display);
  });

  test('TC-026 - La información general corresponde al servicio seleccionado', async ({ home, services, api }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineNumber).toHaveText(s.display);
        await expect(home.lineStatus).toHaveText(s.status);
        await expect(home.planName).toHaveText(s.planName);
        await expect(home.billingTitle).toHaveText(s.kind === 'prepaid' ? 'Balance' : 'Factura');
        expect(calledFor(api, '/mcpbilling/api/info/', s.msisdn), 'billing data was requested for this service').toBe(true);
      });
    }
  });
});
