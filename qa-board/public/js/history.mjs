// History: every archived run, with its report and quick reruns.

import { $, esc, store, launch, on, emit, passRate, pill, dur, ago, when, runName, envLabel } from './core.mjs';
import { secretsBadge } from './results.mjs';

const KIND = { group: 'Suite (tag)', suite: 'Suite', cases: 'Selection', modules: 'Modules', failed: 'Rerun failed', again: 'Run again', cli: 'Terminal' };

export function renderHistory() {
  const runs = store.runs;
  $('tab-count-history').textContent = runs.length || '';
  if (!runs.length) {
    $('runs').innerHTML = '<tbody><tr><td class="empty">No archived run yet: start one from the Test catalog or Suites.</td></tr></tbody>';
    return;
  }
  $('runs').innerHTML = `<thead><tr><th>Date</th><th>Run</th><th>Environment</th><th>Status</th><th>Pass rate</th><th>Cases</th><th>Failed</th><th>Known</th><th>Duration</th><th>Report safety</th><th></th></tr></thead><tbody>${runs
    .map((r) => {
      const c = r.counts ?? {};
      const ok = !c.Failed && !c['Defect no longer reproduces'];
      const canAgain = r.hasSelection || ['smoke', 'critical', 'postprod', 'regression', 'clarobot'].includes(r.label);
      return `<tr>
        <td class="nowrap">${esc(when(r.startedAt))}<div class="muted small">${ago(r.startedAt)}</div></td>
        <td>${esc(runName(r))}<div class="muted small">${esc(KIND[r.kind] ?? (r.kind ? r.kind : 'Terminal or older board'))}</div></td>
        <td>${esc(envLabel(r.env))}</td>
        <td>${pill(ok ? 'Passed' : 'Failed').replace('>Failed<', '>failures<').replace('>Passed<', '>passed<')}</td>
        <td>${passRate(c)}%</td><td>${r.total}</td><td>${c.Failed ?? 0}</td><td>${c['Failed by known defect'] ?? 0}</td>
        <td class="nowrap">${dur(r.durationMs)}</td><td>${secretsBadge(r.secrets)}</td>
        <td class="actions nowrap">
          <button class="link" data-view="${esc(r.runId)}">View</button>
          ${r.hasReport ? ` · <a href="/runs/${encodeURIComponent(r.runId)}/report/" target="_blank" rel="noopener">Report ↗</a>` : ''}
          · <a href="/api/runs/${encodeURIComponent(r.runId)}/export.pdf" download title="Export to PDF">PDF</a>
          · <a href="/api/runs/${encodeURIComponent(r.runId)}/export.xlsx" download title="Export to Excel">Excel</a>
          ${c.Failed ? ` · <button class="link" data-failed="${esc(r.runId)}">Rerun ${c.Failed} failed</button>` : ''}
          ${canAgain ? ` · <button class="link" data-again="${esc(r.runId)}">Run again</button>` : ''}
        </td>
      </tr>`;
    })
    .join('')}</tbody>`;
}

export function initHistory() {
  $('runs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.view) emit('show-run', b.dataset.view);
    else if (b.dataset.failed) launch({ kind: 'failed', runId: b.dataset.failed });
    else if (b.dataset.again) {
      const r = store.runs.find((x) => x.runId === b.dataset.again);
      launch({ kind: 'again', runId: b.dataset.again }, { count: r?.total });
    }
  });
  on('history', renderHistory);
}
