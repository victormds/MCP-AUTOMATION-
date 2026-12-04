import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label } from '../../utils/services';
import { INTEGER_FORMAT } from '../../utils/format';
import { notApplicable } from '../../utils/results';
import { expectDetailsAddUp, expectTabFollowsService, forEachServiceWithTab, readSummary } from './helpers';

// Section 5 - Consulta de Minutos. Runs on every service that has the Minutos tab.

const TAB = 'Minutos';
const UNIT = 'Mins';

test.describe('5. Consulta de Minutos', () => {
  test('TC-043 - Selección de la pestaña Minutos', async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async () => {
      await expect(home.usageTab(TAB)).toHaveClass(/\bactive\b/);
      await expect(home.activeUsageTab).toHaveCount(1);
      await expect(home.activePanel).toHaveAttribute('id', /^minutos_/);
    });
    if (!visited.length) notApplicable('Ningún servicio tiene la pestaña Minutos.');
  });

  for (const [id, field, name] of [
    ['TC-044', 'total', 'minutos contratados'],
    ['TC-045', 'consumido', 'minutos consumidos'],
    ['TC-046', 'disponible', 'minutos disponibles'],
  ] as const) {
    test(`${id} - Se visualizan los ${name}`, async ({ home, services }) => {
      const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
        const summary = await readSummary(home);
        expect(summary, `${label(s)}: Minutos shows Total / Consumido / Disponible`).not.toBeNull();
        expect(Number.isFinite(summary![field].value)).toBe(true);
        expect(summary![field].unit).toBe(UNIT);
      });
      if (!visited.length) notApplicable('Ningún servicio tiene la pestaña Minutos.');
    });
  }

  test('TC-047 - Consistencia de los balances de minutos', async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      expect.soft(summary.consumido.value + summary.disponible.value, `${label(s)}: Consumido + Disponible = Total`).toBe(summary.total.value);
      expect.soft(summary.consumido.value).toBeLessThanOrEqual(summary.total.value);
      await expectDetailsAddUp(home, summary, label(s));
    });
    if (!visited.length) notApplicable('Ningún servicio tiene la pestaña Minutos.');
  });

  test('TC-048 - Visualización de minutos ilimitados, cuando aplica', async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      const unlimited = (await home.readDetails()).flatMap((b) => Object.entries(b.items)).filter(([k]) => /Ilimitad/i.test(k));
      if (!unlimited.length) return;
      found++;
      await home.moreButton.click();
      await expect(home.moreContent).toHaveClass(/\bshow\b/);
      for (const [name, value] of unlimited) {
        await expect(home.moreContent.getByText(name, { exact: true }), `${label(s)}: "${name}" is shown`).toBeVisible();
        expect(value.trim(), `${label(s)}: "${name}" says what is unlimited`).not.toBe('');
      }
      await expect(home.moreContent.getByText('Otros Consumos')).toBeVisible();
    });
    if (!found) notApplicable('Ningún servicio tiene minutos ilimitados.');
  });

  test('TC-049 - Visualización de minutos agotados', async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      if (summary.disponible.value !== 0) return;
      found++;
      expect(summary.consumido.value, `${label(s)}: everything was used`).toBe(summary.total.value);
    });
    if (!found) notApplicable('Ningún servicio tiene los minutos agotados en este momento.');
  });

  test('TC-050 - Formato de las cantidades de minutos', async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      for (const q of [summary.total, summary.consumido, summary.disponible]) {
        expect.soft(q.raw, `${label(s)}: "${q.raw}" is a whole number`).toMatch(INTEGER_FORMAT);
        expect.soft(q.unit, `${label(s)}: unit of ${q.raw}`).toBe(UNIT);
      }
      for (const block of await home.readDetails()) {
        for (const [k, v] of Object.entries(block.items)) {
          if (/Ilimitad/i.test(k)) continue;
          expect.soft(v, `${label(s)}: ${block.title} / ${k}`).toMatch(new RegExp(`^\\d{1,3}(,\\d{3})* ${UNIT}$`));
        }
      }
    });
    if (!visited.length) notApplicable('Ningún servicio tiene la pestaña Minutos.');
  });

  test('TC-051 - Los minutos se actualizan al cambiar de servicio', async ({ home, services, api }) => {
    const seen = await expectTabFollowsService(home, services, TAB);
    if (seen.size < 2) notApplicable('Menos de dos servicios tienen la pestaña Minutos.');
    for (const msisdn of seen.keys()) {
      expect.soft(calledFor(api, '/consumption/voice/', msisdn), `voice usage was requested for ${msisdn.slice(-4)}`).toBe(true);
    }
  });
});
