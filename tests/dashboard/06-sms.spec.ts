import { test, expect } from '../../fixtures/mi-claro';
import { label } from '../../utils/services';
import { INTEGER_FORMAT } from '../../utils/format';
import { expectedFailure, notApplicable } from '../../utils/results';
import { expectDetailsAddUp, expectTabFollowsService, forEachServiceWithTab, readSummary } from './helpers';
import { tagsFor } from '../../utils/tags';

// Section 6 - SMS usage. Runs on every service that has the SMS tab.

const TAB = 'SMS';
const UNIT = 'SMS';

test.describe('6. SMS usage', () => {
  test('TC-052 - Selecting the SMS tab', tagsFor('TC-052'), async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async () => {
      await expect(home.usageTab(TAB)).toHaveClass(/\bactive\b/);
      await expect(home.activeUsageTab).toHaveCount(1);
      await expect(home.activePanel).toHaveAttribute('id', /^sms_/);
    });
    if (!visited.length) notApplicable('No service has the SMS tab.');
  });

  for (const [id, field, name] of [
    ['TC-053', 'total', 'total SMS of the plan'],
    ['TC-054', 'used', 'SMS used'],
    ['TC-055', 'available', 'SMS available'],
  ] as const) {
    test(`${id} - The ${name} are shown`, tagsFor(id), async ({ home, services }) => {
      const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
        const summary = await readSummary(home);
        expect(summary, `${label(s)}: SMS shows Total / Consumido / Disponible`).not.toBeNull();
        expect(Number.isFinite(summary![field].value)).toBe(true);
        expect(summary![field].unit).toBe(UNIT);
      });
      if (!visited.length) notApplicable('No service has the SMS tab.');
    });
  }

  test('TC-056 - SMS balances are consistent', tagsFor('TC-056'), async ({ home, services }) => {
    expectedFailure('D-04');
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      expect.soft(summary.used.value + summary.available.value, `${label(s)}: Consumido + Disponible = Total`).toBe(summary.total.value);
      const rollovers = (await home.readDetails()).filter((b) => /Rollover/i.test(b.title));
      expect.soft(rollovers.length, `${label(s)}: "Rollover de meses anteriores" appears once`).toBeLessThanOrEqual(1);
      await expectDetailsAddUp(home, summary, label(s));
    });
    if (!visited.length) notApplicable('No service has the SMS tab.');
  });

  test('TC-057 - Used-up SMS are shown', tagsFor('TC-057'), async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      if (summary.available.value !== 0) return;
      found++;
      expect(summary.used.value, `${label(s)}: everything was used`).toBe(summary.total.value);
    });
    if (!found) notApplicable('No service has its SMS used up right now.');
  });

  test('TC-058 - Format of the SMS amounts', tagsFor('TC-058'), async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      for (const q of [summary.total, summary.used, summary.available]) {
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
    if (!visited.length) notApplicable('No service has the SMS tab.');
  });

  test('TC-059 - SMS update when switching service', tagsFor('TC-059'), async ({ home, services }) => {
    const withSms = await forEachServiceWithTab(home, services, TAB, async () => {});
    if (!withSms.length) notApplicable('No service has the SMS tab.');
    // The SMS figures stay with their service when moving to services without SMS and back.
    await expectTabFollowsService(home, services, TAB);
    for (const s of services.filter((x) => !withSms.includes(x))) {
      await home.selectService(s);
      await expect(home.usageTab(TAB), `${label(s)} does not show the SMS tab of another service`).toHaveCount(0);
    }
  });
});
