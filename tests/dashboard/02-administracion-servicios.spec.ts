import { test, expect, serviceOfKind } from '../../fixtures/mi-claro';
import type { HomePage } from '../../pages/home.page';
import { label, type MiClaroService, type ServiceKind } from '../../utils/services';
import { notApplicable } from '../../utils/results';

// Section 2 - Administración de servicios. Services come from the API at run time.

/** Checks that the service card shows the given service, as the API describes it. */
async function expectCardShows(home: HomePage, s: MiClaroService): Promise<void> {
  await expect(home.lineNumber, `number of ${label(s)}`).toHaveText(s.display);
  await expect(home.lineStatus, `status of ${label(s)}`).toHaveText(s.status);
  await expect(home.planName, `plan of ${label(s)}`).toHaveText(s.planName);
  await expect(home.billingTitle, `billing section of ${label(s)}`).toHaveText(s.kind === 'prepaid' ? 'Balance' : 'Factura');
}

async function selectKind(home: HomePage, services: MiClaroService[], kind: ServiceKind, name: string) {
  const s = serviceOfKind(services, kind);
  if (!s) notApplicable(`La cuenta no tiene un servicio ${name}.`);
  await home.selectService(s);
  await expectCardShows(home, s);
  await expect(home.serviceLink(s)).toHaveClass(/\bactive\b/);
}

test.describe('2. Administración de servicios', () => {
  test('TC-009 - Se visualizan los servicios asociados al usuario', async ({ home, services }) => {
    expect(services.length, 'the account has services').toBeGreaterThan(0);
    await expect(home.manageServicesHeading).toBeVisible();
    await expect(home.serviceItems).toHaveCount(services.length);
    for (const s of services) {
      const item = home.serviceItem(s);
      await expect(item, `${label(s)} is listed`).toBeVisible();
      await expect(item).toContainText(s.planDescription);
      await expect(item).toContainText(s.display);
    }
  });

  test('TC-010 - El servicio predeterminado queda seleccionado', async ({ page, home, services }) => {
    const active = page.locator('li.service-list-item a.active');
    await expect(active, 'exactly one service is selected').toHaveCount(1);
    const msisdn = (await active.locator('xpath=..').getAttribute('id'))!.replace('service-list-item-id-', '');
    const selected = services.find((s) => s.msisdn === msisdn);
    expect(selected, 'the selected service is one of the account services').toBeTruthy();
    await expectCardShows(home, selected!);
  });

  test('TC-011 - Selección de un servicio Postpago', async ({ home, services }) => {
    await selectKind(home, services, 'postpaid', 'Postpago');
  });

  test('TC-012 - Selección de un servicio Prepago', async ({ home, services }) => {
    await selectKind(home, services, 'prepaid', 'Prepago');
  });

  test('TC-013 - Selección del servicio Plan Empleados IP (Multiplan)', async ({ home, services }) => {
    await selectKind(home, services, 'multiplan', 'Multiplan (Plan Empleados IP)');
  });

  test('TC-014 - El servicio seleccionado se encuentra resaltado', async ({ home, services }) => {
    if (services.length < 2) notApplicable('La cuenta tiene un solo servicio.');
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        for (const other of services) {
          if (other.msisdn === s.msisdn) await expect(home.serviceLink(other)).toHaveClass(/\bactive\b/);
          else await expect(home.serviceLink(other)).not.toHaveClass(/\bactive\b/);
        }
        // The highlight is visible: the selected item is styled differently from the others.
        const style = (m: MiClaroService) =>
          home.serviceLink(m).evaluate((a) => {
            const cs = getComputedStyle(a);
            return `${cs.borderLeftColor}|${cs.borderLeftWidth}|${cs.color}|${cs.backgroundColor}`;
          });
        const other = services.find((o) => o.msisdn !== s.msisdn)!;
        expect(await style(s), 'selected item looks different').not.toBe(await style(other));
      });
    }
  });

  test('TC-015 - La información se actualiza al cambiar de servicio', async ({ home, services }) => {
    if (services.length < 2) notApplicable('La cuenta tiene un solo servicio.');
    const seen = new Map<string, string>();
    for (const s of services) {
      await home.selectService(s);
      await expectCardShows(home, s);
      seen.set(s.msisdn, `${await home.lineNumber.innerText()}|${(await home.usageTabNames()).join(',')}|${await home.panelText()}`);
    }
    expect(new Set(seen.values()).size, 'each service shows its own information').toBe(services.length);
  });

  test('TC-016 - El número del panel principal coincide con el servicio seleccionado', async ({ home, services }) => {
    for (const s of services) {
      await test.step(label(s), async () => {
        await home.selectService(s);
        await expect(home.lineNumber).toHaveText(s.display);
        await expect(home.serviceLink(s)).toContainText(s.display);
      });
    }
  });

  test('TC-017 - No se mezclan datos al cambiar consecutivamente entre servicios', async ({ home, services }) => {
    if (services.length < 2) notApplicable('La cuenta tiene un solo servicio.');
    const firstVisit = new Map<string, string[]>();
    // Two rounds through every service, then backwards.
    const order = [...services, ...services, ...[...services].reverse()];
    for (const s of order) {
      await home.selectService(s);
      await expectCardShows(home, s);
      const tabs = await home.usageTabNames();
      if (!firstVisit.has(s.msisdn)) firstVisit.set(s.msisdn, tabs);
      expect(tabs, `tabs of ${label(s)} are the same on every visit`).toEqual(firstVisit.get(s.msisdn));
      for (const other of services) {
        if (other.msisdn !== s.msisdn) await expect(home.lineNumber).not.toHaveText(other.display);
      }
    }
  });

  test('TC-018 - No existen servicios duplicados', async ({ home, services }) => {
    const listed = await home.listedMsisdns();
    expect(new Set(listed).size, 'no number is listed twice').toBe(listed.length);
    expect(new Set(services.map((s) => s.msisdn)).size, 'the API has no duplicated number').toBe(services.length);
    expect([...listed].sort(), 'the list has exactly the account services').toEqual(services.map((s) => s.msisdn).sort());
  });
});
