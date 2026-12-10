// Execution environments: .env (the default, production) and any
// .env.<name> file next to it (.env.qa, .env.staging...), except .env.example.
//
// The board can list, create, edit and delete them. The password is written
// to the .env file (ignored by git) and NEVER sent back to the browser: the
// list only says whether one is set. Saving new credentials discards the saved
// session and the "rejected credentials" mark of that environment, so the
// next run logs in with them. The run gets QA_ENV=<name>, and utils/env.ts
// then loads only that file.

import fs from 'node:fs';
import path from 'node:path';

const NAME = /^\.env(?:\.([a-z0-9][a-z0-9-]*))?$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,29}$/;
const DEFAULTS = { app: 'https://miclaro.claro.com.do', sso: 'https://usuario.claro.com.do' };

export class EnvError extends Error {}

/** One variable of a dotenv file (no expansion; enough for the values the board edits). */
function readVar(text, key) {
  const m = new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, 'm').exec(text);
  return m ? m[1].trim().replace(/^(['"`])(.*)\1$/, '$2') : '';
}

const host = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};

const fileOf = (id) => (id === 'default' ? '.env' : `.env.${id}`);
/** Saved session and "rejected credentials" mark of an environment (see utils/auth.ts). */
const authFiles = (root, id) => {
  const suffix = id === 'default' ? '' : `-${id}`;
  return [`user${suffix}.json`, `rejected${suffix}.txt`].map((f) => path.join(root, 'playwright', '.auth', f));
};

export function listEnvironments(root) {
  const out = [];
  for (const f of fs.readdirSync(root)) {
    const m = NAME.exec(f);
    if (!m || /example/i.test(f)) continue;
    const id = m[1]?.toLowerCase() ?? 'default';
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    const app = readVar(text, 'APP_URL') || (id === 'default' ? DEFAULTS.app : '');
    const sso = readVar(text, 'BASE_URL') || (id === 'default' ? DEFAULTS.sso : '');
    const [, rejectedFile] = authFiles(root, id);
    out.push({
      id,
      file: f,
      label: readVar(text, 'QA_ENV_LABEL') || (id === 'default' ? 'Production' : id.toUpperCase()),
      app: host(app),
      sso: host(sso),
      appUrl: app,
      ssoUrl: sso,
      username: readVar(text, 'CLARO_USERNAME'),
      phone: readVar(text, 'CLARO_PHONE'),
      hasPassword: !!readVar(text, 'CLARO_PASSWORD'),
      hasCredentials: !!readVar(text, 'CLARO_USERNAME') && !!readVar(text, 'CLARO_PASSWORD'),
      // The SSO said "usuario y/o contraseña incorrectos" with these credentials: no new login until they change.
      rejected: fs.existsSync(rejectedFile),
    });
  }
  return out.sort((a, b) => (a.id === 'default' ? -1 : b.id === 'default' ? 1 : a.label.localeCompare(b.label)));
}

/** A value as one dotenv line: no line breaks; quoted so #, spaces and = stay literal. */
function quote(key, value) {
  if (/[\r\n\0]/.test(value)) throw new EnvError(`${key}: line breaks are not allowed.`);
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"') && !value.includes('\\')) return `"${value}"`;
  if (!value.includes('`')) return `\`${value}\``;
  throw new EnvError(`${key}: a value cannot hold ' " and \` at the same time.`);
}

/** Sets KEY=value in a dotenv text, in place when the key is there, else at the end. */
function setVar(text, key, value) {
  const line = `${key}=${quote(key, value)}`;
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  if (re.test(text)) return text.replace(re, () => line);
  return `${text.replace(/\s*$/, '')}\n${line}\n`;
}

function url(name, value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    throw new EnvError(`${name}: not a valid address.`);
  }
  if (u.protocol !== 'https:') throw new EnvError(`${name}: must start with https://`);
  return u.origin;
}

const text = (v, max) => String(v ?? '').trim().slice(0, max);

/**
 * Creates (isNew) or updates an environment. Fields: id, label, appUrl,
 * ssoUrl, username, password (empty on update = keep), phone.
 */
export function saveEnvironment(root, input, { isNew }) {
  const id = String(input.id ?? '').trim().toLowerCase();
  if (isNew) {
    if (!ID.test(id)) throw new EnvError('Id: lowercase letters, digits and dashes (e.g. qa, staging), up to 30.');
    if (id === 'default' || /example/.test(id)) throw new EnvError('That id is reserved.');
    if (fs.existsSync(path.join(root, fileOf(id)))) throw new EnvError(`The environment "${id}" already exists.`);
  } else if (id !== 'default' && !ID.test(id)) throw new EnvError('Unknown environment.');

  const file = path.join(root, fileOf(id));
  if (!isNew && !fs.existsSync(file)) throw new EnvError('Unknown environment.');
  const before = isNew ? '' : fs.readFileSync(file, 'utf8');

  const label = text(input.label, 60);
  const username = text(input.username, 100);
  const password = String(input.password ?? '');
  const phone = String(input.phone ?? '').replace(/\D/g, '');
  if (!label) throw new EnvError('Name: required.');
  if (!username) throw new EnvError('User: required.');
  if (password.length > 128) throw new EnvError('Password: too long.');
  if (isNew && !password) throw new EnvError('Password: required.');
  if (phone && (phone.length < 10 || phone.length > 15)) throw new EnvError('Phone: 10 digits, e.g. 8095551234.');
  const appUrl = url('Mi Claro address', text(input.appUrl, 200));
  const ssoUrl = url('Login (SSO) address', text(input.ssoUrl, 200));

  let out = before || `# Environment "${label}", created from the QA board. Ignored by git: never commit it.\n`;
  out = setVar(out, 'QA_ENV_LABEL', label);
  out = setVar(out, 'BASE_URL', ssoUrl);
  out = setVar(out, 'APP_URL', appUrl);
  out = setVar(out, 'CLARO_USERNAME', username);
  if (password) out = setVar(out, 'CLARO_PASSWORD', password);
  out = setVar(out, 'CLARO_PHONE', phone);

  const oldSso = readVar(before, 'BASE_URL') || (id === 'default' ? DEFAULTS.sso : '');
  const oldApp = readVar(before, 'APP_URL') || (id === 'default' ? DEFAULTS.app : '');
  const changedLogin = isNew || !!password || readVar(before, 'CLARO_USERNAME') !== username || oldSso.replace(/\/$/, '') !== ssoUrl || oldApp.replace(/\/$/, '') !== appUrl;
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, out, { mode: 0o600 });
  fs.renameSync(tmp, file);
  // Another user, password or server: the saved session and the rejection mark no longer apply.
  if (changedLogin) for (const f of authFiles(root, id)) fs.rmSync(f, { force: true });
  return listEnvironments(root).find((e) => e.id === id);
}

export function deleteEnvironment(root, id) {
  if (id === 'default') throw new EnvError('The default environment (.env) cannot be deleted.');
  if (!ID.test(id) || !fs.existsSync(path.join(root, fileOf(id)))) throw new EnvError('Unknown environment.');
  fs.rmSync(path.join(root, fileOf(id)));
  for (const f of authFiles(root, id)) fs.rmSync(f, { force: true });
}
