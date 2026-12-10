// Environments: the selector at the top and the "Environments" window, where
// they are added, edited and deleted (each one is a .env file of the project,
// with the addresses and the user / password the runs log in with).
//
// The password goes to the server only when it is typed and saved; the server
// never sends it back (the list only says whether one is set).

import { $, esc, api, send, store, toast, envLabel } from './core.mjs';
import { paintIcons } from './icons.mjs';

const DEFAULTS = { appUrl: 'https://miclaro.claro.com.do', ssoUrl: 'https://usuario.claro.com.do' };
let editing = null; // id being edited, '' for a new one, null when the form is closed

export async function loadEnvs() {
  store.envs = await api('/api/environments');
  if (!store.envs.some((e) => e.id === store.env)) store.env = 'default';
  $('env').innerHTML = store.envs
    .map((e) => {
      const ready = e.hasCredentials && !e.rejected;
      const why = !e.hasCredentials ? ' (no user / password)' : e.rejected ? ' (password rejected)' : '';
      return `<option value="${esc(e.id)}" ${ready ? '' : 'disabled'}>${esc(e.label)} · ${esc(e.app || 'no URL')}${why}</option>`;
    })
    .join('');
  $('env').value = store.env;
  $('env').title = 'Environment the runs use. Add or edit them with the button next to it.';
  if ($('env-dialog').open) renderList();
}

function status(e) {
  if (!e.hasCredentials) return '<span class="pill" style="background:var(--na)">No user / password</span>';
  if (e.rejected) return '<span class="pill" style="background:var(--fail)" title="The SSO said the user or password is wrong. Runs are refused until they are corrected (3 failed logins lock the user).">Password rejected</span>';
  return '<span class="pill" style="background:var(--pass)">Ready</span>';
}

function renderList() {
  $('envd-list').innerHTML = `<table>
    <thead><tr><th>Name</th><th>Mi Claro</th><th>Login (SSO)</th><th>User</th><th>Password</th><th>Status</th><th></th></tr></thead>
    <tbody>${store.envs
      .map(
        (e) => `<tr${e.id === store.env ? ' class="env-current"' : ''}>
        <td class="id">${esc(e.label)}<div class="muted small">${esc(e.file)}${e.id === store.env ? ' · in use' : ''}</div></td>
        <td>${esc(e.app)}</td><td>${esc(e.sso)}</td>
        <td>${esc(e.username) || '<span class="muted">—</span>'}</td>
        <td>${e.hasPassword ? '••••••••' : '<span class="muted">—</span>'}</td>
        <td>${status(e)}</td>
        <td class="actions">
          <button type="button" class="icon-btn" data-edit="${esc(e.id)}" title="Edit ${esc(e.label)}" aria-label="Edit ${esc(e.label)}"><i data-icon="pencil" data-size="14"></i></button>
          ${e.id === 'default' ? '' : `<button type="button" class="icon-btn" data-del="${esc(e.id)}" title="Delete ${esc(e.label)}" aria-label="Delete ${esc(e.label)}"><i data-icon="trash" data-size="14"></i></button>`}
        </td></tr>`,
      )
      .join('')}</tbody></table>`;
  paintIcons($('envd-list'));
}

function openForm(id) {
  editing = id;
  const e = store.envs.find((x) => x.id === id);
  const isNew = !e;
  $('envd-form-title').textContent = isNew ? 'New environment' : `Edit ${e.label}`;
  $('envd-id').value = isNew ? '' : e.id;
  $('envd-id').disabled = !isNew;
  $('envd-id-row').hidden = !isNew;
  $('envd-label').value = e?.label ?? '';
  $('envd-app').value = e?.appUrl || DEFAULTS.appUrl;
  $('envd-sso').value = e?.ssoUrl || DEFAULTS.ssoUrl;
  $('envd-user').value = e?.username ?? '';
  $('envd-pass').value = '';
  $('envd-pass').type = 'password';
  $('envd-pass').required = isNew;
  $('envd-pass').placeholder = isNew ? 'Password of the test user' : e.hasPassword ? '•••••••• (leave empty to keep it)' : 'Password of the test user';
  $('envd-phone').value = e?.phone ?? '';
  $('envd-form').hidden = false;
  $('envd-add').hidden = true;
  (isNew ? $('envd-id') : $('envd-label')).focus();
}

function closeForm() {
  editing = null;
  $('envd-form').hidden = true;
  $('envd-add').hidden = false;
  $('envd-pass').value = '';
}

async function save(ev) {
  ev.preventDefault();
  const isNew = editing === '';
  const body = {
    id: $('envd-id').value.trim().toLowerCase(),
    label: $('envd-label').value,
    appUrl: $('envd-app').value,
    ssoUrl: $('envd-sso').value,
    username: $('envd-user').value,
    password: $('envd-pass').value,
    phone: $('envd-phone').value,
  };
  const before = store.envs.find((e) => e.id === editing);
  const newLogin = isNew || body.password || before?.username !== body.username.trim();
  if (newLogin && !confirm(`The runs in "${body.label || body.id}" will log in as "${body.username.trim()}".\n\nCheck the password: the SSO locks the user after 3 failed logins. If it is rejected once, the board will not try it again until you correct it.\n\nSave?`)) return;
  $('envd-save').disabled = true;
  try {
    const saved = isNew ? await send('POST', '/api/environments', body) : await send('PUT', `/api/environments/${encodeURIComponent(editing)}`, body);
    $('envd-pass').value = '';
    toast(`${saved.label} saved${newLogin ? ' · the next run logs in with these credentials' : ''}`);
    closeForm();
    await loadEnvs();
  } catch (e) {
    toast(e.message, 'bad');
  } finally {
    $('envd-save').disabled = false;
  }
}

async function remove(id) {
  const e = store.envs.find((x) => x.id === id);
  if (!e || !confirm(`Delete the environment "${e.label}" (${e.file}) with its user, password and saved session?`)) return;
  try {
    await send('DELETE', `/api/environments/${encodeURIComponent(id)}`);
    toast(`${e.label} deleted`);
    if (store.env === id) {
      store.env = 'default';
      localStorage.setItem('qa-board-env', store.env);
    }
    if (editing === id) closeForm();
    await loadEnvs();
  } catch (err) {
    toast(err.message, 'bad');
  }
}

export function initEnvironments() {
  $('env').onchange = () => {
    store.env = $('env').value;
    localStorage.setItem('qa-board-env', store.env);
    toast(`Runs will use ${envLabel(store.env)}`);
  };
  $('env-manage').onclick = async () => {
    closeForm();
    await loadEnvs().catch(() => {});
    renderList();
    $('env-dialog').showModal();
  };
  $('envd-close').onclick = () => $('env-dialog').close();
  $('env-dialog').addEventListener('close', closeForm);
  $('envd-add').onclick = () => openForm('');
  $('envd-cancel').onclick = closeForm;
  $('envd-form').onsubmit = save;
  $('envd-show').onclick = () => {
    const p = $('envd-pass');
    p.type = p.type === 'password' ? 'text' : 'password';
    $('envd-show').setAttribute('aria-pressed', String(p.type === 'text'));
  };
  $('envd-list').addEventListener('click', (ev) => {
    const ed = ev.target.closest('[data-edit]');
    if (ed) return openForm(ed.dataset.edit);
    const del = ev.target.closest('[data-del]');
    if (del) remove(del.dataset.del);
  });
}
