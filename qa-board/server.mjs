// QA board: test management for the Mi Claro suite.
//
//   npm run board            -> http://127.0.0.1:4321
//
// Organises the automated cases by functional module (catalog from
// Playwright's own list), runs a case, a selection, modules, suites, the full
// regression or only the failures, in the environment chosen, and shows the
// run live, its evidence and the history.
//
// Safety:
//   - It only listens on this machine (127.0.0.1) and only answers requests
//     for its own host; requests that change something must be JSON from the
//     board's own page (a web page open in the browser cannot start runs).
//   - No command is built from text sent by the browser: a run is a list of
//     cases taken from the catalog (playwright test --test-list <file>) or one
//     of the known tags; the environment must be one of the .env files.
//   - One run at a time: every case uses the same test account.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createCatalog } from './lib/catalog.mjs';
import { createSuites, resolveSuite, BUILT_IN } from './lib/suites.mjs';
import { listEnvironments, saveEnvironment, deleteEnvironment, EnvError } from './lib/environments.mjs';
import { toExcel, toPdf } from './lib/export.mjs';
import { screenshotsOf, finalShot } from './lib/screenshots.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORTS = path.join(ROOT, 'reports');
const RUNS = path.join(REPORTS, 'runs');
const SELECTIONS = path.join(REPORTS, '.board');
const PUBLIC = path.join(ROOT, 'qa-board', 'public');
const HTML_REPORT = path.join(ROOT, 'playwright-report');
const CLI = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const HOST = '127.0.0.1';
const PORT = Number(process.env.BOARD_PORT || 4321);
const ALLOWED_HOSTS = new Set([`${HOST}:${PORT}`, `localhost:${PORT}`]);

const catalog = createCatalog(ROOT, CLI);
const suites = createSuites(path.join(ROOT, 'qa-board', 'suites.json'));

/** Tag groups (the built-in suites), by id. */
const GROUPS = Object.fromEntries(BUILT_IN.map((s) => [s.id, { tag: s.tags[0], name: s.name }]));

/** The run in progress (only one at a time) and the last one that finished. */
let current = null;
let lastFinished = null;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

/** Serves a file from base, refusing any path that leaves it. */
function serveFile(res, base, rel) {
  const file = path.resolve(base, '.' + path.posix.normalize('/' + decodeURIComponent(rel)));
  if (!file.startsWith(base + path.sep) && file !== base) return send(res, 403, { error: 'forbidden' });
  let target = file;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
  if (!fs.existsSync(target)) return send(res, 404, { error: 'not found' });
  send(res, 200, fs.readFileSync(target), TYPES[path.extname(target).toLowerCase()] ?? 'application/octet-stream');
}

class BadRequest extends Error {}

// ---------------------------------------------------------------- runs

/** Archived runs (reports/runs/<runId>/), newest first. */
function listRuns() {
  if (!fs.existsSync(RUNS)) return [];
  return fs
    .readdirSync(RUNS)
    .filter((d) => /^[\w-]+$/.test(d) && fs.existsSync(path.join(RUNS, d, 'summary.json')))
    .sort()
    .reverse()
    .map((d) => {
      const s = readJson(path.join(RUNS, d, 'summary.json'), null);
      return s?.run
        ? {
            ...s.run,
            runId: d,
            hasReport: fs.existsSync(path.join(RUNS, d, 'report', 'index.html')),
            hasSelection: fs.existsSync(path.join(RUNS, d, 'selection.txt')),
            secrets: readJson(path.join(RUNS, d, 'secrets.json'), s.run.secrets ?? null),
          }
        : null;
    })
    .filter(Boolean);
}

/**
 * Result of every case in the archived runs, oldest first:
 * { "<project> <id or title>": [{ runId, label, startedAt, outcome, durationMs, testId }] }.
 */
function caseHistory() {
  if (!fs.existsSync(RUNS)) return {};
  const out = {};
  for (const d of fs.readdirSync(RUNS).filter((x) => /^[\w-]+$/.test(x)).sort()) {
    const s = readJson(path.join(RUNS, d, 'summary.json'), null);
    if (!s?.cases) continue;
    const hasReport = fs.existsSync(path.join(RUNS, d, 'report', 'index.html'));
    const shots = hasReport ? screenshotsOf(path.join(RUNS, d, 'report')) : {};
    for (const c of s.cases) {
      if (c.outcome === 'Not run') continue;
      const key = `${c.project} ${c.id || c.title}`;
      (out[key] ??= []).push({ runId: d, label: s.run.label, startedAt: s.run.startedAt, outcome: c.outcome, durationMs: c.durationMs, title: c.title, testId: hasReport ? c.testId : undefined, error: c.error, shot: finalShot(shots[c.testId]) ? `/runs/${encodeURIComponent(d)}/report/${finalShot(shots[c.testId]).path}` : undefined });
    }
  }
  return out;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Turns a run request from the board into what to run. Everything comes from
 * the catalog, the suites file, the archived runs or the tag list.
 *   { kind: 'group', group }                 a tag group (smoke, critical, postprod, regression)
 *   { kind: 'cases', keys: [...] }           cases of the catalog
 *   { kind: 'modules', modules: [...] }      every case of the modules
 *   { kind: 'suite', suite }                 a suite (built-in ones run by tag)
 *   { kind: 'failed', runId? }               the failures of a run (default: the newest)
 *   { kind: 'again', runId }                 the same cases as an archived run
 */
async function plan(body) {
  const kind = String(body?.kind ?? 'group');
  const cat = await catalog.get();
  const byKey = new Map(cat.cases.map((c) => [c.key, c]));
  const list = (cases, label, name) => {
    if (!cases.length) throw new BadRequest('Nothing to run: the selection has no cases.');
    return { label, name, kind, cases };
  };

  if (kind === 'group') {
    const g = GROUPS[String(body.group)];
    if (!g) throw new BadRequest(`Unknown group "${body.group}".`);
    return { label: String(body.group), name: g.name, kind, tag: g.tag, count: cat.cases.filter((c) => c.tags.includes(g.tag)).length };
  }
  if (kind === 'cases') {
    const keys = Array.isArray(body.keys) ? body.keys.map(String) : [];
    const cases = keys.map((k) => byKey.get(k)).filter(Boolean);
    if (cases.length !== keys.length) throw new BadRequest('Some cases are no longer in the catalog: refresh the page.');
    const name = cases.length === 1 ? `${cases[0].id || 'Case'} · ${cases[0].name}` : `Selection · ${plural(cases.length, 'case')}`;
    return list(cases, cases.length === 1 ? 'case' : 'selection', name);
  }
  if (kind === 'modules') {
    const ids = new Set(Array.isArray(body.modules) ? body.modules.map(String) : []);
    const mods = cat.modules.filter((m) => ids.has(m.id));
    if (!mods.length || mods.length !== ids.size) throw new BadRequest('Unknown module.');
    const name = mods.length === 1 ? `Module · ${mods[0].name}` : `Modules · ${mods.map((m) => m.name).join(', ')}`;
    return list(cat.cases.filter((c) => ids.has(c.module)), 'module', name);
  }
  if (kind === 'suite') {
    const suite = suites.get(String(body.suite));
    if (!suite) throw new BadRequest('Suite not found.');
    if (suite.builtIn) return { label: suite.id, name: suite.name, kind, tag: suite.tags[0], count: cat.cases.filter((c) => c.tags.includes(suite.tags[0])).length };
    return list(resolveSuite(suite, cat).cases, `suite-${suite.id}`, `Suite · ${suite.name}`);
  }
  if (kind === 'failed') {
    const runs = listRuns();
    const run = body.runId ? runs.find((r) => r.runId === String(body.runId)) : runs[0];
    if (!run) throw new BadRequest('No archived run to take the failures from.');
    const summary = readJson(path.join(RUNS, run.runId, 'summary.json'), null);
    const failed = (summary?.cases ?? []).filter((c) => c.outcome === 'Failed');
    if (!failed.length) throw new BadRequest('That run has no failed cases.');
    const cases = failed.map((c) => byKey.get(`${c.project} ${c.id || c.title}`)).filter(Boolean);
    return list(cases, 'rerun', `Rerun failed · ${plural(cases.length, 'case')} of ${new Date(run.startedAt).toLocaleString('en-GB')}`);
  }
  if (kind === 'again') {
    const run = listRuns().find((r) => r.runId === String(body.runId));
    if (!run) throw new BadRequest('Run not found.');
    if (GROUPS[run.label] && !run.hasSelection) return { label: run.label, name: GROUPS[run.label].name, kind: 'group', tag: GROUPS[run.label].tag, count: run.total };
    if (!run.hasSelection) throw new BadRequest('That run was started from the terminal: its selection is not known.');
    // Only lines that are still cases of the catalog are run again.
    const known = new Map(cat.cases.map((c) => [c.listLine, c]));
    const lines = fs.readFileSync(path.join(RUNS, run.runId, 'selection.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
    return list(lines.map((l) => known.get(l)).filter(Boolean), run.label, run.name ? `Again · ${run.name}` : 'Run again');
  }
  throw new BadRequest(`Unknown kind of run "${kind}".`);
}

function startRun(p, envId) {
  if (current) throw new BadRequest(`A run is already going on (${current.name}). Wait for it or stop it.`);
  const envs = listEnvironments(ROOT);
  const env = envs.find((e) => e.id === (envId || 'default'));
  if (!env) throw new BadRequest('Unknown environment.');
  if (!env.hasCredentials) throw new BadRequest(`${env.label} has no user / password. Add them in Environments.`);
  if (env.rejected) throw new BadRequest(`The SSO rejected the user / password of ${env.label}. Correct them in Environments before running (3 failed logins lock the user).`);

  const args = [CLI, 'test'];
  const extraEnv = {};
  let count = p.count ?? 0;
  if (p.tag) {
    args.push('--grep', p.tag);
  } else {
    fs.mkdirSync(SELECTIONS, { recursive: true });
    const file = path.join(SELECTIONS, `selection-${Date.now()}.txt`);
    fs.writeFileSync(file, p.cases.map((c) => c.listLine).join('\n') + '\n', 'utf8');
    args.push('--test-list', file);
    extraEnv.QA_TEST_LIST = file;
    count = p.cases.length;
    // Keep only the last 30 selection files.
    const old = fs.readdirSync(SELECTIONS).filter((f) => f.startsWith('selection-')).sort();
    for (const f of old.slice(0, Math.max(0, old.length - 30))) fs.rmSync(path.join(SELECTIONS, f), { force: true });
  }

  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    env: { ...process.env, ...extraEnv, QA_RUN_LABEL: p.label, QA_RUN_NAME: p.name, QA_RUN_KIND: p.kind, QA_ENV: env.id === 'default' ? '' : env.id, FORCE_COLOR: '0', CI: '' },
    windowsHide: true,
  });
  current = { label: p.label, name: p.name, kind: p.kind, env: env.id, envLabel: env.label, count, startedAt: new Date().toISOString(), log: [], child, stopping: false };
  const keep = (chunk) => {
    // eslint-disable-next-line no-control-regex
    for (const line of chunk.toString().replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      current?.log.push(line);
      if (current && current.log.length > 400) current.log.shift();
    }
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  child.on('close', (code) => {
    const run = current;
    lastFinished = {
      label: run?.label,
      name: run?.name,
      env: run?.env,
      envLabel: run?.envLabel,
      startedAt: run?.startedAt,
      finishedAt: new Date().toISOString(),
      exitCode: code,
      stopped: !!run?.stopping,
      log: run?.log.slice(-120) ?? [],
      progress: readJson(path.join(REPORTS, 'progress.json'), null),
      runId: listRuns()[0]?.runId ?? null,
    };
    current = null;
  });
  return { started: p.name, count, env: env.id };
}

/** Stops the run and everything it started (browsers included). */
function stopRun() {
  if (!current) throw new BadRequest('Nothing is running.');
  current.stopping = true;
  const pid = current.child.pid;
  if (process.platform === 'win32' && pid) spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true });
  else current.child.kill('SIGTERM');
  return { stopping: current.name };
}

function state() {
  const progress = readJson(path.join(REPORTS, 'progress.json'), null);
  // A run started from the terminal: shown too (read only).
  const external = !current && progress?.running && Date.now() - new Date(progress.updatedAt).getTime() < 10 * 60_000 ? progress : null;
  return {
    groups: Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, v.name])),
    running: current
      ? { label: current.label, name: current.name, kind: current.kind, env: current.env, envLabel: current.envLabel, count: current.count, startedAt: current.startedAt, stopping: current.stopping, log: current.log.slice(-200), progress }
      : null,
    external: external ? { name: external.name || external.label, env: external.env, startedAt: external.startedAt, progress: external } : null,
    lastFinished,
    hasHtmlReport: fs.existsSync(path.join(HTML_REPORT, 'index.html')),
  };
}

/** Screenshots of every case of an archived run: { testId: [{ name, url, retry }] }. */
function runShots(runId) {
  const report = path.join(RUNS, runId, 'report');
  const out = {};
  for (const [testId, list] of Object.entries(screenshotsOf(report))) {
    out[testId] = list.map((s) => ({ name: s.name, retry: s.retry, url: `/runs/${encodeURIComponent(runId)}/report/${s.path}`, file: path.join(report, s.path) }));
  }
  return out;
}

/** An archived run as Excel or PDF, downloaded as a file. */
async function exportRun(res, runId, format, shotsMode = 'all') {
  const summary = readJson(path.join(RUNS, runId, 'summary.json'), null);
  if (!summary?.run) return send(res, 404, { error: 'Run not found.' });
  const cat = await catalog.get();
  const byKey = new Map(cat.cases.map((c) => [c.key, c]));
  const mods = new Map(cat.modules.map((m) => [m.id, m]));
  const env = listEnvironments(ROOT).find((e) => e.id === (summary.run.env || 'default'));
  const ctx = {
    runId,
    envLabel: env?.label ?? summary.run.env ?? 'Production',
    boardUrl: `http://${HOST}:${PORT}`,
    hasReport: fs.existsSync(path.join(RUNS, runId, 'report', 'index.html')),
    moduleOf: (c) => mods.get(byKey.get(`${c.project} ${c.id || c.title}`)?.module),
    shots: runShots(runId),
    shotsMode: ['all', 'issues', 'none'].includes(shotsMode) ? shotsMode : 'all',
  };
  const body = format === 'pdf' ? await toPdf(summary, ctx) : await toExcel(summary, ctx);
  res.writeHead(200, {
    'content-type': format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'content-disposition': `attachment; filename="qa-report-${runId}.${format}"`,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

// ---------------------------------------------------------------- http

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 200_000) {
        reject(new BadRequest('Request too large.'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
  });
}

async function jsonBody(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new BadRequest('JSON expected.');
  try {
    return JSON.parse((await readBody(req)) || '{}');
  } catch (e) {
    if (e instanceof BadRequest) throw e;
    throw new BadRequest('Invalid JSON.');
  }
}

/** Requests for another host (DNS rebinding) or that change something from another page are refused. */
function allowed(req) {
  if (!ALLOWED_HOSTS.has(String(req.headers.host ?? ''))) return false;
  if (req.method === 'GET') return true;
  const origin = req.headers.origin;
  return !origin || [...ALLOWED_HOSTS].some((h) => origin === `http://${h}`);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}`);
  const p = url.pathname;
  try {
    if (!allowed(req)) return send(res, 403, { error: 'forbidden' });
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveFile(res, PUBLIC, 'index.html');
    if (req.method === 'GET' && p.startsWith('/assets/')) return serveFile(res, PUBLIC, p.slice('/assets/'.length));
    if (req.method === 'GET' && p === '/api/state') return send(res, 200, state());
    if (req.method === 'GET' && p === '/api/summary') {
      const label = url.searchParams.get('label');
      const file = label && /^[a-z0-9-]+$/.test(label) ? path.join(REPORTS, `latest-${label}.json`) : path.join(REPORTS, 'summary.json');
      return send(res, 200, readJson(file, null));
    }
    if (req.method === 'GET' && p === '/api/history') return send(res, 200, readJson(path.join(REPORTS, 'history.json'), []));
    if (req.method === 'GET' && p === '/api/latest') {
      const runs = Object.keys(GROUPS)
        .concat('all')
        .map((label) => readJson(path.join(REPORTS, `latest-${label}.json`), null)?.run)
        .filter(Boolean);
      return send(res, 200, runs);
    }
    if (req.method === 'GET' && p === '/api/runs') return send(res, 200, listRuns());
    if (req.method === 'GET' && p === '/api/case-history') return send(res, 200, caseHistory());
    if (req.method === 'GET' && p === '/api/catalog') return send(res, 200, await catalog.get({ force: url.searchParams.get('refresh') === '1' }));
    if (req.method === 'GET' && p === '/api/environments') return send(res, 200, listEnvironments(ROOT));
    if (req.method === 'GET' && p === '/api/suites') {
      const cat = await catalog.get();
      return send(res, 200, suites.list().map((s) => {
        const r = s.builtIn ? { cases: cat.cases.filter((c) => c.tags.includes(s.tags[0])), missing: [] } : resolveSuite(s, cat);
        return { ...s, count: r.cases.length, missing: r.missing };
      }));
    }
    const exportApi = /^\/api\/runs\/([\w-]+)\/export\.(pdf|xlsx)$/.exec(p);
    if (req.method === 'GET' && exportApi) return exportRun(res, exportApi[1], exportApi[2], url.searchParams.get('shots') ?? 'all');
    const shotsApi = /^\/api\/runs\/([\w-]+)\/shots$/.exec(p);
    if (req.method === 'GET' && shotsApi) return send(res, 200, Object.fromEntries(Object.entries(runShots(shotsApi[1])).map(([k, v]) => [k, v.map(({ file, ...s }) => s)])));
    const runApi = /^\/api\/runs\/([\w-]+)$/.exec(p);
    if (req.method === 'GET' && runApi) return send(res, 200, readJson(path.join(RUNS, runApi[1], 'summary.json'), null));
    const runReport = /^\/runs\/([\w-]+)\/report(\/.*)?$/.exec(p);
    if (req.method === 'GET' && runReport) {
      const base = path.join(RUNS, runReport[1], 'report');
      if (!fs.existsSync(base)) return send(res, 404, { error: 'this run has no HTML report' });
      return serveFile(res, base, runReport[2] || '/');
    }
    if (req.method === 'GET' && p === '/summary.md') return serveFile(res, REPORTS, 'summary.md');
    if (req.method === 'GET' && (p === '/report' || p.startsWith('/report/'))) return serveFile(res, HTML_REPORT, p.slice('/report'.length) || '/');

    if (req.method === 'POST' && p === '/api/run') {
      const body = await jsonBody(req);
      // Old board button: { group }.
      const request = body.kind ? body : { kind: 'group', group: body.group };
      return send(res, 202, startRun(await plan(request), String(body.env ?? 'default')));
    }
    if (req.method === 'POST' && p === '/api/environments') {
      if (current) throw new BadRequest('Wait for the run to end before changing environments.');
      return send(res, 201, saveEnvironment(ROOT, await jsonBody(req), { isNew: true }));
    }
    const envApi = /^\/api\/environments\/([a-z0-9-]+)$/.exec(p);
    if (envApi && (req.method === 'PUT' || req.method === 'DELETE')) {
      if (current) throw new BadRequest('Wait for the run to end before changing environments.');
      if (req.method === 'DELETE') {
        deleteEnvironment(ROOT, envApi[1]);
        return send(res, 200, { deleted: envApi[1] });
      }
      return send(res, 200, saveEnvironment(ROOT, { ...(await jsonBody(req)), id: envApi[1] }, { isNew: false }));
    }
    if (req.method === 'POST' && p === '/api/stop') return send(res, 202, stopRun());
    if (req.method === 'POST' && p === '/api/suites') return send(res, 201, suites.create(await jsonBody(req), await catalog.get()));
    const suiteApi = /^\/api\/suites\/([a-z0-9-]+)$/.exec(p);
    if (suiteApi && req.method === 'PUT') return send(res, 200, suites.update(suiteApi[1], await jsonBody(req), await catalog.get()));
    if (suiteApi && req.method === 'DELETE') {
      suites.remove(suiteApi[1]);
      return send(res, 200, { deleted: suiteApi[1] });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    const known = e instanceof BadRequest || e instanceof EnvError || /^(The suite|Choose at least|Built-in|Suite not found)/.test(String(e?.message));
    send(res, known ? 400 : 500, { error: String(e?.message ?? e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`QA board: http://${HOST}:${PORT}  (Ctrl+C to stop)`);
  catalog.get().catch((e) => console.error(e.message)); // warm the catalog
});
