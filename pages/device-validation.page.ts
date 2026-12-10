import { expect, test, type Locator, type Page } from '@playwright/test';
import { APP_URL, escapeRegExp } from '../utils/env';

/**
 * Device validation page ("Validación de dispositivo", APP_URL/#/Validacion-Dispositivo).
 *
 * Mi Claro shows it after login on a browser it does not trust yet. It has
 * three steps:
 *   1. Service validation: choose the service type ("Móvil" / "Multiplan").
 *   2. Identity validation: choose the line that receives an SMS code.
 *      Numbers are shown masked, e.g. 8095550101 -> "(**9) 555-0***".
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

  /** Masked form Mi Claro uses for a 10-digit number: 8095550101 -> "(**9) 555-0***". */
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

  /** Fields of the code step: one field for the whole code, or one per digit. */
  codeFields(): Locator {
    return this.page.locator('input:not([type=hidden]):not([type=radio]):not([type=checkbox])').filter({ visible: true });
  }

  /**
   * Types the SMS code a person read (step 3) and confirms it. Works with one
   * field or one field per digit. The code is put in the fields without
   * appearing in any report step.
   */
  async enterCode(code: string): Promise<void> {
    const fields = this.codeFields();
    await expect(fields.first(), 'the SMS code field').toBeVisible({ timeout: 30_000 });
    const count = await fields.count();
    const perDigit = count > 1 && (await fields.first().getAttribute('maxlength')) === '1';
    await test.step('Type the SMS code (hidden)', async () => {
      if (perDigit) {
        for (let i = 0; i < Math.min(count, code.length); i++) await setHidden(fields.nth(i), code[i]);
      } else {
        await setHidden(fields.first(), code);
      }
    });
    // Some pages confirm on their own once the code is complete.
    const confirm = this.page.getByRole('button', { name: /validar|verificar|confirmar|continuar|enviar|aceptar|ingresar/i }).filter({ visible: true }).first();
    if (await confirm.isVisible() && (await confirm.isEnabled())) await confirm.click();
  }
}

/** Puts a value in a field without the value appearing in any report (as LoginPage does). */
async function setHidden(field: Locator, value: string): Promise<void> {
  await field.click();
  await field.evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, v);
    else input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}
