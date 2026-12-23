import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { ANNOTATION } from '../utils/results';
import { DEFECTS, SEVERITY, type DefectId } from '../utils/defects';

/**
 * Writes the results of the run for people and for the QA board:
 *   reports/summary.md       Markdown summary: totals, defects, one row per case
 *   reports/summary.json     the same, as data (the QA board reads it)
 *   reports/latest-<label>.json   the last run of each group (smoke, critical...)
 *   reports/history.json     one line per run, for the trend charts
 *   reports/progress.json    live progress while a run is going on
 * The outcome comes from the annotations added by utils/results.ts.
 *
 * The files can hold phone numbers and names of the test account (they appear
 * in the notes), so reports/ is ignored by git.
 */

const OUTCOMES = [
  'Passed',
  'Failed',
  'Failed by known defect',
  'Defect no longer reproduces',
  'Passed on retry',
  'Not applicable',
  'Blocked',
  'Skipped',
  'Not run',
] as const;
type Outcome = (typeof OUTCOMES)[number];

/** State of a case while the run goes on (progress.json). */
type LiveStatus = 'pending' | 'running' | 'retrying' | 'passed' | 'known' | 'failed' | 'skipped';

interface Row {
  /** Playwright's test id: opens the case in the HTML report (#?testId=...). */
  testId: string;
  id: string;
  title: string;
  section: string;
  project: string;
  tags: string[];
  outcome: Outcome;
  notes: string[];
  error?: string;
  durationMs: number;
}

/** Group of the run: the QA board passes it; otherwise taken from --grep. */
function runLabel(config: FullConfig): string {
  if (process.env.QA_RUN_LABEL) return process.env.QA_RUN_LABEL;
  const grep = String(config.grep ?? '');
  const tag = /@(\w+)/.exec(grep)?.[1];
  return tag ?? 'all';
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const idOf = (title: string) => /^((TC|LOGIN|REG|CB)-\d+)/.exec(title)?.[1] ?? '';

export default class SummaryReporter implements Reporter {
  private readonly outputFile: string;
  private readonly dir: string;
  private suite?: Suite;
  private label = 'all';
  private startedAt = new Date();
  private readonly last = new Map<string, { test: TestCase; result: TestResult }>();
  private readonly live = new Map<string, { status: LiveStatus; startedAt?: number; durationMs?: number; retry?: number; error?: string }>();

  constructor(options: { outputFile?: string } = {}) {
    this.outputFile = options.outputFile ?? 'reports/summary.md';
    this.dir = path.dirname(this.outputFile);
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.suite = suite;
    this.label = runLabel(config);
    // A terminal run that holds only ClaroBot cases is the ClaroBot suite.
    const tests = suite.allTests();
    if (this.label === 'all' && tests.length && tests.every((t) => idOf(t.title).startsWith('CB-'))) this.label = 'clarobot';
    this.startedAt = new Date();
    for (const t of suite.allTests()) this.live.set(t.id, { status: 'pending' });
    this.progress({ running: true, current: 'Starting' });
  }

  onTestBegin(test: TestCase, result: TestResult): void {
    this.live.set(test.id, { status: result.retry ? 'retrying' : 'running', startedAt: Date.now() });
    this.progress({ running: true, current: test.title });
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.last.set(test.id, { test, result }); // the last attempt wins (retries)
    const willRetry = result.status !== 'passed' && result.status !== 'skipped' && test.expectedStatus !== result.status && result.retry < test.retries;
    const status: LiveStatus = willRetry
      ? 'retrying'
      : result.status === 'skipped'
        ? 'skipped'
        : test.expectedStatus === result.status
          ? test.expectedStatus === 'failed' ? 'known' : 'passed'
          : 'failed';
    // eslint-disable-next-line no-control-regex
    const error = status === 'failed' ? (result.errors[0]?.message ?? '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').find((l) => l.trim())?.trim().slice(0, 300) : undefined;
    this.live.set(test.id, { status, durationMs: Math.round(result.duration), retry: result.retry, error });
    this.progress({ running: true, current: test.title });
  }

  /**
   * Live progress for the QA board: totals and the state of every case
   * (pending, running, retrying, passed, known, failed, skipped).
   */
  private progress(state: { running: boolean; current: string; status?: string }): void {
    try {
      const all = this.suite?.allTests() ?? [];
      const total = all.length;
      const done = this.last.size;
      const failed = [...this.live.values()].filter((t) => t.status === 'failed').length;
      const tests = all.map((t) => {
        const tp = t.titlePath();
        return { testId: t.id, id: idOf(t.title), title: t.title, project: t.parent.project()?.name ?? '', file: path.basename(tp[2] ?? ''), ...this.live.get(t.id) };
      });
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(
        path.join(this.dir, 'progress.json'),
        JSON.stringify({
          ...state,
          label: this.label,
          name: process.env.QA_RUN_NAME || null,
          env: process.env.QA_ENV || 'default',
          total,
          done,
          failed,
          startedAt: this.startedAt.toISOString(),
          updatedAt: new Date().toISOString(),
          tests,
        }),
      );
    } catch {
      /* progress is best effort */
    }
  }

  onEnd(result: FullResult): void {
    this.progress({ running: false, current: '', status: result.status });
    if (!this.last.size) return; // --list, or nothing ran: keep the previous summary
    const tests = (this.suite?.allTests() ?? []).filter((t) => t.parent.project()?.name !== 'setup');
    const rows = tests.map((t) => this.row(t));
    rows.sort((a, b) => (a.id && b.id ? a.id.localeCompare(b.id, 'en', { numeric: true }) : a.title.localeCompare(b.title)));

    const count = (o: Outcome) => rows.filter((r) => r.outcome === o).length;
    const lines: string[] = [];
    lines.push('# Run summary', '');
    lines.push(`- Date: ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`);
    lines.push(`- Run status: ${result.status}`);
    lines.push(`- Cases: ${rows.length}`);
    const tagged = (t: string) => rows.filter((r) => r.tags.includes(t)).length;
    lines.push(`- By tag: @critical ${tagged('@critical')}, @smoke ${tagged('@smoke')}, @postprod ${tagged('@postprod')}, @regression ${tagged('@regression')}${tagged('@clarobot') ? `, @clarobot ${tagged('@clarobot')}` : ''}`, '');

    lines.push('| Result | Cases |', '|---|---|');
    for (const o of OUTCOMES) if (count(o)) lines.push(`| ${o} | ${count(o)} |`);
    lines.push('');

    const defects = new Map<string, Set<string>>();
    const defectNote = new RegExp(`^${ANNOTATION.defect}: (D-\\d+)`);
    for (const r of rows) {
      for (const n of r.notes) {
        const m = defectNote.exec(n);
        if (!m) continue;
        if (!defects.has(m[1])) defects.set(m[1], new Set());
        defects.get(m[1])!.add(r.id || r.title);
      }
    }
    if (defects.size) {
      lines.push('## Defects seen', '', '| Defect | Cases |', '|---|---|');
      for (const [id, cases] of [...defects].sort(([a], [b]) => a.localeCompare(b))) {
        lines.push(`| ${id} | ${[...cases].join(', ')} |`);
      }
      lines.push('');
    }

    lines.push('## Details', '', '| ID | Case | Tags | Result | Notes |', '|---|---|---|---|---|');
    for (const r of rows) {
      const notes = [...r.notes, ...(r.error ? [`Error: ${r.error}`] : [])];
      const title = r.title.replace(/^(TC|LOGIN|REG|CB)-\d+ - /, '');
      lines.push(`| ${r.id} | ${cell(title)} | ${r.tags.filter((t) => t !== '@regression').join(' ')} | ${r.outcome} | ${cell(notes.join(' · '))} |`);
    }

    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.outputFile, lines.join('\n') + '\n', 'utf8');

    // ---------- data for the QA board ----------
    const counts = Object.fromEntries(OUTCOMES.map((o) => [o, count(o)]));
    const runId = `${this.startedAt.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}-${this.label}`;
    const archive = this.archive(runId);
    const run = {
      runId,
      hasReport: archive.hasReport,
      secrets: archive.secrets,
      label: this.label,
      // Name, environment and kind of selection when the QA board started the run.
      name: process.env.QA_RUN_NAME || null,
      env: process.env.QA_ENV || 'default',
      kind: process.env.QA_RUN_KIND || (process.env.QA_RUN_LABEL ? 'group' : 'cli'),
      status: result.status,
      startedAt: this.startedAt.toISOString(),
      durationMs: Math.round(result.duration),
      total: rows.length,
      counts,
      byTag: Object.fromEntries(['@critical', '@smoke', '@postprod', '@regression'].map((t) => [t, tagged(t)])),
    };
    const defectList = (Object.keys(DEFECTS) as DefectId[]).map((id) => ({
      id,
      severity: SEVERITY[id],
      summary: DEFECTS[id].summary,
      reproducible: DEFECTS[id].reproducible,
      cases: [...(defects.get(id) ?? [])],
      // A case linked to the defect passed although it was expected to fail.
      fixed: rows.some((r) => r.outcome === 'Defect no longer reproduces' && r.notes.some((n) => n.startsWith(`${ANNOTATION.defect}: ${id}:`))),
    }));
    const data = { run, defects: defectList, cases: rows };
    fs.writeFileSync(path.join(this.dir, 'summary.json'), JSON.stringify(data, null, 1), 'utf8');
    if (archive.dir) fs.writeFileSync(path.join(archive.dir, 'summary.json'), JSON.stringify(data, null, 1), 'utf8');
    // The exact list of cases the board asked for (--test-list), to run it again.
    const list = process.env.QA_TEST_LIST;
    if (archive.dir && list && fs.existsSync(list)) fs.copyFileSync(list, path.join(archive.dir, 'selection.txt'));
    fs.writeFileSync(path.join(this.dir, `latest-${this.label}.json`), JSON.stringify(data, null, 1), 'utf8');
    const historyFile = path.join(this.dir, 'history.json');
    let history: unknown[] = [];
    try {
      history = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
    } catch {
      /* first run */
    }
    history.push(run);
    fs.writeFileSync(historyFile, JSON.stringify(history.slice(-200)), 'utf8');
    console.log(`\nSummary: ${this.outputFile}`);
    this.notifyTeams();
  }

  /**
   * Teams notice "Pruebas realizadas satisfactoriamente" when the success rate
   * reaches TEAMS_MIN_PASS_RATE (scripts/notify-teams.mjs). Only when
   * TEAMS_WEBHOOK_URL is set in the .env file of the environment.
   */
  private notifyTeams(): void {
    if (!process.env.TEAMS_WEBHOOK_URL?.trim()) return;
    const r = spawnSync(process.execPath, [path.resolve('scripts', 'notify-teams.mjs'), path.join(this.dir, 'summary.json')], { encoding: 'utf8', timeout: 30_000 });
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
    if (out) console.log(out);
  }

  /**
   * Keeps this run: reports/runs/<runId>/ gets a copy of the Playwright HTML
   * report (steps, screenshots, videos, traces) and, later, summary.json. The
   * copy is checked for the password (scripts/check-secrets.mjs) and the
   * result kept with the run. Only the last QA_KEEP_RUNS runs are kept
   * (default 20): videos and traces take space.
   */
  private archive(runId: string): { dir: string; hasReport: boolean; secrets: unknown } {
    const runs = path.join(this.dir, 'runs');
    const dir = path.join(runs, runId);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const html = path.resolve('playwright-report');
      const index = path.join(html, 'index.html');
      // The HTML reporter (listed before this one) has written this run's report.
      const fresh = fs.existsSync(index) && fs.statSync(index).mtimeMs >= this.startedAt.getTime();
      if (fresh) fs.cpSync(html, path.join(dir, 'report'), { recursive: true });
      let secrets: unknown = null;
      if (fresh) {
        const r = spawnSync(process.execPath, [path.resolve('scripts', 'check-secrets.mjs'), '--dir', path.join(dir, 'report'), '--json'], { encoding: 'utf8' });
        try {
          secrets = JSON.parse(r.stdout.trim().split('\n').pop() ?? 'null');
        } catch {
          secrets = { ok: null, error: 'the check did not run' };
        }
        fs.writeFileSync(path.join(dir, 'secrets.json'), JSON.stringify(secrets, null, 1));
      }
      // Retention.
      const keep = Number(process.env.QA_KEEP_RUNS) || 20;
      const all = fs.readdirSync(runs).filter((d) => fs.statSync(path.join(runs, d)).isDirectory()).sort();
      for (const old of all.slice(0, Math.max(0, all.length - keep))) fs.rmSync(path.join(runs, old), { recursive: true, force: true });
      return { dir, hasReport: fresh, secrets };
    } catch {
      return { dir: '', hasReport: false, secrets: null };
    }
  }

  private row(test: TestCase): Row {
    // titlePath: ['', project, file, describe..., test]
    const tp = test.titlePath();
    const section = tp.length > 4 ? tp[3] : path.basename(tp[2] ?? '').replace(/\.spec\.ts$/, '');
    const row: Row = {
      testId: test.id,
      id: idOf(test.title),
      title: test.title,
      section,
      project: test.parent.project()?.name ?? '',
      tags: test.tags,
      outcome: 'Not run',
      notes: [],
      durationMs: 0,
    };
    const run = this.last.get(test.id);
    if (!run) return row;

    const { result } = run;
    row.durationMs = Math.round(result.duration);
    const annotations = [...test.annotations, ...result.annotations];
    const seen = new Set<string>();
    for (const a of annotations) {
      if (a.type === 'fail' || a.type === 'skip' || a.type === 'serial') continue; // Playwright's own; shown by the outcome or not useful
      const note = `${a.type}: ${a.description ?? ''}`;
      if (!seen.has(note)) {
        row.notes.push(note);
        seen.add(note);
      }
    }
    const has = (type: string) => annotations.some((a) => a.type === type);
    const outcome = test.outcome();

    if (result.status === 'skipped' || outcome === 'skipped') {
      row.outcome = has(ANNOTATION.notApplicable) ? 'Not applicable' : has(ANNOTATION.blocked) ? 'Blocked' : 'Skipped';
    } else if (result.status === 'timedOut' || result.status === 'interrupted') {
      // A known-defect case that ran out of time did not show the defect is fixed.
      row.outcome = 'Failed';
    } else if (test.expectedStatus === 'failed') {
      row.outcome = outcome === 'expected' ? 'Failed by known defect' : 'Defect no longer reproduces';
    } else if (outcome === 'flaky') {
      row.outcome = 'Passed on retry';
    } else if (outcome === 'expected') {
      row.outcome = 'Passed';
    } else {
      row.outcome = 'Failed';
    }
    if (row.outcome === 'Failed' || row.outcome === 'Passed on retry') {
      // eslint-disable-next-line no-control-regex
      const message = (result.errors[0]?.message ?? '').replace(/\u001b\[[0-9;]*m/g, '');
      row.error = message.split('\n').find((l) => l.trim())?.trim().replace(/^Error:\s*/, '');
    }
    return row;
  }
}
