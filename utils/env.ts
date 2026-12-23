import dotenv from 'dotenv';
import path from 'path';

/**
 * Execution environment. Without QA_ENV the suite uses .env (production, as
 * always). With QA_ENV=<name> (the QA board sets it) it uses .env.<name>
 * ONLY: the files are never mixed, so the credentials of one environment are
 * never sent to another one.
 */
const requested = (process.env.QA_ENV ?? '').trim();
if (requested && !/^[a-z0-9][a-z0-9-]*$/i.test(requested)) throw new Error(`QA_ENV "${requested}" is not a valid environment name`);
export const ENV_NAME = requested || 'default';
// With QA_ENV the file's values win over the process environment (override): a
// parent process that had loaded .env (production) must never make a QA run use
// the production URL or user.
dotenv.config({ path: path.resolve(__dirname, '..', requested ? `.env.${requested}` : '.env'), quiet: true, override: !!requested });

const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`);

/** Escapes a string for use inside a RegExp. */
export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Claro single sign-on portal (login). */
export const SSO_URL = withSlash(process.env.BASE_URL || 'https://usuario.claro.com.do');

/** Mi Claro web app. */
export const APP_URL = withSlash(process.env.APP_URL || 'https://miclaro.claro.com.do');

/** Public Claro page with the ClaroBot (Aivo chat), opened from Ayuda → Web. No login needed. */
export const CLAROBOT_URL = process.env.CLAROBOT_URL || 'https://www.claro.com.do/personas/servicios/otros/canales-digitales/';

/**
 * Longest wait for a page to finish loading (ms). It is a maximum, not a fixed
 * pause: tests go on as soon as the page is ready. Raise it in .env when the
 * backend is slow.
 */
export const PAGE_LOAD_TIMEOUT = Number(process.env.PAGE_LOAD_TIMEOUT) || 45_000;
