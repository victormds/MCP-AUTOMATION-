import { test, expect, calledFor } from '../../fixtures/mi-claro';
import type { HomePage } from '../../pages/home.page';
import { label, type MiClaroService } from '../../utils/services';
import { DATA_UNITS, DECIMAL_FORMAT, toKB } from '../../utils/format';
import { blocked, defect, notApplicable, observation } from '../../utils/results';
import { expectTabFollowsService, forEachServiceWithTab, readSummary, type Summary } from './helpers';

// Section 4 - Consulta de Internet. Only services whose Internet tab shows
// Total / Consumido / Disponible are checked for balances; the others
// (prepaid without a package, fixed internet in Multiplan) are reported.

/** Services whose Internet tab shows usage figures, with the figures. */
async function servicesWithInternetUsage(home: HomePage, services: MiClaroService[]) {
  const found: { s: MiClaroService; summary: Summary }[] = [];
  await forEachServiceWithTab(home, services, 'Internet', async (s) => {
    const summary = await readSummary(home);
    if (summary) found.push({ s, summary });
  });
  return found;
}

test.describe('4. Consulta de Internet', () => {
  test('TC-027 - La pestaña Internet está seleccionada inicialmente, cuando aplica', async ({ home, services }) => {
    let applies = 0;
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        const tabs = await home.usageTabNames();
        await expect(home.activeUsageTab, 'exactly one usage tab is selected').toHaveCount(1);
        await expect(home.activeUsageTab, 'the first tab is selected').toHaveText(tabs[0]);
        if (tabs[0] === 'Internet') {
          applies++;
          await expect(home.usageTab('Internet')).toHaveClass(/\bactive\b/);
        } else if (tabs.includes('Internet')) {
          observation(`${label(s)}: la primera pestaña es "${tabs[0]}", no Internet.`);
        }
      });
    }
    if (!applies) notApplicable('Ningún servicio tiene Internet como primera pestaña.');
  });

  for (const [id, field, name] of [
    ['TC-028', 'total', 'Internet total contratado'],
    ['TC-029', 'consumido', 'Internet consumido'],
    ['TC-030', 'disponible', 'Internet disponible'],
  ] as const) {
    test(`${id} - Se visualiza el ${name}`, async ({ home, services }) => {
      const found = await servicesWithInternetUsage(home, services);
      if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet.');
      for (const { s, summary } of found) {
        const q = summary[field];
        expect(Number.isFinite(q.value), `${label(s)}: ${name} is a number`).toBe(true);
        expect(DATA_UNITS as readonly string[], `${label(s)}: ${name} has a unit`).toContain(q.unit.toUpperCase());
      }
    });
  }

  test('TC-031 - Consistencia entre Internet contratado, consumido y disponible', async ({ home, services }) => {
    const found = await servicesWithInternetUsage(home, services);
    if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet.');
    for (const { s, summary } of found) {
      const total = toKB(summary.total);
      const used = toKB(summary.consumido);
      const free = toKB(summary.disponible);
      // Figures are rounded to 2 decimals of their unit.
      const tolerance = 0.01 * toKB({ ...summary.total, value: 1 }) + 0.01 * toKB({ ...summary.consumido, value: 1 });
      expect.soft(used, `${label(s)}: Consumido <= Total`).toBeLessThanOrEqual(total + tolerance);
      expect.soft(free, `${label(s)}: Disponible >= 0`).toBeGreaterThanOrEqual(0);
      expect.soft(Math.abs(total - used - free), `${label(s)}: Total - Consumido = Disponible`).toBeLessThanOrEqual(tolerance);
    }
  });

  test('TC-032 - Unidades de medida KB, MB y GB', async ({ home, services }) => {
    const found = await servicesWithInternetUsage(home, services);
    if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet.');
    for (const { s, summary } of found) {
      for (const q of [summary.total, summary.consumido, summary.disponible]) {
        expect.soft(DATA_UNITS as readonly string[], `${label(s)}: unit of ${q.raw}`).toContain(q.unit);
      }
    }
  });

  test('TC-033 - Formato decimal de los balances', async ({ home, services }) => {
    const found = await servicesWithInternetUsage(home, services);
    if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet.');
    for (const { s, summary } of found) {
      for (const q of [summary.total, summary.consumido, summary.disponible]) {
        expect.soft(q.raw, `${label(s)}: "${q.raw}" has two decimals`).toMatch(DECIMAL_FORMAT);
      }
    }
  });

  test('TC-034 - Balance cuando el Internet está agotado', async ({ home, services }) => {
    const found = (await servicesWithInternetUsage(home, services)).filter((f) => f.summary.disponible.value === 0);
    if (!found.length) notApplicable('Ningún servicio tiene el Internet agotado en este momento.');
    for (const { s, summary } of found) {
      await home.selectService(s);
      await home.openUsageTab('Internet');
      expect(summary.disponible.raw).toMatch(/^0(\.0+)?$/);
      expect(toKB(summary.consumido), `${label(s)}: everything was used`).toBeGreaterThan(0);
      await expect(home.activePanel.getByText('Disponible', { exact: true })).toBeVisible();
    }
  });

  test('TC-035 - Balance cuando existe Internet disponible', async ({ home, services }) => {
    const found = (await servicesWithInternetUsage(home, services)).filter((f) => f.summary.disponible.value > 0);
    if (!found.length) notApplicable('Ningún servicio tiene Internet disponible en este momento.');
    for (const { s, summary } of found) {
      expect(toKB(summary.disponible), `${label(s)}: Disponible > 0`).toBeGreaterThan(0);
      await home.selectService(s);
      await home.openUsageTab('Internet');
      const free = home.activePanel.locator('.grid-info-container .grid-item').filter({ hasText: 'Disponible' }).locator('h4');
      await expect(free, 'available balance is not shown as exhausted').not.toHaveClass(/text-red/);
    }
  });

  test('TC-036 - Indicador visual de Internet agotado', async ({ home, services }) => {
    const found = (await servicesWithInternetUsage(home, services)).filter((f) => f.summary.disponible.value === 0);
    if (!found.length) notApplicable('Ningún servicio tiene el Internet agotado en este momento.');
    for (const { s } of found) {
      await home.selectService(s);
      await home.openUsageTab('Internet');
      const item = home.activePanel.locator('.grid-info-container .grid-item').filter({ hasText: 'Disponible' });
      await expect(item.locator('h4'), `${label(s)}: exhausted balance is red`).toHaveClass(/text-red/);
      const color = await item.locator('h4').evaluate((e) => getComputedStyle(e).color);
      const totalColor = await home.activePanel.locator('.grid-info-container .grid-item').filter({ hasText: 'Total' }).locator('h4').evaluate((e) => getComputedStyle(e).color);
      expect(color, 'exhausted balance has a different color from Total').not.toBe(totalColor);
    }
  });

  test('TC-037 - Disponibilidad del botón Comprar Internet', async ({ home, services }) => {
    let enabled = 0;
    await forEachServiceWithTab(home, services, 'Internet', async (s) => {
      if (await home.buyInternetLink.isVisible()) {
        await expect(home.buyInternetLink).toBeEnabled();
        enabled++;
      } else if (await home.noInternetPackage.isVisible()) {
        const disabled = await home.buyInternetNoPackageButton.getAttribute('aria-disabled');
        observation(`${label(s)}: sin paquete de Internet; el botón "Comprar internet" tiene aria-disabled="${disabled}".`);
      } else {
        observation(`${label(s)}: la pestaña Internet no ofrece "Comprar Internet" (${(await home.panelText()).slice(0, 80)}).`);
      }
    });
    if (!enabled) notApplicable('Ningún servicio ofrece "Comprar Internet" habilitado.');
    await home.sideMenuButton.click();
    await expect(home.sideMenuLink('Comprar Internet'), 'the side menu also offers "Comprar Internet"').toBeInViewport();
  });

  test('TC-038 - Apertura del flujo Comprar Internet sin completar la compra', async ({ page, home, services }) => {
    let target: MiClaroService | undefined;
    await forEachServiceWithTab(home, services, 'Internet', async (s) => {
      if (!target && (await home.buyInternetLink.isVisible())) target = s;
    });
    if (!target) notApplicable('Ningún servicio ofrece "Comprar Internet".');
    await home.selectService(target);
    await home.openUsageTab('Internet');
    await home.buyInternetLink.click();

    await expect(page).toHaveURL(/#\/Seleccion-Paquetes\//);
    await expect(page.getByRole('heading', { name: 'Internet móvil', level: 3 })).toBeVisible();
    await expect(page.getByRole('heading', { level: 4 }).filter({ hasText: target.display }), 'the flow is for the selected service').toBeVisible();
    await expect(page.getByText('Elige un tipo de paquete')).toBeVisible();
    // Nothing is chosen, so the purchase cannot go on.
    await expect(page.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

    // Leave without buying.
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).not.toHaveURL(/#\/Seleccion-Paquetes\//);
    await expect(page).toHaveURL(/#\/Pagina-Inicio/);
  });

  test('TC-039 - Expansión de la opción Ver más', async ({ home, services }) => {
    const found = await servicesWithInternetUsage(home, services);
    if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet con "Ver más".');
    defect('D-03', 'En Internet, "Ver más" no expande nada: su contenedor está vacío y el botón no tiene destino.');
    for (const { s } of found) {
      await home.selectService(s);
      await home.openUsageTab('Internet');
      await expect(home.moreButton).toBeVisible();
      await home.moreButton.click();
      await expect.soft(home.moreButton, `${label(s)}: "Ver más" is expanded`).toHaveAttribute('aria-expanded', 'true');
      await expect.soft(home.moreContent, `${label(s)}: the extra information opens`).toHaveClass(/\bshow\b/);
    }
  });

  test('TC-040 - Información adicional presentada en Ver más', async ({ home, services }) => {
    const found = await servicesWithInternetUsage(home, services);
    if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet con "Ver más".');
    defect('D-03', 'En Internet, "Ver más" no tiene información adicional.');
    for (const { s } of found) {
      await home.selectService(s);
      await home.openUsageTab('Internet');
      const details = await home.readDetails();
      const text = ((await home.moreContent.textContent()) ?? '').trim();
      expect.soft(details.length || text.length, `${label(s)}: "Ver más" has additional information`).toBeGreaterThan(0);
    }
  });

  test('TC-041 - Se puede contraer la información adicional', async ({ home, services }) => {
    const found = await servicesWithInternetUsage(home, services);
    if (!found.length) notApplicable('Ningún servicio muestra consumo de Internet con "Ver más".');
    const { s } = found[0];
    await home.selectService(s);
    await home.openUsageTab('Internet');
    await home.moreButton.click();
    const expanded = await home.moreContent.evaluate((e) => e.classList.contains('show'));
    if (!expanded) blocked('"Ver más" de Internet no expande (defecto D-03), así que no hay nada que contraer.');
    await home.moreButton.click();
    await expect(home.moreContent).not.toHaveClass(/\bshow\b/);
    await expect(home.moreButton).toHaveAttribute('aria-expanded', 'false');
  });

  test('TC-042 - Los consumos de Internet se actualizan al cambiar de servicio', async ({ home, services, api }) => {
    const seen = await expectTabFollowsService(home, services, 'Internet');
    if (seen.size < 2) notApplicable('Menos de dos servicios tienen la pestaña Internet.');
    expect(new Set(seen.values()).size, 'each service shows its own Internet information').toBe(seen.size);
    for (const msisdn of seen.keys()) {
      const s = services.find((x) => x.msisdn === msisdn)!;
      if (s.kind !== 'multiplan') {
        expect.soft(calledFor(api, '/consumption/internet/', msisdn), `${label(s)}: Internet usage was requested for this number`).toBe(true);
      }
    }
  });
});
