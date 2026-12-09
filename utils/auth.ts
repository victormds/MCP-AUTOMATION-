/**
 * Saved Mi Claro session (cookies + trusted-device id). Ignored by git.
 * One per environment (QA_ENV), so a session is never reused elsewhere.
 */
const env = (process.env.QA_ENV ?? '').trim();
export const authFile = env ? `playwright/.auth/user-${env}.json` : 'playwright/.auth/user.json';
