import type { BrowserContext } from '@playwright/test';

/**
 * Safety net for card and payment tests: every request that would SEND
 * something to the payments API (mcppayment) or the payments portal
 * (pagos.claro.com.do) — any method other than GET — is answered locally
 * with an empty success and never reaches the server. Each attempt is
 * recorded, so a test can check that nothing was sent (or what the page
 * tried to send).
 *
 * The tests never press "Pagar", "Comprar recarga" or "Agregar tarjeta";
 * this guard is the second line of defence.
 */
export async function guardPayments(context: BrowserContext): Promise<string[]> {
  const attempts: string[] = [];
  await context.route(/mcppayment|pagos\.claro\.com\.do/, (route) => {
    const r = route.request();
    if (r.method() === 'GET') return route.continue();
    attempts.push(`${r.method()} ${new URL(r.url()).pathname}`);
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return attempts;
}

/** Card test numbers published by the card networks for testing: they belong to no real card. */
export const TEST_CARDS = {
  visa: '4111111111111111',
  mastercard: '5555555555554444',
  amex: '378282246310005',
  /** Fails the Luhn check digit. */
  invalid: '4111111111111112',
} as const;

/** A made-up identity document for the card form (never sent). */
export const FAKE_DOCUMENT = '00100000001';

/**
 * Wider safety net for screens that could change the account (third-party
 * lines, recharges, roaming, fault reports): every request other than GET to
 * the Mi Claro APIs or the payments portal is answered locally and recorded.
 * Session calls (uaa / token / auth) still go through, so the session is
 * refreshed normally.
 */
export async function guardSends(context: BrowserContext): Promise<string[]> {
  const attempts: string[] = [];
  await context.route(/\/services\/|pagos\.claro\.com\.do/, (route) => {
    const r = route.request();
    if (r.method() === 'GET' || /uaa|token|auth/i.test(r.url())) return route.fallback();
    attempts.push(`${r.method()} ${new URL(r.url()).pathname}`);
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return attempts;
}
