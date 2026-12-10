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
  'D-18': {
    summary: '"Solicitudes" (Consultas) takes 6-10 s to paint its content (LCP), even when it only says there are no requests.',
    reproducible: true,
  },
  'D-19': {
    summary: 'The Mi Claro app page sends no security headers (no HSTS, no X-Frame-Options or CSP frame-ancestors, no CSP, no Referrer-Policy), while the SSO page has them. Framing by another site is stopped today only indirectly (SameSite cookies + the SSO\'s X-Frame-Options).',
    reproducible: true,
  },
  'D-20': {
    summary: 'The OverlayScrollbars script is loaded from cdnjs without Subresource Integrity (its CSS from the same CDN has it).',
    reproducible: true,
  },
  'D-21': {
    summary: 'Server errors reveal internal details: the 500 of packets/summation returns an internal gateway host name and the upstream error HTML.',
    reproducible: true,
  },
  'D-22': {
    summary: 'The account API (mcpuaa/api/account, with the user\'s personal data) answers without Cache-Control: no-store, unlike every other API.',
    reproducible: true,
  },
  'D-23': {
    summary: 'Card registration accepts an invalid expiry month (13/30) and an expired date (01/20): "Agregar tarjeta" is enabled.',
    reproducible: true,
  },
  'D-24': {
    summary: 'Card registration recognises American Express but limits the security code to 3 digits; Amex cards have a 4-digit code.',
    reproducible: true,
  },
  'D-25': {
    summary: 'The registration success message says "contarseña" instead of "contraseña".',
    reproducible: true,
  },
} satisfies Record<string, KnownDefect>;

export type DefectId = keyof typeof DEFECTS;

/** Severity of each defect, as reported in docs/defectos.md. */
export const SEVERITY: Record<DefectId, 'high' | 'medium' | 'low'> = {
  'D-01': 'high',
  'D-02': 'high',
  'D-03': 'medium',
  'D-04': 'medium',
  'D-05': 'high',
  'D-06': 'low',
  'D-07': 'high',
  'D-08': 'high',
  'D-09': 'high',
  'D-10': 'medium',
  'D-11': 'medium',
  'D-12': 'medium',
  'D-14': 'high',
  'D-15': 'low',
  'D-16': 'medium',
  'D-17': 'high',
  'D-18': 'low',
  'D-19': 'medium',
  'D-20': 'low',
  'D-21': 'medium',
  'D-22': 'medium',
  'D-23': 'medium',
  'D-24': 'medium',
  'D-25': 'low',
};
