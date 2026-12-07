import type { Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * API mocks for scenarios the test account cannot provide (debt, used-up
 * balances, a non-eligible Cambiazo...). Each mock takes the REAL response
 * from the backend and changes only the fields the scenario needs, so the
 * response always has the current format of the API: nothing is invented
 * from scratch, and a format change in the API shows up in these tests too.
 *
 * Field names were taken from the real responses (December 2026).
 * Mocks only change what the browser receives: nothing is sent to or changed
 * on the account.
 */

export const ENDPOINT = {
  billing: /\/services\/mcpbilling\/api\/info\/\d+/,
  voice: /\/services\/mcpvoice\/api\/consumption\/voice\/\d+/,
  internet: /\/services\/mcpinternet\/api\/consumption\/internet\/\d+/,
  cambiazo: /\/services\/mcpsubscription\/api\/cambiazo\/\d+/,
  summation: /\/services\/mcpinternet\/api\/packets\/summation\/\d+/,
} as const;

/**
 * Intercepts an endpoint: fetches the real response and returns patch(body)
 * instead. Register it before the page loads. Non-JSON or failed responses
 * are passed through unchanged.
 */
export async function patchApi(page: Page, endpoint: RegExp, patch: (body: any) => any): Promise<void> {
  await page.route(endpoint, async (route) => {
    // Only reads are patched; anything that sends goes on to the other
    // routes (e.g. guardPayments), never straight to the server from here.
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    let body: any;
    try {
      body = await response.json();
    } catch {
      return route.fulfill({ response });
    }
    if (!response.ok()) return route.fulfill({ response });
    await route.fulfill({ response, json: patch(structuredClone(body)) });
  });
}

/** Answers an endpoint with the given status and body, without calling the backend. */
export async function answerApi(page: Page, endpoint: RegExp, status: number, json: unknown): Promise<void> {
  await page.route(endpoint, (route) => route.fulfill({ status, contentType: 'application/json', json }));
}

// ---------- formats used by the API ----------

/** 1250.5 -> "$1,250.50" (billingBalanceFormatted). */
export function money(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Bytes -> "512.00 MB" (the *Formatted fields of consumption/internet). */
export function bytes(n: number): string {
  const units = ['KB', 'MB', 'GB'];
  let value = n / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${units[unit]}`;
}

/** Unit of a formatted amount: "4000 Mins" -> "Mins". */
const unitOf = (formatted: unknown, fallback: string) => String(formatted ?? '').replace(/^[\d.,\s-]+/, '').trim() || fallback;

const isUnlimited = (u: any) => /UNLIMITED/.test(String(u.planType));

// ---------- scenarios ----------

/** The service owes amount; overdue part pastDue (0 = not overdue). */
export const withDebt = (amount: number, pastDue = 0) => (b: any) => ({
  ...b,
  billingBalance: amount,
  billingBalanceFormatted: money(amount),
  pastDueAmount: pastDue,
});

/** Every limited block of the list is used up: consumed = total, available = 0. */
function usedUp(list: any[], fallbackUnit: string): any[] {
  return (list ?? []).map((u) => {
    if (isUnlimited(u)) return u;
    const unit = unitOf(u.totalBalanceFormatted, fallbackUnit);
    return {
      ...u,
      consumedBalance: u.totalBalance,
      consumedBalanceFormatted: `${u.totalBalance} ${unit}`,
      availableBalance: 0,
      availableBalanceFormatted: `0 ${unit}`,
    };
  });
}

/** All minutes used up (consumption/voice). */
export const minutesUsedUp = (b: any) => ({ ...b, minutesFeatureUsages: usedUp(b.minutesFeatureUsages, 'Mins') });

/** All SMS used up (consumption/voice). */
export const smsUsedUp = (b: any) => ({ ...b, smsFeatureUsages: usedUp(b.smsFeatureUsages, 'SMS') });

/** Half of every limited Internet package is still available (consumption/internet). */
export const internetHalfAvailable = (list: any[]) =>
  (list ?? []).map((u) => {
    if (isUnlimited(u) || !u.totalBalance) return u;
    const half = Math.floor(u.totalBalance / 2);
    return {
      ...u,
      consumedBalance: u.totalBalance - half,
      consumedBalanceFormatted: bytes(u.totalBalance - half),
      availableBalance: half,
      availableBalanceFormatted: bytes(half),
    };
  });

// ---------- cards and payments (fictitious data) ----------

export const PAYMENTS_ENDPOINT = {
  cards: /\/services\/mcppayment\/api\/payment\/method$/,
  invoices: /\/services\/mcppayment\/api\/payment\/subscription\/invoices\/?$/,
} as const;

/** A fictitious card: last 4 digits, network, expiry (MMYY) and whether it expired. */
export interface FakeCard {
  last4: string;
  network: 'VISA' | 'MASTERCARD' | 'AMEX';
  expiry: string;
  expired?: boolean;
}

/**
 * Card list built on the format of the real answer (the first real card is
 * the template), with every identifying field replaced by made-up values.
 */
export const fakeCards = (cards: FakeCard[]) => (real: any[]) => {
  const t = real?.[0] ?? {};
  return cards.map((c) => ({
    ...t,
    bank: 'BANCO FICTICIO QA',
    network: c.network,
    terminal: c.last4,
    accountNumber: `000000000000${c.last4}`,
    expirationDate: c.expiry,
    expired: !!c.expired,
    debit: false,
    thirdparty: false,
    ownerDocumentNumber: '00000000000',
  }));
};

/** A fictitious pending bill: line, amount, due date (dd/mm/yyyy), own or third party. */
export interface FakeBill {
  msisdn: string;
  amount: number;
  dueDate: string;
  thirdParty: boolean;
  product?: string;
  /** Billing account of the line; own bills must carry the account of an own line. */
  ban?: string;
}

/** Pending bills built on the format of the real answer, with made-up values. */
export const fakeBills = (bills: FakeBill[]) => (real: any[]) => {
  const t = real?.[0] ?? {};
  return bills.map((b, i) => ({
    ...t,
    ban: b.ban ?? String(900000000 + i),
    msisdn: [b.msisdn],
    balance: b.amount,
    balanceWithReconnectionAmount: b.amount,
    expectedPaymentAmount: b.amount,
    reconnectionAmount: 0,
    previousDueAmount: 0,
    dueDate: b.dueDate,
    thirdParty: b.thirdParty,
    commercialProductName: b.product ?? 'Plan Ficticio QA',
  }));
};

/** Not eligible for Cambiazo yet: the Cambiazo dates are in the future. */
export const cambiazoNotEligible = (b: any) => {
  const inMonths = (m: number) => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + m);
    return `${d.toISOString().slice(0, 10)}T00:00:00Z`;
  };
  return {
    ...b,
    apply: false,
    applyText: 'false',
    eligibility: 'NONE',
    elapsedMonths: 6,
    cambiazo12Date: inMonths(6),
    cambiazo18Date: inMonths(12),
    cambiazoDate: inMonths(6),
  };
};
