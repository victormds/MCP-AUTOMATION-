import type { Locator, Page } from '@playwright/test';
import { DocumentFormPage } from './sso.page';

/**
 * Registration of the Claro SSO, after "Regístrate" on the login page:
 *
 *   1. Documento   (account/register/document-validate) cédula or passport
 *   2. Correo      email, then the 6-digit code sent to it
 *   3. Datos       username, password, confirmation, promotions
 *   (Servicios)    only when the document has several kinds of service
 *   4. Validación  depends on the service: mobile number + SMS code,
 *                  amount of the last bill, SIM card number...
 *   5. Fin         (account/register/finish) success or failure
 */
export class RegisterPage {
  static readonly stepsUrl = /\/account\/register\/steps/;
  static readonly finishUrl = /\/account\/register\/finish/;

  readonly page: Page;
  readonly documentForm: DocumentFormPage;
  readonly email: Locator;
  readonly codeBoxes: Locator;
  readonly confirm: Locator;
  readonly username: Locator;
  readonly password: Locator;
  readonly confirmPassword: Locator;
  readonly promotions: Locator;
  readonly terms: Locator;
  readonly phone: Locator;
  readonly sendSms: Locator;
  readonly invoice: Locator;
  readonly next: Locator;
  readonly finish: Locator;
  readonly back: Locator;
  readonly cancel: Locator;
  readonly stepper: Locator;
  readonly errorText: Locator;

  constructor(page: Page) {
    this.page = page;
    this.documentForm = new DocumentFormPage(page);
    this.email = page.getByRole('textbox', { name: 'Digita el correo' });
    this.codeBoxes = page.locator('input[id^="ib-index-"]:visible');
    this.confirm = page.getByRole('button', { name: 'Confirmar' });
    this.username = page.getByRole('textbox', { name: 'Digita tu usuario' });
    this.password = page.locator('input[type="password"]:visible').nth(0);
    this.confirmPassword = page.locator('input[type="password"]:visible').nth(1);
    this.promotions = page.locator('input[formcontrolname="activePromotions"]');
    this.terms = page.getByRole('link', { name: /Términos y Condiciones/ });
    this.phone = page.locator('#smsInput');
    this.sendSms = page.getByRole('button', { name: 'Enviar', exact: true });
    this.invoice = page.locator('#invoiceAmount');
    this.next = page.getByRole('button', { name: 'Siguiente' });
    this.finish = page.getByRole('button', { name: 'Finalizar' });
    this.back = page.getByRole('button', { name: 'Atrás' });
    this.cancel = page.getByRole('button', { name: 'Cancelar' });
    this.stepper = page.locator('body');
    this.errorText = page.locator('.wrong-value-text:visible, .message.alert:visible, .text-error:visible');
  }

  /** Step 1: the document and "Enviar solicitud". */
  async sendDocument(value: string, passport = false): Promise<void> {
    if (passport) await this.documentForm.passport.check();
    await this.documentForm.type(value);
    await this.documentForm.send.click();
  }

  /** Types a 6-digit code in the boxes (email or SMS). */
  async typeCode(code: string): Promise<void> {
    await this.codeBoxes.first().waitFor();
    await this.codeBoxes.first().click();
    await this.page.keyboard.type(code, { delay: 40 });
  }

  /** Step 2: email, its code and "Confirmar". */
  async confirmEmail(email: string, code: string): Promise<void> {
    await this.email.pressSequentially(email, { delay: 15 });
    await this.next.click();
    await this.typeCode(code);
    await this.confirm.click();
  }

  /** Step 3: username, password and its confirmation (not sent until "Siguiente"). */
  async fillProfile(username: string, password: string, confirmation = password): Promise<void> {
    await this.username.waitFor();
    await this.username.pressSequentially(username, { delay: 15 });
    await this.password.pressSequentially(password, { delay: 15 });
    await this.confirmPassword.pressSequentially(confirmation, { delay: 15 });
  }

  /** Validation of a mobile line: number, "Enviar", the SMS code. */
  async validateBySms(phone: string, code: string): Promise<void> {
    await this.phone.pressSequentially(phone, { delay: 15 });
    await this.sendSms.click();
    await this.typeCode(code);
  }

  /** Text of the page without extra spaces. */
  async text(): Promise<string> {
    return (await this.page.locator('body').innerText()).replace(/\s+/g, ' ');
  }
}
