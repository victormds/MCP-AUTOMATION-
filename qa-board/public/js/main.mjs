// Entry point of the board: tabs, header, data loading and the live poll.

import { $, esc, api, store, on, emit, launch, toast, ago, dur, envLabel, measureParallel } from './core.mjs';
import { initCatalog } from './catalog.mjs';
import { paintIcons } from './icons.mjs';
import { initViewer } from './viewer.mjs';
import { initMonitor } from './monitor.mjs';
import { initSuites, loadSuites } from './suites.mjs';
import { initResults, loadResults } from './results.mjs';
import { initHistory } from './history.mjs';

paintIcons();

// ---------------------------------------------------------------- theme
if (localStorage.getItem('qa-board-theme') === 'dark') document.documentElement.classList.add('dark');
$('theme').onclick = () => {
  document.documentElement.classList.toggle('dark');
  localStorage.setItem('qa-board-theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
};

// ---------------------------------------------------------------- tabs
const TABS = ['catalog', 'run', 'suites', 'results', 'history'];
function showTab() {
  const tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'catalog';
  for (const t of TABS) $(`tab-${t}`).hidden = t !== tab;
  for (const a of $('tabs').querySelectorAll('a')) a.classList.toggle('on', a.dataset.tab === tab);
  emit('tab', tab);
}
window.addEventListener('hashchange', showTab);

// ---------------------------------------------------------------- data
async function loadCatalog(force = false) {
  try {
    if (force) $('c-refresh').disabled = true;
    store.catalog = await api(`/api/catalog${force ? '?refresh=1' : ''}`);
    store.byKey = new Map(store.catalog.cases.map((c) => [c.key, c]));
    // Cases that left the catalog leave the selection too.
    for (const k of [...store.selected]) if (!store.byKey.has(k)) store.selected.delete(k);
    $('tab-count-catalog').textContent = store.catalog.cases.length;
    emit('catalog');
    if (force) toast(`Catalog read again: ${store.catalog.cases.length} cases`);
  } catch (e) {
    $('modules').innerHTML = `<div class="alert bad">⚠ <div>The cases could not be listed: ${e.message}</div></div>`;
  } finally {
    $('c-refresh').disabled = false;
  }
}

async function loadHistory() {
  const [runs, perCase] = await Promise.all([api('/api/runs'), api('/api/case-history')]);
  store.runs = runs ?? [];
  store.caseHist = perCase ?? {};
  measureParallel();
  emit('history');
}

async function loadEnvs() {
  store.envs = await api('/api/environments');
  if (!store.envs.some((e) => e.id === store.env)) store.env = 'default';
  $('env').innerHTML = store.envs
    .map((e) => `<option value="${esc(e.id)}" ${e.hasCredentials ? "" : "disabled"}>${esc(e.label)} · ${esc(e.app || "no URL")}${e.hasCredentials ? '' : ' (no credentials)'}</option>`)
    .join('');
  $('env').value = store.env;
  $('env').disabled = store.envs.length < 2;
  $('env').title = store.envs.length < 2 ? 'Add a .env.<name> file (e.g. .env.qa) to run in another environment' : '';
}
$('env').onchange = () => {
  store.env = $('env').value;
  localStorage.setItem('qa-board-env', store.env);
  toast(`Runs will use ${envLabel(store.env)}`);
};

// ---------------------------------------------------------------- header
$('quick').addEventListener('click', (e) => {
  const b = e.target.closest('[data-quick]');
  if (!b) return;
  const q = b.dataset.quick;
  if (q === 'failed') return launch({ kind: 'failed' });
  const s = store.suites.find((x) => x.id === q);
  launch({ kind: 'group', group: q }, { count: s?.count });
});
$('status-chip').onclick = () => (location.hash = '#run');

function renderChip() {
  const s = store.state;
  const chip = $('status-chip');
  const busy = !!(s?.running || s?.external);
  for (const b of $('quick').querySelectorAll('button')) b.disabled = busy;
  $('sel-run').disabled = busy;
  if (busy) {
    const r = s.running ?? s.external;
    const p = r.progress;
    chip.className = 'chip running';
    chip.textContent = `● ${r.name}${p?.total ? ` · ${Math.min(p.done ?? 0, p.total)}/${p.total}` : ''}${p?.failed ? ` · ${p.failed} failing` : ''}`;
  } else if (s?.lastFinished) {
    const l = s.lastFinished;
    chip.className = l.exitCode === 0 ? 'chip' : 'chip failed';
    chip.textContent = `${l.stopped ? '■ Stopped' : l.exitCode === 0 ? '● Passed' : '● Failures'} · ${l.name} · ${ago(l.finishedAt)}`;
  } else if (store.runs[0]) {
    const r = store.runs[0];
    chip.className = r.counts?.Failed ? 'chip failed' : 'chip';
    chip.textContent = `● Last run ${ago(r.startedAt)} · ${dur(r.durationMs)}`;
  } else {
    chip.className = 'chip idle';
    chip.textContent = 'Idle';
  }
}

// ---------------------------------------------------------------- live poll
let timer = null;
let wasBusy = false;
async function poll() {
  clearTimeout(timer);
  try {
    store.state = await api('/api/state');
    const busy = !!(store.state.running || store.state.external);
    emit('state');
    renderChip();
    if (wasBusy && !busy) {
      // A run just finished: its results, history and evidence are archived now.
      await loadHistory();
      const l = store.state.lastFinished;
      if (l) toast(`${l.name}: ${l.stopped ? 'stopped' : l.exitCode === 0 ? 'finished without failures' : 'finished with failures'}`, l.exitCode === 0 ? 'ok' : 'bad');
    }
    wasBusy = busy;
    timer = setTimeout(poll, busy ? 1500 : 6000);
  } catch {
    $('status-chip').className = 'chip failed';
    $('status-chip').textContent = '● Board offline';
    timer = setTimeout(poll, 5000);
  }
}
on('launched', () => setTimeout(poll, 300));
on('poll', () => setTimeout(poll, 300));
on('refresh-catalog', ({ force }) => loadCatalog(force));
on('show-run', (runId) => {
  location.hash = '#results';
  loadResults(runId).then(() => window.scrollTo({ top: 0 }));
});
// The elapsed time keeps moving between polls.
setInterval(() => {
  if (store.state?.running && !$('tab-run').hidden) emit('state');
}, 1000);

// ---------------------------------------------------------------- start
initViewer();
initCatalog();
initMonitor();
initSuites();
initResults();
initHistory();
showTab();
await loadEnvs().catch(() => {});
await loadCatalog();
await loadHistory();
await loadSuites();
poll();
