// QA execution board for the Mi Claro suite.
//
//   npm run board            -> http://127.0.0.1:4321
//
// Serves the board, starts runs of a test group (by tag) and shows their
// progress, results, history and the Playwright HTML report. It only listens
// on this machine (127.0.0.1) and only starts the groups listed in GROUPS:
// no command is built from text sent by the browser.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORTS = path.join(ROOT, 'reports');
const RUNS = path.join(REPORTS, 'runs');
const PUBLIC = path.join(ROOT, 'qa-board', 'public');
const HTML_REPORT = path.join(ROOT, 'playwright-report');
const CLI = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const HOST = '127.0.0.1';
const PORT = Number(process.env.BOARD_PORT || 4321);

/** Groups that can be started from the board, and the tag each one runs. */
const GROUPS = {
  smoke: { tag: '@smoke', name: 'Smoke Test' },
  critical: { tag: '@critical', name: 'Critical Test' },
  postprod: { tag: '@postprod', name: 'Post Producción' },
  regression: { tag: '@regression', name: 'Full Regression' },
};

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
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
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

function startRun(group) {
  const g = GROUPS[group];
  if (!g) return { error: `unknown group "${group}"` };
  if (current) return { error: `a run is already going on (${current.group})` };
  const child = spawn(process.execPath, [CLI, 'test', '--grep', g.tag], {
    cwd: ROOT,
    env: { ...process.env, QA_RUN_LABEL: group, FORCE_COLOR: '0', CI: '' },
    windowsHide: true,
  });
  current = { group, name: g.name, startedAt: new Date().toISOString(), log: [], child };
  const keep = (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (!line.trim()) continue;
      current?.log.push(line);
      if (current && current.log.length > 300) current.log.shift();
    }
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  child.on('close', (code) => {
    lastFinished = { group, name: g.name, startedAt: current?.startedAt, finishedAt: new Date().toISOString(), exitCode: code, log: current?.log.slice(-60) ?? [] };
    current = null;
  });
  return { started: group };
}

function state() {
  const progress = readJson(path.join(REPORTS, 'progress.json'), null);
  return {
    groups: Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, v.name])),
    running: current ? { group: current.group, name: current.name, startedAt: current.startedAt, log: current.log.slice(-40), progress } : null,
    lastFinished,
    hasHtmlReport: fs.existsSync(path.join(HTML_REPORT, 'index.html')),
  };
}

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
      return s?.run ? { ...s.run, runId: d, hasReport: fs.existsSync(path.join(RUNS, d, 'report', 'index.html')), secrets: readJson(path.join(RUNS, d, 'secrets.json'), s.run.secrets ?? null) } : null;
    })
    .filter(Boolean);
}

/**
 * Result of every case in the archived runs, oldest first:
 * { "<project> <id or title>": [{ runId, label, startedAt, outcome, durationMs }] }.
 */
function caseHistory() {
  if (!fs.existsSync(RUNS)) return {};
  const out = {};
  for (const d of fs.readdirSync(RUNS).filter((x) => /^[\w-]+$/.test(x)).sort()) {
    const s = readJson(path.join(RUNS, d, 'summary.json'), null);
    if (!s?.cases) continue;
    for (const c of s.cases) {
      if (c.outcome === 'Not run') continue;
      const key = `${c.project} ${c.id || c.title}`;
      (out[key] ??= []).push({ runId: d, label: s.run.label, startedAt: s.run.startedAt, outcome: c.outcome, durationMs: c.durationMs, title: c.title });
    }
  }
  return out;
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 10_000) req.destroy();
    });
    req.on('end', () => resolve(body));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}`);
  const p = url.pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveFile(res, PUBLIC, 'index.html');
    if (req.method === 'GET' && p.startsWith('/assets/')) return serveFile(res, PUBLIC, p.slice('/assets/'.length));
    if (req.method === 'GET' && p === '/api/state') return send(res, 200, state());
    if (req.method === 'GET' && p === '/api/summary') {
      const label = url.searchParams.get('label');
      const file = label && /^[a-z]+$/.test(label) ? path.join(REPORTS, `latest-${label}.json`) : path.join(REPORTS, 'summary.json');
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
      const { group } = JSON.parse((await readBody(req)) || '{}');
      const r = startRun(String(group));
      return send(res, r.error ? 409 : 202, r);
    }
    if (req.method === 'POST' && p === '/api/stop') {
      if (!current) return send(res, 409, { error: 'nothing is running' });
      current.child.kill();
      return send(res, 202, { stopping: current.group });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e?.message ?? e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`QA board: http://${HOST}:${PORT}  (Ctrl+C to stop)`);
});
