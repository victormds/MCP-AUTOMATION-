import type { Locator, Page } from '@playwright/test';

/**
 * "Recargas" (#/Recarga), a full-screen flow: service number, amount (with
 * quick amounts $50...$200 in a dropdown), the limits text and the payment
 * method. The tests type values to check the fields but never press
 * "Comprar recarga".
 */
export class RechargePage {
  static readonly path = '#/Recarga';

  readonly page: Page;
  readonly number: Locator;
  readonly amount: Locator;
  readonly limits: Locator;
  readonly buy: Locator;
  readonly noPaymentMethod: Locator;

  constructor(page: Page) {
    this.page = page;
    this.number = page.getByRole('textbox', { name: 'Digita el número propio o de tercero' });
    this.amount = page.getByRole('textbox', { name: 'Digita un monto' });
    this.limits = page.getByText(/Las recargas tienen un monto mínimo de \$[\d,.]+ y un máximo de \$[\d,.]+/);
    this.buy = page.getByRole('button', { name: 'Comprar recarga' });
    this.noPaymentMethod = page.getByText('No tienes método asignado.');
  }

  /** Quick amount in the dropdown, e.g. "$100". */
  quickAmount(text: string): Locator {
    return this.page.getByText(text, { exact: true });
  }

  /** Minimum and maximum amounts stated on the screen. */
  async limitsStated(): Promise<{ min: number; max: number }> {
    const m = /mínimo de \$([\d,.]+) y un máximo de \$([\d,.]+)/.exec(await this.limits.innerText())!;
    const n = (s: string) => Number(s.replace(/,/g, ''));
    return { min: n(m[1]), max: n(m[2]) };
  }
}
