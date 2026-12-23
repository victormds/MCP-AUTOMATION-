// Test catalog: the cases of the project grouped by functional module, with
// selection, filters and run buttons. The list comes from Playwright itself
// (GET /api/catalog), so new cases show up on their own.

import { $, esc, store, emit, on, launch, lastOf, avgMs, evidenceOf, estimate, dots, pill, stackBar, dur, plural, BAD } from './core.mjs';
import { icon } from './icons.mjs';
import { openViewer } from './viewer.mjs';

const open = new Set(JSON.parse(localStorage.getItem('qa-board-open') ?? '[]'));
const saveOpen = () => localStorage.setItem('qa-board-open', JSON.stringify([...open]));

const filters = () => ({
  text: $('c-text').value.trim().toLowerCase(),
  result: $('c-result').value,
  tag: $('c-tag').value,
  project: $('c-project').value,
});
const filtering = (f) => !!(f.text || f.result || f.tag || f.project);

function matches(c, f) {
  if (f.tag && !c.tags.includes(f.tag)) return false;
  if (f.project && c.project !== f.project) return false;
  if (f.text && !`${c.id} ${c.title} ${c.describes.join(' ')} ${c.file} ${c.tags.join(' ')}`.toLowerCase().includes(f.text)) return false;
  if (f.result) {
    const last = lastOf(c.key);
    if (f.result === 'never') return !last;
    if (!last) return false;
    if (f.result === 'failed') return last.outcome === 'Failed';
    if (f.result === 'known') return last.outcome === 'Failed by known defect';
    if (f.result === 'passed') return last.outcome === 'Passed' || last.outcome === 'Passed on retry';
    if (f.result === 'unstable') return (store.caseHist[c.key] ?? []).some((h) => BAD.has(h.outcome));
  }
  return true;
}

/** Fills the tag and project filters from the catalog. */
function fillFilters() {
  const fill = (id, values) => {
    const sel = $(id);
    const keep = sel.value;
    sel.length = 1;
    for (const v of values) sel.add(new Option(v, v));
    sel.value = values.includes(keep) ? keep : '';
  };
  fill('c-tag', [...new Set(store.catalog.cases.flatMap((c) => c.tags))].sort());
  fill('c-project', [...new Set(store.catalog.cases.map((c) => c.project))]);
}

function caseRow(c) {
  const last = lastOf(c.key);
  const ev = evidenceOf(c.key);
  const avg = avgMs(c.key);
  const checked = store.selected.has(c.key) ? 'checked' : '';
  return `<tr class="${checked ? 'sel' : ''}">
    <td class="cb"><input type="checkbox" data-case="${esc(c.key)}" ${checked} aria-label="Select ${esc(c.id || c.name)}"></td>
    <td class="id">${esc(c.id || '—')}</td>
    <td><div>${esc(c.name)}</div><div class="muted small">${esc([...c.describes, c.file + ':' + c.line].join(' › '))}</div></td>
    <td>${c.tags.filter((t) => t !== '@regression').map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</td>
    <td><span class="proj">${esc(c.project)}</span></td>
    <td>${last ? `${pill(last.outcome)}${last.error && last.outcome === 'Failed' ? `<div class="muted small err" title="${esc(last.error)}">${esc(last.error)}</div>` : ''}` : '<span class="muted small">never run</span>'}</td>
    <td>${dots(store.caseHist[c.key], 8)}</td>
    <td class="muted nowrap">${avg ? dur(avg) : ''}</td>
    <td class="actions nowrap">
      <button class="icon-btn" data-run-case="${esc(c.key)}" title="Run this case">${icon('play', 12)}</button>
      ${ev?.h.shot ? `<button class="icon-btn" data-shot-case="${esc(c.key)}" title="Screenshot of the last run with a report (${esc(ev.h.outcome)}, ${esc(new Date(ev.h.startedAt).toLocaleString())})">${icon('camera', 14)}</button>` : ''}
      ${ev ? `<a class="icon-btn" href="${ev.url}" target="_blank" rel="noopener" title="Steps, trace and video of the last run with a report">${icon('report', 14)}</a>` : ''}
    </td>
  </tr>`;
}

/** Modules outside Mi Claro: shown apart, at the end of the catalog. */
export const OTHER = new Set(['clarobot']);

export function renderCatalog() {
  const cat = store.catalog;
  if (!cat) return;
  const f = filters();
  const visible = cat.cases.filter((c) => matches(c, f));
  $('c-count').textContent = filtering(f) ? `${visible.length} of ${cat.cases.length} cases` : `${cat.cases.length} cases · ${cat.modules.length} modules`;
  $('c-errors').innerHTML = cat.errors?.length ? `<div class="alert bad">⚠ <div>Some test files could not be read: ${cat.errors.map((e) => esc(e)).join('<br>')}</div></div>` : '';

  const card = (m) => {
      const all = cat.cases.filter((c) => c.module === m.id);
      const shown = visible.filter((c) => c.module === m.id);
      if (filtering(f) && !shown.length) return '';
      const isOpen = open.has(m.id) || (f.text && shown.length <= 40);
      const sel = shown.filter((c) => store.selected.has(c.key)).length;
      const counts = {};
      for (const c of all) {
        const last = lastOf(c.key);
        counts[last?.outcome ?? 'Not run'] = (counts[last?.outcome ?? 'Not run'] ?? 0) + 1;
      }
      const failed = counts.Failed ?? 0;
      return `<section class="module ${isOpen ? 'open' : ''} ${OTHER.has(m.id) ? 'other' : ''}" data-module="${esc(m.id)}">
        <div class="mod-head">
          <input type="checkbox" data-mod-check="${esc(m.id)}" data-sel="${sel}" data-total="${shown.length}" aria-label="Select every case of ${esc(m.name)}">
          <button class="mod-toggle" data-toggle="${esc(m.id)}" aria-expanded="${isOpen}">
            <span class="chev">${icon('chevron', 14)}</span><span class="mod-icon">${icon(m.icon, 18)}</span>
            <span class="mod-name"><strong>${esc(m.name)}${OTHER.has(m.id) ? ' <span class="tag-apart">Separate module</span>' : ''}</strong><span class="muted small">${esc(m.description)}</span></span>
          </button>
          <span class="mod-stats">
            <span class="count-badge">${filtering(f) ? `${shown.length}/` : ''}${all.length}</span>
            ${failed ? `<span class="pill" style="background:var(--fail)">${failed} failed</span>` : ''}
            <span class="mod-bar">${stackBar(counts, all.length)}</span>
          </span>
          <button class="btn small" data-run-module="${esc(m.id)}" title="Run the ${all.length} cases of the module">${icon('play', 11)} Run module</button>
        </div>
        ${isOpen ? `<div class="table-wrap"><table class="cases-table"><thead><tr><th></th><th>ID</th><th>Case</th><th>Tags</th><th>Project</th><th>Last result</th><th>History</th><th>Avg</th><th></th></tr></thead><tbody>${shown.map(caseRow).join('')}</tbody></table></div>` : ''}
      </section>`;
  };
  const main = cat.modules.filter((m) => !OTHER.has(m.id)).map(card).join('');
  const other = cat.modules.filter((m) => OTHER.has(m.id)).map(card).join('');
  const html = main + (other ? `<div class="divider-label">Other products · public Claro site</div>${other}` : '');
  $('modules').innerHTML = html || '<div class="card empty">No case matches the filters.</div>';
  for (const cb of $('modules').querySelectorAll('[data-mod-check]')) {
    const s = +cb.dataset.sel;
    const t = +cb.dataset.total;
    cb.checked = t > 0 && s === t;
    cb.indeterminate = s > 0 && s < t;
  }
  renderSelection();
}

/** Cases selected, and the modules they cover whole (to run them as modules). */
export function selection() {
  const cat = store.catalog;
  const keys = cat.cases.filter((c) => store.selected.has(c.key)).map((c) => c.key);
  const whole = cat.modules.filter((m) => {
    const all = cat.cases.filter((c) => c.module === m.id);
    return all.length && all.every((c) => store.selected.has(c.key));
  });
  const coveredByModules = keys.every((k) => whole.some((m) => m.id === store.byKey.get(k)?.module));
  return { keys, whole, asModules: coveredByModules && whole.length > 0 };
}

function renderSelection() {
  const bar = $('selbar');
  const onCatalog = !$('tab-catalog').hidden;
  if (!store.catalog || !store.selected.size || !onCatalog) {
    bar.hidden = true;
    return;
  }
  const { keys, whole } = selection();
  const mods = new Set(keys.map((k) => store.byKey.get(k)?.module));
  bar.hidden = false;
  $('sel-count').textContent = `${plural(keys.length, 'case')} selected`;
  $('sel-detail').textContent = `${plural(mods.size, 'module')}${whole.length ? ` (${whole.length} whole)` : ''} · about ${dur(estimate(keys))} of test time`;
}

function toggleCases(keys, on) {
  for (const k of keys) on ? store.selected.add(k) : store.selected.delete(k);
  renderCatalog();
}

export function initCatalog() {
  for (const id of ['c-text', 'c-result', 'c-tag', 'c-project']) $(id).addEventListener('input', renderCatalog);
  $('c-expand').onclick = () => {
    for (const m of store.catalog?.modules ?? []) open.add(m.id);
    saveOpen();
    renderCatalog();
  };
  $('c-collapse').onclick = () => {
    open.clear();
    saveOpen();
    renderCatalog();
  };
  $('c-refresh').onclick = () => emit('refresh-catalog', { force: true });

  $('modules').addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle],[data-run-module],[data-run-case],[data-shot-case]');
    if (!t) return;
    if (t.dataset.shotCase) {
      // Every case of the module with a screenshot, starting with this one (← → to move).
      const c0 = store.byKey.get(t.dataset.shotCase);
      const items = store.catalog.cases
        .filter((c) => c.module === c0.module)
        .map((c) => ({ c, ev: evidenceOf(c.key) }))
        .filter(({ ev }) => ev?.h.shot)
        .map(({ c, ev }) => ({
          key: c.key,
          title: `${c.id ? `${c.id} · ` : ''}${c.name}`,
          sub: `${c.project} · ${new Date(ev.h.startedAt).toLocaleString()}`,
          outcome: ev.h.outcome,
          error: ev.h.error,
          shots: [{ name: 'final screen', url: ev.h.shot }],
          report: ev.url,
        }));
      openViewer(items, items.findIndex((x) => x.key === c0.key));
    } else if (t.dataset.toggle) {
      const id = t.dataset.toggle;
      open.has(id) ? open.delete(id) : open.add(id);
      saveOpen();
      renderCatalog();
    } else if (t.dataset.runModule) {
      const m = store.catalog.modules.find((x) => x.id === t.dataset.runModule);
      const keys = store.catalog.cases.filter((c) => c.module === m.id).map((c) => c.key);
      launch({ kind: 'modules', modules: [m.id] }, { keys });
    } else if (t.dataset.runCase) {
      launch({ kind: 'cases', keys: [t.dataset.runCase] });
    }
  });
  $('modules').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.case) toggleCases([t.dataset.case], t.checked);
    else if (t.dataset.modCheck) {
      const f = filters();
      const keys = store.catalog.cases.filter((c) => c.module === t.dataset.modCheck && matches(c, f)).map((c) => c.key);
      toggleCases(keys, t.checked);
    }
  });

  $('sel-clear').onclick = () => {
    store.selected.clear();
    renderCatalog();
  };
  $('sel-run').onclick = () => {
    const { keys, whole, asModules } = selection();
    if (asModules) launch({ kind: 'modules', modules: whole.map((m) => m.id) }, { keys });
    else launch({ kind: 'cases', keys }, { keys });
  };
  $('sel-save').onclick = () => {
    const { keys, whole } = selection();
    const wholeIds = new Set(whole.map((m) => m.id));
    emit('edit-suite', {
      prefill: {
        modules: [...wholeIds],
        cases: keys.filter((k) => !wholeIds.has(store.byKey.get(k)?.module)),
      },
    });
  };

  on('catalog', () => {
    fillFilters();
    renderCatalog();
  });
  on('history', renderCatalog);
  on('tab', renderSelection);
}
