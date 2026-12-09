// Screenshot viewer: the end screen of a case, big, with the previous / next
// case of the same list (buttons or ← →), the other screenshots of the case
// (e.g. the screen at the failure and the one of the retry) and its report.

import { $, esc, api, pill } from './core.mjs';
import { icon } from './icons.mjs';

let items = [];
let at = 0;
let shot = 0;

/**
 * items: [{ title, sub, outcome, error, shots: [{ name, url }], report }]
 * index: the item shown first.
 */
export function openViewer(list, index = 0) {
  items = list.filter((x) => x.shots?.length);
  if (!items.length) return;
  at = Math.max(0, items.indexOf(list[index]));
  shot = items[at].shots.length - 1;
  draw();
  if (!$('viewer').open) $('viewer').showModal();
}

function draw() {
  const it = items[at];
  const s = it.shots[shot];
  $('v-title').textContent = it.title;
  $('v-sub').textContent = it.sub ?? '';
  $('v-pill').innerHTML = it.outcome ? pill(it.outcome) : '';
  $('v-pos').textContent = items.length > 1 ? `${at + 1} of ${items.length}` : '';
  $('v-img').src = s.url;
  $('v-img').alt = `Screenshot: ${it.title}`;
  $('v-open').href = s.url;
  $('v-report').hidden = !it.report;
  if (it.report) $('v-report').href = it.report;
  $('v-prev').disabled = at === 0;
  $('v-next').disabled = at === items.length - 1;
  $('v-error').textContent = it.error ?? '';
  $('v-error').hidden = !it.error;
  $('v-shots').innerHTML =
    it.shots.length > 1
      ? it.shots.map((x, i) => `<button class="${i === shot ? 'on' : ''}" data-shot="${i}" title="${esc(x.name)}"><img src="${esc(x.url)}" alt="" loading="lazy"><span>${esc(x.name)}${x.retry ? ` · retry ${x.retry}` : ''}</span></button>`).join('')
      : '';
  $('v-stage').scrollTop = 0;
}

const move = (d) => {
  const n = at + d;
  if (n < 0 || n >= items.length) return;
  at = n;
  shot = items[at].shots.length - 1;
  draw();
};

/** Cached screenshots of an archived run: { testId: [{ name, url, retry }] }. */
const cache = new Map();
export async function shotsOf(runId) {
  if (!runId) return {};
  if (!cache.has(runId)) cache.set(runId, api(`/api/runs/${encodeURIComponent(runId)}/shots`).catch(() => ({})));
  return cache.get(runId);
}

/** A clickable thumbnail (data-viewer holds the index in the list the caller keeps). */
export const thumb = (url, i, title = '') =>
  url ? `<button class="thumb" data-viewer="${i}" title="Screenshot${title ? `: ${esc(title)}` : ''}"><img src="${esc(url)}" alt="" loading="lazy"></button>` : '';

export function initViewer() {
  $('v-prev').innerHTML = icon('prev', 22);
  $('v-next').innerHTML = icon('next', 22);
  $('v-close').innerHTML = icon('close', 18);
  $('v-prev').onclick = () => move(-1);
  $('v-next').onclick = () => move(1);
  $('v-close').onclick = () => $('viewer').close();
  $('v-shots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-shot]');
    if (!b) return;
    shot = Number(b.dataset.shot);
    draw();
  });
  $('viewer').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });
  // A click on the dark backdrop closes it.
  $('viewer').addEventListener('click', (e) => {
    if (e.target === $('viewer')) $('viewer').close();
  });
}
