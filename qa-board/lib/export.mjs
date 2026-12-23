// Export of an archived run to Excel and PDF, to share it outside the board.
//
//   Excel: exceljs (already used by npm run matrix). Sheets Summary, Cases, Defects.
//   PDF:   an HTML report printed by Playwright's own Chromium (no new dependency).
//
// Both are built from reports/runs/<runId>/summary.json. Phone numbers are
// masked to their last 4 digits and the password check of the report is not
// copied: the files are made to be sent to other people.

import ExcelJS from 'exceljs';
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Claro logo (qa-board/public/brand), on the PDF and the Excel. */
const LOGO_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'brand', 'claro-logo.png');
const logo = () => (fs.existsSync(LOGO_FILE) ? fs.readFileSync(LOGO_FILE) : null);
const RED = 'DA291C';
const RED_DARK = 'B01E14';

const ORDER = ['Passed', 'Passed on retry', 'Failed by known defect', 'Failed', 'Defect no longer reproduces', 'Blocked', 'Not applicable', 'Skipped', 'Not run'];
const HEX = {
  Passed: '1F9D55',
  'Passed on retry': '2AA1B3',
  'Failed by known defect': 'D9822B',
  Failed: 'D64545',
  'Defect no longer reproduces': '2F6FDF',
  Blocked: '8B6FC7',
  'Not applicable': 'A0A4AB',
  Skipped: 'A0A4AB',
  'Not run': 'E4E4E0',
};
const LIGHT = {
  Passed: 'FFDDF3E4',
  'Passed on retry': 'FFD9F0F3',
  'Failed by known defect': 'FFFBE3CC',
  Failed: 'FFF9D2D2',
  'Defect no longer reproduces': 'FFDCE7FB',
  Blocked: 'FFE7E0F5',
  'Not applicable': 'FFEDEEF0',
  Skipped: 'FFEDEEF0',
  'Not run': 'FFFFFFFF',
};
const GROUP_NAMES = { smoke: 'Smoke Test', critical: 'Critical Test', postprod: 'Post Producción', regression: 'Full Regression', all: 'All projects' };

/** Phone numbers to their last 4 digits: "(809) 555-1234" and "8095551234". */
export const mask = (s) =>
  String(s ?? '')
    .replace(/\(\d{3}\) \d{3}-(\d{4})/g, '(•••) •••-$1')
    .replace(/\b(?:1?8[024]9)[- ]?\d{3}[- ]?(\d{4})\b/g, '•••-•••-$1');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dur = (ms) => {
  const s = Math.round((ms ?? 0) / 1000);
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};
const executed = (c) => (c.Passed ?? 0) + (c['Passed on retry'] ?? 0) + (c.Failed ?? 0) + (c['Failed by known defect'] ?? 0) + (c['Defect no longer reproduces'] ?? 0);
const passRate = (c) => {
  const e = executed(c);
  return e ? Math.round((((c.Passed ?? 0) + (c['Passed on retry'] ?? 0)) / e) * 100) : 0;
};
const caseName = (c) => c.title.replace(/^\S+ - /, '');
const runName = (r) => r.name || GROUP_NAMES[r.label] || r.label;
const fmtDate = (iso) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * What both formats show, from summary.json.
 * ctx: { runId, moduleOf(case) -> { name }, envLabel, boardUrl, hasReport,
 *        shots: { testId: [{ name, url, file }] }, shotsMode: 'all' | 'issues' | 'none' }
 */
function model(summary, ctx) {
  const { run, cases, defects } = summary;
  const rows = cases
    .filter((c) => c.outcome !== 'Not run')
    .map((c) => {
      const m = ctx.moduleOf(c);
      return {
        id: c.id || '',
        name: mask(caseName(c)),
        module: m?.name ?? c.section ?? c.project,
        project: c.project,
        tags: c.tags.filter((t) => t !== '@regression').join(' '),
        outcome: c.outcome,
        durationMs: c.durationMs ?? 0,
        error: mask(c.error ?? ''),
        notes: c.notes.map(mask),
        defects: [...new Set(c.notes.map((n) => /^Defect: (D-\d+)/.exec(n)?.[1]).filter(Boolean))],
        shot: (ctx.shots?.[c.testId] ?? []).at(-1) ?? null,
        evidence: ctx.hasReport && c.testId ? `${ctx.boardUrl}/runs/${encodeURIComponent(ctx.runId)}/report/#?testId=${encodeURIComponent(c.testId)}` : '',
      };
    });
  const byModule = new Map();
  for (const r of rows) {
    const key = r.module;
    if (!byModule.has(key)) byModule.set(key, {});
    byModule.get(key)[r.outcome] = (byModule.get(key)[r.outcome] ?? 0) + 1;
  }
  return {
    title: runName(run),
    run,
    env: ctx.envLabel,
    rows,
    byModule: [...byModule.entries()],
    defects: defects.map((d) => ({ ...d, summary: mask(d.summary) })),
    failures: rows.filter((r) => r.outcome === 'Failed'),
    withShots: rows.filter((r) => r.shot && fs.existsSync(r.shot.file) && (ctx.shotsMode === 'all' || (ctx.shotsMode === 'issues' && r.outcome !== 'Passed'))),
  };
}

/** Width and height of a PNG, from its header. */
const pngSize = (buf) => ({ width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) });

// ---------------------------------------------------------------- Excel

export async function toExcel(summary, ctx) {
  const m = model(summary, ctx);
  const c = m.run.counts;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QA board';
  wb.created = new Date();

  const head = (ws) => {
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${RED}` } };
    h.alignment = { vertical: 'middle' };
    h.height = 22;
  };
  const fillOutcome = (cell, outcome) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT[outcome] ?? 'FFFFFFFF' } };
    cell.font = { bold: true, color: { argb: `FF${HEX[outcome] === 'E4E4E0' ? '6B7079' : HEX[outcome] ?? '16181D'}` } };
  };

  // Summary
  const ss = wb.addWorksheet('Summary');
  ss.columns = [{ width: 34 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }];
  const t1 = ss.addRow(['QA execution report · Mi Claro Web']);
  t1.font = { bold: true, size: 16, color: { argb: `FF${RED}` } };
  t1.height = 30;
  const t2 = ss.addRow([m.title]);
  t2.font = { bold: true, size: 12 };
  t2.height = 24;
  for (const r of [t1, t2]) r.getCell(1).alignment = { vertical: 'middle', indent: 7 };
  for (let col = 1; col <= 7; col++) t2.getCell(col).border = { bottom: { style: 'thick', color: { argb: `FF${RED}` } } };
  const lg = logo();
  if (lg) ss.addImage(wb.addImage({ buffer: lg, extension: 'png' }), { tl: { col: 0.08, row: 0.1 }, ext: { width: 60, height: 60 } });
  ss.addRow([]);
  const info = [
    ['Run', m.title],
    ['Environment', m.env],
    ['Started', new Date(m.run.startedAt)],
    ['Duration', dur(m.run.durationMs)],
    ['Status', m.run.status],
    ['Cases', m.run.total],
    ['Pass rate (executed cases)', `${passRate(c)}%`],
    ['Run id', ctx.runId],
  ];
  for (const [k, v] of info) {
    const r = ss.addRow([k, v]);
    r.getCell(1).font = { bold: true };
    if (v instanceof Date) r.getCell(2).numFmt = 'yyyy-mm-dd hh:mm';
  }
  ss.addRow([]);
  const rh = ss.addRow(['Result', 'Cases', '% of total']);
  rh.font = { bold: true };
  for (const o of ORDER.filter((o) => c[o])) {
    const r = ss.addRow([o, c[o], c[o] / m.run.total]);
    fillOutcome(r.getCell(1), o);
    r.getCell(3).numFmt = '0%';
  }
  ss.addRow([]);
  const cols = ['Passed', 'Failed', 'Failed by known defect', 'Blocked', 'Not applicable'];
  const mh = ss.addRow(['Module', 'Cases', 'Pass rate', ...cols.map((o) => o.replace('Failed by known defect', 'Known defect'))]);
  mh.font = { bold: true };
  for (const [name, counts] of m.byModule) {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const r = ss.addRow([name, total, passRate(counts) / 100, ...cols.map((o) => (o === 'Passed' ? (counts.Passed ?? 0) + (counts['Passed on retry'] ?? 0) : counts[o] ?? 0))]);
    r.getCell(3).numFmt = '0%';
    if (counts.Failed) r.getCell(5).font = { bold: true, color: { argb: 'FFD64545' } };
  }

  // Cases
  const cs = wb.addWorksheet('Cases', { views: [{ state: 'frozen', ySplit: 1 }] });
  cs.columns = [
    { header: 'ID', key: 'id', width: 11 },
    { header: 'Case', key: 'name', width: 62 },
    { header: 'Module', key: 'module', width: 26 },
    { header: 'Project', key: 'project', width: 14 },
    { header: 'Tags', key: 'tags', width: 26 },
    { header: 'Result', key: 'outcome', width: 24 },
    { header: 'Time (s)', key: 'time', width: 10 },
    { header: 'Defects', key: 'defects', width: 12 },
    { header: 'Error', key: 'error', width: 50 },
    { header: 'Notes', key: 'notes', width: 70 },
    { header: 'Evidence', key: 'evidence', width: 12 },
    { header: 'Screenshot', key: 'shot', width: 13 },
  ];
  head(cs);
  for (const r of m.rows) {
    const row = cs.addRow({
      ...r,
      time: Math.round(r.durationMs / 100) / 10,
      defects: r.defects.join(', '),
      notes: r.notes.join(' · '),
      evidence: r.evidence ? { text: 'Open ↗', hyperlink: r.evidence } : '',
      shot: r.shot ? { text: 'Image ↗', hyperlink: `${ctx.boardUrl}${r.shot.url}` } : '',
    });
    row.alignment = { vertical: 'top', wrapText: true };
    fillOutcome(row.getCell('outcome'), r.outcome);
    if (r.evidence) row.getCell('evidence').font = { color: { argb: `FF${RED_DARK}` }, underline: true };
    if (r.shot) row.getCell('shot').font = { color: { argb: `FF${RED_DARK}` }, underline: true };
  }
  cs.autoFilter = { from: 'A1', to: 'L1' };

  // Defects
  const ds = wb.addWorksheet('Defects', { views: [{ state: 'frozen', ySplit: 1 }] });
  ds.columns = [
    { header: 'ID', key: 'id', width: 8 },
    { header: 'Severity', key: 'severity', width: 11 },
    { header: 'Defect', key: 'summary', width: 80 },
    { header: 'Cases', key: 'cases', width: 26 },
    { header: 'Status in this run', key: 'status', width: 22 },
  ];
  head(ds);
  const SEV = { high: 'FFF9D2D2', medium: 'FFFBE3CC', low: 'FFEDEEF0' };
  for (const d of m.defects) {
    const row = ds.addRow({ ...d, cases: d.cases.join(', '), status: d.fixed ? 'No longer reproduces' : d.cases.length ? 'Reproduces' : 'Not in this run' });
    row.alignment = { vertical: 'top', wrapText: true };
    row.getCell('severity').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SEV[d.severity] ?? 'FFFFFFFF' } };
  }

  // Screenshots: the end screen of each case, embedded (each image once).
  if (m.withShots.length) {
    const ps = wb.addWorksheet('Screenshots', { views: [{ state: 'frozen', ySplit: 1 }] });
    ps.columns = [
      { header: 'ID', key: 'id', width: 11 },
      { header: 'Case', key: 'name', width: 40 },
      { header: 'Module', key: 'module', width: 22 },
      { header: 'Result', key: 'outcome', width: 22 },
      { header: 'Screenshot (end screen)', key: 'img', width: 78 },
    ];
    head(ps);
    const ids = new Map();
    const MAX_W = 540; // px, about the column width
    const MAX_H = 540; // px: Excel rows stop at 409 pt
    for (const r of m.withShots) {
      const row = ps.addRow({ id: r.id, name: r.name, module: r.module, outcome: r.outcome });
      row.alignment = { vertical: 'top', wrapText: true };
      fillOutcome(row.getCell('outcome'), r.outcome);
      const buf = fs.readFileSync(r.shot.file);
      if (!ids.has(r.shot.file)) ids.set(r.shot.file, wb.addImage({ buffer: buf, extension: 'png' }));
      const { width, height } = pngSize(buf);
      const k = Math.min(MAX_W / width, MAX_H / height, 1);
      const w = Math.round(width * k);
      const h = Math.round(height * k);
      row.height = h * 0.75 + 8;
      ps.addImage(ids.get(r.shot.file), { tl: { col: 4.05, row: row.number - 1 + 0.05 }, ext: { width: w, height: h } });
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------- PDF

function bar(counts, total) {
  return `<div class="bar">${ORDER.filter((o) => counts[o])
    .map((o) => `<span style="width:${(counts[o] / total) * 100}%;background:#${HEX[o]}"></span>`)
    .join('')}</div>`;
}
const pill = (o) => `<span class="pill" style="background:#${HEX[o] ?? 'A0A4AB'}">${esc(o)}</span>`;

export function reportHtml(summary, ctx) {
  const m = model(summary, ctx);
  const c = m.run.counts;
  const total = m.run.total;
  const kpi = (label, value, color = '#16181d') => `<div class="kpi"><div class="l">${esc(label)}</div><div class="v" style="color:${color}">${value}</div></div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(m.title)}</title><style>
    * { box-sizing: border-box; }
    body { font: 10.5px/1.4 "Segoe UI", system-ui, sans-serif; color: #16181d; margin: 0; }
    h1 { font-size: 20px; margin: 0; } h2 { font-size: 13px; margin: 18px 0 8px; border-bottom: 2px solid #da291c; padding-bottom: 3px; color: #b01e14; }
    .sub { color: #6b7079; margin: 2px 0 12px; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px 18px; color: #3a3f47; margin-bottom: 12px; }
    .meta b { color: #16181d; }
    .kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
    .kpi { border: 1px solid #e4e4e0; border-radius: 8px; padding: 8px 10px; }
    .kpi .l { color: #6b7079; font-size: 9.5px; font-weight: 600; } .kpi .v { font-size: 20px; font-weight: 700; }
    .bar { display: flex; height: 10px; border-radius: 5px; overflow: hidden; background: #e4e4e0; }
    .bar span { height: 100%; }
    .legend { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 6px; color: #6b7079; }
    .legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 4px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; color: #6b7079; font-weight: 600; border-bottom: 1px solid #c9ccd1; padding: 4px 5px; font-size: 9.5px; }
    td { border-bottom: 1px solid #ececea; padding: 4px 5px; vertical-align: top; }
    tr { page-break-inside: avoid; }
    .pill { display: inline-block; color: #fff; border-radius: 9px; padding: 1px 7px; font-size: 9px; font-weight: 600; white-space: nowrap; }
    .mod td:nth-child(2) { width: 45%; } .num { text-align: right; white-space: nowrap; }
    .err { color: #b33a3a; } .muted { color: #6b7079; } .id { font-weight: 600; white-space: nowrap; }
    .alert { border: 1px solid #f3c2c2; background: #fff4f4; border-radius: 8px; padding: 8px 12px; margin-top: 12px; }
    .ok { border-color: #bfe5cc; background: #f1fbf4; }
    a { color: #b01e14; text-decoration: none; }
    .banner { display: flex; align-items: center; gap: 14px; background: linear-gradient(100deg, #b01e14, #da291c 60%, #ef3829); color: #fff; border-radius: 10px; padding: 12px 16px; margin-bottom: 12px; }
    .banner img { width: 52px; height: 52px; border-radius: 50%; background: #fff; padding: 2px; }
    .banner h1 { color: #fff; } .banner .sub { color: rgba(255,255,255,.9); margin: 2px 0 0; font-size: 12px; }
    .kpi { border-top: 3px solid #da291c; }
    .shots { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .shot { border: 1px solid #e4e4e0; border-radius: 8px; padding: 8px; page-break-inside: avoid; break-inside: avoid; }
    .shot .cap { display: flex; gap: 6px; align-items: baseline; margin-bottom: 6px; }
    .shot .cap .t { flex: 1; }
    .shot img { display: block; width: 100%; max-height: 150mm; object-fit: contain; object-position: top; background: #f6f6f4; border-radius: 4px; }
    .shot .e { color: #b33a3a; margin-top: 4px; font-size: 9.5px; }
    .page-break { break-before: page; }
  </style></head><body>
  <div class="banner">${logo() ? `<img src="data:image/png;base64,${logo().toString('base64')}" alt="Claro">` : ''}<div><h1>QA execution report · Mi Claro Web</h1><p class="sub">${esc(m.title)}</p></div></div>
  <div class="meta">
    <span><b>Environment:</b> ${esc(m.env)}</span>
    <span><b>Started:</b> ${esc(fmtDate(m.run.startedAt))}</span>
    <span><b>Duration:</b> ${dur(m.run.durationMs)}</span>
    <span><b>Status:</b> ${esc(m.run.status)}</span>
    <span><b>Run id:</b> ${esc(ctx.runId)}</span>
  </div>
  <div class="kpis">
    ${kpi('Pass rate', `${passRate(c)}%`, passRate(c) >= 90 ? '#1f9d55' : '#d9822b')}
    ${kpi('Cases', total)}
    ${kpi('Passed', (c.Passed ?? 0) + (c['Passed on retry'] ?? 0), '#1f9d55')}
    ${kpi('Failed', c.Failed ?? 0, c.Failed ? '#d64545' : '#1f9d55')}
    ${kpi('Known defects', c['Failed by known defect'] ?? 0, '#d9822b')}
    ${kpi('Blocked · N/A', `${c.Blocked ?? 0} · ${c['Not applicable'] ?? 0}`)}
  </div>
  <div style="margin-top:10px">${bar(c, total)}</div>
  <div class="legend">${ORDER.filter((o) => c[o]).map((o) => `<span><i style="background:#${HEX[o]}"></i>${esc(o)}: <b>${c[o]}</b></span>`).join('')}</div>
  ${m.failures.length
    ? `<div class="alert"><b>${m.failures.length} unexpected failure(s):</b> ${m.failures.map((f) => `${esc(f.id)} ${esc(f.name)}`).join(' · ')}</div>`
    : `<div class="alert ok"><b>No unexpected failures.</b>${c['Failed by known defect'] ? ` The ${c['Failed by known defect']} failing case(s) are known defects.` : ''}</div>`}

  <h2>Results by module</h2>
  <table class="mod"><thead><tr><th>Module</th><th>Results</th><th class="num">Cases</th><th class="num">Pass rate</th><th class="num">Failed</th></tr></thead><tbody>
  ${m.byModule.map(([name, counts]) => {
    const t = Object.values(counts).reduce((a, b) => a + b, 0);
    return `<tr><td>${esc(name)}</td><td>${bar(counts, t)}</td><td class="num">${t}</td><td class="num">${passRate(counts)}%</td><td class="num">${counts.Failed ? `<b class="err">${counts.Failed}</b>` : 0}</td></tr>`;
  }).join('')}
  </tbody></table>

  ${m.failures.length ? `<h2>Unexpected failures</h2><table><thead><tr><th>ID</th><th>Case</th><th>Module</th><th>Error</th><th></th></tr></thead><tbody>
    ${m.failures.map((f) => `<tr><td class="id">${esc(f.id)}</td><td>${esc(f.name)}</td><td class="muted">${esc(f.module)}</td><td class="err">${esc(f.error)}</td><td>${f.evidence ? `<a href="${esc(f.evidence)}">Evidence</a>` : ''}</td></tr>`).join('')}
  </tbody></table>` : ''}

  <h2>Known defects</h2>
  <table><thead><tr><th>ID</th><th>Severity</th><th>Defect</th><th>Cases</th><th>Status</th></tr></thead><tbody>
  ${m.defects.map((d) => `<tr><td class="id">${esc(d.id)}</td><td>${esc(d.severity)}</td><td>${esc(d.summary)}</td><td>${esc(d.cases.join(', '))}</td><td>${d.fixed ? 'No longer reproduces' : d.cases.length ? 'Reproduces' : '<span class="muted">Not in this run</span>'}</td></tr>`).join('')}
  </tbody></table>

  <h2>Cases (${m.rows.length})</h2>
  <table><thead><tr><th>ID</th><th>Case</th><th>Module</th><th>Project</th><th>Result</th><th class="num">Time</th><th>Notes / error</th></tr></thead><tbody>
  ${m.rows.map((r) => `<tr><td class="id">${esc(r.id)}</td><td>${esc(r.name)}</td><td class="muted">${esc(r.module)}</td><td class="muted">${esc(r.project)}</td><td>${pill(r.outcome)}</td><td class="num">${r.durationMs ? dur(r.durationMs) : ''}</td>
    <td>${r.error ? `<div class="err">${esc(r.error)}</div>` : ''}${r.notes.length ? `<div class="muted">${esc(r.notes.join(' · '))}</div>` : ''}</td></tr>`).join('')}
  </tbody></table>
  ${m.withShots.length ? `<h2 class="page-break">Screenshots (${m.withShots.length}) <span class="muted" style="font-weight:400">end screen of each case${ctx.shotsMode === 'issues' ? ' that did not pass' : ''}, login fields covered</span></h2>
  <div class="shots">${m.withShots.map((r) => `<figure class="shot" style="margin:0">
    <div class="cap"><b>${esc(r.id)}</b><span class="t">${esc(r.name)} <span class="muted">· ${esc(r.module)}</span></span>${pill(r.outcome)}</div>
    <img src="data:image/png;base64,${fs.readFileSync(r.shot.file).toString('base64')}" alt="">
    ${r.error ? `<div class="e">${esc(r.error)}</div>` : ''}
  </figure>`).join('')}</div>` : ''}
  </body></html>`;
}

let busy = Promise.resolve();
/** PDF of the run; one at a time (each one opens a headless Chromium). */
export function toPdf(summary, ctx) {
  const job = busy.then(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.setContent(reportHtml(summary, ctx), { waitUntil: 'load' });
      // Screenshots as JPEG, at most 1280 px wide: the PDF stays small enough to send by Teams or e-mail.
      await page.evaluate(async () => {
        for (const img of document.querySelectorAll('.shot img')) {
          await img.decode().catch(() => {});
          const k = Math.min(1, 1280 / (img.naturalWidth || 1280));
          const c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * k);
          c.height = Math.round(img.naturalHeight * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          img.src = c.toDataURL('image/jpeg', 0.72);
          await img.decode().catch(() => {});
        }
      });
      return await page.pdf({
        format: 'A4',
        landscape: true,
        printBackground: true,
        margin: { top: '14mm', bottom: '14mm', left: '10mm', right: '10mm' },
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="font-size:8px;color:#6b7079;width:100%;padding:0 10mm;display:flex;justify-content:space-between;align-items:center;border-top:1.5px solid #da291c;padding-top:3px"><span>${logo() ? `<img src="data:image/png;base64,${logo().toString('base64')}" style="width:10px;height:10px;vertical-align:-2px;margin-right:4px">` : ''}Mi Claro Web · ${esc(runName(summary.run))} · ${esc(ctx.runId)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      });
    } finally {
      await browser.close();
    }
  });
  busy = job.catch(() => {});
  return job;
}
