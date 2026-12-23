/**
 * Test classification. Every case is tagged here, by its id, so the whole
 * classification lives in one place:
 *
 *   @regression  Full Regression     every case
 *   @critical    Critical Test       what a customer cannot do without: login
 *                                    and session, service data and usage, bill,
 *                                    payments, recharges, main Consultas and
 *                                    session security
 *   @smoke       Smoke Test          a few fast cases: the app is up, the login
 *                                    works, the main menu and its data appear
 *   @clarobot    ClaroBot            the chat of the public Claro site (CB-xxx),
 *                                    in its own suite only: not part of the
 *                                    Mi Claro groups above, nor of @regression
 *   @postprod    Post Producción     after a release: the smoke cases, every
 *                                    screen loading, basic security, files and
 *                                    load times. No mocks (it checks production
 *                                    as it is)
 *
 * Run a group with:  npx playwright test --grep @smoke   (or npm run test:smoke)
 */

export const TAG = {
  regression: '@regression',
  critical: '@critical',
  smoke: '@smoke',
  postprod: '@postprod',
  clarobot: '@clarobot',
} as const;

/** Ids from a list of single ids and "FROM..TO" ranges, e.g. ['TC-001', 'TC-009..TC-013']. */
function ids(...items: string[]): Set<string> {
  const out = new Set<string>();
  for (const item of items) {
    const [from, to] = item.split('..');
    if (!to) {
      out.add(from);
      continue;
    }
    const prefix = from.replace(/\d+$/, '');
    const width = from.length - prefix.length;
    for (let n = Number(from.slice(prefix.length)); n <= Number(to.slice(prefix.length)); n++) out.add(prefix + String(n).padStart(width, '0'));
  }
  return out;
}

const SMOKE = ids('LOGIN-001..LOGIN-003', 'TC-001', 'TC-003', 'TC-009', 'TC-010', 'TC-019', 'TC-021', 'TC-027', 'TC-065', 'TC-083', 'TC-084');

const CRITICAL = ids(
  // Login and session
  'LOGIN-001..LOGIN-006', 'LOGIN-012', 'LOGIN-013', 'LOGIN-016', 'LOGIN-017', 'LOGIN-022',
  // Main menu, services and their data
  'TC-001', 'TC-003', 'TC-009..TC-013', 'TC-015', 'TC-016', 'TC-019..TC-021', 'TC-024', 'TC-026',
  // Usage balances
  'TC-028..TC-031', 'TC-044..TC-047', 'TC-053..TC-056', 'TC-061',
  // Bill and stability
  'TC-065..TC-073', 'TC-077', 'TC-078', 'TC-080',
  // Navigation to every screen
  'TC-085..TC-097',
  // Account, payments, recharges, Consultas
  'TC-116', 'TC-119..TC-126', 'TC-129', 'TC-130', 'TC-133',
  // Session security and data consistency
  'TC-146', 'TC-147', 'TC-149', 'TC-169', 'TC-170', 'TC-196', 'TC-202',
  // Cards and payments (test cards and fictitious data)
  'TC-205', 'TC-206', 'TC-208..TC-210', 'TC-213', 'TC-214', 'TC-216', 'TC-217', 'TC-219',
  'TC-278..TC-288',
);

const POSTPROD = ids(
  ...SMOKE,
  // Login, logout and SSO basics
  'LOGIN-004..LOGIN-006', 'LOGIN-010', 'LOGIN-013',
  // Every screen of the side menu and Consultas opens
  'TC-085..TC-091', 'TC-093..TC-097', 'TC-116', 'TC-129', 'TC-131', 'TC-140', 'TC-143',
  // Session, files, load times and security headers
  'TC-146', 'TC-147', 'TC-155', 'TC-188', 'TC-189', 'TC-194', 'TC-200', 'TC-201', 'TC-221', 'TC-241', 'TC-242', 'TC-278..TC-288',
);

/** Id at the start of a test title: "TC-001 - ..." -> "TC-001". */
const idOf = (title: string) => /^((?:TC|LOGIN|REG|CB)-\d+)/.exec(title)?.[1] ?? '';

/** Tags of a case, from its title. Use as the details of test(): test(title, tagsFor(title), body). */
export function tagsFor(title: string): { tag: string[] } {
  const id = idOf(title);
  // ClaroBot is a suite of its own: none of the Mi Claro groups.
  if (id.startsWith('CB-')) return { tag: [TAG.clarobot] };
  const tag: string[] = [TAG.regression];
  if (CRITICAL.has(id)) tag.push(TAG.critical);
  if (SMOKE.has(id)) tag.push(TAG.smoke);
  if (POSTPROD.has(id)) tag.push(TAG.postprod);
  return { tag };
}

/** Every Mi Claro tag: for the setup step (login), which every Mi Claro group needs. ClaroBot needs no login. */
export const ALL_TAGS = { tag: [TAG.regression, TAG.critical, TAG.smoke, TAG.postprod] };
