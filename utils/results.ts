import { test } from '@playwright/test';
import { DEFECTS, type DefectId } from './defects';

/**
 * Outcome helpers. Each one adds an annotation that shows in the HTML report
 * and in reports/summary.md, so the summary can tell apart cases that are not
 * applicable to this account, blocked by missing data or by a defect, and
 * real failures.
 */

export const ANNOTATION = {
  notApplicable: 'Not applicable',
  blocked: 'Blocked',
  observation: 'Observation',
  defect: 'Defect',
  simulated: 'Simulated',
} as const;

/** The scenario does not apply to the services of this account. Skips the test. */
export function notApplicable(reason: string): never {
  test.info().annotations.push({ type: ANNOTATION.notApplicable, description: reason });
  test.skip(true, `Not applicable: ${reason}`);
  throw new Error('unreachable');
}

/** The scenario needs data or a feature that is not available. Skips the test. */
export function blocked(reason: string): never {
  test.info().annotations.push({ type: ANNOTATION.blocked, description: reason });
  test.skip(true, `Blocked: ${reason}`);
  throw new Error('unreachable');
}

/** Something worth noting that is not a failure of this case. */
export function observation(text: string): void {
  test.info().annotations.push({ type: ANNOTATION.observation, description: text });
}

/**
 * Links a known defect to the test (shown next to the result). detail adds
 * what was seen in this run. Noted once per test.
 */
export function defect(id: DefectId, detail?: string): void {
  const description = `${id}: ${detail ?? DEFECTS[id].summary}`;
  const notes = test.info().annotations;
  if (!notes.some((a) => a.type === ANNOTATION.defect && a.description === description)) {
    notes.push({ type: ANNOTATION.defect, description });
  }
}

/**
 * The case fails because of a known defect that reproduces every time: the
 * test is marked as expected to fail (see utils/defects.ts). If the app is
 * fixed, Playwright reports the case as failed with "Expected to fail, but
 * passed", the signal to update the defect list.
 */
export function expectedFailure(id: DefectId): void {
  defect(id);
  if (DEFECTS[id].reproducible) test.fail(true, `Known defect ${id}`);
}

/** Marks a test that runs with part of the backend simulated. */
export function simulated(what: string): void {
  test.info().annotations.push({ type: ANNOTATION.simulated, description: what });
}
