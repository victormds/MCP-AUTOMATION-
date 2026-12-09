// Execution: the run in progress (or the last one), live from progress.json.

import { $, esc, store, send, launch, toast, on, emit, dur, when, plural, envLabel, LIVE } from './core.mjs';
import { icon } from './icons.mjs';
import { openViewer, shotsOf, thumb } from './viewer.mjs';

let filter = 'all';
let shots = {}; // testId -> screenshots of the finished run
let shotsRun = '';
let listed = []; // rows shown, for the viewer
let lastHtml = '';
const STATUS_ORDER = ['running', 'retrying', 'failed', 'known', 'passed', 'skipped', 'pending'];

/** What the page shows: the board's run, one started from the terminal, or the last one that finished. */
function shownRun(s) {
  if (s?.running) {
    const p = s.running.progress;
    // progress.json still holds the previous run until Playwright starts.
    const fresh = p && p.startedAt && new Date(p.startedAt) >= new Date(new Date(s.running.startedAt).getTime() - 2000);
    return { mode: 'running', ...s.running, progress: fresh ? p : null };
  }
  if (s?.external) return { mode: 'external', ...s.external, kind: 'terminal' };
  if (s?.lastFinished) return { mode: 'finished', ...s.lastFinished };
  return null;
}

function counts(tests) {
  const c = Object.fromEntries(Object.keys(LIVE).map((k) => [k, 0]));
  for (const t of tests) c[t.status] = (c[t.status] ?? 0) + 1;
  return c;
}

export function renderMonitor() {
  const s = store.state;
  const run = shownRun(s);
  $('run-empty').hidden = !!run;
  $('run-view').hidden = !run;
  $('tab-live').hidden = !(s?.running || s?.external);
  if (!run) return;

  const p = run.progress ?? null;
  const tests = p?.tests ?? [];
  const c = counts(tests);
  const total = p?.total || run.count || tests.length || 0;
  const finished = c.passed + c.failed + c.known + c.skipped;
  const pct = total ? Math.round((finished / total) * 100) : 0;
  const start = new Date(p?.startedAt ?? run.startedAt).getTime();
  const end = run.mode === 'finished' ? new Date(run.finishedAt).getTime() : Date.now();
  const elapsed = end - start;

  $('r-kind').textContent = { running: '● Running now', external: '● Running from the terminal (read only)', finished: run.stopped ? '■ Stopped' : '✓ Finished' }[run.mode];
  $('r-kind').className = run.mode === 'finished' ? 'muted' : 'live-text';
  $('r-name').textContent = run.name || 'Run';
  $('r-meta').innerHTML = [
    `<span class="badge na">Environment: ${esc(run.envLabel || envLabel(run.env))}</span>`,
    `<span class="badge na">${plural(total, 'case')}</span>`,
    `<span class="muted">started ${esc(when(run.startedAt))}</span>`,
  ].join(' ');

  // Actions
  const actions = [];
  if (run.mode === 'running') actions.push(`<button class="btn danger" id="r-stop" ${run.stopping ? 'disabled' : ''}>${run.stopping ? 'Stopping…' : `${icon('stop', 12)} Stop run`}</button>`);
  if (run.mode === 'finished' && run.runId) {
    actions.push(`<a class="btn" href="/runs/${encodeURIComponent(run.runId)}/report/" target="_blank" rel="noopener">${icon('report', 14)} Open report</a>`);
    actions.push(`<button class="btn" data-act="results">View results</button>`);
    actions.push(`<a class="btn" href="/api/runs/${encodeURIComponent(run.runId)}/export.pdf" download>${icon('download', 14)} PDF</a>`);
    actions.push(`<a class="btn" href="/api/runs/${encodeURIComponent(run.runId)}/export.xlsx" download>${icon('download', 14)} Excel</a>`);
    actions.push(`<button class="btn" data-act="again">${icon('retry', 14)} Run again</button>`);
    if (c.failed) actions.push(`<button class="btn primary" data-act="failed">${icon('retry', 14)} Rerun ${c.failed} failed</button>`);
  }
  $('r-actions').innerHTML = actions.join('');

  // Banner at the end
  if (run.mode === 'finished') {
    const ok = !c.failed && run.exitCode === 0;
    $('r-banner').innerHTML = run.stopped
      ? `<div class="alert info">■ <div>The run was stopped after ${plural(finished, 'case')} of ${total}.</div></div>`
      : ok
        ? `<div class="alert ok">✓ <div><strong>No unexpected failures.</strong> ${c.passed} passed${c.known ? `, ${c.known} known defect(s)` : ''}${c.skipped ? `, ${c.skipped} skipped` : ''} in ${dur(elapsed)}.</div></div>`
        : `<div class="alert bad">⚠ <div><strong>${plural(c.failed, 'unexpected failure')}.</strong> Open each failed case for its screenshot, trace and video, or rerun only the failures.</div></div>`;
  } else $('r-banner').innerHTML = '';

  // Progress
  $('r-pct').textContent = p ? `${pct}%` : 'Starting…';
  $('r-done').textContent = p ? `${finished} of ${total} executed · ${total - finished} to go` : 'login and browser start';
  const eta = finished && run.mode !== 'finished' ? (elapsed / finished) * (total - finished) : 0;
  $('r-time').textContent = `⏱ ${dur(elapsed)}${eta ? ` · about ${dur(eta)} left` : ''}`;
  const seg = (k) => (total && c[k] ? `<span style="width:${(c[k] / total) * 100}%;background:${LIVE[k].color}" title="${LIVE[k].label}: ${c[k]}"></span>` : '');
  $('r-bar').innerHTML = ['passed', 'known', 'failed', 'skipped', 'running', 'retrying'].map(seg).join('') || '<span class="indeterminate"></span>';
  $('r-counters').innerHTML = [['total', 'Total', total, 'var(--text)'], ...STATUS_ORDER.map((k) => [k, LIVE[k].label, c[k], LIVE[k].color])]
    .filter(([k, , n]) => k === 'total' || ['passed', 'failed', 'running', 'pending', 'skipped'].includes(k) || n)
    .map(([k, label, n, color]) => `<button class="counter ${filter === k || (k === 'total' && filter === 'all') ? 'on' : ''}" data-filter="${k === 'total' ? 'all' : k}"><span class="n" style="color:${k === 'pending' ? 'var(--muted)' : color}">${n}</span><span class="l">${label}</span></button>`)
    .join('');
  const current = tests.filter((t) => t.status === 'running' || t.status === 'retrying');
  $('r-current').textContent = current.length ? `Now: ${current.map((t) => `${t.id || ''} ${t.title.replace(/^\S+ - /, '')}`.trim()).join(' · ')}` : p?.current ? `Now: ${p.current}` : '';

  // Cases
  $('r-filter').innerHTML = '';
  const list = tests
    .filter((t) => filter === 'all' || t.status === filter)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')));
  const reportOf = (t) => (run.mode === 'finished' && run.runId && t.testId ? `/runs/${encodeURIComponent(run.runId)}/report/#?testId=${encodeURIComponent(t.testId)}` : '');
  // Screenshots: read from the run's report once it is archived.
  const ended = run.mode === 'finished' && run.runId;
  if (ended && shotsRun !== run.runId) {
    shotsRun = run.runId;
    shots = {};
    shotsOf(run.runId).then((s) => {
      shots = s;
      lastHtml = '';
      renderMonitor();
    });
  }
  if (!ended) shotsRun = '';
  listed = list.map((t) => ({ t, report: reportOf(t) }));
  const html = list.length
    ? `<thead><tr><th>Status</th><th>ID</th><th>Case</th><th>Screenshot</th><th>Project</th><th>Time</th><th>Error</th><th></th></tr></thead><tbody>${list
        .map((t, i) => {
          const l = LIVE[t.status] ?? LIVE.pending;
          const r = reportOf(t);
          const shot = ended ? shots[t.testId]?.at(-1)?.url : '';
          return `<tr class="st-${esc(t.status)}">
            <td><span class="status" style="--c:${l.color}">${t.status === 'running' || t.status === 'retrying' ? '<i class="spin"></i>' : ''}${esc(l.label)}${t.retry ? ` (retry ${t.retry})` : ''}</span></td>
            <td class="id">${esc(t.id || '')}</td>
            <td>${esc(t.title.replace(/^\S+ - /, ''))}</td>
            <td>${shot ? thumb(shot, i, t.title) : ended || t.status === 'pending' ? '' : '<span class="muted small" title="The screenshots are shown when the run ends and its report is archived">at the end</span>'}</td>
            <td><span class="proj">${esc(t.project)}</span></td>
            <td class="muted nowrap">${t.durationMs ? dur(t.durationMs) : t.startedAt && (t.status === 'running' || t.status === 'retrying') ? dur(Date.now() - new Date(t.startedAt).getTime()) : ''}</td>
            <td class="err-cell">${t.error ? `<span title="${esc(t.error)}">${esc(t.error)}</span>` : ''}</td>
            <td class="nowrap">${r ? `<a href="${r}" target="_blank" rel="noopener" title="Steps, screenshot, trace, video">Steps &amp; trace ↗</a>` : ''}</td>
          </tr>`;
        })
        .join('')}</tbody>`
    : `<tbody><tr><td class="empty">${p ? 'No case with this status.' : 'Waiting for Playwright to start (login first)…'}</td></tr></tbody>`;
  // Only touch the table when it changed (the thumbnails would flicker).
  if (html !== lastHtml) {
    $('r-cases').innerHTML = html;
    lastHtml = html;
  }

  // Log
  const log = run.log ?? [];
  $('r-log-box').hidden = run.mode === 'external';
  const box = $('r-log');
  const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 20;
  box.textContent = log.join('\n');
  if (atEnd) box.scrollTop = box.scrollHeight;
}

export function initMonitor() {
  $('r-cases').addEventListener('click', (e) => {
    const b = e.target.closest('[data-viewer]');
    if (!b) return;
    openViewer(
      listed.map(({ t, report }) => ({
        title: `${t.id ? `${t.id} · ` : ''}${t.title.replace(/^\S+ - /, '')}`,
        sub: t.project,
        outcome: { passed: 'Passed', failed: 'Failed', known: 'Failed by known defect', skipped: 'Skipped' }[t.status],
        error: t.error,
        shots: shots[t.testId] ?? [],
        report,
      })),
      Number(b.dataset.viewer),
    );
  });
  $('r-counters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    filter = b.dataset.filter;
    renderMonitor();
  });
  $('r-actions').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const runId = store.state?.lastFinished?.runId;
    if (b.id === 'r-stop') {
      if (!confirm('Stop the run in progress? The cases already executed keep their results.')) return;
      try {
        await send('POST', '/api/stop');
        toast('Stopping the run…');
        emit('poll');
      } catch (err) {
        toast(err.message, 'bad');
      }
    } else if (b.dataset.act === 'results' && runId) {
      emit('show-run', runId);
    } else if (b.dataset.act === 'again' && runId) {
      launch({ kind: 'again', runId });
    } else if (b.dataset.act === 'failed' && runId) {
      launch({ kind: 'failed', runId });
    }
  });
  on('state', renderMonitor);
}
