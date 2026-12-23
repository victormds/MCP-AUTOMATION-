// Test suites: named groups of cases that can be run again and again.
//
//   Built-in suites come from the tags of utils/tags.ts (Smoke, Critical,
//   Post Producción, Full Regression, ClaroBot): read only, always up to date.
//   Custom suites are kept in qa-board/suites.json. A suite can hold whole
//   modules (new cases of the module join it on their own), tags, and single
//   cases. Only case keys, module ids and tag names are stored: no code.

import fs from 'node:fs';
import path from 'node:path';

export const BUILT_IN = [
  { id: 'smoke', name: 'Smoke Test', description: 'The app is up, the login works, the main menu and its data appear (about 2 minutes)', tags: ['@smoke'], builtIn: true },
  { id: 'critical', name: 'Critical Test', description: 'What a customer cannot do without: login, session, usage, bill, payments, recharges, main Consultas', tags: ['@critical'], builtIn: true },
  { id: 'postprod', name: 'Post Producción', description: 'After a release: smoke plus every screen loading, basic security, files and load times', tags: ['@postprod'], builtIn: true },
  { id: 'regression', name: 'Full Regression', description: 'Every Mi Claro case (about 20 minutes)', tags: ['@regression'], builtIn: true },
  { id: 'clarobot', name: 'ClaroBot', description: 'The Aivo chat of the public Claro site (Ayuda → Web): channels, menus, queries and the chat window. No login (about 1 minute)', tags: ['@clarobot'], builtIn: true },
];

const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const TAG = /^@[a-z0-9-]{1,30}$/;

export function createSuites(file) {
  const read = () => {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Array.isArray(data.suites) ? data.suites : [];
    } catch {
      return [];
    }
  };
  const write = (suites) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ suites }, null, 2) + '\n', 'utf8');
  };

  /** Checks and cleans what the browser sent; throws with a clear message. */
  const clean = (input, catalog) => {
    const name = String(input?.name ?? '').trim().slice(0, 80);
    if (!name) throw new Error('The suite needs a name.');
    const moduleIds = new Set(catalog.modules.map((m) => m.id));
    const caseKeys = new Set(catalog.cases.map((c) => c.key));
    const modules = [...new Set((input.modules ?? []).map(String))].filter((m) => moduleIds.has(m));
    const tags = [...new Set((input.tags ?? []).map(String))].filter((t) => TAG.test(t));
    const cases = [...new Set((input.cases ?? []).map(String))].filter((k) => caseKeys.has(k));
    if (!modules.length && !tags.length && !cases.length) throw new Error('Choose at least one module, tag or case.');
    return { name, description: String(input.description ?? '').trim().slice(0, 300), modules, tags, cases };
  };

  return {
    list() {
      return [...BUILT_IN, ...read()];
    },
    get(id) {
      return this.list().find((s) => s.id === id) ?? null;
    },
    create(input, catalog) {
      const suites = read();
      const data = clean(input, catalog);
      const base = data.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'suite';
      let id = base;
      for (let n = 2; BUILT_IN.some((s) => s.id === id) || suites.some((s) => s.id === id); n++) id = `${base}-${n}`;
      const now = new Date().toISOString();
      const suite = { id, ...data, createdAt: now, updatedAt: now };
      write([...suites, suite]);
      return suite;
    },
    update(id, input, catalog) {
      if (BUILT_IN.some((s) => s.id === id)) throw new Error('Built-in suites come from the tags and cannot be edited.');
      const suites = read();
      const i = suites.findIndex((s) => s.id === id);
      if (i < 0) throw new Error('Suite not found.');
      suites[i] = { ...suites[i], ...clean(input, catalog), updatedAt: new Date().toISOString() };
      write(suites);
      return suites[i];
    },
    remove(id) {
      if (BUILT_IN.some((s) => s.id === id)) throw new Error('Built-in suites cannot be deleted.');
      const suites = read();
      if (!suites.some((s) => s.id === id)) throw new Error('Suite not found.');
      write(suites.filter((s) => s.id !== id));
    },
    validId: (id) => ID.test(id),
  };
}

/** Cases of a suite, from the current catalog: modules + tags + single cases. Keys no longer in the catalog are reported apart. */
export function resolveSuite(suite, catalog) {
  const keys = new Set();
  for (const c of catalog.cases) {
    if (suite.modules?.includes(c.module) || suite.tags?.some((t) => c.tags.includes(t))) keys.add(c.key);
  }
  const known = new Set(catalog.cases.map((c) => c.key));
  const missing = [];
  for (const k of suite.cases ?? []) {
    if (known.has(k)) keys.add(k);
    else missing.push(k);
  }
  return { cases: catalog.cases.filter((c) => keys.has(c.key)), missing };
}
