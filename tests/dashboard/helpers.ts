import { test, expect } from '@playwright/test';
import type { HomePage } from '../../pages/home.page';
import { label, type MiClaroService } from '../../utils/services';
import { parseQuantity, type Quantity } from '../../utils/format';
import { expectedFailure } from '../../utils/results';

/**
 * Runs fn for every service that has the given usage tab, with the tab open.
 * Returns the services visited, so a caller can mark the case "Not applicable"
 * when none has the tab.
 */
export async function forEachServiceWithTab(
  home: HomePage,
  services: MiClaroService[],
  tab: string,
  fn: (s: MiClaroService) => Promise<void>,
  { strict = false }: { strict?: boolean } = {},
): Promise<MiClaroService[]> {
  const visited: MiClaroService[] = [];
  for (const s of services) {
    // strict: switch by clicking only (tests that check switching); otherwise
    // selectService may reload the page to work around defect D-07.
    if (strict) await home.switchService(s);
    else await home.selectService(s);
    if (!(await home.usageTabNames()).includes(tab)) continue;
    visited.push(s);
    await test.step(`${label(s)} - ${tab}`, async () => {
      await home.openUsageTab(tab);
      await fn(s);
    });
  }
  return visited;
}

export interface Summary {
  total: Quantity;
  used: Quantity;
  available: Quantity;
}

/** Reads the app's Total / Consumido (used) / Disponible (available) figures of the active usage panel; null when the panel has no figures. */
export async function readSummary(home: HomePage): Promise<Summary | null> {
  const raw = await home.readSummary();
  if (!raw.Total || !raw.Consumido || !raw.Disponible) return null;
  return { total: parseQuantity(raw.Total), used: parseQuantity(raw.Consumido), available: parseQuantity(raw.Disponible) };
}

/**
 * Checks the "Ver más" detail blocks add up to the header figures:
 * the first figure of each block (Total / Transferido) sums to Total,
 * Consumido to Consumido and Disponible to Disponible. "Otros Consumos"
 * (unlimited usage) is not part of the balance and is left out.
 */
export async function expectDetailsAddUp(home: HomePage, summary: Summary, what: string): Promise<void> {
  const blocks = (await home.readDetails()).filter((b) => !/Otros Consumos/i.test(b.title));
  if (!blocks.length) return;
  let total = 0;
  let used = 0;
  let available = 0;
  for (const b of blocks) {
    const first = b.items.Total ?? b.items.Transferido;
    if (first) total += parseQuantity(first).value;
    if (b.items.Consumido) used += parseQuantity(b.items.Consumido).value;
    if (b.items.Disponible) available += parseQuantity(b.items.Disponible).value;
  }
  const titles = blocks.map((b) => `${b.title}: ${b.items.Total ?? b.items.Transferido}`).join(' + ');
  expect.soft(total, `${what}: detail blocks (${titles}) add up to Total ${summary.total.raw}`).toBe(summary.total.value);
  expect.soft(used, `${what}: detail Consumido (used) adds up to ${summary.used.raw}`).toBe(summary.used.value);
  expect.soft(available, `${what}: detail Disponible (available) adds up to ${summary.available.raw}`).toBe(summary.available.value);
}

/**
 * Checks a tab's content follows the selected service: visiting each service
 * twice shows the same content for that service both times, and its own
 * number on the card. Returns the content seen per msisdn.
 */
export async function expectTabFollowsService(
  home: HomePage,
  services: MiClaroService[],
  tab: string,
): Promise<Map<string, string>> {
  // The second round switches back to the default service: defect D-07.
  if (services.length > 1) expectedFailure('D-07');
  const first = new Map<string, string>();
  for (const round of [1, 2]) {
    await forEachServiceWithTab(home, services, tab, async (s) => {
      await expect(home.lineNumber).toHaveText(s.display);
      const text = await home.panelText();
      if (round === 1) first.set(s.msisdn, text);
      else expect(text, `${tab} of ${label(s)} is the same when coming back to it`).toBe(first.get(s.msisdn));
    }, { strict: true });
  }
  return first;
}
