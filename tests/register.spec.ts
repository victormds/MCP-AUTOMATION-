import { expect } from '@playwright/test';
import { test } from '../fixtures/evidence';
import { LoginPage } from '../pages/login.page';
import { RegisterPage } from '../pages/register.page';
import { FAKE, RegisterApi, type RegisterScenario } from '../fixtures/register-mock';
import { PAGE_LOAD_TIMEOUT } from '../utils/env';
import { defect, simulated } from '../utils/results';
import { tagsFor } from '../utils/tags';

// Registration ("Regístrate" on the login page), step by step.
//
// SAFETY: nothing reaches Claro. Every registration API is simulated in the
// browser (fixtures/register-mock.ts) and all data is fictitious: a made-up
// cédula, an example.com email, a reserved 555-01xx number. No account is
// created, no SMS or email is sent, no captcha is solved on the real server.
// Only the real pages and the real username/password rules are used.

const SIMULATED = 'Registration APIs simulated in the browser with fictitious data; nothing is sent to Claro.';

test.describe('Registration - step by step', () => {
  let reg: RegisterPage;
  let api: RegisterApi;

  /** Opens registration from "Regístrate" on the login page, with the given simulated backend. */
  async function start(page: import('@playwright/test').Page, scenario: RegisterScenario = {}) {
    simulated(SIMULATED);
    api = new RegisterApi(page, scenario);
    await api.install();
    const login = new LoginPage(page);
    await login.goto();
    await login.registerLink.click();
    await page.waitForURL(/\/account\/register\/document-validate/, { timeout: PAGE_LOAD_TIMEOUT });
    reg = new RegisterPage(page);
    await reg.documentForm.document.waitFor({ timeout: PAGE_LOAD_TIMEOUT });
  }

  /** Document, email and profile: the common part of every complete registration. */
  async function upToValidation() {
    await reg.sendDocument(FAKE.cedula);
    await reg.page.waitForURL(RegisterPage.stepsUrl, { timeout: PAGE_LOAD_TIMEOUT });
    await reg.confirmEmail(FAKE.email, FAKE.emailCode);
    await reg.fillProfile(FAKE.username, FAKE.password);
    await reg.next.click();
  }

  // Nothing outside the simulated API may have been attempted.
  test.afterEach(async () => {
    expect(api?.unexpected ?? [], 'no other request to the SSO services').toEqual([]);
  });

  test('REG-001 - Registration with a mobile line: document, email, profile, SMS and success', tagsFor('REG-001'), async ({ page }) => {
    await start(page);

    await test.step('1. Document: cédula and "Enviar solicitud"', async () => {
      await reg.documentForm.type(FAKE.cedula);
      await expect(reg.documentForm.document).toHaveValue(FAKE.cedulaShown);
      await reg.documentForm.send.click();
      await page.waitForURL(RegisterPage.stepsUrl, { timeout: PAGE_LOAD_TIMEOUT });
      expect(api.last('document-status')?.query).toMatchObject({ documentNumber: FAKE.cedula });
    });

    await test.step('2. Email: address and the 6-digit code', async () => {
      await reg.email.pressSequentially(FAKE.email, { delay: 15 });
      await reg.next.click();
      await expect(page.getByText(/código de 6 digitos para confirmar al correo/)).toBeVisible();
      await expect(page.getByRole('heading', { name: FAKE.email })).toBeVisible();
      await expect(reg.codeBoxes).toHaveCount(6);
      expect(api.last('send-email-token')?.body).toMatchObject({ email: FAKE.email });
      await reg.typeCode(FAKE.emailCode);
      await reg.confirm.click();
    });

    await test.step('3. Profile: username, password, promotions and terms', async () => {
      await reg.fillProfile(FAKE.username, FAKE.password);
      await expect(reg.terms).toBeVisible();
      await expect(reg.next).toBeEnabled();
      await reg.next.click();
    });

    await test.step('4. Validation: mobile number and SMS code', async () => {
      await reg.phone.pressSequentially(FAKE.phone, { delay: 15 });
      await expect(reg.phone).toHaveValue(FAKE.phoneShown);
      await reg.sendSms.click();
      await expect(page.getByText(/Te hemos enviado un código/)).toBeVisible();
      await expect(page.getByText(FAKE.phoneShown).first()).toBeVisible();
      await reg.typeCode(FAKE.smsCode);
      await reg.finish.click();
    });

    await test.step('5. Success', async () => {
      await page.waitForURL(RegisterPage.finishUrl, { timeout: PAGE_LOAD_TIMEOUT });
      await expect(page.getByRole('heading', { name: 'Registro exitoso' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ir a inicio' })).toBeVisible();
      const created = api.last('create-user')?.body;
      expect(created, 'the account data sent at the end').toMatchObject({
        username: FAKE.username,
        password: FAKE.password,
        email: FAKE.email,
        documentNumber: FAKE.cedula,
        documentType: 'CE',
        creationSource: 'MICLARO_WEB',
      });
      if (/contarseña/.test(await reg.text())) defect('D-25');
    });
  });

  test('REG-002 - Document with several kinds of service: the "Servicios" step and validation by last bill', tagsFor('REG-002'), async ({ page }) => {
    await start(page, {
      services: [
        { subscriptionTypeSubcategory: 'MOVIL', serviceTypeName: 'Móvil' },
        { subscriptionTypeSubcategory: 'FIJO', serviceTypeName: 'Residencial' },
      ],
    });
    await upToValidation();
    await expect(page.getByText(/Servicios/).first(), 'a step to choose the service').toBeVisible();
    await page.getByText('Residencial').first().click();
    await reg.next.click();
    await reg.invoice.waitFor({ timeout: PAGE_LOAD_TIMEOUT });
    await reg.invoice.pressSequentially(FAKE.invoice, { delay: 15 });
    await reg.finish.click();
    await page.waitForURL(RegisterPage.finishUrl, { timeout: PAGE_LOAD_TIMEOUT });
    await expect(page.getByRole('heading', { name: 'Registro exitoso' })).toBeVisible();
    expect(api.last('validate-by-invoice')?.query).toMatchObject({ documentNumber: FAKE.cedula });
  });

  test('REG-003 - A document already registered offers to recover the access', tagsFor('REG-003'), async ({ page }) => {
    await start(page, { document: { documentAvailable: false, validDocument: true, containsServices: true } });
    await reg.sendDocument(FAKE.cedula);
    await expect(page.getByText('Este documento ya está registrado.')).toBeVisible();
    await expect(page.getByText(/Deseas recuperar el acceso/)).toBeVisible();
    await expect(page, 'stays on the document step').toHaveURL(/document-validate/);
  });

  test('REG-004 - An invalid document is rejected', tagsFor('REG-004'), async ({ page }) => {
    await start(page, { document: { documentAvailable: true, validDocument: false, containsServices: false } });
    await reg.sendDocument(FAKE.cedula);
    await expect(page.getByText('Documento inválido.')).toBeVisible();
    await expect(page).toHaveURL(/document-validate/);
  });

  test('REG-005 - A passport without Claro services is offered to buy one', tagsFor('REG-005'), async ({ page }) => {
    await start(page, { document: { documentAvailable: true, validDocument: true, containsServices: false, documentType: 'PS' } });
    await reg.sendDocument(FAKE.passport, true);
    await expect(page.getByText(/Deseas adquirir un servicio/)).toBeVisible();
    await expect(page).toHaveURL(/document-validate/);
  });

  test('REG-006 - A wrong email code is rejected and the right one lets you go on', tagsFor('REG-006'), async ({ page }) => {
    await start(page, { emailCode: 'wrong' });
    await reg.sendDocument(FAKE.cedula);
    await page.waitForURL(RegisterPage.stepsUrl, { timeout: PAGE_LOAD_TIMEOUT });
    await reg.confirmEmail(FAKE.email, '000000');
    await expect(reg.username, 'does not go on to the profile').toBeHidden();
    await expect(reg.codeBoxes.first(), 'the code is marked as wrong').toHaveClass(/wrong-value/);
    await expect(reg.confirm).toBeDisabled();
    api.set({ emailCode: 'ok' });
    await reg.typeCode(FAKE.emailCode);
    await expect(reg.confirm).toBeEnabled();
    await reg.confirm.click();
    await expect(reg.username).toBeVisible();
  });

  test('REG-007 - Profile: the real username and password rules', tagsFor('REG-007'), async ({ page }) => {
    await start(page);
    await reg.sendDocument(FAKE.cedula);
    await page.waitForURL(RegisterPage.stepsUrl, { timeout: PAGE_LOAD_TIMEOUT });
    await reg.confirmEmail(FAKE.email, FAKE.emailCode);

    await reg.fillProfile('QA Registro', 'corta', 'otra');
    await expect(reg.next, 'invalid data cannot go on').toBeDisabled();
    const text = await reg.text();
    expect(text).toMatch(/No contiene mayúsculas/);
    expect(text).toMatch(/No contiene espacios ni guiones/);
    expect(text).toMatch(/Contiene de 8 a 30 caracteres/);

    await reg.username.clear();
    await reg.password.clear();
    await reg.confirmPassword.clear();
    await reg.fillProfile(FAKE.username, FAKE.password, `${FAKE.password}9`);
    // The match is checked on "Siguiente": the error shows and nothing is sent.
    await reg.next.click();
    await expect(page.getByText('Contraseñas no coinciden')).toBeVisible();
    await expect(reg.username, 'stays on the profile').toBeVisible();
    await expect(reg.next).toBeDisabled();
    expect(api.last('input-rule/validate'), 'the data is not sent for checking').toBeUndefined();

    await reg.confirmPassword.clear();
    await reg.confirmPassword.pressSequentially(FAKE.password, { delay: 15 });
    await expect(reg.next, 'valid data can go on').toBeEnabled();
    expect(api.last('create-user'), 'nothing is created yet').toBeUndefined();
  });

  test('REG-008 - A wrong SMS code is rejected', tagsFor('REG-008'), async ({ page }) => {
    await start(page, { smsCode: 'wrong' });
    await upToValidation();
    await reg.validateBySms(FAKE.phone, '000000');
    await reg.finish.click();
    await expect(page.getByText('Código incorrecto, te quedan 2 intentos')).toBeVisible();
    await expect(reg.codeBoxes.first(), 'the code is marked as wrong').toHaveClass(/wrong-value/);
    await expect(page).not.toHaveURL(RegisterPage.finishUrl);
    expect(api.last('create-user'), 'no account without a valid code').toBeUndefined();
  });

  test('REG-009 - If the account cannot be created the user is told to start again', tagsFor('REG-009'), async ({ page }) => {
    await start(page, { createUser: 'fail' });
    await upToValidation();
    await reg.validateBySms(FAKE.phone, FAKE.smsCode);
    await reg.finish.click();
    await page.waitForURL(RegisterPage.finishUrl, { timeout: PAGE_LOAD_TIMEOUT });
    await expect(page.getByRole('heading', { name: 'Registro exitoso' })).toBeHidden();
    await expect(page.getByText(/No fue posible completar tu registro/)).toBeVisible();
  });
});
