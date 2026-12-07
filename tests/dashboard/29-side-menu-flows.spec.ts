import { test, expect } from '../../fixtures/mi-claro';
import type { BrowserContext, Page } from '@playwright/test';
import { BuyInternetPage, FaultsPage, FaultWizard, guardFaults } from '../../pages/services.page';
import { CallHistoryPage } from '../../pages/history.page';
import { PackagesPage } from '../../pages/more.page';
import { openScreen, SHOWN_PHONE } from '../../pages/screen';
import { PAGE_LOAD_TIMEOUT } from '../../utils/env';
import { notApplicable, observation } from '../../utils/results';
import { tagsFor } from '../../utils/tags';

// Section 29 - Side menu flows: each option of the side menu used as a
// customer would, step by step.
//
//   - Averías: the whole fault report wizard (service, fault type, technician
//     visit warning, contact numbers, summary) and its validations. The
//     report is NEVER created: "Confirmar" is never pressed and guardFaults()
//     answers locally anything sent to the outage or order APIs; every case
//     checks that nothing was sent.
//   - Consultas: Solicitudes, Equipos en reparación and the outgoing calls
//     query of each billing period.
//   - Comprar Internet: every package type, without buying.
//
// Contact and third-party numbers are made up (809-555-01xx, a range that is
// not assigned to customers).

const FAKE_CONTACT = '8095550100';
const FAKE_CONTACT_2 = '8095550101';
const FAKE_CONTACT_3 = '8095550102';
const DESCRIPTION = 'Prueba automatizada - no procesar';
const FAULTS_HOME = /#\/Aver(í|%C3%AD)a$/;

/** Opens "Averías" with the outage guard on; returns the wizard and the list of what was sent. */
async function startFaults(page: Page, context: BrowserContext) {
  const sent = await guardFaults(context);
  await openScreen(page, FaultsPage.path);
  const w = new FaultWizard(page);
  await expect(w.faults.create).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  return { w, sent };
}

const nothingSent = (sent: string[]) => expect(sent, 'nothing sent to the outage or order APIs').toEqual([]);

test.describe('29. Side menu flows', () => {
  test.describe('Averías: fault report wizard (never confirmed)', () => {
    test('TC-221 - The service step lists the own and the third-party Voz Residencial lines', tagsFor('TC-221'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toServices();
      await expect(page.getByText('Puedes seleccionar un servicio propio o de tercero para crear el reporte de avería.')).toBeVisible();
      await expect(page.getByText('Mis servicios', { exact: true }).last()).toBeVisible();
      await expect(page.getByText('Servicios de tercero', { exact: true }).last()).toBeVisible();
      await expect(w.ownLine).toBeVisible();
      await expect(w.thirdPartyReport).toBeVisible();
      // Each line shows its number.
      const lines = page.getByRole('heading', { name: 'Voz Residencial', level: 4 });
      expect(await lines.count(), 'at least the own line').toBeGreaterThan(0);
      const numbers = (await page.locator('p').allInnerTexts()).filter((t) => SHOWN_PHONE.test(t));
      expect(numbers.length, 'a number for each line').toBeGreaterThanOrEqual(await lines.count());
      nothingSent(sent);
    });

    test('TC-222 - Only Voz Residencial can be reported: Claro tv and Internet do not open the wizard', tagsFor('TC-222'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.faults.create.click();
      await expect(w.faults.createHeading).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await expect(w.faults.onlyVoiceNote).toBeVisible();
      for (const type of ['Claro tv', 'Internet']) {
        await w.choice(type).click({ force: true });
        await expect(w.faults.createHeading, `"${type}" keeps the service type step`).toBeVisible();
        await expect(w.step('Elige un servicio')).toHaveCount(0);
      }
      nothingSent(sent);
    });

    test('TC-223 - The fault types of Voz Residencial are listed, with the optional services', tagsFor('TC-223'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toFaultTypes();
      await expect(page.getByText('Selecciona el tipo de avería', { exact: true })).toBeVisible();
      for (const fault of FaultWizard.faultTypes) await expect.soft(w.choice(fault), fault).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Servicios opcionales', level: 4 })).toBeVisible();
      await expect(page.getByText('Buzón de voz, doble línea, conferencia, entre otros')).toBeVisible();
      nothingSent(sent);
    });

    FaultWizard.faultTypes.forEach((fault, i) => {
      const id = `TC-${224 + i}`;
      test(`${id} - "${fault}": the technician visit and its charge are explained before going on`, tagsFor(id), async ({ page, home, context }) => {
        void home;
        const { w, sent } = await startFaults(page, context);
        await w.toFaultTypes();
        await w.choice(fault).click();
        await expect(w.step(fault), 'the step is titled with the fault').toBeVisible();
        await expect(w.visitWarning).toBeVisible();
        await expect(w.visitCharge, 'the RD$1,180.00 charge is stated').toBeVisible();
        await expect(page.getByRole('heading', { name: '¿Deseas continuar?', level: 3 })).toBeVisible();
        await expect(w.yes).toBeEnabled();
        await expect(w.no).toBeEnabled();
        // Back to the fault types, without answering.
        await w.back.click();
        await expect(w.step('Tipos de averías')).toBeVisible();
        nothingSent(sent);
      });
    });

    test('TC-230 - Answering "No" to the technician visit leaves the wizard without creating anything', tagsFor('TC-230'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      const before = await page.locator('body').innerText();
      await w.toFaultTypes();
      await w.choice(FaultWizard.faultTypes[1]).click();
      await w.no.click();
      await expect(page).toHaveURL(FAULTS_HOME);
      await expect(w.faults.heading).toBeVisible();
      // The list of reports did not change (an empty account still says so).
      if (/no tienes ningún reporte de avería/.test(before)) await expect(w.faults.empty).toBeVisible();
      nothingSent(sent);
    });

    test('TC-231 - "Servicios opcionales" lists the optional services that can fail', tagsFor('TC-231'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toFaultTypes();
      await page.getByRole('heading', { name: 'Servicios opcionales', level: 4 }).click();
      await expect(w.step('Servicios opcionales')).toBeVisible();
      await expect(page.getByText('Selecciona la avería', { exact: true })).toBeVisible();
      for (const service of FaultWizard.optionalServices) await expect.soft(w.choice(service), service).toBeVisible();
      await w.back.click();
      await expect(w.step('Tipos de averías')).toBeVisible();
      nothingSent(sent);
    });

    test('TC-232 - "Buzón de voz" lists its problems; choosing one asks for the contact data (no visit)', tagsFor('TC-232'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toFaultTypes();
      await page.getByRole('heading', { name: 'Servicios opcionales', level: 4 }).click();
      await w.choice('Buzón de voz').click();
      await expect(w.step('Buzón de voz')).toBeVisible();
      for (const fault of FaultWizard.voicemailFaults) await expect.soft(w.choice(fault), fault).toBeVisible();
      await w.choice('Clave no funciona').click();
      await expect(w.step('Número(s) de contacto'), 'straight to the contact step').toBeVisible();
      await expect(w.visitWarning, 'no technician visit for a voicemail fault').toHaveCount(0);
      nothingSent(sent);
    });

    test('TC-233 - The contact step needs a contact number and a description', tagsFor('TC-233'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toContact();
      await expect(page.getByText('Digita de 1 a 3 números de contactos diferente al número reportado.')).toBeVisible();
      await w.next.click();
      await expect(w.required, 'both fields marked as required').toHaveCount(2);
      await expect(w.step('Número(s) de contacto'), 'does not go on').toBeVisible();
      // Only the description: the number is still required, so it does not go on.
      await w.description.pressSequentially(DESCRIPTION);
      await w.description.blur();
      await w.next.click();
      await expect(w.step('Resumen')).toHaveCount(0);
      await expect(w.step('Número(s) de contacto')).toBeVisible();
      const left = await w.required.count();
      expect(left, 'the contact number is still marked as required').toBeGreaterThanOrEqual(1);
      if (left > 1) observation('The "Este campo es requerido." message of the description stays after the description is typed; it clears only when the whole form is valid.');
      nothingSent(sent);
    });

    test('TC-234 - An incomplete contact number is rejected as invalid', tagsFor('TC-234'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toContact();
      await w.contact.fill('80955');
      await w.description.fill(DESCRIPTION);
      await w.next.click();
      await expect(w.invalid).toBeVisible();
      await expect(w.step('Resumen')).toHaveCount(0);
      nothingSent(sent);
    });

    test('TC-235 - The contact number takes digits only and is shown formatted', tagsFor('TC-235'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toContact();
      await w.contact.pressSequentially('abc-xyz');
      expect(await w.contact.inputValue(), 'letters are not accepted').not.toMatch(/[a-z]/i);
      await w.contact.fill('');
      await w.contact.pressSequentially(FAKE_CONTACT);
      await expect(w.contact).toHaveValue('(809) 555-0100');
      // No more than ten digits.
      await w.contact.pressSequentially('99');
      expect((await w.contact.inputValue()).replace(/\D/g, ''), 'ten digits at most').toBe(FAKE_CONTACT);
      nothingSent(sent);
    });

    test('TC-236 - An extra contact number can be added and removed; an empty one blocks adding more', tagsFor('TC-236'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toContact();
      await w.contact.fill(FAKE_CONTACT);
      await w.addContact.click();
      await expect(w.extraContacts).toHaveCount(1);
      await expect(w.removeContact).toHaveCount(1);
      // A second extra field is not added while the first one is empty.
      await w.addContact.click();
      await expect(page.getByText('Para agregar otro número debes completar este campo.')).toBeVisible();
      await expect(w.extraContacts).toHaveCount(1);
      await w.removeContact.click();
      await expect(w.extraContacts).toHaveCount(0);
      nothingSent(sent);
    });

    test('TC-237 - No more than three contact numbers can be given', tagsFor('TC-237'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toContact();
      await w.contact.fill(FAKE_CONTACT);
      await w.addContact.click();
      await w.extraContacts.nth(0).fill(FAKE_CONTACT_2);
      await w.addContact.click();
      await expect(w.extraContacts).toHaveCount(2);
      await w.extraContacts.nth(1).fill(FAKE_CONTACT_3);
      // Three numbers: the link is gone or adds nothing.
      if (await w.addContact.isVisible()) await w.addContact.click();
      await expect(w.extraContacts, 'three numbers in all').toHaveCount(2);
      nothingSent(sent);
    });

    test('TC-238 - The summary shows the service, the fault and the contact; "Confirmar" is not pressed', tagsFor('TC-238'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      const fault = FaultWizard.faultTypes[5];
      await w.toContact(fault);
      await w.contact.fill(FAKE_CONTACT);
      await w.description.fill(DESCRIPTION);
      await w.next.click();
      await expect(w.step('Resumen')).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await expect(page.getByText('Voz Residencial', { exact: true })).toBeVisible();
      await expect(page.getByText('Avería reportada', { exact: true })).toBeVisible();
      await expect(page.getByText(fault, { exact: true }), 'the chosen fault').toBeVisible();
      await expect(page.getByText('Número de contacto', { exact: true })).toBeVisible();
      await expect(page.getByText('(809) 555-0100', { exact: true }), 'the contact number given').toBeVisible();
      await expect(w.confirm, 'ready to create the report (NOT pressed)').toBeEnabled();
      nothingSent(sent);
    });

    test('TC-239 - The back links walk the wizard back to the first step', tagsFor('TC-239'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toContact(FaultWizard.faultTypes[0]);
      await w.contact.fill(FAKE_CONTACT);
      await w.description.fill(DESCRIPTION);
      await w.next.click();
      await expect(w.step('Resumen')).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      for (const title of ['Número(s) de contacto', 'Tipos de averías', 'Elige un servicio', 'Creación de avería']) {
        await w.back.click();
        await expect(w.step(title), `back to "${title}"`).toBeVisible();
      }
      await w.back.click();
      await expect(page).toHaveURL(FAULTS_HOME);
      nothingSent(sent);
    });

    test('TC-240 - A third-party fault needs the third-party number; a made-up number does not go on', tagsFor('TC-240'), async ({ page, home, context }) => {
      void home;
      const { w, sent } = await startFaults(page, context);
      await w.toServices();
      await w.thirdPartyReport.click();
      await expect(w.step('Reportar servicio de tercero')).toBeVisible();
      await expect(page.getByText('Puedes digitar un servicio de tercero para crear el reporte de avería.')).toBeVisible();
      await w.next.click();
      await expect(w.required, 'the number is required').toBeVisible();
      await w.thirdPartyNumber.fill('80955');
      await w.next.click();
      await expect(w.step('Tipos de averías'), 'an incomplete number does not go on').toHaveCount(0);
      await w.thirdPartyNumber.fill(FAKE_CONTACT);
      await w.next.click();
      await page.waitForLoadState('networkidle').catch(() => {});
      await expect(w.step('Tipos de averías'), 'a number that is not a Claro line does not go on').toHaveCount(0);
      if (await w.required.isVisible()) observation('A complete third-party number that is not a Claro line is answered "Este campo es requerido." instead of saying the number is not valid.');
      nothingSent(sent);
    });
  });

  test.describe('Consultas', () => {
    for (const [id, path, title, empty] of [
      ['TC-241', '#/Ordenes', 'Solicitudes', 'Actualmente no tienes ninguna solicitud en proceso o completada.'],
      ['TC-242', '#/Equipos-Reparacion', 'Equipos en reparación', 'Actualmente no tienes ningún equipo en reparación'],
    ] as const) {
      test(`${id} - "${title}" lists its items or says clearly there are none`, tagsFor(id), async ({ page, home }) => {
        void home;
        await openScreen(page, path);
        await expect(page.getByRole('heading', { name: title, level: 2 })).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
        const emptyMessage = page.getByText(empty, { exact: true });
        if (await emptyMessage.isVisible()) {
          observation(`"${title}": the account has none.`);
          return;
        }
        // Not empty: there is content under the title.
        const text = (await page.locator('body').innerText()).split(title).slice(1).join(title).trim();
        expect(text.length, 'items listed under the title').toBeGreaterThan(0);
      });
    }

    test('TC-243 - Outgoing calls: every billing period of a postpaid line can be queried', tagsFor('TC-243'), async ({ page, home, services }) => {
      void home;
      const s = services.find((x) => x.kind === 'postpaid');
      if (!s) notApplicable('The account has no postpaid service.');
      await openScreen(page, CallHistoryPage.path);
      const ch = new CallHistoryPage(page);
      await ch.picker.choose(s.display);
      await expect(ch.period).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await ch.period.click();
      const periods = [...new Set((await ch.periodOptions.allInnerTexts()).map((t) => t.trim()))];
      expect(periods.length, 'periods offered').toBeGreaterThan(0);
      const empty = page.getByText('No se encontraron registros para este periodo', { exact: true }).filter({ visible: true }).first();
      const results: string[] = [];
      for (const [i, period] of periods.entries()) {
        // The dropdown is open for the first period; it closes after each choice.
        if (i > 0) await ch.period.click();
        const option = ch.periodOptions.filter({ hasText: period });
        await option.click();
        await expect(option, `period ${period} chosen`).toHaveClass(/\bblack\b/);
        await page.waitForLoadState('networkidle').catch(() => {});
        // Either the calls of the period (with their times) or the empty message.
        const callTimes = async () => (await page.locator('body').innerText()).match(/\b\d{1,2}:\d{2}\b/g)?.length ?? 0;
        await expect
          .poll(async () => (await empty.isVisible()) || (await callTimes()) > 0, { message: `${period}: calls or "No se encontraron registros"`, timeout: PAGE_LOAD_TIMEOUT })
          .toBe(true);
        const shown = await empty.isVisible();
        results.push(`${period}: ${shown ? 'no calls' : `${await callTimes()} calls`}`);
      }
      observation(`Outgoing calls of ${s.display}: ${results.join('; ')}.`);
    });
  });

  test('TC-244 - "Comprar Internet": every package type shows its packages; nothing is bought', tagsFor('TC-244'), async ({ page, home, context }) => {
    void home;
    const sent = await guardFaults(context);
    await openScreen(page, BuyInternetPage.path);
    const b = new BuyInternetPage(page);
    await b.radios.first().check();
    await b.selectService.click();
    await expect(b.packageTypeText).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
    const types = await b.radios.count();
    expect(types, 'package types offered').toBeGreaterThan(0);
    const p = new PackagesPage(page);
    const found: string[] = [];
    for (let i = 0; i < types; i++) {
      await b.radios.nth(i).check();
      await expect(b.next).toBeEnabled();
      await b.next.click();
      await expect(p.back).toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
      await page.waitForLoadState('networkidle').catch(() => {});
      const list = await p.packages();
      if (list.length) {
        expect(await p.radios.count(), 'one choice per package').toBe(list.length);
        await expect(p.next, 'no package chosen: cannot go on').toBeDisabled();
      } else {
        await expect(p.next, 'no packages: cannot go on').toBeDisabled();
      }
      found.push(`type ${i + 1}: ${list.length} packages`);
      await p.back.click();
      await expect(b.packageTypeText).toBeVisible();
    }
    observation(`Comprar Internet: ${found.join('; ')}.`);
    nothingSent(sent);
  });
});
