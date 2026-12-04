import { test, expect } from '../../fixtures/mi-claro';
import { label } from '../../utils/services';
import { INTEGER_FORMAT } from '../../utils/format';
import { defect, notApplicable } from '../../utils/results';
import { expectDetailsAddUp, expectTabFollowsService, forEachServiceWithTab, readSummary } from './helpers';

// Section 6 - Consulta de SMS. Runs on every service that has the SMS tab.

const TAB = 'SMS';
const UNIT = 'SMS';

test.describe('6. Consulta de SMS', () => {
  test('TC-052 - Selección de la pestaña SMS', async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async () => {
      await expect(home.usageTab(TAB)).toHaveClass(/\bactive\b/);
      await expect(home.activeUsageTab).toHaveCount(1);
      await expect(home.activePanel).toHaveAttribute('id', /^sms_/);
    });
    if (!visited.length) notApplicable('Ningún servicio tiene la pestaña SMS.');
  });

  for (const [id, field, name] of [
    ['TC-053', 'total', 'SMS contratados'],
    ['TC-054', 'consumido', 'SMS consumidos'],
    ['TC-055', 'disponible', 'SMS disponibles'],
  ] as const) {
    test(`${id} - Se visualizan los ${name}`, async ({ home, services }) => {
      const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
        const summary = await readSummary(home);
        expect(summary, `${label(s)}: SMS shows Total / Consumido / Disponible`).not.toBeNull();
        expect(Number.isFinite(summary![field].value)).toBe(true);
        expect(summary![field].unit).toBe(UNIT);
      });
      if (!visited.length) notApplicable('Ningún servicio tiene la pestaña SMS.');
    });
  }

  test('TC-056 - Consistencia de los balances de SMS', async ({ home, services }) => {
    defect('D-04', 'El detalle de SMS muestra dos bloques "Rollover de meses anteriores" con valores distintos; el primero repite el total.');
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      expect.soft(summary.consumido.value + summary.disponible.value, `${label(s)}: Consumido + Disponible = Total`).toBe(summary.total.value);
      const rollovers = (await home.readDetails()).filter((b) => /Rollover/i.test(b.title));
      expect.soft(rollovers.length, `${label(s)}: "Rollover de meses anteriores" appears once`).toBeLessThanOrEqual(1);
      await expectDetailsAddUp(home, summary, label(s));
    });
    if (!visited.length) notApplicable('Ningún servicio tiene la pestaña SMS.');
  });

  test('TC-057 - Visualización de SMS agotados', async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      if (summary.disponible.value !== 0) return;
      found++;
      expect(summary.consumido.value, `${label(s)}: everything was used`).toBe(summary.total.value);
    });
    if (!found) notApplicable('Ningún servicio tiene los SMS agotados en este momento.');
  });

  test('TC-058 - Formato de las cantidades de SMS', async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      for (const q of [summary.total, summary.consumido, summary.disponible]) {
        expect.soft(q.raw, `${label(s)}: "${q.raw}" is a whole number with thousands separator`).toMatch(INTEGER_FORMAT);
        expect.soft(q.unit).toBe(UNIT);
      }
      for (const block of await home.readDetails()) {
        for (const [k, v] of Object.entries(block.items)) {
          if (/Fecha/i.test(k)) continue;
          expect.soft(v, `${label(s)}: ${block.title} / ${k}`).toMatch(new RegExp(`^\\d{1,3}(,\\d{3})* ${UNIT}$`));
        }
      }
    });
    if (!visited.length) notApplicable('Ningún servicio tiene la pestaña SMS.');
  });

  test('TC-059 - Los SMS se actualizan al cambiar de servicio', async ({ home, services }) => {
    const withSms = await forEachServiceWithTab(home, services, TAB, async () => {});
    if (!withSms.length) notApplicable('Ningún servicio tiene la pestaña SMS.');
    // The SMS figures stay with their service when moving to services without SMS and back.
    await expectTabFollowsService(home, services, TAB);
    for (const s of services.filter((x) => !withSms.includes(x))) {
      await home.selectService(s);
      await expect(home.usageTab(TAB), `${label(s)} does not show the SMS tab of another service`).toHaveCount(0);
    }
  });
});
