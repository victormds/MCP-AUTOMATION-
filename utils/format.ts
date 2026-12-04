/** Parsing and format rules for the values Mi Claro shows. */

/** Month names as the app shows them (the app is in Spanish). */
export const SPANISH_MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** 8099131515 -> "(809) 913-1515", the way Mi Claro shows numbers. */
export function formatPhone(msisdn: string): string {
  const d = msisdn.replace(/\D/g, '');
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export const PHONE_FORMAT = /^\(\d{3}\) \d{3}-\d{4}$/;

/** Integer with thousands separator: "4,000", "267", "0". */
export const INTEGER_FORMAT = /^\d{1,3}(,\d{3})*$/;

/** Data balance with two decimals: "1.00", "1,024.50". */
export const DECIMAL_FORMAT = /^\d{1,3}(,\d{3})*\.\d{2}$/;

/** Money: "$149.59", "$1,250.00". */
export const MONEY_FORMAT = /^\$\d{1,3}(,\d{3})*\.\d{2}$/;

export const DATA_UNITS = ['KB', 'MB', 'GB'] as const;

export interface Quantity {
  /** The number as shown, e.g. "1,000" or "1.00". */
  raw: string;
  value: number;
  unit: string;
}

/** "1,000 SMS" / "1.00 GB" / "267 Mins" -> { raw, value, unit }. */
export function parseQuantity(text: string): Quantity {
  const clean = text.replace(/\s+/g, ' ').trim();
  const m = clean.match(/^(-?[\d,]+(?:\.\d+)?)\s*(.*)$/);
  if (!m) throw new Error(`Not a quantity: "${clean}"`);
  return { raw: m[1], value: Number(m[1].replace(/,/g, '')), unit: m[2].trim() };
}

/** Data amount in KB (1 MB = 1024 KB). */
export function toKB(q: Quantity): number {
  const factor = { KB: 1, MB: 1024, GB: 1024 * 1024 }[q.unit.toUpperCase()];
  if (factor === undefined) throw new Error(`Unknown data unit "${q.unit}"`);
  return q.value * factor;
}

/** App date "16 de Diciembre" (16 December) -> { day: 16, month: 12 }; null if it does not match. */
export function parseDayMonth(text: string): { day: number; month: number } | null {
  const m = text.trim().match(/^(\d{1,2}) de ([A-Za-zÁÉÍÓÚáéíóú]+)$/);
  if (!m) return null;
  const month = SPANISH_MONTHS.indexOf(m[2].toLowerCase()) + 1;
  const day = Number(m[1]);
  if (!month || day < 1 || day > 31) return null;
  return { day, month };
}
