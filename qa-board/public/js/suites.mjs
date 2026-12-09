// Suites: built-in (by tag) and custom (modules + tags + single cases, kept in qa-board/suites.json).

import { $, esc, store, api, send, launch, toast, on, plural, dur, estimate } from './core.mjs';
import { icon } from './icons.mjs';

let editing = null; // id of the suite being edited, null for a new one
let draft = { modules: new Set(), tags: new Set(), cases: new Set() };

export async function loadSuites() {
  store.suites = await api('/api/suites');
  $('tab-count-suites').textContent = store.suites.length;
  renderSuites();
}

/** Cases of a suite from the catalog loaded in the page (same rule as the server). */
function casesOf(s) {
  const cat = store.catalog;
  if (!cat) return [];
  return cat.cases.filter((c) => s.modules?.includes(c.module) || s.tags?.some((t) => c.tags.includes(t)) || s.cases?.includes(c.key));
}

export function renderSuites() {
  const mods = new Map((store.catalog?.modules ?? []).map((m) => [m.id, m]));
  $('suites').innerHTML = store.suites
    .map((s) => {
      const keys = casesOf(s).map((c) => c.key);
      const chips = [
        ...(s.modules ?? []).map((m) => `<span class="tag">${icon(mods.get(m)?.icon, 12)} ${esc(mods.get(m)?.name ?? m)}</span>`),
        ...(s.tags ?? []).map((t) => `<span class="tag">${esc(t)}</span>`),
        ...(s.cases?.length ? [`<span class="tag">${plural(s.cases.length, 'single case')}</span>`] : []),
      ].join('');
      return `<article class="card suite ${s.builtIn ? 'built-in' : ''}">
        <header>
          <h3>${esc(s.name)}</h3>
          <span class="badge ${s.builtIn ? 'na' : 'ok'}">${s.builtIn ? 'Built-in · by tag' : 'Custom'}</span>
        </header>
        <p class="muted">${esc(s.description || '—')}</p>
        <div class="chips">${chips}</div>
        ${s.missing?.length ? `<div class="alert bad small">⚠ ${plural(s.missing.length, 'case')} no longer exist: ${s.missing.map(esc).join(', ')}</div>` : ''}
        <footer>
          <span><strong>${s.count}</strong> <span class="muted">cases · about ${dur(estimate(keys))}</span></span>
          <span class="suite-actions">
            ${s.builtIn ? '' : `<button class="btn small" data-edit="${esc(s.id)}">Edit</button>`}
            <button class="btn small" data-dup="${esc(s.id)}" title="Copy it as a new custom suite">Duplicate</button>
            ${s.builtIn ? '' : `<button class="btn small danger-text" data-del="${esc(s.id)}">Delete</button>`}
            <button class="btn small primary" data-run="${esc(s.id)}">${icon('play', 11)} Run</button>
          </span>
        </footer>
      </article>`;
    })
    .join('');
}

// ---------------------------------------------------------------- editor

function openEditor({ suite, prefill, copy } = {}) {
  editing = suite && !copy ? suite.id : null;
  const src = suite ?? prefill ?? {};
  draft = { modules: new Set(src.modules ?? []), tags: new Set(src.tags ?? []), cases: new Set(src.cases ?? []) };
  $('ed-title').textContent = editing ? `Edit suite · ${suite.name}` : copy ? `New suite from ${suite.name}` : 'New suite';
  $('ed-name').value = copy ? `${suite.name} (copy)` : (suite?.name ?? '');
  $('ed-desc').value = suite?.description ?? '';
  $('ed-search').value = '';
  $('ed-results').innerHTML = '';
  const cat = store.catalog;
  $('ed-modules').innerHTML = cat.modules
    .map((m) => `<label><input type="checkbox" data-m="${esc(m.id)}" ${draft.modules.has(m.id) ? 'checked' : ''}> ${icon(m.icon, 14)} ${esc(m.name)} <span class="muted">${m.count}</span></label>`)
    .join('');
  const tags = [...new Set(cat.cases.flatMap((c) => c.tags))].sort();
  $('ed-tags').innerHTML = tags
    .map((t) => `<label><input type="checkbox" data-t="${esc(t)}" ${draft.tags.has(t) ? 'checked' : ''}> ${esc(t)} <span class="muted">${cat.cases.filter((c) => c.tags.includes(t)).length}</span></label>`)
    .join('');
  renderDraft();
  $('editor').showModal();
  $('ed-name').focus();
}

function renderDraft() {
  $('ed-cases').innerHTML = [...draft.cases]
    .map((k) => {
      const c = store.byKey.get(k);
      return `<span class="tag removable">${esc(c ? `${c.id || ''} ${c.name}` : `${k} (missing)`)} <button type="button" data-remove="${esc(k)}" aria-label="Remove">✕</button></span>`;
    })
    .join('');
  const keys = casesOf({ modules: [...draft.modules], tags: [...draft.tags], cases: [...draft.cases] }).map((c) => c.key);
  $('ed-total').textContent = `${plural(keys.length, 'case')} · about ${dur(estimate(keys))} of test time`;
}

function searchCases() {
  const q = $('ed-search').value.trim().toLowerCase();
  if (q.length < 2) {
    $('ed-results').innerHTML = '';
    return;
  }
  const found = store.catalog.cases.filter((c) => !draft.cases.has(c.key) && `${c.id} ${c.name} ${c.project}`.toLowerCase().includes(q)).slice(0, 12);
  $('ed-results').innerHTML = found.length
    ? found.map((c) => `<button type="button" data-add="${esc(c.key)}"><strong>${esc(c.id || '')}</strong> ${esc(c.name)} <span class="muted">${esc(c.project)}</span></button>`).join('')
    : '<div class="muted small">No case found.</div>';
}

async function save() {
  const body = { name: $('ed-name').value, description: $('ed-desc').value, modules: [...draft.modules], tags: [...draft.tags], cases: [...draft.cases] };
  try {
    const s = editing ? await send('PUT', `/api/suites/${encodeURIComponent(editing)}`, body) : await send('POST', '/api/suites', body);
    toast(`Suite "${s.name}" saved`);
    $('editor').close();
    await loadSuites();
    location.hash = '#suites';
  } catch (e) {
    toast(e.message, 'bad');
  }
}

export function initSuites() {
  $('s-new').onclick = () => openEditor();
  $('suites').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = store.suites.find((x) => x.id === (b.dataset.run ?? b.dataset.edit ?? b.dataset.dup ?? b.dataset.del));
    if (!s) return;
    if (b.dataset.run) launch({ kind: 'suite', suite: s.id }, { count: s.count, keys: casesOf(s).map((c) => c.key) });
    else if (b.dataset.edit) openEditor({ suite: s });
    else if (b.dataset.dup) openEditor({ suite: s, copy: true });
    else if (b.dataset.del && confirm(`Delete the suite "${s.name}"? The tests are not touched.`)) {
      try {
        await send('DELETE', `/api/suites/${encodeURIComponent(s.id)}`);
        toast(`Suite "${s.name}" deleted`);
        loadSuites();
      } catch (err) {
        toast(err.message, 'bad');
      }
    }
  });

  $('ed-form').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.m) t.checked ? draft.modules.add(t.dataset.m) : draft.modules.delete(t.dataset.m);
    if (t.dataset.t) t.checked ? draft.tags.add(t.dataset.t) : draft.tags.delete(t.dataset.t);
    renderDraft();
  });
  $('ed-search').addEventListener('input', searchCases);
  $('ed-search').addEventListener('keydown', (e) => e.key === 'Enter' && e.preventDefault());
  $('ed-form').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    const rem = e.target.closest('[data-remove]');
    if (add) {
      draft.cases.add(add.dataset.add);
      searchCases();
      renderDraft();
    } else if (rem) {
      draft.cases.delete(rem.dataset.remove);
      renderDraft();
    }
  });
  $('ed-form').addEventListener('submit', (e) => {
    if (e.submitter?.value === 'save') {
      e.preventDefault();
      save();
    }
  });

  on('edit-suite', (d) => openEditor(d));
  on('catalog', renderSuites);
  on('history', renderSuites);
}

