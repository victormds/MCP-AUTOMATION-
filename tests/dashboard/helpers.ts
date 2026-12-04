import { test, expect } from '@playwright/test';
import type { HomePage } from '../../pages/home.page';
import { label, type MiClaroService } from '../../utils/services';
import { parseQuantity, type Quantity } from '../../utils/format';

/**
 * Runs fn for every service that has the given usage tab, with the tab open.
 * Returns the services visited, so a caller can mark the case "No aplica"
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
  consumido: Quantity;
  disponible: Quantity;
}

/** Reads Total / Consumido / Disponible of the active usage panel; null when the panel has no figures. */
export async function readSummary(home: HomePage): Promise<Summary | null> {
  const raw = await home.readSummary();
  if (!raw.Total || !raw.Consumido || !raw.Disponible) return null;
  return { total: parseQuantity(raw.Total), consumido: parseQuantity(raw.Consumido), disponible: parseQuantity(raw.Disponible) };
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
  let consumido = 0;
  let disponible = 0;
  for (const b of blocks) {
    const first = b.items.Total ?? b.items.Transferido;
    if (first) total += parseQuantity(first).value;
    if (b.items.Consumido) consumido += parseQuantity(b.items.Consumido).value;
    if (b.items.Disponible) disponible += parseQuantity(b.items.Disponible).value;
  }
  const titles = blocks.map((b) => `${b.title}: ${b.items.Total ?? b.items.Transferido}`).join(' + ');
  expect.soft(total, `${what}: detail blocks (${titles}) add up to Total ${summary.total.raw}`).toBe(summary.total.value);
  expect.soft(consumido, `${what}: detail Consumido adds up to ${summary.consumido.raw}`).toBe(summary.consumido.value);
  expect.soft(disponible, `${what}: detail Disponible adds up to ${summary.disponible.raw}`).toBe(summary.disponible.value);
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
