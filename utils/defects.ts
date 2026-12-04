/**
 * Known defects of Mi Claro Web found by this suite. They are defects of the
 * application, not of the tests: only the Mi Claro team can fix them.
 *
 * reproducible: the defect shows every time the case runs. Cases linked with
 * expectedFailure() are then marked as expected to fail, so the run stays
 * green while the defect is there, a new failure stands out, and the case is
 * reported as "no longer reproduces" once the app is fixed. When that happens,
 * set reproducible to false (or remove the defect) and update the docs.
 *
 * Defects that depend on the account data or on the backend at the time of
 * the run (reproducible: false) are only noted next to the result.
 *
 * Quoted text is the app's own (Spanish) UI text.
 */
export interface KnownDefect {
  summary: string;
  reproducible: boolean;
}

export const DEFECTS = {
  'D-01': {
    summary: 'packets/summation answers 500 and the app throws a TypeError (getPackageSummationOffers).',
    reproducible: true,
  },
  'D-02': {
    summary: '"Ver detalles del plan" does not open the plan details once the page has finished loading (TypeError of D-01).',
    reproducible: true,
  },
  'D-03': {
    summary: 'In the Internet tab, "Ver más" expands nothing: its container is empty and the button has no target.',
    reproducible: true,
  },
  'D-04': {
    summary: 'The SMS details show two "Rollover de meses anteriores" blocks with different values.',
    reproducible: true,
  },
  'D-05': {
    summary: 'When the billing request fails, the "Factura" section shows "¡Tu servicio está al día!" (service up to date).',
    reproducible: true,
  },
  'D-06': {
    summary: 'The Multiplan plan details open empty.',
    reproducible: false,
  },
  'D-07': {
    summary: 'After choosing another service, choosing the default service again does nothing (TypeError of D-01).',
    reproducible: true,
  },
  'D-08': {
    summary: 'Once the page has loaded, "Consultas" in the side menu does not open its submenu (TypeError of D-01).',
    reproducible: true,
  },
  'D-09': {
    summary: 'Going back to "Mis servicios" from another section (top tab, side menu or the back button of a flow) leaves a blank page (TypeError: Cannot convert undefined or null to object, plus the TypeError of D-01).',
    reproducible: true,
  },
  'D-10': {
    summary: 'Switching quickly between services ends on the "Ha ocurrido un error" (Error 500) page, caused by the 500 of D-01.',
    reproducible: true,
  },
  'D-11': {
    summary: '"Perfil" in the user menu does nothing: the page stays on "Mis servicios" and no profile is shown.',
    reproducible: true,
  },
  'D-12': {
    summary: '"Servicios de tercero" lists the third-party line without its due date and amount ("Total a pagar RD"), while Pagos shows both (the billing request for that line answers 403).',
    reproducible: true,
  },
  'D-14': {
    summary: 'The SSO session cookies (CLARO_SSO_ACCESS_TOKEN, CLARO_SSO_JWT_TOKEN, CLARO_SSO_JWT_REFRESH_TOKEN...) lack the Secure flag, so a browser would also send them over plain HTTP.',
    reproducible: true,
  },
  'D-15': {
    summary: 'In Recargas, typing a 10-digit service number shows it as "(809) -913-1515" (extra dash) instead of "(809) 913-1515".',
    reproducible: true,
  },
  'D-16': {
    summary: 'User enumeration: for a user that does not exist, the SSO login API answers "Usuario no encontrado" (errorCode 17), so anyone can find out which users exist (the page itself shows a generic message).',
    reproducible: true,
  },
  'D-17': {
    summary: 'Logout does not end the session on the server: a copy of the cookies taken before "Cerrar sesión" still opens the account afterwards.',
    reproducible: true,
  },
} satisfies Record<string, KnownDefect>;

export type DefectId = keyof typeof DEFECTS;
