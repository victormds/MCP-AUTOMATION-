import { formatPhone } from './format';

/**
 * A service (line) of the logged-in account, as returned by
 * GET /services/mcpcustomer/api/customer/subscription/grouped.
 * Tests read the services from this response at run time: no number,
 * plan or balance is hard-coded.
 */
export type ServiceKind = 'postpaid' | 'prepaid' | 'multiplan';

export interface MiClaroService {
  msisdn: string;
  /** Number as shown on screen, e.g. "(809) 913-1515". */
  display: string;
  kind: ServiceKind;
  /** Name in "Administrar servicios", e.g. "Plan Empleados IP". */
  planDescription: string;
  /** Plan name on the service card, e.g. "Multiplan". */
  planName: string;
  /** Status text, e.g. "Activo". */
  status: string;
}

export const KIND_LABEL: Record<ServiceKind, string> = {
  postpaid: 'Postpaid',
  prepaid: 'Prepaid',
  multiplan: 'Multiplan',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toService(raw: any): MiClaroService {
  const msisdn = String(raw.msisdn);
  const kind: ServiceKind = raw.multiplan
    ? 'multiplan'
    : raw.subscriptionType === 'PREPAGO'
      ? 'prepaid'
      : 'postpaid';
  return {
    msisdn,
    display: formatPhone(msisdn),
    kind,
    planDescription: String(raw.planDescription ?? '').trim(),
    planName: String(raw.commercialProductName ?? '').trim(),
    status: String(raw.statusDescription ?? '').trim(),
  };
}

export function label(s: MiClaroService): string {
  return `${KIND_LABEL[s.kind]} ${s.display}`;
}
