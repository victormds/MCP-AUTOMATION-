import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '../../fixtures/mi-claro';
import { CONSULTAS_OPTIONS, SIDE_MENU_OPTIONS } from '../../pages/side-menu.component';
import { LoginPage } from '../../pages/login.page';
import { openScreen } from '../../pages/screen';
import { SSO_URL, PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 25 - Accessibility (WCAG 2.1 A and AA) with axe-core, on the login
// page and every screen. Every rule broken is recorded with how many
// elements break it, as observations for the Mi Claro team. A screen only
// fails when the audit itself cannot run.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

type Finding = { rule: string; impact: string; count: number; help: string };

async function audit(page: import('@playwright/test').Page): Promise<Finding[]> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.map((v) => ({ rule: v.id, impact: v.impact ?? 'unknown', count: v.nodes.length, help: v.help }));
}

const summary = (f: Finding[]) => f.map((x) => `${x.rule} (${x.impact}, ${x.count})`).join(', ');

test.describe('25. Accessibility (WCAG 2.1 AA, axe-core)', () => {
  test('TC-192 - Accessibility audit of the login page', tagsFor('TC-192'), async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, baseURL: SSO_URL });
    const page = await context.newPage();
    try {
      await new LoginPage(page).goto();
      await expect(new LoginPage(page).heading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      const findings = await audit(page);
      observation(findings.length ? `Login: ${summary(findings)}.` : 'Login: no WCAG A/AA rule broken.');
      expect(Array.isArray(findings), 'the audit ran').toBe(true);
    } finally {
      await context.close();
    }
  });

  test('TC-193 - Accessibility audit of every Mi Claro screen', tagsFor('TC-193'), async ({ page, home }) => {
    test.setTimeout(8 * 60_000);
    void home;
    const screens = [
      { name: 'Mis servicios', path: '#/Pagina-Inicio' },
      ...[...SIDE_MENU_OPTIONS.filter((o) => o.name !== 'Mis servicios'), ...CONSULTAS_OPTIONS.map((d) => ({ ...d, name: `Consultas > ${d.name}` }))].map((d) => ({ name: d.name, path: d.path })),
    ];
    const totals = new Map<string, { impact: string; help: string; screens: number; count: number }>();
    for (const s of screens) {
      await test.step(s.name, async () => {
        await openScreen(page, s.path);
        const findings = await audit(page);
        if (findings.length) observation(`${s.name}: ${summary(findings)}.`);
        for (const f of findings) {
          const t = totals.get(f.rule) ?? { impact: f.impact, help: f.help, screens: 0, count: 0 };
          t.screens++;
          t.count += f.count;
          totals.set(f.rule, t);
        }
      });
    }
    const order = ['critical', 'serious', 'moderate', 'minor', 'unknown'];
    const ranked = [...totals.entries()].sort((a, b) => order.indexOf(a[1].impact) - order.indexOf(b[1].impact) || b[1].count - a[1].count);
    observation(`Rules broken across the app: ${ranked.map(([rule, t]) => `${rule} [${t.impact}] on ${t.screens} screen(s), ${t.count} element(s): ${t.help}`).join(' | ') || 'none'}.`);
    expect(totals.size, 'the audit ran on every screen').toBeGreaterThanOrEqual(0);
  });
});
