import type { Page } from '@playwright/test';
import { APP_URL, PAGE_LOAD_TIMEOUT } from '../utils/env';

/**
 * Opens a Mi Claro screen by its #/ route with a full reload (page.goto to a
 * #/ route alone does not reload the app) and waits for it to settle.
 */
export async function openScreen(page: Page, path: string): Promise<void> {
  await page.goto(APP_URL + path);
  await page.reload();
  await page.waitForLoadState('networkidle', { timeout: PAGE_LOAD_TIMEOUT }).catch(() => {});
}

/** Phone number as shown by the app: "(809) 913-1515". */
export const SHOWN_PHONE = /\(\d{3}\) \d{3}-\d{4}/;

/** Money as shown by the app: "$2,851.54". */
export const SHOWN_MONEY = /\$[\d,]+\.\d{2}/;
