import type { Locator, Page } from '@playwright/test';
import { NumberPicker } from './history.page';

/**
 * "Roaming" (#/Roaming). Choosing a number shows its roaming settings: two
 * options with a checkbox each. The tests never change a checkbox: that would
 * change the service.
 */
export class RoamingPage {
  static readonly path = '#/Roaming';

  readonly page: Page;
  readonly picker: NumberPicker;
  readonly settingsTitle: Locator;
  readonly options: Locator;
  readonly checkboxes: Locator;
  readonly includedCountries: Locator;
  readonly pricesLink: Locator;
  readonly termsLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.picker = new NumberPicker(page, 'Seleccione o digita un número propio');
    this.settingsTitle = page.getByText('Ajustes Roaming', { exact: true });
    this.options = page.getByText(/^Roaming - /);
    this.checkboxes = page.getByRole('checkbox');
    this.includedCountries = page.getByRole('link', { name: /Países roaming incluidos en mi plan/ });
    this.pricesLink = page.getByRole('link', { name: /Precios y coberturas/ });
    this.termsLink = page.getByRole('link', { name: /Términos y Condiciones/ });
  }
}

/** "Averías" (#/Avería) and its creation page. No fault report is ever sent. */
export class FaultsPage {
  static readonly path = '#/Avería';
  static readonly createUrl = /#\/Creaci(ó|%C3%B3)n(%20| )de(%20| )Aver(í|%C3%AD)a/;

  readonly page: Page;
  readonly heading: Locator;
  readonly create: Locator;
  readonly empty: Locator;
  readonly createHeading: Locator;
  readonly createBack: Locator;
  readonly onlyVoiceNote: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Averías', level: 2 });
    this.create = page.getByRole('button', { name: '+ Crear reporte de avería' });
    this.empty = page.getByText(/no tienes ningún reporte de avería/);
    this.createHeading = page.getByRole('heading', { name: 'Creación de avería', level: 2 });
    this.createBack = page.getByRole('link', { name: /arrow_back Creación de avería/ });
    this.onlyVoiceNote = page.getByText(/solo está disponible la creación de averías de Voz Residencial/);
  }

  serviceType(name: string): Locator {
    return this.page.getByText(name, { exact: true });
  }
}

/** "Comprar Internet" from the side menu (#/Compra-Paquetes): choose a service, then the package type. Nothing is bought. */
export class BuyInternetPage {
  static readonly path = '#/Compra-Paquetes';
  static readonly packagesUrl = /#\/Seleccion-Paquetes\//;

  readonly page: Page;
  readonly radios: Locator;
  readonly selectService: Locator;
  readonly next: Locator;
  readonly cancel: Locator;
  readonly packageTypeText: Locator;

  constructor(page: Page) {
    this.page = page;
    this.radios = page.getByRole('radio');
    this.selectService = page.getByRole('button', { name: 'Seleccionar servicio' });
    this.next = page.getByRole('button', { name: 'Siguiente' });
    this.cancel = page.getByRole('button', { name: 'Cancelar' });
    this.packageTypeText = page.getByText('Elige un tipo de paquete');
  }
}

/** "Servicios de tercero" (#/Servicios-Terceros) and its add form. Nothing is added. */
export class ThirdPartyPage {
  static readonly path = '#/Servicios-Terceros';
  static readonly addUrl = /#\/Agregar-Servicios-Terceros/;

  readonly page: Page;
  readonly add: Locator;
  readonly rows: Locator;
  readonly addNumber: Locator;
  readonly idCard: Locator;
  readonly passport: Locator;
  readonly addDocument: Locator;
  readonly addSubmit: Locator;
  readonly back: Locator;

  constructor(page: Page) {
    this.page = page;
    this.add = page.getByRole('button', { name: '+ Agregar servicios' });
    // Each line: "Tercero (809) 236-1898 Fecha límite de pago <date> Total a pagar <amount>".
    this.rows = page.locator('div').filter({ hasText: /Fecha límite de pago/ }).filter({ has: page.getByRole('button', { name: 'more_vert' }) });
    this.addNumber = page.getByRole('textbox', { name: 'Número de servicio' });
    this.idCard = page.getByRole('radio', { name: 'Cédula' });
    this.passport = page.getByRole('radio', { name: 'Pasaporte' });
    this.addDocument = page.getByRole('textbox', { name: 'Digita el documento' });
    this.addSubmit = page.getByRole('button', { name: '+ Agregar servicio' });
    this.back = page.getByRole('button', { name: 'arrow_back' });
  }

  /** Text of each third-party line (the deepest block per line). */
  async lineTexts(): Promise<string[]> {
    const all = await this.rows.evaluateAll((els) =>
      els.filter((e) => !els.some((o) => o !== e && e.contains(o))).map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()),
    );
    return all;
  }
}
