import type { Locator, Page } from '@playwright/test';

/**
 * "Mis Tarjetas" (#/Mis-tarjetas), opened from the user menu.
 * Lists the saved cards masked ("•••• 4970 09/33"), each with an options
 * button (more_vert: Editar, Eliminar). "+ Agregar tarjeta" opens the card
 * registration of the external payments portal (pagos.claro.com.do).
 * The tests never edit, delete or add a card.
 */
export class CardsPage {
  static readonly url = /#\/Mis-tarjetas/;
  static readonly title = 'Mis tarjetas - Mi Claro';

  readonly page: Page;
  readonly heading: Locator;
  readonly addButton: Locator;
  readonly cards: Locator;
  readonly optionsButtons: Locator;
  readonly editOption: Locator;
  readonly deleteOption: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByText('Administrar tarjetas', { exact: true });
    this.addButton = page.getByRole('button', { name: '+ Agregar tarjeta' });
    this.cards = page.getByText(/••••\s*\d{4}/);
    this.optionsButtons = page.getByRole('button', { name: 'more_vert' });
    this.editOption = page.getByRole('button', { name: 'Editar', exact: true });
    this.deleteOption = page.getByRole('button', { name: 'Eliminar', exact: true });
  }
}

/** Card registration form of the external payments portal. Nothing is typed or sent. */
export class CardRegistrationPage {
  static readonly url = /^https:\/\/pagos\.claro\.com\.do\/registrotc\//;

  readonly page: Page;
  readonly cardNumber: Locator;
  readonly expiry: Locator;
  readonly cvv: Locator;
  readonly document: Locator;
  readonly submit: Locator;

  constructor(page: Page) {
    this.page = page;
    this.cardNumber = page.getByRole('textbox', { name: 'Digita tu número de tarjeta' });
    this.expiry = page.getByRole('textbox', { name: 'MM/AA' });
    this.cvv = page.getByRole('textbox', { name: '123' });
    this.document = page.getByRole('textbox', { name: 'Digita el documento' });
    this.submit = page.getByRole('button', { name: 'Agregar tarjeta', exact: true });
  }
}
