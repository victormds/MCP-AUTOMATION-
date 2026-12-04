import { test } from '@playwright/test';

/**
 * Outcome helpers. Each one adds an annotation that shows in the HTML report,
 * so the summary can tell apart cases that are not applicable to this
 * account, blocked by missing data or by a defect, and real failures.
 */

/** The scenario does not apply to the services of this account. Skips the test. */
export function notApplicable(reason: string): never {
  test.info().annotations.push({ type: 'No aplica', description: reason });
  test.skip(true, `No aplica: ${reason}`);
  throw new Error('unreachable');
}

/** The scenario needs data or a feature that is not available. Skips the test. */
export function blocked(reason: string): never {
  test.info().annotations.push({ type: 'Bloqueado', description: reason });
  test.skip(true, `Bloqueado: ${reason}`);
  throw new Error('unreachable');
}

/** Something worth noting that is not a failure of this case. */
export function observation(text: string): void {
  test.info().annotations.push({ type: 'Observación', description: text });
}

/** Links a known defect to the test (shown in the report next to the failure). */
export function defect(id: string, text: string): void {
  test.info().annotations.push({ type: 'Defecto', description: `${id}: ${text}` });
}

/** Marks a test that runs with part of the backend simulated. */
export function simulated(what: string): void {
  test.info().annotations.push({ type: 'Simulado', description: what });
}
