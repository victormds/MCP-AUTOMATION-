import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label } from '../../utils/services';
import { MONEY_FORMAT } from '../../utils/format';
import { notApplicable } from '../../utils/results';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import type { HomePage } from '../../pages/home.page';
import { expectTabFollowsService, forEachServiceWithTab } from './helpers';
import { tagsFor } from '../../utils/tags';

// Section 7 - Cambiazo (phone upgrade offer). Eligibility is read from the screen at run
// time ("Aplicas para Cambiazo" = eligible / "No aplica" = not eligible), not assumed per service.

const TAB = 'Cambiazo';

/** The Cambiazo details arrive after the tab opens: wait for them before reading eligibility. */
async function waitForCambiazo(home: HomePage): Promise<void> {
  await expect(home.cambiazoSection.locator('.grid-item').first()).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  await home.page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
}

test.describe('7. Cambiazo', () => {
  test('TC-060 - Selecting the Cambiazo tab', tagsFor('TC-060'), async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async () => {
      await expect(home.usageTab(TAB)).toHaveClass(/\bactive\b/);
      await expect(home.activeUsageTab).toHaveCount(1);
      await expect(home.activePanel).toHaveAttribute('id', /^cambiazo_/);
    });
    if (!visited.length) notApplicable('No service has the Cambiazo tab.');
  });

  test('TC-061 - The Cambiazo information loads', tagsFor('TC-061'), async ({ home, services, api }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      await expect(home.cambiazoSection).toBeVisible();
      await expect(home.cambiazoSection.getByText('Consulta de Cambiazo')).toBeVisible();
      await expect(home.cambiazoSection.getByRole('button', { name: 'Ir a Tienda en Línea' })).toBeVisible();
      const details = home.cambiazoSection.locator('.grid-item');
      expect(await details.count(), `${label(s)}: Cambiazo shows details`).toBeGreaterThan(0);
      expect(calledFor(api, '/cambiazo/', s.msisdn), `${label(s)}: Cambiazo data was requested for this number`).toBe(true);
    });
    if (!visited.length) notApplicable('No service has the Cambiazo tab.');
  });

  test('TC-062 - Information for an eligible service', tagsFor('TC-062'), async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      await waitForCambiazo(home);
      const eligible = home.cambiazoSection.getByText('Aplicas para Cambiazo');
      if (!(await eligible.isVisible())) return;
      found++;
      const status = home.cambiazoSection.locator('.grid-item-data-status');
      await expect(status, `${label(s)}: eligible status is green`).toHaveClass(/text-success/);
      await expect(status).toContainText('check_circle');
      const item = (name: string) => home.cambiazoSection.locator('.grid-item').filter({ hasText: name }).locator('.grid-item-data').first();
      await expect(item('Cambiazo a')).toHaveText(/^\s*\d+ meses\s*$/);
      await expect(item('Disponible desde')).toHaveText(/^\s*\d{2}\/[a-z]{3}\/\d{4}\s*$/);
    });
    if (!found) notApplicable('No service is eligible for Cambiazo right now.');
  });

  test('TC-063 - Information for a non-eligible service', tagsFor('TC-063'), async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      await waitForCambiazo(home);
      const state = home.cambiazoSection.locator('.grid-item').filter({ hasText: 'Estado' }).locator('.grid-item-data');
      if (!(await state.count()) || !/No aplica/.test(await state.innerText())) return;
      found++;
      await expect(home.cambiazoSection.getByText('Aplicas para Cambiazo'), `${label(s)}: not shown as eligible`).toHaveCount(0);
      const average = home.cambiazoSection.locator('.grid-item').filter({ hasText: 'Consumo promedio mensual' }).locator('.grid-item-data');
      if (await average.count()) expect((await average.innerText()).trim(), 'average spend is money').toMatch(MONEY_FORMAT);
      // The requirements are available in the info tooltip.
      await expect(home.cambiazoSection.locator('.tooltip-title')).toContainText('Requisitos para cambiazo');
    });
    if (!found) notApplicable('No service shows as not eligible for Cambiazo.');
  });

  test('TC-064 - Cambiazo information updates when switching service', tagsFor('TC-064'), async ({ home, services }) => {
    const seen = await expectTabFollowsService(home, services, TAB);
    if (seen.size < 2) notApplicable('Fewer than two services have the Cambiazo tab.');
  });
});
