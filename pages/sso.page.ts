import type { Locator, Page } from '@playwright/test';

/**
 * Document forms of the Claro SSO: account recovery
 * (/account/access-recovery/init) and registration
 * (/account/register/document-validate). Both ask for a "Cédula" (default)
 * or a passport number and have "Enviar solicitud".
 *
 * The tests only check the field validation: "Enviar solicitud" is never
 * pressed (a made-up cédula could belong to a real person).
 */
export class DocumentFormPage {
  static readonly recoveryUrl = /\/account\/access-recovery\//;
  static readonly registerUrl = /\/account\/register\//;

  readonly page: Page;
  readonly idCard: Locator;
  readonly passport: Locator;
  readonly document: Locator;
  readonly send: Locator;
  readonly back: Locator;

  constructor(page: Page) {
    this.page = page;
    this.idCard = page.getByRole('radio', { name: 'Cédula' });
    this.passport = page.getByRole('radio', { name: /Pasaporte/ });
    this.document = page.getByRole('textbox', { name: 'Número de documento' });
    this.send = page.getByRole('button', { name: 'Enviar solicitud' });
    this.back = page.getByRole('button', { name: 'arrow_back' });
  }

  /** Types like a person (the field formats while typing) and leaves the field. */
  async type(value: string): Promise<void> {
    await this.document.fill('');
    await this.document.pressSequentially(value, { delay: 30 });
    await this.document.blur();
  }

  /** The field is marked as wrong (red border). */
  async markedWrong(): Promise<boolean> {
    return /\bwrong-value\b/.test((await this.document.getAttribute('class')) ?? '');
  }
}
