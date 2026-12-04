import { test, expect, calledFor } from '../../fixtures/mi-claro';
import { label } from '../../utils/services';
import { INTEGER_FORMAT } from '../../utils/format';
import { notApplicable } from '../../utils/results';
import { expectDetailsAddUp, expectTabFollowsService, forEachServiceWithTab, readSummary } from './helpers';
import { tagsFor } from '../../utils/tags';

// Section 5 - Minutes usage. Runs on every service that has the "Minutos" tab.

const TAB = 'Minutos';
const UNIT = 'Mins';

test.describe('5. Minutes usage', () => {
  test('TC-043 - Selecting the "Minutos" tab', tagsFor('TC-043'), async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async () => {
      await expect(home.usageTab(TAB)).toHaveClass(/\bactive\b/);
      await expect(home.activeUsageTab).toHaveCount(1);
      await expect(home.activePanel).toHaveAttribute('id', /^minutos_/);
    });
    if (!visited.length) notApplicable('No service has the "Minutos" tab.');
  });

  for (const [id, field, name] of [
    ['TC-044', 'total', 'total minutes of the plan'],
    ['TC-045', 'used', 'minutes used'],
    ['TC-046', 'available', 'minutes available'],
  ] as const) {
    test(`${id} - The ${name} are shown`, tagsFor(id), async ({ home, services }) => {
      const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
        const summary = await readSummary(home);
        expect(summary, `${label(s)}: Minutos shows Total / Consumido / Disponible`).not.toBeNull();
        expect(Number.isFinite(summary![field].value)).toBe(true);
        expect(summary![field].unit).toBe(UNIT);
      });
      if (!visited.length) notApplicable('No service has the "Minutos" tab.');
    });
  }

  test('TC-047 - Minute balances are consistent', tagsFor('TC-047'), async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      expect.soft(summary.used.value + summary.available.value, `${label(s)}: Consumido + Disponible = Total`).toBe(summary.total.value);
      expect.soft(summary.used.value).toBeLessThanOrEqual(summary.total.value);
      await expectDetailsAddUp(home, summary, label(s));
    });
    if (!visited.length) notApplicable('No service has the "Minutos" tab.');
  });

  test('TC-048 - Unlimited minutes are shown, when they apply', tagsFor('TC-048'), async ({ home, services }) => {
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
    if (!found) notApplicable('No service has unlimited minutes.');
  });

  test('TC-049 - Used-up minutes are shown', tagsFor('TC-049'), async ({ home, services }) => {
    let found = 0;
    await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      if (summary.available.value !== 0) return;
      found++;
      expect(summary.used.value, `${label(s)}: everything was used`).toBe(summary.total.value);
    });
    if (!found) notApplicable('No service has its minutes used up right now.');
  });

  test('TC-050 - Format of the minute amounts', tagsFor('TC-050'), async ({ home, services }) => {
    const visited = await forEachServiceWithTab(home, services, TAB, async (s) => {
      const summary = (await readSummary(home))!;
      for (const q of [summary.total, summary.used, summary.available]) {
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
    if (!visited.length) notApplicable('No service has the "Minutos" tab.');
  });

  test('TC-051 - Minutes update when switching service', tagsFor('TC-051'), async ({ home, services, api }) => {
    const seen = await expectTabFollowsService(home, services, TAB);
    if (seen.size < 2) notApplicable('Fewer than two services have the "Minutos" tab.');
    for (const msisdn of seen.keys()) {
      expect.soft(calledFor(api, '/consumption/voice/', msisdn), `voice usage was requested for ${msisdn.slice(-4)}`).toBe(true);
    }
  });
});
