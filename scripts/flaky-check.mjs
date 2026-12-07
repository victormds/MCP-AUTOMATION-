// Runs a test group several times in a row to find unstable (flaky) cases:
// a case that passes in some runs and fails in others.
//
//   npm run test:flaky                      # @smoke, 10 runs
//   npm run test:flaky -- --group critical  # another group (smoke, critical, postprod, regression)
//   npm run test:flaky -- --times 5
//
// Each run is a separate, complete execution without retries (--retries=0),
// so a case that only passes on a second try shows up. The result is printed
// and written to reports/flaky.md and reports/flaky.json. Exit code 1 when a
// flaky or always-failing case is found. Known defects (expected failures)
// count as stable.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const REPORTS = path.join(ROOT, 'reports');
const GROUPS = { smoke: '@smoke', critical: '@critical', postprod: '@postprod', regression: '@regression' };

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const group = arg('group', 'smoke');
const times = Number(arg('times', '10'));
if (!GROUPS[group]) {
  console.error(`Unknown group "${group}". Use one of: ${Object.keys(GROUPS).join(', ')}.`);
  process.exit(2);
}
if (!Number.isInteger(times) || times < 2 || times > 50) {
  console.error('--times must be a whole number between 2 and 50.');
  process.exit(2);
}

fs.mkdirSync(REPORTS, { recursive: true });
/** id -> { title, project, results: ('pass'|'known'|'fail'|'skip')[] } */
const cases = new Map();

function collect(suite, project = '') {
  for (const s of suite.suites ?? []) collect(s, project);
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      if (t.projectName === 'setup') continue;
      const key = `${t.projectName} › ${spec.title}`;
      const last = t.results?.[t.results.length - 1];
      let r;
      if (!last || last.status === 'skipped') r = 'skip';
      else if (t.expectedStatus === 'failed' && last.status === 'failed') r = 'known';
      else if (last.status === t.expectedStatus) r = 'pass';
      else r = 'fail';
      if (!cases.has(key)) cases.set(key, { title: spec.title, project: t.projectName, results: [], errors: [] });
      cases.get(key).results.push(r);
      if (r === 'fail') {
        // eslint-disable-next-line no-control-regex
        const raw = String(last?.error?.message ?? last?.errors?.[0]?.message ?? 'no message');
        const msg = raw.replace(/\u001b\[[0-9;]*m/g, '').split('\n').find((l) => l.trim()) ?? '';
        if (!cases.get(key).errors.includes(msg.trim())) cases.get(key).errors.push(msg.trim());
      }
    }
  }
}

const started = Date.now();
for (let i = 1; i <= times; i++) {
  const out = path.join(REPORTS, `flaky-run-${i}.json`);
  process.stdout.write(`Run ${i}/${times} (@${group})… `);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [CLI, 'test', '--grep', GROUPS[group], '--retries=0', '--reporter=json'], {
    cwd: ROOT,
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: out, FORCE_COLOR: '0' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  let report;
  try {
    report = JSON.parse(fs.readFileSync(out, 'utf8'));
  } catch {
    console.log(`no result (exit ${r.status})`);
    continue;
  }
  for (const s of report.suites ?? []) collect(s);
  fs.rmSync(out, { force: true });
  const st = report.stats ?? {};
  console.log(`${Math.round((Date.now() - t0) / 1000)}s · expected ${st.expected ?? '?'} · unexpected ${st.unexpected ?? '?'} · skipped ${st.skipped ?? '?'}`);
}

const rows = [...cases.values()].map((c) => {
  const n = (k) => c.results.filter((x) => x === k).length;
  const ran = c.results.length - n('skip');
  const bad = n('fail');
  const status = !ran ? 'skipped' : bad === 0 ? 'stable' : bad === ran ? 'always fails' : 'FLAKY';
  return { ...c, pass: n('pass'), known: n('known'), fail: bad, skip: n('skip'), status };
});
rows.sort((a, b) => ['FLAKY', 'always fails', 'stable', 'skipped'].indexOf(a.status) - ['FLAKY', 'always fails', 'stable', 'skipped'].indexOf(b.status) || a.title.localeCompare(b.title, 'en', { numeric: true }));

const flaky = rows.filter((r) => r.status === 'FLAKY');
const failing = rows.filter((r) => r.status === 'always fails');
const lines = [
  `# Flaky check — @${group}, ${times} runs`,
  '',
  `- Date: ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC · total time ${Math.round((Date.now() - started) / 60000)} min`,
  `- Cases: ${rows.length} · stable ${rows.filter((r) => r.status === 'stable').length} · **flaky ${flaky.length}** · always failing ${failing.length} · skipped ${rows.filter((r) => r.status === 'skipped').length}`,
  '',
  '| Status | Case | Project | Passed | Known defect | Failed | Skipped | Errors seen |',
  '|---|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.status} | ${r.title.replace(/\|/g, '\\|')} | ${r.project} | ${r.pass} | ${r.known} | ${r.fail} | ${r.skip} | ${r.errors.join(' · ').replace(/\|/g, '\\|')} |`),
];
fs.writeFileSync(path.join(REPORTS, 'flaky.md'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(REPORTS, 'flaky.json'), JSON.stringify({ group, times, rows }, null, 1));

console.log(`\n${rows.length} cases · stable ${rows.length - flaky.length - failing.length} · flaky ${flaky.length} · always failing ${failing.length}`);
for (const r of [...flaky, ...failing]) {
  console.log(`  ${r.status.padEnd(12)} ${r.title}  (failed ${r.fail} of ${r.results.length - r.skip})`);
  for (const e of r.errors) console.log(`               ${e}`);
}
console.log('Details: reports/flaky.md');
process.exit(flaky.length || failing.length ? 1 : 0);
