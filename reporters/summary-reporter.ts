import fs from 'fs';
import path from 'path';
import type { FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { ANNOTATION } from '../utils/results';

/**
 * Writes a Markdown summary of the run (reports/summary.md by default): totals
 * by outcome, the defects seen with their cases, and one row per case with
 * its result and notes. The outcome comes from the annotations added by
 * utils/results.ts (Not applicable, Blocked, Defect, Observation, Simulated).
 *
 * The file can hold phone numbers and names of the test account (they appear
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

interface Row {
  id: string;
  title: string;
  tags: string[];
  outcome: Outcome;
  notes: string[];
  error?: string;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const idOf = (title: string) => /^((TC|LOGIN)-\d+)/.exec(title)?.[1] ?? '';

export default class SummaryReporter implements Reporter {
  private readonly outputFile: string;
  private suite?: Suite;
  private readonly last = new Map<string, { test: TestCase; result: TestResult }>();

  constructor(options: { outputFile?: string } = {}) {
    this.outputFile = options.outputFile ?? 'reports/summary.md';
  }

  onBegin(_config: unknown, suite: Suite): void {
    this.suite = suite;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.last.set(test.id, { test, result }); // the last attempt wins (retries)
  }

  onEnd(result: FullResult): void {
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
    lines.push(`- By tag: @critical ${tagged('@critical')}, @smoke ${tagged('@smoke')}, @postprod ${tagged('@postprod')}, @regression ${tagged('@regression')}`, '');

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
      const title = r.title.replace(/^(TC|LOGIN)-\d+ - /, '');
      lines.push(`| ${r.id} | ${cell(title)} | ${r.tags.filter((t) => t !== '@regression').join(' ')} | ${r.outcome} | ${cell(notes.join(' · '))} |`);
    }

    fs.mkdirSync(path.dirname(this.outputFile), { recursive: true });
    fs.writeFileSync(this.outputFile, lines.join('\n') + '\n', 'utf8');
    console.log(`\nSummary: ${this.outputFile}`);
  }

  private row(test: TestCase): Row {
    const row: Row = { id: idOf(test.title), title: test.title, tags: test.tags, outcome: 'Not run', notes: [] };
    const run = this.last.get(test.id);
    if (!run) return row;

    const { result } = run;
    const annotations = [...test.annotations, ...result.annotations];
    const seen = new Set<string>();
    for (const a of annotations) {
      if (a.type === 'fail' || a.type === 'skip') continue; // Playwright's own; shown by the outcome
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
