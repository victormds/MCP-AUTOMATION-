import { type Locator, type Page } from '@playwright/test';
import { APP_URL, escapeRegExp } from '../utils/env';

/**
 * Device validation page ("Validación de dispositivo", APP_URL/#/Validacion-Dispositivo).
 *
 * Mi Claro shows it after login on a browser it does not trust yet. It has
 * three steps:
 *   1. Service validation: choose the service type ("Móvil" / "Multiplan").
 *   2. Identity validation: choose the line that receives an SMS code.
 *      Numbers are shown masked, e.g. 8099131515 -> "(**9) 913-1***".
 *   3. Type the SMS code. A person has to do this step: the tests never read
 *      or bypass the code.
 *
 * The radio buttons have no accessible name, so options are clicked by their text.
 */
export class DeviceValidationPage {
  static readonly url = new RegExp(`^${escapeRegExp(APP_URL)}.*#/Validacion-Dispositivo`);

  readonly page: Page;
  readonly serviceTypeText: Locator;
  readonly selectServiceTypeButton: Locator;
  readonly identityText: Locator;
  readonly sendCodeButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.serviceTypeText = page.getByText('Elige un tipo de servicio para realizar la validación');
    this.selectServiceTypeButton = page.getByRole('button', { name: 'Seleccionar', exact: true });
    this.identityText = page.getByText('Selecciona el servicio donde deseas recibir el código SMS');
    this.sendCodeButton = page.getByRole('button', { name: 'Seleccionar servicio' });
  }

  /** Masked form Mi Claro uses for a 10-digit number: 8099131515 -> "(**9) 913-1***". */
  static maskPhone(phone: string): string {
    const d = phone.replace(/\D/g, '');
    if (d.length !== 10) throw new Error('CLARO_PHONE must have 10 digits, e.g. 8091234567');
    return `(**${d[2]}) ${d.slice(3, 6)}-${d[6]}***`;
  }

  async chooseServiceType(type: 'Móvil' | 'Multiplan'): Promise<void> {
    await this.page.getByText(type, { exact: true }).click();
    await this.selectServiceTypeButton.click();
  }

  /** Chooses the line that will receive the SMS and sends the code to it. */
  async sendCodeTo(phone: string): Promise<void> {
    await this.identityText.waitFor();
    await this.page.getByText(DeviceValidationPage.maskPhone(phone), { exact: true }).click();
    await this.sendCodeButton.click();
  }
}
