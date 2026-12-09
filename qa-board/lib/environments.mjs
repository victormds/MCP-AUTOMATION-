// Execution environments: .env (the default, production) and any
// .env.<name> file next to it (.env.qa, .env.staging...), except .env.example.
// Only the name and the two addresses are shown; credentials never leave the
// files. The run gets QA_ENV=<name>, and utils/env.ts then loads only that file.

import fs from 'node:fs';
import path from 'node:path';

const NAME = /^\.env(?:\.([a-z0-9][a-z0-9-]*))?$/i;

/** One variable of a dotenv file (no expansion; enough for the two URLs and the label). */
function readVar(text, key) {
  const m = new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, 'm').exec(text);
  return m ? m[1].trim().replace(/^(['"])(.*)\1$/, '$2') : '';
}

const host = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};

export function listEnvironments(root) {
  const out = [];
  for (const f of fs.readdirSync(root)) {
    const m = NAME.exec(f);
    if (!m || /example/i.test(f)) continue;
    const id = m[1]?.toLowerCase() ?? 'default';
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    const app = readVar(text, 'APP_URL') || (id === 'default' ? 'https://miclaro.claro.com.do' : '');
    const sso = readVar(text, 'BASE_URL') || (id === 'default' ? 'https://usuario.claro.com.do' : '');
    out.push({
      id,
      file: f,
      label: readVar(text, 'QA_ENV_LABEL') || (id === 'default' ? 'Production' : id.toUpperCase()),
      app: host(app),
      sso: host(sso),
      hasCredentials: !!readVar(text, 'CLARO_USERNAME') && !!readVar(text, 'CLARO_PASSWORD'),
    });
  }
  return out.sort((a, b) => (a.id === 'default' ? -1 : b.id === 'default' ? 1 : a.id.localeCompare(b.id)));
}
