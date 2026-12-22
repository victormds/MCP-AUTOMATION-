// Microsoft Teams notice at the end of a run.
//
// When the success rate of the run reaches TEAMS_MIN_PASS_RATE (80 % by
// default), posts "Pruebas realizadas satisfactoriamente" with the totals to a
// Teams channel through a Workflows webhook ("Post to a channel when a webhook
// request is received"). Below the threshold nothing is sent.
//
//   Success rate = cases passed (first try, on retry, or a known defect that no
//   longer reproduces) / cases executed.
//   Executed = every case except Not applicable, Blocked, Skipped and Not run.
//   Cases that fail because of a known defect count as not passed.
//
// The reporter (reporters/summary-reporter.ts) calls it after each run with
// reports/summary.json. By hand:
//   npm run teams:test                         sends a test card (any rate)
//   node scripts/notify-teams.mjs --dry-run    prints the card, sends nothing
//
// Settings, in the .env file of the environment (never in git: whoever has the
// URL can post to the channel):
//   TEAMS_WEBHOOK_URL     URL given by the Teams workflow. Empty = no notice.
//   TEAMS_MIN_PASS_RATE   threshold in % (default 80)
//   TEAMS_MIN_CASES       smallest run that is notified (default 10), so a
//                         single case run from the board does not post
//
// Never fails the run: problems are only logged. The message holds no user,
// password or phone number, and the webhook URL is never printed.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const testCard = args.includes('--test');
const summaryFile = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'reports', 'summary.json'));

// Same environment file as the run (utils/env.ts). Values already set (by the run) win.
const envName = (process.env.QA_ENV ?? '').trim();
if (envName && !/^[a-z0-9][a-z0-9-]*$/i.test(envName)) exit(`invalid QA_ENV "${envName}"`);
dotenv.config({ path: path.join(ROOT, envName ? `.env.${envName}` : '.env'), quiet: true, override: !!envName });

const NOT_EXECUTED = ['Not applicable', 'Blocked', 'Skipped', 'Not run'];
const PASSED = ['Passed', 'Passed on retry', 'Defect no longer reproduces'];
const RUN_NAMES = { smoke: 'Smoke', critical: 'Critical', postprod: 'Post Producción', regression: 'Regresión completa', all: 'Ejecución completa', failed: 'Re-ejecución de fallidos' };

function exit(message) {
  if (message) console.log(`Teams: ${message}`);
  process.exit(0);
}

const num = (v, def) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : def);

/** Success rate and totals of a summary.json. */
export function rate(run) {
  const c = run.counts ?? {};
  const executed = run.total - NOT_EXECUTED.reduce((n, o) => n + (c[o] ?? 0), 0);
  const passed = PASSED.reduce((n, o) => n + (c[o] ?? 0), 0);
  return { executed, passed, pct: executed ? (passed * 100) / executed : 0 };
}

const fmtPct = (p) => `${(Math.floor(p * 10) / 10).toLocaleString('es-DO')} %`;
const fmtDur = (ms) => {
  const s = Math.round(ms / 1000);
  return s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
};
const fmtDate = (iso) => new Date(iso).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'medium', timeStyle: 'short' });

export function card(summary, { min, test }) {
  const { run, defects = [] } = summary;
  const r = rate(run);
  const c = run.counts ?? {};
  const failed = (c['Failed'] ?? 0) + (c['Failed by known defect'] ?? 0);
  const seen = defects.filter((d) => d.cases?.length).map((d) => d.id);
  const facts = [
    ['Proyecto', 'Mi Claro Web · pruebas automatizadas'],
    ['Ambiente', process.env.QA_ENV_LABEL || (run.env && run.env !== 'default' ? run.env : 'Production')],
    ['Ejecución', run.name || RUN_NAMES[run.label] || run.label],
    ['Fecha', fmtDate(run.startedAt)],
    ['Duración', fmtDur(run.durationMs)],
    ['Éxito', `${fmtPct(r.pct)} (${r.passed} de ${r.executed} casos ejecutados; mínimo ${min} %)`],
    ['Fallidos', `${failed}${c['Failed by known defect'] ? ` (${c['Failed by known defect']} por defectos conocidos)` : ''}`],
    ['No aplica / bloqueados', String((c['Not applicable'] ?? 0) + (c['Blocked'] ?? 0))],
  ];
  if (seen.length) facts.push(['Defectos vistos', seen.join(', ')]);
  return {
    type: 'message',
    attachments: [
      {
        contentType: 'application/vnd.microsoft.card.adaptive',
        contentUrl: null,
        content: {
          $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
          type: 'AdaptiveCard',
          version: '1.4',
          msteams: { width: 'Full' },
          body: [
            ...(test ? [{ type: 'TextBlock', text: 'MENSAJE DE PRUEBA de la integración con Teams', color: 'Warning', weight: 'Bolder', size: 'Small' }] : []),
            { type: 'TextBlock', text: '✅ Pruebas realizadas satisfactoriamente', weight: 'Bolder', size: 'Large', color: 'Good', wrap: true },
            { type: 'TextBlock', text: `La ejecución terminó con ${fmtPct(r.pct)} de casos exitosos.`, wrap: true, spacing: 'Small' },
            { type: 'FactSet', facts: facts.map(([title, value]) => ({ title, value })) },
          ],
        },
      },
    ],
  };
}

async function main() {
  if (!fs.existsSync(summaryFile)) exit(`no summary at ${path.relative(ROOT, summaryFile)}`);
  const summary = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
  const run = summary.run;
  const min = num(process.env.TEAMS_MIN_PASS_RATE, 80);
  const minCases = num(process.env.TEAMS_MIN_CASES, 10);
  const r = rate(run);

  if (!testCard) {
    if (run.status === 'interrupted') exit('the run was stopped before the end; no notice.');
    if (r.executed < minCases) exit(`${r.executed} case(s) executed, fewer than TEAMS_MIN_CASES (${minCases}); no notice.`);
    if (r.pct < min) exit(`success ${fmtPct(r.pct)} is below ${min} %; no notice.`);
  }
  const payload = card(summary, { min, test: testCard });
  if (dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    exit(`dry run (success ${fmtPct(r.pct)}): nothing sent.`);
  }

  const url = (process.env.TEAMS_WEBHOOK_URL ?? '').trim();
  if (!url) exit(testCard ? 'TEAMS_WEBHOOK_URL is not set in the .env file.' : '');
  let host;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') throw new Error();
    host = u.host;
  } catch {
    exit('TEAMS_WEBHOOK_URL is not a valid https address.');
  }
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15_000) });
    if (!res.ok) exit(`${host} answered ${res.status}; the notice was not posted.`);
    exit(`notice posted (success ${fmtPct(r.pct)}).`);
  } catch (e) {
    exit(`could not reach ${host} (${e?.name === 'TimeoutError' ? 'timeout' : e?.message ?? e}).`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
