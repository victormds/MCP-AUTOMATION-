// Shared state and helpers of the board. Plain ES modules, no library.

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** GET (or any request) to the board; throws with the server's message. */
export async function api(path, opts) {
  const r = await fetch(path, opts);
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.error ?? `HTTP ${r.status}`);
  return body;
}
/** Requests that change something: always JSON (the server refuses anything else). */
export const send = (method, path, body) => api(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });

export const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
export const dur = (ms) => {
  const s = Math.round((ms ?? 0) / 1000);
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const when = (iso) => (iso ? new Date(iso).toLocaleString() : '');

// ---------------------------------------------------------------- results

/** Outcomes of the summary reporter and their colours. */
export const COLORS = {
  Passed: 'var(--pass)',
  'Passed on retry': 'var(--retry)',
  'Failed by known defect': 'var(--known)',
  Failed: 'var(--fail)',
  'Defect no longer reproduces': 'var(--info)',
  Blocked: 'var(--blocked)',
  'Not applicable': 'var(--na)',
  Skipped: 'var(--na)',
  'Not run': 'var(--line)',
};
export const ORDER = Object.keys(COLORS);
export const BAD = new Set(['Failed', 'Passed on retry']);

/** Live statuses of progress.json. */
export const LIVE = {
  running: { label: 'Running', color: 'var(--info)' },
  retrying: { label: 'Retrying', color: 'var(--retry)' },
  passed: { label: 'Passed', color: 'var(--pass)' },
  known: { label: 'Known defect', color: 'var(--known)' },
  failed: { label: 'Failed', color: 'var(--fail)' },
  skipped: { label: 'Skipped', color: 'var(--na)' },
  pending: { label: 'Pending', color: 'var(--line)' },
};

export const executed = (c) => (c.Passed ?? 0) + (c['Passed on retry'] ?? 0) + (c.Failed ?? 0) + (c['Failed by known defect'] ?? 0) + (c['Defect no longer reproduces'] ?? 0);
export const passRate = (c) => {
  const e = executed(c);
  return e ? Math.round((((c.Passed ?? 0) + (c['Passed on retry'] ?? 0)) / e) * 100) : 0;
};
export const pill = (outcome) => `<span class="pill" style="background:${COLORS[outcome] ?? 'var(--na)'}">${esc(outcome)}</span>`;

export function stackBar(counts, total) {
  if (!total) return '<div class="stack"></div>';
  return `<div class="stack">${ORDER.filter((o) => counts[o])
    .map((o) => `<span title="${esc(o)}: ${counts[o]}" style="width:${(counts[o] / total) * 100}%;background:${COLORS[o]}"></span>`)
    .join('')}</div>`;
}

// ---------------------------------------------------------------- store

export const store = {
  catalog: null, // { modules, cases, listedAt, errors }
  byKey: new Map(),
  suites: [],
  envs: [],
  runs: [],
  caseHist: {},
  parallel: 1,
  state: null,
  selected: new Set(),
  env: localStorage.getItem('qa-board-env') || 'default',
};

const bus = new EventTarget();
export const on = (name, fn) => bus.addEventListener(name, (e) => fn(e.detail));
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));

/** Name of a run (new runs carry it; older ones only have the label). */
export const GROUP_NAMES = { smoke: 'Smoke Test', critical: 'Critical Test', postprod: 'Post Producción', regression: 'Full Regression', all: 'All projects', clarobot: 'ClaroBot', case: 'Single case', selection: 'Selection', module: 'Module', rerun: 'Rerun failed' };
export const runName = (r) => r?.name || GROUP_NAMES[r?.label] || r?.label || '';
export const envLabel = (id) => store.envs.find((e) => e.id === (id || 'default'))?.label ?? (id && id !== 'default' ? id : 'Production');

// ---------------------------------------------------------------- per case

export const caseKey = (c) => `${c.project} ${c.id || c.title}`;
export const lastOf = (key) => {
  const h = store.caseHist[key];
  return h?.length ? h[h.length - 1] : null;
};
export function avgMs(key) {
  const timed = (store.caseHist[key] ?? []).filter((h) => h.durationMs > 0);
  return timed.length ? timed.reduce((a, h) => a + h.durationMs, 0) / timed.length : 0;
}
/** Report of the newest archived run that has evidence of the case. */
export function evidenceOf(key) {
  const h = [...(store.caseHist[key] ?? [])].reverse().find((x) => x.testId);
  return h ? { url: `/runs/${encodeURIComponent(h.runId)}/report/#?testId=${encodeURIComponent(h.testId)}`, h } : null;
}
/**
 * Rough running time of a set of cases: their average times (20 s when
 * unknown) divided by how many cases ran at once in the archived runs
 * (store.parallel), plus the login.
 */
export function estimate(keys) {
  let ms = 0;
  for (const k of keys) ms += avgMs(k) || 20_000;
  return 30_000 + ms / Math.max(1, Math.min(store.parallel, keys.length));
}
/** How many cases ran at once: case time / wall time of the bigger archived runs. */
export function measureParallel() {
  const sum = {};
  for (const list of Object.values(store.caseHist)) for (const h of list) sum[h.runId] = (sum[h.runId] ?? 0) + (h.durationMs ?? 0);
  const ratios = store.runs.filter((r) => r.total >= 30 && r.durationMs > 0 && sum[r.runId]).map((r) => sum[r.runId] / r.durationMs).sort((a, b) => a - b);
  store.parallel = ratios.length ? Math.max(1, ratios[Math.floor(ratios.length / 2)]) : 1;
}

/** Little coloured dots: the last results of a case, oldest first. */
export function dots(list, n = 10) {
  return `<span class="dots">${(list ?? [])
    .slice(-n)
    .map((h) => `<i style="background:${COLORS[h.outcome] ?? 'var(--na)'}" title="${esc(when(h.startedAt))} · ${esc(GROUP_NAMES[h.label] ?? h.label)} · ${esc(h.outcome)}"></i>`)
    .join('')}</span>`;
}

// ---------------------------------------------------------------- toasts

export function toast(message, kind = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  $('toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), kind === 'bad' ? 7000 : 4000);
  setTimeout(() => el.remove(), kind === 'bad' ? 7500 : 4500);
}

// ---------------------------------------------------------------- runs

/**
 * Starts a run on the server, in the environment chosen at the top.
 * body: { kind: 'group'|'cases'|'modules'|'suite'|'failed'|'again', ... }
 * count/keys are only used to warn before long runs.
 */
export async function launch(body, { count, keys } = {}) {
  if (store.state?.running || store.state?.external) {
    toast('A run is already going on: wait for it or stop it (every case uses the same test account).', 'bad');
    return false;
  }
  const n = count ?? keys?.length ?? 0;
  const env = envLabel(store.env);
  if (n > 40) {
    const t = keys ? ` (about ${dur(estimate(keys))} of test time)` : '';
    if (!confirm(`Run ${plural(n, 'case')} in ${env}${t}?`)) return false;
  }
  try {
    const r = await send('POST', '/api/run', { ...body, env: store.env });
    const counted = /\bcases?\b/.test(r.started);
    toast(`Started: ${r.started}${counted ? '' : ` · ${plural(r.count, 'case')}`} · ${env}`);
    emit('launched', r);
    location.hash = '#run';
    return true;
  } catch (e) {
    toast(e.message, 'bad');
    return false;
  }
}
