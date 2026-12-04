import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`);

/** Escapes a string for use inside a RegExp. */
export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Claro single sign-on portal (login). */
export const SSO_URL = withSlash(process.env.BASE_URL || 'https://usuario.claro.com.do');

/** Mi Claro web app. */
export const APP_URL = withSlash(process.env.APP_URL || 'https://miclaro.claro.com.do');

/**
 * Longest wait for a page to finish loading (ms). It is a maximum, not a fixed
 * pause: tests go on as soon as the page is ready. Raise it in .env when the
 * backend is slow.
 */
export const PAGE_LOAD_TIMEOUT = Number(process.env.PAGE_LOAD_TIMEOUT) || 45_000;
