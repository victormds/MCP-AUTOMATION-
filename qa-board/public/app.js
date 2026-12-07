// QA execution board: reads /api/* from qa-board/server.mjs and draws the
// page. Plain JavaScript and SVG, no external library.

const COLORS = {
  Passed: 'var(--pass)',
  'Passed on retry': 'var(--retry)',
  'Failed by known defect': 'var(--known)',
  Failed: 'var(--fail)',
  'Defect no longer reproduces': 'var(--accent)',
  Blocked: 'var(--blocked)',
  'Not applicable': 'var(--na)',
  Skipped: 'var(--na)',
  'Not run': 'var(--line)',
};
const ORDER = Object.keys(COLORS);
const GROUP_ORDER = ['smoke', 'critical', 'postprod', 'regression', 'all'];
const GROUP_NAMES = { smoke: 'Smoke Test', critical: 'Critical Test', postprod: 'Post Producción', regression: 'Full Regression', all: 'All projects' };

let view = ''; // run id shown ('' = the newest archived run)
let runs = [];
let summary = null;
let history = [];
let wasRunning = false;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const api = (path, opts) => fetch(path, opts).then((r) => r.json());
const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
const dur = (ms) => {
  const s = Math.round((ms ?? 0) / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};
const executed = (c) => (c.Passed ?? 0) + (c['Passed on retry'] ?? 0) + (c.Failed ?? 0) + (c['Failed by known defect'] ?? 0) + (c['Defect no longer reproduces'] ?? 0);
const passRate = (c) => {
  const e = executed(c);
  return e ? Math.round((((c.Passed ?? 0) + (c['Passed on retry'] ?? 0)) / e) * 100) : 0;
};

// ---------- theme ----------
if (localStorage.getItem('qa-board-theme') === 'dark') document.documentElement.classList.add('dark');
$('theme').onclick = () => {
  document.documentElement.classList.toggle('dark');
  localStorage.setItem('qa-board-theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
};

// ---------- running ----------
async function refreshState() {
  const s = await api('/api/state');
  const running = s.running;
  const buttons = $('run-buttons');
  if (!buttons.children.length) {
    for (const [key, name] of Object.entries(s.groups)) {
      const b = document.createElement('button');
      b.className = key === 'smoke' ? 'btn primary' : 'btn';
      b.dataset.group = key;
      b.innerHTML = `▶ Run ${esc(name)}<small>@${esc(key)}</small>`;
      b.onclick = async () => {
        if (key === 'regression' && !confirm('Full Regression runs every case and takes about 15 minutes. Start it?')) return;
        const r = await api('/api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ group: key }) });
        if (r.error) alert(r.error);
        refreshState();
      };
      buttons.appendChild(b);
    }
  }
  for (const b of buttons.querySelectorAll('button')) b.disabled = !!running;
  $('stop').hidden = !running;

  const chip = $('status-chip');
  if (running) {
    const p = running.progress ?? {};
    chip.className = 'chip running';
    chip.textContent = `● Running ${running.name}`;
    $('live').hidden = false;
    $('live-title').textContent = `Running ${running.name} (@${running.group})`;
    const total = p.total || 0;
    const done = Math.min(p.done || 0, total);
    $('live-count').textContent = total ? `${done} / ${total} · ${p.failed || 0} failing · started ${ago(running.startedAt)}` : 'starting…';
    $('live-bar').style.width = total ? `${(done / total) * 100}%` : '2%';
    $('live-bar').style.background = p.failed ? 'var(--fail)' : 'var(--accent)';
    $('live-current').textContent = p.current ? `Now: ${p.current}` : '';
    $('live-log').textContent = running.log.join('\n');
    $('live-log').scrollTop = $('live-log').scrollHeight;
  } else {
    $('live').hidden = true;
    const last = s.lastFinished;
    if (last) {
      chip.className = last.exitCode === 0 ? 'chip' : 'chip failed';
      chip.textContent = `${last.exitCode === 0 ? '● Passed' : '● Failures'} · ${last.name} · ${ago(last.finishedAt)}`;
    } else if (summary?.run) {
      chip.className = summary.run.counts.Failed ? 'chip failed' : 'chip';
      chip.textContent = `● Last run ${ago(summary.run.startedAt)}`;
    }
  }
  // A run just finished: show it (the newest archived run).
  if (wasRunning && !running) {
    view = '';
    await loadData();
  }
  wasRunning = !!running;
  setTimeout(refreshState, running ? 2000 : 10000);
}
$('stop').onclick = async () => {
  if (confirm('Stop the run in progress?')) await api('/api/stop', { method: 'POST' });
};

// ---------- data ----------
async function loadData() {
  const [latest, hist, list, perCase] = await Promise.all([api('/api/latest'), api('/api/history'), api('/api/runs'), api('/api/case-history')]);
  history = hist ?? [];
  runs = list ?? [];
  caseHist = perCase ?? {};
  renderGroups(latest ?? []);
  // The run shown: the one chosen, or the newest archived one.
  if (!view || !runs.some((r) => r.runId === view)) view = runs[0]?.runId ?? '';
  summary = view ? await api(`/api/runs/${encodeURIComponent(view)}`) : await api('/api/summary');
  renderRuns();
  renderShown();
  renderSummary();
  renderTrend();
  renderStability();
  setupCompare();
}

// ---------- history per case, comparison ----------
let caseHist = {};
const BAD = new Set(['Failed', 'Passed on retry']);
const caseKey = (c) => `${c.project} ${c.id || c.title}`;

/** Little coloured dots: the last results of a case, oldest first. */
function dots(list, n = 10) {
  return `<span class="dots">${(list ?? [])
    .slice(-n)
    .map((h) => `<i style="background:${COLORS[h.outcome] ?? 'var(--na)'}" title="${esc(new Date(h.startedAt).toLocaleString())} · ${esc(GROUP_NAMES[h.label] ?? h.label)} · ${esc(h.outcome)}"></i>`)
    .join('')}</span>`;
}

function renderStability() {
  const entries = Object.entries(caseHist).map(([key, list]) => {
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
    ? `<table><thead><tr><th>Case</th><th>Average</th><th>Runs</th></tr></thead><tbody>${slow
        .map((e) => `<tr><td>${esc(e.title)}</td><td>${dur(e.avg)}</td><td>${e.list.length}</td></tr>`)
        .join('')}</tbody></table>`
    : '<div class="empty">No timing yet.</div>';
}

function setupCompare() {
  const a = $('cmp-a');
  const b = $('cmp-b');
  const opts = runs.map((r) => `<option value="${esc(r.runId)}">${esc(new Date(r.startedAt).toLocaleString())} · ${esc(GROUP_NAMES[r.label] ?? r.label)}</option>`).join('');
  const keepA = a.value;
  const keepB = b.value;
  a.innerHTML = opts;
  b.innerHTML = opts;
  if (runs.length < 2) {
    $('compare').innerHTML = '<div class="empty">Two archived runs are needed to compare.</div>';
    return;
  }
  // Default: the run shown against the previous run of the same group.
  const shown = runs.find((r) => r.runId === view) ?? runs[0];
  const prev = runs.find((r) => r.label === shown.label && r.startedAt < shown.startedAt) ?? runs.find((r) => r.runId !== shown.runId);
  a.value = runs.some((r) => r.runId === keepA) && keepA ? keepA : prev.runId;
  b.value = runs.some((r) => r.runId === keepB) && keepB ? keepB : shown.runId;
  a.onchange = b.onchange = renderCompare;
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
    block('Known defects no longer reproduce', rows.defectFixed, 'var(--accent)', change) +
    block('Other changes', rows.changed, 'var(--muted)', change) +
    block('Much slower', rows.slower, 'var(--known)', (o, n) => `${dur(o.durationMs)} → <strong>${dur(n.durationMs)}</strong>`);
  $('compare').innerHTML = `<p class="muted">${common} case(s) in both runs · pass rate ${passRate(A.run.counts)}% → ${passRate(B.run.counts)}%</p>${html || '<div class="empty">Same results in both runs.</div>'}`;
}

const secretsBadge = (s) =>
  !s ? '<span class="badge na">not checked</span>'
    : s.ok === true ? '<span class="badge ok" title="npm run check:secrets found no password in this report">✓ no password</span>'
      : s.ok === false ? `<span class="badge bad" title="${esc((s.password ?? []).join('\n'))}">⚠ password found</span>`
        : '<span class="badge na">check failed</span>';

function renderRuns() {
  if (!runs.length) {
    $('runs').innerHTML = '<tbody><tr><td class="empty">No archived run yet: start one above, or run npm run test:smoke.</td></tr></tbody>';
    return;
  }
  $('runs').innerHTML = `<thead><tr><th>Date</th><th>Group</th><th>Status</th><th>Pass rate</th><th>Cases</th><th>Failed</th><th>Known defects</th><th>Duration</th><th>Report safety</th><th></th></tr></thead><tbody>${runs
    .map((r) => {
      const c = r.counts ?? {};
      const ok = !c.Failed && !c['Defect no longer reproduces'];
      return `<tr class="${r.runId === view ? 'on' : ''}">
        <td>${esc(new Date(r.startedAt).toLocaleString())}<div class="muted">${ago(r.startedAt)}</div></td>
        <td>${esc(GROUP_NAMES[r.label] ?? r.label)}</td>
        <td><span class="pill" style="background:${ok ? 'var(--pass)' : 'var(--fail)'}">${ok ? 'passed' : 'failures'}</span></td>
        <td>${passRate(c)}%</td><td>${r.total}</td><td>${c.Failed ?? 0}</td><td>${c['Failed by known defect'] ?? 0}</td>
        <td>${dur(r.durationMs)}</td><td>${secretsBadge(r.secrets)}</td>
        <td class="actions"><button class="link" data-run="${esc(r.runId)}">View</button>${r.hasReport ? ` · <a href="/runs/${encodeURIComponent(r.runId)}/report/" target="_blank" rel="noopener">Report ↗</a>` : ''}</td>
      </tr>`;
    })
    .join('')}</tbody>`;
  for (const b of $('runs').querySelectorAll('button[data-run]')) {
    b.onclick = () => {
      view = b.dataset.run;
      loadData().then(() => window.scrollTo({ top: $('kpis').offsetTop - 120, behavior: 'smooth' }));
    };
  }
}

function renderShown() {
  const r = runs.find((x) => x.runId === view);
  const link = $('open-report');
  if (!r) {
    $('shown-title').textContent = summary?.run ? `Last run (${GROUP_NAMES[summary.run.label] ?? summary.run.label})` : 'No run yet';
    link.hidden = true;
    $('toggle-report').hidden = true;
    $('shown-secrets').innerHTML = '';
    return;
  }
  $('shown-title').textContent = `${GROUP_NAMES[r.label] ?? r.label} · ${new Date(r.startedAt).toLocaleString()} · ${dur(r.durationMs)}`;
  $('shown-secrets').innerHTML = secretsBadge(r.secrets);
  link.hidden = !r.hasReport;
  $('toggle-report').hidden = !r.hasReport;
  link.href = `/runs/${encodeURIComponent(r.runId)}/report/`;
  if (!$('report-card').hidden) $('report-frame').src = link.href;
}

/** Opens a case of the shown run in the Playwright report. */
const caseLink = (testId) => (view && runs.find((r) => r.runId === view)?.hasReport ? `/runs/${encodeURIComponent(view)}/report/#?testId=${encodeURIComponent(testId)}` : '');

$('toggle-report').onclick = () => {
  const card = $('report-card');
  card.hidden = !card.hidden;
  $('toggle-report').textContent = card.hidden ? 'Show report here' : 'Hide report';
  if (!card.hidden) {
    $('report-frame').src = $('open-report').href;
    card.scrollIntoView({ behavior: 'smooth' });
  }
};

/** Shows a case inside the embedded report. */
function showCase(testId) {
  const url = caseLink(testId);
  if (!url) return;
  $('report-card').hidden = false;
  $('toggle-report').textContent = 'Hide report';
  $('report-frame').src = url;
  $('report-card').scrollIntoView({ behavior: 'smooth' });
}

function stackBar(counts, total) {
  return `<div class="stack">${ORDER.filter((o) => counts[o])
    .map((o) => `<span title="${esc(o)}: ${counts[o]}" style="width:${(counts[o] / total) * 100}%;background:${COLORS[o]}"></span>`)
    .join('')}</div>`;
}

function renderGroups(latest) {
  const byLabel = Object.fromEntries(latest.map((r) => [r.label, r]));
  const html = GROUP_ORDER.filter((l) => l !== 'all' || byLabel.all)
    .map((l) => {
      const r = byLabel[l];
      if (!r) return `<div class="group"><h3>${esc(GROUP_NAMES[l])}</h3><div class="muted">Not run yet</div></div>`;
      const ok = !r.counts.Failed && !r.counts['Defect no longer reproduces'];
      return `<div class="group ${ok ? 'passed' : 'failed'}">
        <h3>${esc(GROUP_NAMES[l] ?? l)}</h3>
        <div class="big">${passRate(r.counts)}<small>%</small></div>
        <div class="muted">${r.total} cases · ${r.counts.Failed ?? 0} failed · ${dur(r.durationMs)}</div>
        <div class="muted">${ago(r.startedAt)}</div>
        <div style="margin-top:8px">${stackBar(r.counts, r.total)}</div>
      </div>`;
    })
    .join('');
  $('groups').innerHTML = html;
}

function renderSummary() {
  if (!summary?.run) {
    $('kpis').innerHTML = '<div class="card empty" style="grid-column:1/-1">No run yet: start one with the buttons above.</div>';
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
    kpi('Cases', run.total, `${GROUP_NAMES[run.label] ?? run.label} · ${run.status}`),
    kpi('Passed', (c.Passed ?? 0) + (c['Passed on retry'] ?? 0), `${c['Passed on retry'] ?? 0} on retry`, 'var(--pass)'),
    kpi('Known defects', c['Failed by known defect'] ?? 0, `${openDefects} defect(s) seen`, 'var(--known)'),
    kpi('Failed', c.Failed ?? 0, 'unexpected failures', c.Failed ? 'var(--fail)' : 'var(--pass)'),
    kpi('Blocked · N/A', `${c.Blocked ?? 0} · ${c['Not applicable'] ?? 0}`, 'missing data or defect'),
    kpi('Duration', dur(run.durationMs), new Date(run.startedAt).toLocaleString()),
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
      : `<div class="alert ok">✓ <div>All executed cases passed.</div></div>`;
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
    const key = x.section || x.project;
    if (!by.has(key)) by.set(key, {});
    by.get(key)[x.outcome] = (by.get(key)[x.outcome] ?? 0) + 1;
  }
  const rows = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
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
        ? '<span class="pill" style="background:var(--accent)">No longer reproduces</span>'
        : d.cases.length
          ? '<span class="pill" style="background:var(--known)">Reproduces</span>'
          : '<span class="muted" style="white-space:nowrap">Not in this run</span>';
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
  fill('f-section', [...new Set(cases.map((x) => x.section || x.project))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })));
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
      (!section || (x.section || x.project) === section) &&
      (!text || `${x.id} ${x.title} ${x.notes.join(' ')} ${x.error ?? ''}`.toLowerCase().includes(text)),
  );
  $('case-count').textContent = `${list.length} of ${summary.cases.length}`;
  $('cases').innerHTML = `<thead><tr><th>ID</th><th>Case</th><th>Section</th><th>Tags</th><th>Result</th><th>Time</th><th>History</th><th>Evidence</th><th>Notes</th></tr></thead><tbody>${list
    .map((x) => {
      const notes = [...x.notes, ...(x.error ? [`Error: ${x.error}`] : [])];
      const notesHtml = notes.length > 1 || notes.join('').length > 140
        ? `<details><summary>${notes.length} note(s)</summary>${notes.map((n) => `<div>${esc(n)}</div>`).join('')}</details>`
        : esc(notes[0] ?? '');
      return `<tr><td class="id">${esc(x.id)}</td><td>${esc(x.title.replace(/^\S+ - /, ''))}</td><td class="muted">${esc(x.section || x.project)}</td>
        <td>${x.tags.filter((t) => t !== '@regression').map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</td>
        <td><span class="pill" style="background:${COLORS[x.outcome]}">${esc(x.outcome)}</span></td>
        <td class="muted">${x.durationMs ? dur(x.durationMs) : ''}</td>
        <td>${dots(caseHist[caseKey(x)])}</td>
        <td class="actions">${x.testId && caseLink(x.testId) ? `<button class="link" data-case="${esc(x.testId)}" title="Steps, screenshot, and on failure trace, video, console and network errors">View</button> · <a href="${caseLink(x.testId)}" target="_blank" rel="noopener">↗</a>` : ''}</td>
        <td class="notes">${notesHtml}</td></tr>`;
    })
    .join('')}</tbody>`;
  for (const b of $('cases').querySelectorAll('button[data-case]')) b.onclick = () => showCase(b.dataset.case);
}
for (const id of ['f-text', 'f-result', 'f-tag', 'f-section']) $(id).addEventListener('input', renderCases);

function renderTrend() {
  const sel = $('trend-label');
  const labels = [...new Set(history.map((h) => h.label))];
  const keep = sel.value || (labels.includes('regression') ? 'regression' : labels[labels.length - 1] ?? '');
  sel.innerHTML = labels.map((l) => `<option value="${esc(l)}">${esc(GROUP_NAMES[l] ?? l)}</option>`).join('');
  sel.value = keep;
  sel.onchange = renderTrend;
  const runs = history.filter((h) => h.label === sel.value).slice(-30);
  if (runs.length < 1) {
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
  const dots = runs
    .map((r, i) => `<circle cx="${x(i)}" cy="${y(passRate(r.counts))}" r="4" fill="${r.counts.Failed ? 'var(--fail)' : 'var(--accent)'}"><title>${new Date(r.startedAt).toLocaleString()} — ${passRate(r.counts)}% pass, ${r.counts.Failed ?? 0} failed, ${r.counts['Failed by known defect'] ?? 0} known defects</title></circle>`)
    .join('');
  const ticks = runs
    .map((r, i) => (runs.length <= 8 || i % Math.ceil(runs.length / 8) === 0 ? `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${new Date(r.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>` : ''))
    .join('');
  $('trend').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Pass rate over time">${grid}${bars}<polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2"/>${dots}${ticks}</svg>
    <div class="legend"><span><i style="background:var(--accent)"></i>Pass rate of executed cases</span><span><i style="background:var(--fail);opacity:.5"></i>Unexpected failures</span></div>`;
}

loadData().then(refreshState);
