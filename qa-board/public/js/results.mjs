// Results: the dashboard of one archived run (KPIs, charts, comparison,
// stability, defects, cases with their evidence).

import { $, esc, api, store, on, COLORS, ORDER, BAD, executed, passRate, stackBar, dots, pill, dur, ago, when, caseKey, runName, envLabel } from './core.mjs';
import { icon } from './icons.mjs';
import { openViewer, shotsOf, thumb } from './viewer.mjs';

let view = ''; // run shown ('' = newest)
let summary = null;
let history = [];
let shots = {}; // testId -> screenshots of the run shown
let shown = []; // cases listed now (for the viewer)
let caseView = 'table';

const moduleName = (c) => {
  const k = store.byKey.get(caseKey(c));
  const m = k && store.catalog?.modules.find((x) => x.id === k.module);
  return m ? m.name : c.section || c.project;
};

export async function loadResults(runId) {
  if (runId !== undefined) view = runId;
  const [latest, hist] = await Promise.all([api('/api/latest'), api('/api/history')]);
  history = hist ?? [];
  const runs = store.runs;
  if (!view || !runs.some((r) => r.runId === view)) view = runs[0]?.runId ?? '';
  [summary, shots] = await Promise.all([view ? api(`/api/runs/${encodeURIComponent(view)}`) : api('/api/summary'), shotsOf(view)]);
  renderGroups(latest ?? []);
  renderShown();
  renderSummary();
  renderTrend();
  renderStability();
  setupCompare();
}

export const secretsBadge = (s) =>
  !s ? '<span class="badge na">not checked</span>'
    : s.ok === true ? '<span class="badge ok" title="npm run check:secrets found no password in this report">✓ no password</span>'
      : s.ok === false ? `<span class="badge bad" title="${esc((s.password ?? []).join('\n'))}">⚠ password found</span>`
        : '<span class="badge na">check failed</span>';

function renderShown() {
  const sel = $('res-run');
  sel.innerHTML = store.runs.length
    ? store.runs.map((r) => `<option value="${esc(r.runId)}">${esc(when(r.startedAt))} · ${esc(runName(r))} · ${esc(envLabel(r.env))} · ${r.total} cases</option>`).join('')
    : '<option value="">No archived run yet</option>';
  sel.value = view;
  const r = store.runs.find((x) => x.runId === view);
  const link = $('open-report');
  $('shown-secrets').innerHTML = r ? secretsBadge(r.secrets) : '';
  link.hidden = !r?.hasReport;
  $('export-group').hidden = !r;
  setExportLinks();
  $('toggle-report').hidden = !r?.hasReport;
  if (r) link.href = `/runs/${encodeURIComponent(r.runId)}/report/`;
  if (!$('report-card').hidden && r?.hasReport) $('report-frame').src = link.href;
}

/** Export links of the run shown, with the screenshots option chosen. */
function setExportLinks() {
  if (!view) return;
  const q = `?shots=${encodeURIComponent($('export-shots').value)}`;
  $('export-pdf').href = `/api/runs/${encodeURIComponent(view)}/export.pdf${q}`;
  $('export-xlsx').href = `/api/runs/${encodeURIComponent(view)}/export.xlsx${q}`;
}

const caseLink =(testId) => (view && store.runs.find((r) => r.runId === view)?.hasReport ? `/runs/${encodeURIComponent(view)}/report/#?testId=${encodeURIComponent(testId)}` : '');

function showCase(testId) {
  const url = caseLink(testId);
  if (!url) return;
  $('report-card').hidden = false;
  $('toggle-report').textContent = 'Hide report';
  $('report-frame').src = url;
  $('report-card').scrollIntoView({ behavior: 'smooth' });
}

function renderGroups(latest) {
  const byLabel = Object.fromEntries(latest.map((r) => [r.label, r]));
  const card = (l) => {
      const r = byLabel[l];
      const name = { smoke: 'Smoke Test', critical: 'Critical Test', postprod: 'Post Producción', regression: 'Full Regression', all: 'All projects', clarobot: 'ClaroBot' }[l];
      if (!r) return `<div class="group"><h3>${esc(name)}</h3><div class="muted">Not run yet</div></div>`;
      const ok = !r.counts.Failed && !r.counts['Defect no longer reproduces'];
      return `<div class="group ${ok ? 'passed' : 'failed'}">
        <h3>${esc(name)}</h3>
        <div class="big">${passRate(r.counts)}<small>%</small></div>
        <div class="muted">${r.total} cases · ${r.counts.Failed ?? 0} failed · ${dur(r.durationMs)}</div>
        <div class="muted">${ago(r.startedAt)}</div>
        <div style="margin-top:8px">${stackBar(r.counts, r.total)}</div>
      </div>`;
  };
  $('groups').innerHTML = ['smoke', 'critical', 'postprod', 'regression', 'all'].filter((l) => l !== 'all' || byLabel.all).map(card).join('');
  // ClaroBot is another product: its card stays apart from the Mi Claro suites.
  $('groups-other').innerHTML = `<div class="divider-label">Other products · public Claro site</div><div class="groups">${card('clarobot').replace('<h3>', `<h3>${icon('bot', 16)} `).replace('class="group', 'class="group other')}</div>`;
}

function renderSummary() {
  if (!summary?.run) {
    $('kpis').innerHTML = '<div class="card empty" style="grid-column:1/-1">No run yet: start one from the Test catalog or Suites.</div>';
    for (const id of ['alert', 'donut', 'sections', 'defects']) $(id).innerHTML = '';
    $('cases').innerHTML = '';
    return;
  }
  const { run, cases, defects } = summary;
  const c = run.counts;
  const unexpected = cases.filter((x) => x.outcome === 'Failed');
  const fixed = cases.filter((x) => x.outcome === 'Defect no longer reproduces');
  const openDefects = defects.filter((d) => d.cases.length && !d.fixed).length;
  const kpi = (label, value, hint, color) =>
    `<div class="kpi"><div class="label">${esc(label)}</div><div class="value" style="${color ? `color:${color}` : ''}">${value}</div><div class="hint">${esc(hint)}</div></div>`;
  $('kpis').innerHTML = [
    kpi('Pass rate', `${passRate(c)}<small>%</small>`, `${(c.Passed ?? 0) + (c['Passed on retry'] ?? 0)} of ${executed(c)} executed`, passRate(c) >= 90 ? 'var(--pass)' : 'var(--known)'),
    kpi('Cases', run.total, `${runName(run)} · ${envLabel(run.env)}`),
    kpi('Passed', (c.Passed ?? 0) + (c['Passed on retry'] ?? 0), `${c['Passed on retry'] ?? 0} on retry`, 'var(--pass)'),
    kpi('Known defects', c['Failed by known defect'] ?? 0, `${openDefects} defect(s) seen`, 'var(--known)'),
    kpi('Failed', c.Failed ?? 0, 'unexpected failures', c.Failed ? 'var(--fail)' : 'var(--pass)'),
    kpi('Blocked · N/A', `${c.Blocked ?? 0} · ${c['Not applicable'] ?? 0}`, 'missing data or defect'),
    kpi('Duration', dur(run.durationMs), when(run.startedAt)),
  ].join('');

  let alertHtml = '';
  if (unexpected.length) {
    alertHtml += `<div class="alert bad">⚠ <div><strong>${unexpected.length} unexpected failure(s)</strong><ul>${unexpected
      .slice(0, 12)
      .map((x) => `<li><strong>${esc(x.id)}</strong> ${esc(x.title.replace(/^\S+ - /, ''))}${x.error ? ` — <span class="muted">${esc(x.error)}</span>` : ''}</li>`)
      .join('')}</ul></div></div>`;
  }
  if (fixed.length) {
    alertHtml += `<div class="alert info">★ <div><strong>Defect(s) no longer reproduce</strong> — the app may be fixed; update <code>utils/defects.ts</code>:<ul>${fixed
      .map((x) => `<li><strong>${esc(x.id)}</strong> ${esc(x.notes.find((n) => n.startsWith('Defect:')) ?? '')}</li>`)
      .join('')}</ul></div></div>`;
  }
  if (!alertHtml) {
    const known = c['Failed by known defect'] ?? 0;
    alertHtml = known
      ? `<div class="alert ok">✓ <div>No unexpected failures — the ${known} failing case(s) are known defects.</div></div>`
      : '<div class="alert ok">✓ <div>All executed cases passed.</div></div>';
  }
  $('alert').innerHTML = alertHtml;

  renderDonut(c, run.total);
  renderSections(cases);
  renderDefects(defects);
  setupFilters(cases);
  renderCases();
}

function renderDonut(c, total) {
  const r = 70;
  const C = 2 * Math.PI * r;
  let offset = 0;
  const parts = ORDER.filter((o) => c[o]).map((o) => {
    const len = (c[o] / total) * C;
    const seg = `<circle r="${r}" cx="100" cy="100" fill="none" stroke="${COLORS[o]}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 100 100)"><title>${esc(o)}: ${c[o]}</title></circle>`;
    offset += len;
    return seg;
  });
  $('donut').innerHTML = `<div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap">
    <svg viewBox="0 0 200 200" width="180" height="180" role="img" aria-label="Results">${parts.join('')}
      <text x="100" y="98" text-anchor="middle" style="font-size:28px;font-weight:700;fill:var(--text)">${total}</text>
      <text x="100" y="118" text-anchor="middle">cases</text></svg>
    <div class="legend" style="flex-direction:column;gap:6px">${ORDER.filter((o) => c[o])
      .map((o) => `<span><i style="background:${COLORS[o]}"></i>${esc(o)}: <strong>${c[o]}</strong></span>`)
      .join('')}</div></div>`;
}

function renderSections(cases) {
  const by = new Map();
  for (const x of cases) {
    const key = moduleName(x);
    if (!by.has(key)) by.set(key, {});
    by.get(key)[x.outcome] = (by.get(key)[x.outcome] ?? 0) + 1;
  }
  const order = new Map((store.catalog?.modules ?? []).map((m, i) => [m.name, i]));
  const rows = [...by.entries()].sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99) || a[0].localeCompare(b[0]));
  $('sections').innerHTML =
    rows
      .map(([name, counts]) => {
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        return `<div class="sec-row"><div class="name" title="${esc(name)}">${esc(name)}</div>${stackBar(counts, total)}<div class="n">${passRate(counts)}% · ${total}</div></div>`;
      })
      .join('') +
    `<div class="legend">${ORDER.filter((o) => o !== 'Not run' && o !== 'Skipped').map((o) => `<span><i style="background:${COLORS[o]}"></i>${esc(o)}</span>`).join('')}</div>`;
}

function renderDefects(defects) {
  const rows = defects
    .map((d) => {
      const status = d.fixed
        ? '<span class="pill" style="background:var(--info)">No longer reproduces</span>'
        : d.cases.length
          ? '<span class="pill" style="background:var(--known)">Reproduces</span>'
          : '<span class="muted nowrap">Not in this run</span>';
      return `<tr><td class="id">${esc(d.id)}</td><td><span class="pill sev-${esc(d.severity)}">${esc(d.severity)}</span></td><td>${esc(d.summary)}</td><td>${d.cases.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</td><td>${status}</td></tr>`;
    })
    .join('');
  $('defects').innerHTML = `<div class="table-wrap"><table><thead><tr><th>ID</th><th>Severity</th><th>Defect</th><th>Cases</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted">Ticket-format reports: <code>docs/defectos.md</code></p>`;
}

function setupFilters(cases) {
  const fill = (id, values) => {
    const sel = $(id);
    const keep = sel.value;
    sel.length = 1;
    for (const v of values) sel.add(new Option(v, v));
    sel.value = values.includes(keep) ? keep : '';
  };
  fill('f-result', ORDER.filter((o) => cases.some((x) => x.outcome === o)));
  fill('f-tag', [...new Set(cases.flatMap((x) => x.tags))].sort());
  fill('f-section', [...new Set(cases.map(moduleName))].sort());
}

function renderCases() {
  if (!summary?.cases) return;
  const text = $('f-text').value.trim().toLowerCase();
  const result = $('f-result').value;
  const tag = $('f-tag').value;
  const section = $('f-section').value;
  const list = summary.cases.filter(
    (x) =>
      (!result || x.outcome === result) &&
      (!tag || x.tags.includes(tag)) &&
      (!section || moduleName(x) === section) &&
      (!text || `${x.id} ${x.title} ${x.notes.join(' ')} ${x.error ?? ''}`.toLowerCase().includes(text)),
  );
  $('case-count').textContent = `${list.length} of ${summary.cases.length}`;
  shown = list;
  const shotOf = (x) => shots[x.testId]?.at(-1)?.url;
  $('cases-wrap').hidden = caseView !== 'table';
  $('gallery').hidden = caseView !== 'gallery';
  if (caseView === 'gallery') {
    const withShot = list.filter(shotOf);
    $('gallery').innerHTML = withShot.length
      ? withShot
          .map((x) => `<figure class="g-card">
            ${thumb(shotOf(x), list.indexOf(x), x.title)}
            <figcaption><span><strong>${esc(x.id)}</strong> ${esc(x.title.replace(/^\S+ - /, ''))}</span>${pill(x.outcome)}</figcaption>
          </figure>`)
          .join('')
      : '<div class="empty">This run has no screenshots (its report was not kept).</div>';
    return;
  }
  $('cases').innerHTML = `<thead><tr><th>ID</th><th>Case</th><th>Screenshot</th><th>Module</th><th>Tags</th><th>Result</th><th>Time</th><th>History</th><th>Evidence</th><th>Notes</th></tr></thead><tbody>${list
    .map((x, i) => {
      const notes = [...x.notes, ...(x.error ? [`Error: ${x.error}`] : [])];
      const notesHtml = notes.length > 1 || notes.join('').length > 140
        ? `<details><summary>${notes.length} note(s)</summary>${notes.map((n) => `<div>${esc(n)}</div>`).join('')}</details>`
        : esc(notes[0] ?? '');
      return `<tr><td class="id">${esc(x.id)}</td><td>${esc(x.title.replace(/^\S+ - /, ''))}</td><td>${thumb(shotOf(x), i, x.title)}</td><td class="muted">${esc(moduleName(x))}</td>
        <td>${x.tags.filter((t) => t !== '@regression').map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</td>
        <td>${pill(x.outcome)}</td>
        <td class="muted">${x.durationMs ? dur(x.durationMs) : ''}</td>
        <td>${dots(store.caseHist[caseKey(x)])}</td>
        <td class="actions nowrap">${x.testId && caseLink(x.testId) ? `<button class="link" data-case="${esc(x.testId)}" title="Steps, screenshot, and on failure trace, video, console and network errors">View</button> · <a href="${caseLink(x.testId)}" target="_blank" rel="noopener">↗</a>` : ''}</td>
        <td class="notes">${notesHtml}</td></tr>`;
    })
    .join('')}</tbody>`;
}

function renderTrend() {
  const sel = $('trend-label');
  const labels = [...new Set(history.map((h) => h.label))];
  const keep = sel.value || (labels.includes('regression') ? 'regression' : labels[labels.length - 1] ?? '');
  const names = new Map(history.map((h) => [h.label, runName(h)]));
  sel.innerHTML = labels.map((l) => `<option value="${esc(l)}">${esc(['case', 'selection', 'module', 'rerun'].includes(l) || l.startsWith('suite-') ? runName({ label: l }) : names.get(l) ?? l)}</option>`).join('');
  sel.value = keep;
  const runs = history.filter((h) => h.label === sel.value).slice(-30);
  if (!runs.length) {
    $('trend').innerHTML = '<div class="empty">No history yet — each run adds a point.</div>';
    return;
  }
  const W = 820, H = 230, L = 40, R = 16, T = 14, B = 34;
  const x = (i) => L + (runs.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (runs.length - 1));
  const y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const maxFail = Math.max(1, ...runs.map((r) => r.counts.Failed ?? 0));
  const grid = [0, 25, 50, 75, 100].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('');
  const bars = runs
    .map((r, i) => {
      const f = r.counts.Failed ?? 0;
      if (!f) return '';
      const h = (f / maxFail) * 50;
      return `<rect x="${x(i) - 5}" y="${H - B - h}" width="10" height="${h}" fill="var(--fail)" opacity="0.5"><title>${f} failed</title></rect>`;
    })
    .join('');
  const pts = runs.map((r, i) => `${x(i)},${y(passRate(r.counts))}`).join(' ');
  const marks = runs
    .map((r, i) => `<circle cx="${x(i)}" cy="${y(passRate(r.counts))}" r="4" fill="${r.counts.Failed ? 'var(--fail)' : 'var(--info)'}"><title>${esc(when(r.startedAt))} — ${passRate(r.counts)}% pass, ${r.counts.Failed ?? 0} failed, ${r.counts['Failed by known defect'] ?? 0} known defects</title></circle>`)
    .join('');
  const ticks = runs
    .map((r, i) => (runs.length <= 8 || i % Math.ceil(runs.length / 8) === 0 ? `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${new Date(r.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>` : ''))
    .join('');
  $('trend').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Pass rate over time">${grid}${bars}<polyline points="${pts}" fill="none" stroke="var(--info)" stroke-width="2"/>${marks}${ticks}</svg>
    <div class="legend"><span><i style="background:var(--info)"></i>Pass rate of executed cases</span><span><i style="background:var(--fail);opacity:.5"></i>Unexpected failures</span></div>`;
}

function renderStability() {
  const entries = Object.entries(store.caseHist).map(([key, list]) => {
    const ran = list.filter((h) => !['Not applicable', 'Blocked', 'Skipped'].includes(h.outcome));
    const bad = ran.filter((h) => BAD.has(h.outcome)).length;
    const timed = list.filter((h) => h.durationMs > 0);
    const title = list[list.length - 1]?.title ?? key.replace(/^\S+ /, '');
    return { key, title, list, runs: ran.length, bad, rate: ran.length ? bad / ran.length : 0, avg: timed.length ? timed.reduce((a, h) => a + h.durationMs, 0) / timed.length : 0 };
  });
  const unstable = entries.filter((e) => e.bad > 0 && e.runs >= 2).sort((a, b) => b.rate - a.rate || b.bad - a.bad).slice(0, 10);
  $('unstable').innerHTML = unstable.length
    ? `<table><thead><tr><th>Case</th><th>Failed or retried</th><th>Last runs</th></tr></thead><tbody>${unstable
        .map((e) => `<tr><td>${esc(e.title)}<div class="muted">${esc(e.key.split(' ')[0])}</div></td><td>${e.bad} of ${e.runs} (${Math.round(e.rate * 100)}%)</td><td>${dots(e.list)}</td></tr>`)
        .join('')}</tbody></table>`
    : '<div class="empty">No case failed or needed a retry in the archived runs.</div>';
  const slow = entries.filter((e) => e.avg > 0).sort((a, b) => b.avg - a.avg).slice(0, 10);
  $('slowest').innerHTML = slow.length
    ? `<table><thead><tr><th>Case</th><th>Average</th><th>Runs</th></tr></thead><tbody>${slow.map((e) => `<tr><td>${esc(e.title)}</td><td>${dur(e.avg)}</td><td>${e.list.length}</td></tr>`).join('')}</tbody></table>`
    : '<div class="empty">No timing yet.</div>';
}

function setupCompare() {
  const a = $('cmp-a');
  const b = $('cmp-b');
  const runs = store.runs;
  const opts = runs.map((r) => `<option value="${esc(r.runId)}">${esc(when(r.startedAt))} · ${esc(runName(r))}</option>`).join('');
  const keepA = a.value;
  const keepB = b.value;
  a.innerHTML = opts;
  b.innerHTML = opts;
  if (runs.length < 2) {
    $('compare').innerHTML = '<div class="empty">Two archived runs are needed to compare.</div>';
    return;
  }
  const shown = runs.find((r) => r.runId === view) ?? runs[0];
  const prev = runs.find((r) => r.label === shown.label && r.startedAt < shown.startedAt) ?? runs.find((r) => r.runId !== shown.runId);
  a.value = keepA && runs.some((r) => r.runId === keepA) ? keepA : prev.runId;
  b.value = keepB && runs.some((r) => r.runId === keepB) ? keepB : shown.runId;
  renderCompare();
}

async function renderCompare() {
  const [A, B] = await Promise.all([api(`/api/runs/${encodeURIComponent($('cmp-a').value)}`), api(`/api/runs/${encodeURIComponent($('cmp-b').value)}`)]);
  if (!A?.cases || !B?.cases) return;
  const mapA = new Map(A.cases.map((c) => [caseKey(c), c]));
  const rows = { newFail: [], fixed: [], defectFixed: [], changed: [], slower: [] };
  for (const c of B.cases) {
    const old = mapA.get(caseKey(c));
    if (!old || c.outcome === 'Not run' || old.outcome === 'Not run') continue;
    if (BAD.has(c.outcome) && !BAD.has(old.outcome)) rows.newFail.push([old, c]);
    else if (!BAD.has(c.outcome) && BAD.has(old.outcome)) rows.fixed.push([old, c]);
    else if (c.outcome === 'Defect no longer reproduces' && old.outcome !== c.outcome) rows.defectFixed.push([old, c]);
    else if (c.outcome !== old.outcome) rows.changed.push([old, c]);
    if (old.durationMs > 0 && c.durationMs > old.durationMs * 1.5 && c.durationMs - old.durationMs > 5000) rows.slower.push([old, c]);
  }
  const common = B.cases.filter((c) => mapA.has(caseKey(c))).length;
  const block = (title, list, color, fmt) =>
    list.length
      ? `<h3 style="color:${color}">${esc(title)} (${list.length})</h3><ul>${list.map(([o, n]) => `<li><strong>${esc(n.id || '')}</strong> ${esc(n.title.replace(/^\S+ - /, ''))} — ${fmt(o, n)}</li>`).join('')}</ul>`
      : '';
  const change = (o, n) => `${esc(o.outcome)} → <strong>${esc(n.outcome)}</strong>${n.error ? ` <span class="muted">${esc(n.error)}</span>` : ''}`;
  const html =
    block('New failures', rows.newFail, 'var(--fail)', change) +
    block('Fixed', rows.fixed, 'var(--pass)', change) +
    block('Known defects no longer reproduce', rows.defectFixed, 'var(--info)', change) +
    block('Other changes', rows.changed, 'var(--muted)', change) +
    block('Much slower', rows.slower, 'var(--known)', (o, n) => `${dur(o.durationMs)} → <strong>${dur(n.durationMs)}</strong>`);
  $('compare').innerHTML = `<p class="muted">${common} case(s) in both runs · pass rate ${passRate(A.run.counts)}% → ${passRate(B.run.counts)}%</p>${html || '<div class="empty">Same results in both runs.</div>'}`;
}

export function initResults() {
  $('res-run').onchange = () => loadResults($('res-run').value);
  $('trend-label').onchange = renderTrend;
  $('cmp-a').onchange = $('cmp-b').onchange = renderCompare;
  for (const id of ['f-text', 'f-result', 'f-tag', 'f-section']) $(id).addEventListener('input', renderCases);
  $('cases').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-case]');
    if (b) showCase(b.dataset.case);
  });
  const openShot = (e) => {
    const b = e.target.closest('[data-viewer]');
    if (!b) return;
    const items = shown.map((x) => ({
      title: `${x.id} · ${x.title.replace(/^\S+ - /, '')}`,
      sub: moduleName(x),
      outcome: x.outcome,
      error: x.error,
      shots: shots[x.testId] ?? [],
      report: x.testId ? caseLink(x.testId) : '',
    }));
    openViewer(items, Number(b.dataset.viewer));
  };
  $('cases').addEventListener('click', openShot);
  $('gallery').addEventListener('click', openShot);
  for (const b of document.querySelectorAll('.seg [data-view]')) {
    b.onclick = () => {
      caseView = b.dataset.view;
      for (const x of document.querySelectorAll('.seg [data-view]')) x.classList.toggle('on', x === b);
      renderCases();
    };
  }
  $('export-shots').onchange = setExportLinks;
  $('toggle-report').onclick = () => {
    const card = $('report-card');
    card.hidden = !card.hidden;
    $('toggle-report').textContent = card.hidden ? 'Show report here' : 'Hide report';
    if (!card.hidden) {
      $('report-frame').src = $('open-report').href;
      card.scrollIntoView({ behavior: 'smooth' });
    }
  };
  on('history', () => loadResults());
}
