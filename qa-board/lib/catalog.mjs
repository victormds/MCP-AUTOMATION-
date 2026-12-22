// Test catalog: every automated case, taken from Playwright's own list
// (playwright test --list --reporter=json), so the board never keeps a copy of
// the cases. It is listed again only when a test file, the tags or the config
// change, and the board refreshes on its own: a new case shows up without any
// registration.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { MODULES, moduleOf } from './modules.mjs';

/** Files whose change means the list may have changed. */
function signature(root) {
  const parts = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|mjs|js)$/.test(e.name)) parts.push(`${p}:${fs.statSync(p).mtimeMs}`);
    }
  };
  walk(path.join(root, 'tests'));
  for (const f of ['playwright.config.ts', 'utils/tags.ts']) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) parts.push(`${p}:${fs.statSync(p).mtimeMs}`);
  }
  return parts.sort().join('|');
}

function listTests(root, cli) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'test', '--list', '--reporter=json'], { cwd: root, windowsHide: true, env: { ...process.env, FORCE_COLOR: '0' } });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => {
      try {
        resolve(JSON.parse(out));
      } catch {
        reject(new Error(`playwright --list failed (exit ${code}): ${err.slice(0, 500)}`));
      }
    });
  });
}

const idOf = (title) => /^((?:TC|LOGIN|REG|CB)-\d+)/.exec(title)?.[1] ?? '';

/** Builds the catalog from the JSON list. */
function build(report) {
  const cases = [];
  const walk = (suite, describes) => {
    for (const s of suite.suites ?? []) walk(s, s.title && !/\.ts$/.test(s.title) ? [...describes, s.title] : describes);
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        if (t.projectName === 'setup') continue;
        const file = spec.file.replace(/\\/g, '/');
        const titlePath = [...describes, spec.title];
        const mod = moduleOf(file, titlePath);
        const id = idOf(spec.title);
        cases.push({
          key: `${t.projectName} ${id || spec.title}`,
          id,
          title: spec.title,
          name: spec.title.replace(/^\S+ - /, ''),
          file,
          line: spec.line,
          project: t.projectName,
          describes,
          tags: (spec.tags ?? []).map((x) => `@${x}`),
          module: mod.id,
          // Line for --test-list: "[project] › file › describe › title".
          listLine: [`[${t.projectName}]`, file, ...titlePath].join(' › '),
        });
        if (!MODULES.some((m) => m.id === mod.id) && !extraModules.has(mod.id)) extraModules.set(mod.id, mod);
      }
    }
  };
  const extraModules = new Map();
  walk({ suites: report.suites }, []);
  // Keys must be unique: a repeated one gets its file added.
  const seen = new Map();
  for (const c of cases) seen.set(c.key, (seen.get(c.key) ?? 0) + 1);
  for (const c of cases) if (seen.get(c.key) > 1) c.key = `${c.key} (${c.file}:${c.line})`;
  cases.sort((a, b) => (a.id && b.id ? a.id.localeCompare(b.id, 'en', { numeric: true }) : a.title.localeCompare(b.title)));
  const modules = [...MODULES, ...extraModules.values()]
    .map((m) => ({ ...m, count: cases.filter((c) => c.module === m.id).length }))
    .filter((m) => m.count > 0);
  return { modules, cases, listedAt: new Date().toISOString(), errors: (report.errors ?? []).map((e) => e.message ?? String(e)) };
}

export function createCatalog(root, cli) {
  let cache = null;
  let cacheSig = '';
  let pending = null;
  return {
    /** The catalog, listed again when a test file changed since the last time. */
    async get({ force = false } = {}) {
      const sig = signature(root);
      if (!force && cache && sig === cacheSig) return cache;
      pending ??= listTests(root, cli)
        .then((report) => {
          cache = build(report);
          cacheSig = sig;
          return cache;
        })
        .finally(() => (pending = null));
      return pending;
    },
    /** Cases by key, for building a run. */
    async byKey() {
      const c = await this.get();
      return new Map(c.cases.map((x) => [x.key, x]));
    },
  };
}
