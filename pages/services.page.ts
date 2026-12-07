import type { BrowserContext, Locator, Page } from '@playwright/test';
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

/**
 * The fault report wizard (#/Creación de Avería), inspected on 7 Dec 2026:
 *
 *   1. Creación de avería: Voz Residencial | Claro tv | Internet (only Voz Residencial works)
 *   2. Elige un servicio: own lines ("Mis servicios") and "Servicios de tercero"
 *      ("Reportar servicio de tercero" asks for the third-party number)
 *   3. Tipos de averías: six faults and "Servicios opcionales" (Buzón de voz, ...)
 *   4. Technician visit warning (RD$1,180.00 charge if the fault is not Claro's): Si / No
 *   5. Número(s) de contacto: 1 to 3 contact numbers and a description
 *   6. Resumen: service, fault and contact, with "Confirmar"
 *
 * "Confirmar" creates the report: the tests NEVER press it, and guardFaults()
 * answers locally any request that would send something to the outage or
 * order APIs. Every step has a back link "arrow_back <step title>".
 */
export class FaultWizard {
  static readonly faultTypes = [
    'Cable en el suelo o cortado',
    'Línea no tiene tono',
    'No puedo escuchar/no me escuchan',
    'Las llamadas solo entran no salen',
    'Ruido/cruce de líneas /se cortan las llamadas',
    'No entran las llamadas',
  ];
  static readonly optionalServices = [
    'Conoce quién llama', 'Desvío llamada', 'Doble línea', 'Llamada en Conferencia', 'Marcado Abreviado',
    'Pin Acceso 0 y 1', 'Remarcado Automático', 'Retorno Llamadas', 'Teléfono Privado', 'Buzón de voz',
  ];
  static readonly voicemailFaults = [
    'Clave no funciona', 'Da tono sin mensajes', 'Llamada despertadora no funciona',
    'No tiene opción para dejar mensajes', 'Sale mensaje de grabación erróneo', 'Tiene mensaje sin tono',
  ];

  readonly page: Page;
  readonly faults: FaultsPage;
  /** Back link of the current step. */
  readonly back: Locator;
  readonly ownLine: Locator;
  readonly thirdPartyReport: Locator;
  readonly thirdPartyNumber: Locator;
  readonly visitWarning: Locator;
  readonly visitCharge: Locator;
  readonly yes: Locator;
  readonly no: Locator;
  readonly contact: Locator;
  readonly extraContacts: Locator;
  readonly addContact: Locator;
  readonly removeContact: Locator;
  readonly description: Locator;
  readonly next: Locator;
  readonly confirm: Locator;
  readonly required: Locator;
  readonly invalid: Locator;

  constructor(page: Page) {
    this.page = page;
    this.faults = new FaultsPage(page);
    this.back = page.getByRole('link', { name: /^arrow_back / });
    this.ownLine = page.getByRole('heading', { name: 'Voz Residencial', level: 4 }).first();
    this.thirdPartyReport = page.getByText('Reportar servicio de tercero', { exact: true });
    this.thirdPartyNumber = page.getByRole('textbox', { name: 'Digita el número del tercero' });
    this.visitWarning = page.getByText('Este reporte conlleva visita de un técnico', { exact: true });
    this.visitCharge = page.getByText(/se generará un cargo de RD\$1,180\.00 \(impuestos incluidos\)/);
    this.yes = page.getByRole('button', { name: 'Si', exact: true });
    this.no = page.getByRole('button', { name: 'No', exact: true });
    this.contact = page.getByRole('textbox', { name: 'Digita un número de contacto' });
    this.extraContacts = page.getByRole('textbox', { name: 'Número de contacto adicional (Opcional)' });
    this.addContact = page.getByText('+ Agregar otro número de contacto', { exact: true });
    this.removeContact = page.getByRole('button', { name: 'Eliminar campo' });
    this.description = page.getByRole('textbox', { name: 'Comparte el problema que estás percibiendo' });
    this.next = page.getByRole('button', { name: 'Siguiente', exact: true });
    this.confirm = page.getByRole('button', { name: 'Confirmar', exact: true });
    this.required = page.getByText('Este campo es requerido.', { exact: true });
    this.invalid = page.getByText('Número inválido.', { exact: true });
  }

  /** Title of the current step. */
  step(title: string): Locator {
    return this.page.getByRole('heading', { name: title, exact: true, level: 2 });
  }

  /** A choice of a list step (service, fault type, optional service). */
  choice(text: string): Locator {
    return this.page.getByText(text, { exact: true });
  }

  /** From "Averías" to the service step of Voz Residencial. */
  async toServices(): Promise<void> {
    await this.faults.create.click();
    await this.choice('Voz Residencial').click();
    await this.step('Elige un servicio').waitFor();
  }

  /** From "Averías" to the fault types of the own Voz Residencial line. */
  async toFaultTypes(): Promise<void> {
    await this.toServices();
    await this.ownLine.click();
    await this.step('Tipos de averías').waitFor();
  }

  /** From "Averías" to the contact step of a fault type (answering "Si" to the visit warning). */
  async toContact(fault = FaultWizard.faultTypes[0]): Promise<void> {
    await this.toFaultTypes();
    await this.choice(fault).click();
    await this.yes.click();
    await this.step('Número(s) de contacto').waitFor();
  }
}

/**
 * Safety net for the fault report tests: any request other than GET to the
 * outage or order APIs is answered locally and recorded. The tests check the
 * list stays empty: no fault report is ever created.
 */
export async function guardFaults(context: BrowserContext): Promise<string[]> {
  const sent: string[] = [];
  await context.route(/\/services\/(mcpoutage|mcporder)\//, (route) => {
    const r = route.request();
    if (r.method() === 'GET') return route.continue();
    sent.push(`${r.method()} ${new URL(r.url()).pathname}`);
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return sent;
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
