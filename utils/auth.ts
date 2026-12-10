/**
 * Saved Mi Claro session (cookies + trusted-device id). Ignored by git.
 * One per environment (QA_ENV), so a session is never reused elsewhere.
 */
const env = (process.env.QA_ENV ?? '').trim();
export const authFile = env ? `playwright/.auth/user-${env}.json` : 'playwright/.auth/user.json';

/**
 * Written when the SSO answers "usuario y/o contraseña incorrectos" to the
 * credentials of this environment. While it exists the setup does not type
 * them again (the SSO locks the user after 3 failed logins). Saving new
 * credentials in the QA board (Environments) deletes it.
 */
export const rejectedFile = env ? `playwright/.auth/rejected-${env}.txt` : 'playwright/.auth/rejected.txt';
