// Builds the traceability matrix in Excel: reports/traceability-matrix.xlsx
//
//   npm run matrix
//
// Sheets:
//   Matrix   every automated case: id, title, area, section, file, project,
//            groups (tags), type (real data / simulated), last result, date,
//            defects, notes and a link to its evidence in the QA board
//   Defects  known defects: severity, summary, cases, whether it reproduced
//            in the last run where it was checked
//   Summary  totals by last result, by group and by area
//
// The cases come from Playwright's own list (npx playwright test --list), so
// every case appears even if it never ran; the results come from the
// archived runs in reports/runs/ (the newest result of each case). Phone
// numbers in the notes are masked to their last 4 digits.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const RUNS = path.join(ROOT, 'reports', 'runs');
const OUT = path.join(ROOT, 'reports', 'traceability-matrix.xlsx');
const BOARD = `http://127.0.0.1:${process.env.BOARD_PORT || 4321}`;

const mask = (s) => String(s ?? '').replace(/\(\d{3}\) \d{3}-(\d{4})/g, '(•••) •••-$1');
const idOf = (title) => /^((?:TC|LOGIN|REG|CB)-\d+)/.exec(title)?.[1] ?? '';

// ---------- every case, from Playwright's list ----------
const list = spawnSync(process.execPath, [CLI, 'test', '--list', '--reporter=json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const report = JSON.parse(list.stdout);
const cases = [];
(function walk(suite, titles) {
  for (const s of suite.suites ?? []) walk(s, s.title && !/\.ts$/.test(s.title) ? [...titles, s.title] : titles);
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      if (t.projectName === 'setup') continue;
      cases.push({
        id: idOf(spec.title),
        title: spec.title.replace(/^(TC|LOGIN|REG|CB)-\d+ - /, ''),
        section: titles[titles.length - 1] ?? '',
        file: spec.file,
        project: t.projectName,
        tags: (spec.tags ?? []).filter((x) => x !== 'regression'),
      });
    }
  }
})({ suites: report.suites }, []);

// ---------- results, newest archived run first ----------
const runDirs = fs.existsSync(RUNS) ? fs.readdirSync(RUNS).filter((d) => /^[\w-]+$/.test(d)).sort().reverse() : [];
const latest = new Map(); // "<project> <id>" -> { outcome, date, runId, notes, testId, label }
const defectCases = new Map();
let defectInfo = [];
for (const d of runDirs) {
  let s;
  try {
    s = JSON.parse(fs.readFileSync(path.join(RUNS, d, 'summary.json'), 'utf8'));
  } catch {
    continue;
  }
  if (!defectInfo.length && s.defects) defectInfo = s.defects;
  for (const c of s.cases ?? []) {
    if (c.outcome === 'Not run') continue;
    const key = `${c.project} ${c.id || c.title}`;
    if (!latest.has(key)) latest.set(key, { outcome: c.outcome, date: s.run.startedAt, runId: d, notes: [...c.notes, ...(c.error ? [`Error: ${c.error}`] : [])], testId: c.testId, label: s.run.label });
    for (const n of c.notes) {
      const m = /^Defect: (D-\d+)/.exec(n);
      if (m) (defectCases.get(m[1]) ?? defectCases.set(m[1], new Map()).get(m[1])).set(c.id || c.title, { outcome: c.outcome, date: s.run.startedAt });
    }
  }
}

// ---------- workbook ----------
const wb = new ExcelJS.Workbook();
wb.creator = 'Mi Claro QA automation';
wb.created = new Date();
const COLORS = {
  Passed: 'FFD7F2E1',
  'Passed on retry': 'FFD6F0F4',
  'Failed by known defect': 'FFFBE3CC',
  Failed: 'FFF9D2D2',
  'Defect no longer reproduces': 'FFD9E5FB',
  Blocked: 'FFE7DEF6',
  'Not applicable': 'FFEDEEF0',
  Skipped: 'FFEDEEF0',
  'Not run yet': 'FFFFFFFF',
};
const SEVERITY = { high: 'FFF9D2D2', medium: 'FFFBE3CC', low: 'FFEDEEF0' };

function sheet(name, columns) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns;
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F6FDF' } };
  head.alignment = { vertical: 'middle' };
  head.height = 22;
  return ws;
}

const area = (c) =>
  c.project === 'login' ? 'Login and SSO'
    : c.project === 'mocked' ? 'Simulated (mocks)'
      : c.project === 'webkit' || c.project === 'firefox' ? 'Browsers'
        : /logout/.test(c.file) ? 'Login and SSO'
          : 'Mi Claro app';

const ms = sheet('Matrix', [
  { header: 'ID', key: 'id', width: 11 },
  { header: 'Case', key: 'title', width: 62 },
  { header: 'Area', key: 'area', width: 18 },
  { header: 'Section', key: 'section', width: 34 },
  { header: 'File', key: 'file', width: 32 },
  { header: 'Project', key: 'project', width: 14 },
  { header: 'Groups', key: 'tags', width: 26 },
  { header: 'Type', key: 'type', width: 16 },
  { header: 'Last result', key: 'outcome', width: 24 },
  { header: 'Last run', key: 'date', width: 18 },
  { header: 'Defects', key: 'defects', width: 14 },
  { header: 'Evidence', key: 'evidence', width: 14 },
  { header: 'Notes', key: 'notes', width: 80 },
]);

const sorted = [...cases].sort((a, b) => (a.id && b.id ? a.id.localeCompare(b.id, 'en', { numeric: true }) : a.title.localeCompare(b.title)) || a.project.localeCompare(b.project));
const outcomes = new Map();
for (const c of sorted) {
  const r = latest.get(`${c.project} ${c.id || c.title}`);
  const notes = r?.notes ?? [];
  const defects = [...new Set(notes.map((n) => /^Defect: (D-\d+)/.exec(n)?.[1]).filter(Boolean))].join(', ');
  const outcome = r?.outcome ?? 'Not run yet';
  outcomes.set(c, outcome);
  const row = ms.addRow({
    id: c.id,
    title: c.title,
    area: area(c),
    section: c.section,
    file: c.file,
    project: c.project,
    tags: c.tags.map((t) => `@${t}`).join(' '),
    type: c.project === 'mocked' || notes.some((n) => n.startsWith('Simulated:')) ? 'Simulated' : 'Real data',
    outcome,
    date: r ? new Date(r.date) : null,
    defects,
    evidence: r?.testId ? { text: 'Open ↗', hyperlink: `${BOARD}/runs/${encodeURIComponent(r.runId)}/report/#?testId=${encodeURIComponent(r.testId)}` } : '',
    notes: mask(notes.join(' · ')),
  });
  row.getCell('outcome').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS[outcome] ?? 'FFFFFFFF' } };
  row.getCell('date').numFmt = 'yyyy-mm-dd hh:mm';
  if (r?.testId) row.getCell('evidence').font = { color: { argb: 'FF2F6FDF' }, underline: true };
  row.alignment = { vertical: 'top', wrapText: true };
}
ms.autoFilter = { from: 'A1', to: 'M1' };

// ---------- defects ----------
const ds = sheet('Defects', [
  { header: 'ID', key: 'id', width: 8 },
  { header: 'Severity', key: 'severity', width: 10 },
  { header: 'Defect', key: 'summary', width: 90 },
  { header: 'Reproducible', key: 'reproducible', width: 13 },
  { header: 'Cases', key: 'cases', width: 34 },
  { header: 'Status in the last run', key: 'status', width: 26 },
]);
for (const d of defectInfo) {
  const seen = defectCases.get(d.id);
  const fixed = seen && [...seen.values()].some((x) => x.outcome === 'Defect no longer reproduces');
  const row = ds.addRow({
    id: d.id,
    severity: d.severity,
    summary: d.summary,
    reproducible: d.reproducible ? 'every time' : 'depends on data',
    cases: seen ? [...seen.keys()].join(', ') : '',
    status: fixed ? 'No longer reproduces' : seen ? 'Reproduces' : 'Not checked in the archived runs',
  });
  row.getCell('severity').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SEVERITY[d.severity] ?? 'FFFFFFFF' } };
  row.alignment = { vertical: 'top', wrapText: true };
}
ds.autoFilter = { from: 'A1', to: 'F1' };

// ---------- summary ----------
const ss = sheet('Summary', [
  { header: 'Measure', key: 'k', width: 40 },
  { header: 'Cases', key: 'v', width: 12 },
]);
const add = (k, v, bold = false) => {
  const r = ss.addRow({ k, v });
  if (bold) r.font = { bold: true };
};
add('Automated cases', cases.length, true);
add('With a result in the archived runs', [...outcomes.values()].filter((o) => o !== 'Not run yet').length);
add(`Archived runs read`, runDirs.length);
ss.addRow({});
add('By last result', '', true);
for (const o of Object.keys(COLORS)) {
  const n = [...outcomes.values()].filter((x) => x === o).length;
  if (n) add(`  ${o}`, n);
}
ss.addRow({});
add('By group', '', true);
for (const t of ['critical', 'smoke', 'postprod']) add(`  @${t}`, cases.filter((c) => c.tags.includes(t)).length);
add('  @regression (all)', cases.length);
ss.addRow({});
add('By area', '', true);
for (const a of [...new Set(cases.map(area))]) add(`  ${a}`, cases.filter((c) => area(c) === a).length);
ss.addRow({});
add('Known defects', defectInfo.length, true);
ss.addRow({ k: `Generated ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC · evidence links need the QA board running (npm run board)` });

fs.mkdirSync(path.dirname(OUT), { recursive: true });
await wb.xlsx.writeFile(OUT);
console.log(`Traceability matrix: ${path.relative(ROOT, OUT)}  (${cases.length} cases, ${latest.size} with results, ${defectInfo.length} defects)`);
