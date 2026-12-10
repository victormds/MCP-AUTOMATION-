import type { Locator, Page } from '@playwright/test';

/**
 * Number picker of the Consultas screens: a textbox that opens a list of the
 * account's numbers ("(809) 555-0101").
 */
export class NumberPicker {
  readonly page: Page;
  readonly input: Locator;
  /** Numbers offered in the open list. */
  readonly options: Locator;

  constructor(page: Page, placeholder: string) {
    this.page = page;
    this.input = page.getByRole('textbox', { name: placeholder });
    this.options = page.getByText(/^\s*\(\d{3}\) \d{3}-\d{4}\s*$/);
  }

  /**
   * The options stay in the DOM (and count as visible) while the list is
   * closed, covered by the page: always open the list with a click first.
   */
  async open(): Promise<void> {
    await this.input.click();
    await this.options.first().waitFor();
  }

  /** Numbers offered, as shown. Leaves the list closed. */
  async offered(): Promise<string[]> {
    await this.open();
    const list = [...new Set((await this.options.allInnerTexts()).map((t) => t.trim()))];
    await this.page.keyboard.press('Escape');
    await this.input.blur();
    return list;
  }

  async choose(display: string): Promise<void> {
    await this.open();
    const option = this.options.filter({ hasText: display }).first();
    // If the click on the input closed an already open list, open it again.
    const clicked = await option.click({ timeout: 5_000 }).then(() => true, () => false);
    if (!clicked) {
      await this.input.click();
      await option.click();
    }
  }
}

/** "Historial de factura" (#/Historial-facturas): one block per billed service with its invoices. */
export class InvoicesPage {
  static readonly path = '#/Historial-facturas';

  readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }

  /** Block of a service: the deepest element holding its number and a download button. */
  block(display: string): Locator {
    return this.page
      .locator('div')
      .filter({ has: this.page.getByText(display, { exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: 'get_app' }) })
      .last();
  }

  /** Invoices of a block: date as shown ("22 de Noviembre 2026") and amount ("$938.94"). */
  async invoices(display: string): Promise<{ day: number; month: string; year: number; amount: string }[]> {
    const text = (await this.block(display).innerText()).replace(/\s+/g, ' ');
    return [...text.matchAll(/(\d{1,2}) de ([A-Za-zÁÉÍÓÚáéíóú]+) (\d{4})\s*(\$[\d,]+\.\d{2})/g)].map((m) => ({
      day: Number(m[1]),
      month: m[2],
      year: Number(m[3]),
      amount: m[4],
    }));
  }

  downloadButtons(display: string): Locator {
    return this.block(display).getByRole('button', { name: 'get_app' });
  }
}

/** "Historial de pagos" (#/Historial-pagos). */
export class PaymentHistoryPage {
  static readonly path = '#/Historial-pagos';

  readonly page: Page;
  readonly picker: NumberPicker;
  readonly noPayments: Locator;

  constructor(page: Page) {
    this.page = page;
    this.picker = new NumberPicker(page, 'Digita un número');
    // Shown twice (mobile and desktop copies): take the visible one.
    this.noPayments = page.getByText(/no ha recibido pagos en los últimos \d+ meses/).filter({ visible: true }).first();
  }
}

/** "Historial de llamadas salientes" (#/Historial-llamadas). */
export class CallHistoryPage {
  static readonly path = '#/Historial-llamadas';

  readonly page: Page;
  readonly picker: NumberPicker;
  readonly helpTitle: Locator;
  readonly helpClose: Locator;
  /** Postpaid: billing periods of the last invoices. */
  readonly period: Locator;
  readonly periodOptions: Locator;
  /** Prepaid / Control: date range (labels "Elige fecha inicial / final", fields "Seleccionar fecha"). */
  readonly startLabel: Locator;
  readonly endLabel: Locator;
  readonly dateFields: Locator;

  constructor(page: Page) {
    this.page = page;
    this.picker = new NumberPicker(page, 'Digita un número');
    this.helpTitle = page.getByText('Servicios Fijos y Móviles Postpago', { exact: true });
    // The "close" of the help panel (other "close" buttons clear the pickers).
    this.helpClose = page
      .locator('div')
      .filter({ has: this.helpTitle })
      .filter({ has: page.getByRole('button', { name: 'close' }) })
      .last()
      .getByRole('button', { name: 'close' })
      .first();
    this.period = page.getByRole('textbox', { name: 'Elige un periodo' });
    this.periodOptions = page.getByText(/^\s*\d{1,2}\/[a-z]{3,5}\.?\/\d{4}\s*$/);
    this.startLabel = page.getByText('Elige fecha inicial', { exact: true });
    this.endLabel = page.getByText('Elige fecha final', { exact: true });
    this.dateFields = page.getByRole('textbox', { name: 'Seleccionar fecha' });
  }
}
