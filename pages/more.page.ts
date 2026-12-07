import type { Locator, Page } from '@playwright/test';

/**
 * Package list of "Comprar Internet" (#/Seleccion-Paquetes/...): after the
 * package type, each package shows "<size> - <days> dias $<price>" with a
 * radio. The tests stop before "Confirmación": nothing is bought.
 */
export class PackagesPage {
  readonly page: Page;
  readonly radios: Locator;
  readonly next: Locator;
  readonly back: Locator;
  readonly cancel: Locator;
  readonly validityNote: Locator;

  constructor(page: Page) {
    this.page = page;
    this.radios = page.getByRole('radio');
    this.next = page.getByRole('button', { name: 'Siguiente' });
    this.back = page.getByRole('button', { name: 'Atrás' });
    this.cancel = page.getByRole('button', { name: 'Cancelar' });
    this.validityNote = page.getByText(/La vigencia de tu paquete se mantendrá/);
  }

  /** Packages offered: size, days and price as shown. */
  async packages(): Promise<{ size: string; days: number; price: string }[]> {
    const text = (await this.page.locator('body').innerText()).replace(/\s+/g, ' ');
    return [...text.matchAll(/(\d+(?:\.\d+)?\s?(?:MB|GB))\s*-\s*(\d+)\s*d[ií]as\s*(\$[\d,]+\.\d{2})/gi)].map((m) => ({
      size: m[1],
      days: Number(m[2]),
      price: m[3],
    }));
  }
}

/** Card selection used as payment method (#/Cambiar-Metodo-Pago). "Seleccionar tarjeta" is never pressed. */
export class PaymentMethodPage {
  static readonly url = /#\/Cambiar-Metodo-Pago/;

  readonly page: Page;
  readonly title: Locator;
  readonly cards: Locator;
  readonly radios: Locator;
  readonly choose: Locator;
  readonly add: Locator;
  readonly back: Locator;

  constructor(page: Page) {
    this.page = page;
    this.title = page.getByText('Mis tarjetas', { exact: true });
    this.cards = page.getByText(/••••\s*\d{4}/);
    this.radios = page.getByRole('radio');
    this.choose = page.getByRole('button', { name: 'Seleccionar tarjeta' });
    this.add = page.getByRole('button', { name: '+ Agregar tarjeta' });
    this.back = page.getByRole('button', { name: 'arrow_back' });
    this.editExpired = page.getByRole('link', { name: 'Editar tarjeta' });
  }

  /** "Editar tarjeta": offered next to an expired card instead of a choice. */
  readonly editExpired: Locator;

  /** Text of each card line: "•••• 1111 12/30". */
  async cardLines(): Promise<string[]> {
    return (await this.cards.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  }
}

/** Countries included in the roaming plan (#/Roaming/Lista-Paises). */
export class RoamingCountriesPage {
  static readonly url = /#\/Roaming\/Lista-Paises/;
  static readonly continents = ['África', 'América', 'Asia', 'Europa', 'Oceanía'];

  readonly page: Page;
  readonly search: Locator;
  readonly back: Locator;

  constructor(page: Page) {
    this.page = page;
    this.search = page.getByRole('textbox', { name: 'Buscar por país' });
    this.back = page.getByRole('button', { name: 'arrow_back' });
  }

  continent(name: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${name}\\s*expand_(more|less)$`) });
  }
}
