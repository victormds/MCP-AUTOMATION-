import type { Locator, Page } from '@playwright/test';

/**
 * "Pagos" (#/Pagos), a full-screen flow. Tabs "Mis servicios" and "Servicios
 * de Tercero" list what is pending; each line has a checkbox. The summary on
 * the right shows "Seleccionados" ("Servicios de terceros 1 de 1"), the
 * payment method ("•••• 4970") and "Total a pagar". The tests select and
 * unselect lines only: "Pagar" is never pressed.
 */
export class PaymentsPage {
  static readonly path = '#/Pagos';

  readonly page: Page;
  readonly ownTab: Locator;
  readonly thirdPartyTab: Locator;
  readonly panel: Locator;
  readonly summary: Locator;
  readonly selectAll: Locator;
  readonly unselectAll: Locator;
  readonly payLink: Locator;
  readonly noOwnPending: Locator;

  constructor(page: Page) {
    this.page = page;
    this.ownTab = page.getByRole('tab', { name: 'Mis servicios' });
    this.thirdPartyTab = page.getByRole('tab', { name: 'Servicios de Tercero' });
    this.panel = page.getByRole('tabpanel');
    // Deepest block holding both summary parts. With lines pending it says
    // "Seleccionados"; when the account owes nothing, "Sin servicios" instead.
    this.summary = page
      .locator('div')
      .filter({ has: PaymentsPage.selectionState(page) })
      .filter({ has: page.getByRole('heading', { name: 'Método de pago', level: 5 }) })
      .last();
    this.selectAll = page.getByRole('button', { name: 'Seleccionar todo' });
    this.unselectAll = page.getByRole('button', { name: 'Deseleccionar todo' });
    this.payLink = page.getByRole('link', { name: 'Pagar', exact: true });
    this.noOwnPending = page.getByText('No tienes servicios propios pendientes de pago.').filter({ visible: true }).first();
  }

  /** Top of the summary: "Seleccionados" with lines pending, "Sin servicios" when nothing is owed. */
  static selectionState(page: Page): Locator {
    return page.getByRole('heading', { name: 'Seleccionados', level: 5 }).or(page.getByText('Sin servicios', { exact: true }));
  }

  get checkboxes(): Locator {
    return this.panel.getByRole('checkbox');
  }

  /** "Total a pagar" of the summary, e.g. "$2,851.54". */
  async total(): Promise<string> {
    const text = (await this.summary.innerText()).replace(/\s+/g, ' ');
    return /Total a pagar\s*(\$[\d,]+\.\d{2})/.exec(text)?.[1] ?? '';
  }

  /** "Servicios de terceros N de M" of the summary. */
  async selectedCount(): Promise<{ selected: number; of: number } | null> {
    const m = /(\d+)\s*de\s*(\d+)/.exec((await this.summary.innerText()).replace(/\s+/g, ' '));
    return m ? { selected: Number(m[1]), of: Number(m[2]) } : null;
  }

  /** Last 4 digits of the payment method shown in the summary. */
  async paymentMethodLast4(): Promise<string> {
    return /••••\s*(\d{4})/.exec(await this.summary.innerText())?.[1] ?? '';
  }

  /** Amounts ("Total a pagar $x") of the lines in the open tab. */
  async lineAmounts(): Promise<string[]> {
    const text = (await this.panel.innerText()).replace(/\s+/g, ' ');
    return [...text.matchAll(/Total a pagar\s*(\$[\d,]+\.\d{2})/g)].map((m) => m[1]);
  }
}
