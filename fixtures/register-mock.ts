import type { Page, Route } from '@playwright/test';

/**
 * Simulated backend of the Claro SSO registration ("Regístrate" on the login
 * page), so the whole flow can be tested with FICTITIOUS data and nothing
 * reaches Claro:
 *
 *   - every registration API is answered in the browser (document status,
 *     services, email code, username/password check, SMS / invoice
 *     validation, account creation);
 *   - reCAPTCHA is replaced by a stub: no request goes to the real server, so
 *     no captcha is solved or bypassed there;
 *   - only read-only GETs needed to draw the pages reach the real SSO (the
 *     username and password rules among them, so the real rules are tested);
 *   - any other request to the SSO services is ABORTED and kept in
 *     `unexpected`: every test checks it stays empty.
 *
 * No account is created, no SMS or email is sent.
 */

/** Fictitious data: made-up cédula, reserved domain and reserved 555-01xx number. */
export const FAKE = {
  cedula: '00112345678',
  cedulaShown: '001-1234567-8',
  passport: 'QA1234567',
  email: 'qa.registro@example.com',
  username: 'qaregistro01',
  password: 'Prueba2026x',
  phone: '8095550123',
  phoneShown: '(809) 555-0123',
  emailCode: '123456',
  smsCode: '654321',
  invoice: '1500',
} as const;

export interface ServiceType {
  subscriptionTypeSubcategory: 'MOVIL' | 'FIJO' | 'TV' | 'MODEM' | 'SIF' | 'NONE';
  serviceTypeName: string;
  hasSIFPostpaid?: boolean;
}

export interface RegisterScenario {
  /** Answer of document-status. Default: available, valid, with services. */
  document?: { documentAvailable: boolean; validDocument: boolean; containsServices: boolean; documentType?: 'CE' | 'PS' };
  /** Services of the document. Default: one mobile line. */
  services?: ServiceType[];
  emailCode?: 'ok' | 'wrong';
  smsCode?: 'ok' | 'wrong';
  invoice?: 'ok' | 'wrong';
  createUser?: 'ok' | 'fail';
}

export interface SentCall {
  method: string;
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown> | null;
}

const SSO_SERVICES = /^https:\/\/usuario\.claro\.com\.do\/services\//;
/** Read-only calls that may reach the real SSO (they draw the pages, no personal data). */
const ALLOWED_GET = [/\/ssouaa\/api\/account$/, /\/ssouaa\/api\/apps\/(valid-redirect-uri|get-redirect-apps)$/, /\/ssovalidation\/api\/input-rule\/get-input-validators$/];
const RECAPTCHA_STUB =
  'window.grecaptcha={ready:function(f){f()},execute:function(){return Promise.resolve("qa-simulated-token")},render:function(){return 0},reset:function(){},getResponse:function(){return ""}};' +
  'window.ng2recaptchaloaded&&window.ng2recaptchaloaded();';

export class RegisterApi {
  /** Every simulated call the page made, in order. */
  readonly calls: SentCall[] = [];
  /** Requests to the SSO services that were not expected (aborted, never sent). */
  readonly unexpected: string[] = [];
  private scenario: Required<Omit<RegisterScenario, 'document'>> & Pick<RegisterScenario, 'document'>;

  constructor(
    private readonly page: Page,
    scenario: RegisterScenario = {},
  ) {
    this.scenario = {
      document: scenario.document,
      services: scenario.services ?? [{ subscriptionTypeSubcategory: 'MOVIL', serviceTypeName: 'Móvil' }],
      emailCode: scenario.emailCode ?? 'ok',
      smsCode: scenario.smsCode ?? 'ok',
      invoice: scenario.invoice ?? 'ok',
      createUser: scenario.createUser ?? 'ok',
    };
  }

  /** Changes part of the scenario during the test (e.g. a wrong code, then the right one). */
  set(change: RegisterScenario): void {
    Object.assign(this.scenario, change);
  }

  /** Last call to an endpoint (path ending), if any. */
  last(endpoint: string): SentCall | undefined {
    return [...this.calls].reverse().find((c) => c.path.endsWith(endpoint));
  }

  async install(): Promise<void> {
    await this.page.route(/https:\/\/www\.(google|gstatic)\.com\/recaptcha\//, (r) => r.fulfill({ contentType: 'text/javascript', body: RECAPTCHA_STUB }));
    await this.page.route(SSO_SERVICES, (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (req.method() === 'GET' && ALLOWED_GET.some((r) => r.test(path))) return route.continue();

    let body: Record<string, unknown> | null = null;
    try {
      body = req.postData() ? JSON.parse(req.postData() ?? '') : null;
    } catch {
      body = null;
    }
    const call: SentCall = { method: req.method(), path, query: Object.fromEntries(url.searchParams), body };
    const s = this.scenario;
    const in10min = new Date(Date.now() + 10 * 60_000).toISOString();
    const ok = (data: unknown) => {
      this.calls.push(call);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    };
    const fail = (status: number, data: unknown) => {
      this.calls.push(call);
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    };

    if (path.endsWith('/ssocrud/api/crud/document-status')) {
      return ok(s.document ?? { documentAvailable: true, validDocument: true, containsServices: true, documentType: call.query.documentType ?? 'CE' });
    }
    if (/\/customer-validation\/user-services-types\//.test(path)) return ok(s.services);
    if (path.endsWith('/customer-validation/identity-exam-generation')) return ok({});
    if (path.endsWith('/validation/send-email-token')) return ok({ email: body?.email, expirationDate: in10min });
    if (path.endsWith('/validation/email/token')) return s.emailCode === 'ok' ? ok({}) : fail(400, { errorCode: 1, message: 'invalid token' });
    if (path.endsWith('/input-rule/validate')) return ok({ success: true });
    if (path.endsWith('/customer-validation/send-token')) return ok({ expirationDate: in10min });
    if (path.endsWith('/customer-validation/validate-by-token')) return ok({ valid: s.smsCode === 'ok', recoveryToken: 'qa-simulated' });
    if (path.endsWith('/customer-validation/validate-by-invoice')) return ok({ valid: s.invoice === 'ok', recoveryToken: 'qa-simulated' });
    if (path.endsWith('/ssocrud/api/crud/create-user')) return s.createUser === 'ok' ? ok({ appliedOffer: null }) : fail(500, { errorCode: 99 });

    this.unexpected.push(`${req.method()} ${path}`);
    return route.abort();
  }
}
