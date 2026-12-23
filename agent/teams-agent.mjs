// Agente QA para Teams (plan de respaldo, sin permisos de Microsoft Graph).
//
// Abre Teams Web con la sesión del usuario (perfil guardado en .secrets/teams-profile),
// vigila un chat dedicado y responde a los comandos que empiezan con "/qa".
// Las corridas se lanzan a través del qa-board (http://127.0.0.1:4321), que ya controla
// una corrida a la vez, los ambientes y el bloqueo por credenciales rechazadas.
//
// Uso:
//   npm run agent              -> vigila el chat
//   npm run agent -- --discover -> abre el chat y guarda la estructura de la página para ajustar selectores
//
// Variables (.env):
//   TEAMS_CHAT_NAME   chats que vigila, separados por "|" (por defecto "QA Bot"). El primero es el grupo:
//                     ahí la frase de inicio cuenta solo si te etiquetan o dicen tu nombre. Los demás son
//                     chats directos (ej. "Nombre Apellido (Empresa)"): ahí basta la frase.
//   TEAMS_ALLOWED     nombres que pueden dar órdenes, separados por coma (vacío = cualquiera del chat)
//   AGENT_ENVS        ambientes permitidos (por defecto "qa,stg"). PROD nunca.
import { chromium } from '@playwright/test';
import dotenv from 'dotenv';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

// Las variables del agente se leen del .env SIN cargarlas en process.env: si se cargaran,
// la URL y las credenciales de PROD pasarían al qa-board y a Playwright, y una corrida
// "QA" terminaría usando producción (pasó el 21-dic). Por eso tampoco se importa
// scripts/notify-teams.mjs, que carga el .env al importarse.
const ENV_FILE = (() => { try { return dotenv.parse(fs.readFileSync(path.join(ROOT, '.env'))); } catch { return {}; } })();
const AGENT_KEYS = ['BOARD_PORT', 'TEAMS_CHAT_NAME', 'TEAMS_ALLOWED', 'AGENT_ENVS', 'TRIGGER_PHRASE', 'TRIGGER_SUITE', 'TRIGGER_ENV', 'TRIGGER_MIN_PASS'];
const cfg = Object.fromEntries(AGENT_KEYS.map((k) => [k, process.env[k] ?? ENV_FILE[k]]));

/** % de éxito con la misma regla que el aviso de Teams (scripts/notify-teams.mjs). */
function rate(run) {
  const c = run.counts ?? {};
  const executed = run.total - ['Not applicable', 'Blocked', 'Skipped', 'Not run'].reduce((n, o) => n + (c[o] ?? 0), 0);
  const passed = ['Passed', 'Passed on retry', 'Defect no longer reproduces'].reduce((n, o) => n + (c[o] ?? 0), 0);
  return { executed, passed, pct: executed ? (passed * 100) / executed : 0 };
}

/** Entorno limpio para el qa-board: sin ninguna variable que venga de los archivos .env*. */
function cleanEnv() {
  const keys = new Set();
  for (const f of fs.readdirSync(ROOT).filter((f) => /^\.env(\..+)?$/.test(f) && f !== '.env.example')) {
    try { Object.keys(dotenv.parse(fs.readFileSync(path.join(ROOT, f)))).forEach((k) => keys.add(k)); } catch { /* ilegible: se ignora */ }
  }
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => !keys.has(k)));
}
const PROFILE = path.join(ROOT, '.secrets', 'teams-profile');
const LOG = path.join(ROOT, 'reports', 'agent-log.jsonl');
const TEAMS_URL = 'https://teams.microsoft.com/v2/';
const BOARD = `http://127.0.0.1:${cfg.BOARD_PORT || 4321}`;
// Sin tildes, minúsculas, sin puntuación: así se comparan frases y nombres.
const normalize = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const CHATS = (cfg.TEAMS_CHAT_NAME || 'QA Bot').split('|').map((s) => s.trim()).filter(Boolean);
const CHAT_NAME = CHATS[0];
const ALLOWED = (cfg.TEAMS_ALLOWED || '').split(',').map((s) => normalize(s)).filter(Boolean);
const isAllowed = (author) => !ALLOWED.length || ALLOWED.includes(normalize(author || ''));
const ENVS = (cfg.AGENT_ENVS || 'qa,stg').split(',').map((s) => s.trim().toLowerCase()).filter((e) => e && e !== 'default' && e !== 'prod');
// Frase del grupo que dispara la regresión, sin "/qa" (mayúsculas, tildes y puntuación no importan).
const TRIGGER = {
  phrase: cfg.TRIGGER_PHRASE || 'victor inicia las pruebas',
  suite: cfg.TRIGGER_SUITE || 'regression',
  env: (cfg.TRIGGER_ENV || 'prod').toLowerCase(),
  minPass: Number(cfg.TRIGGER_MIN_PASS || 90),
};
// TRIGGER_SUITE admite varias suites separadas por coma (ej. "critical,clarobot"): se corren una tras otra,
// cada una con su resultado y su PDF de evidencia.
const TRIGGER_SUITES = TRIGGER.suite.split(',').map((x) => x.trim()).filter(Boolean);
const POLL_MS = 4000;
const PREFIX = '🤖';

// Selectores de Teams Web (v2). Si Microsoft cambia la página, se ajustan aquí (ver --discover).
const SEL = {
  message: '[data-tid="chat-pane-message"]',
  item: '[data-tid="chat-pane-item"]',
  author: '[data-tid="message-author-name"]',
  body: '[id^="content-"], [data-tid="message-body-content"]',
  compose: '[data-tid="ckeditor"], div[role="textbox"][contenteditable="true"]',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (entry) => {
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
};

// ---------- qa-board ----------
async function board(method, p, body) {
  const res = await fetch(BOARD + p, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `qa-board respondió ${res.status}`);
  return data;
}

async function ensureBoard() {
  try { await board('GET', '/api/state'); return; } catch { /* no está corriendo */ }
  console.log('Iniciando el qa-board...');
  const child = spawn(process.execPath, [path.join(ROOT, 'qa-board', 'server.mjs')], { cwd: ROOT, env: cleanEnv(), stdio: 'ignore', windowsHide: true });
  process.on('exit', () => child.kill());
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    try { await board('GET', '/api/state'); return; } catch { /* sigue esperando */ }
  }
  throw new Error('El qa-board no arrancó.');
}

// ---------- comandos ----------
const HELP = [
  `${PREFIX} Comandos del agente QA:`,
  '/qa suites  → suites disponibles',
  '/qa ambientes  → ambientes permitidos',
  '/qa correr <suite> [ambiente]  → ej. /qa correr smoke qa',
  '/qa estado  → qué está corriendo',
  '/qa ultima  → resultado de la última corrida',
  '/qa detener  → detiene la corrida en curso',
  '/qa programar <suite> <ambiente> <HH:MM> [diario|laborables]  → ej. /qa programar smoke qa 04:00',
  '/qa programadas  → lista de corridas programadas',
  '/qa desprogramar <n>  → elimina una programación',
  `"${TRIGGER.phrase}"  → corre ${TRIGGER_SUITES.join(' + ')} en ${TRIGGER.env === 'prod' ? 'PRODUCCIÓN' : TRIGGER.env.toUpperCase()} y avisa si supera el ${TRIGGER.minPass} %`,
].join('\n');

function fmtDuration(ms) {
  const s = Math.round((ms || 0) / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

function fmtRun(summary) {
  const r = summary.run;
  const c = r.counts || {};
  const passed = (c['Passed'] || 0) + (c['Passed on retry'] || 0);
  const failed = c['Failed'] || 0;
  const icon = failed ? '❌' : '✅';
  const lines = [
    `${PREFIX} ${icon} ${r.name} · ${envLabel(r.env)} · ${fmtDuration(r.durationMs)}`,
    `OK ${passed} · Fallas ${failed} · Defecto conocido ${c['Failed by known defect'] || 0} · Bloqueados ${c['Blocked'] || 0} · Omitidos ${c['Skipped'] || 0} (total ${r.total})`,
  ];
  const fails = (summary.cases || []).filter((x) => x.outcome === 'Failed').slice(0, 8);
  if (fails.length) {
    lines.push('Fallas:');
    for (const f of fails) lines.push(`• ${f.title}`);
    if (failed > fails.length) lines.push(`… y ${failed - fails.length} más`);
  }
  lines.push(`Detalle en el qa-board: corrida ${r.runId}`);
  return lines.join('\n');
}

async function resolveSuite(name) {
  const list = await board('GET', '/api/suites');
  const n = name.toLowerCase();
  return list.find((s) => s.id === n) || list.find((s) => s.name.toLowerCase() === n) || list.find((s) => s.id.startsWith(n));
}

async function waitAndReport(reply, onDone) {
  // Espera a que termine la corrida lanzada y publica el resultado (o lo entrega a onDone).
  // Durante la corrida: 3 avisos de avance (al 25 %, 50 % y 75 % de los casos).
  const MILESTONES = [0.25, 0.5, 0.75];
  let next = 0;
  let st;
  for (;;) {
    await sleep(10_000);
    st = await board('GET', '/api/state');
    if (!st.running) break;
    const p = st.running.progress;
    const total = p?.total || st.running.count || 0;
    const done = p?.done || 0;
    if (total && next < MILESTONES.length && done >= Math.ceil(total * MILESTONES[next]) && done < total) {
      while (next < MILESTONES.length && done >= Math.ceil(total * MILESTONES[next])) next++; // si saltó dos hitos, un solo aviso
      const failed = p?.failed || 0;
      await reply(`${PREFIX} ⏳ Avance ${next} de ${MILESTONES.length}: ${done} de ${total} casos ejecutados (${Math.round((done * 100) / total)} %), faltan ${total - done}.${failed ? ` Fallas hasta ahora: ${failed}.` : ''}`);
    }
  }
  const runId = st.lastFinished?.runId;
  if (st.lastFinished?.stopped) return reply(`${PREFIX} ⏹ La corrida se detuvo.`);
  if (!runId) return reply(`${PREFIX} La corrida terminó pero no encontré su resultado (código ${st.lastFinished?.exitCode}).`);
  const summary = await board('GET', `/api/runs/${runId}`);
  await (onDone ? onDone(summary) : reply(fmtRun(summary)));
}

// Pedido de iniciar las pruebas: "puedes iniciar tus actividades de prueba", "inicia las pruebas"...
const START_RE = /\b(inici|empez|empiez|comenz|comienz|arranc)\w*\b.*\b(prueba|pruebas|validacion|validaciones)\b/;
const MY_NAME = 'victor';
/**
 * La frase de inicio dispara la regresión si: es la frase configurada (TRIGGER_PHRASE), o pide iniciar
 * las pruebas y además te etiquetan / dicen tu nombre. En un chat directo no hace falta etiquetarte.
 */
function isTrigger(m, direct) {
  const t = normalize(m.text);
  if (t.includes(normalize(TRIGGER.phrase))) return true;
  return START_RE.test(t) && (direct || m.mentionsMe || t.split(' ').includes(MY_NAME));
}

/** Ambiente pedido en la frase ("en stg", "en qa"...); si no dice ninguno, el de TRIGGER_ENV (PROD por defecto). */
function envFromText(text) {
  const words = normalize(text).split(' ');
  if (words.some((w) => ['prod', 'produccion', 'production', 'prd'].includes(w))) return 'prod';
  if (words.some((w) => ['stg', 'staging', 'stage'].includes(w))) return 'stg';
  if (words.includes('qa')) return 'qa';
  return TRIGGER.env;
}

// En el qa-board, producción es el ambiente "default" (.env).
const boardEnv = (env) => (env === 'prod' ? 'default' : env);
const envLabel = (env) => (env === 'prod' || env === 'default' ? 'PRODUCCIÓN' : env.toUpperCase());

/**
 * "Victor inicia las pruebas": verificación de un pase a producción. Corre la regresión
 * (en PROD salvo que la frase diga "en qa" o "en stg") y avisa en el grupo según el % de éxito.
 * Es la única vía para correr en PROD desde Teams; /qa correr y las programadas siguen en QA/STG.
 */
async function runTrigger(text, author, reply) {
  const env = envFromText(text);
  if (env !== 'prod' && !ENVS.includes(env)) {
    log({ action: 'trigger-denied', author, env });
    return reply(`${PREFIX} 🚫 El ambiente ${env.toUpperCase()} no está permitido desde Teams.`);
  }
  for (const s of TRIGGER_SUITES) if (!(await resolveSuite(s))) return reply(`${PREFIX} No conozco la suite "${s}" (TRIGGER_SUITE).`);
  const st = await board('GET', '/api/state');
  if (st.running) return reply(`${PREFIX} ⏳ Las pruebas ya están en curso (${st.running.name} en ${st.running.envLabel}). Aviso al terminar.`);
  const envName = envLabel(env);
  const many = TRIGGER_SUITES.length > 1;
  // Las suites van una tras otra (el qa-board corre una a la vez); el bucle de mensajes no se bloquea.
  (async () => {
    const results = [];
    for (const [i, suite] of TRIGGER_SUITES.entries()) {
      while ((await board('GET', '/api/state')).running) await sleep(5000);
      const intro = i === 0 ? (many ? `▶️ Recibido. Corro ${TRIGGER_SUITES.length} suites, una tras otra. Inicié` : '▶️ Recibido, inicié') : `▶️ Sigo con la suite ${i + 1} de ${TRIGGER_SUITES.length}:`;
      await runSuite(suite, boardEnv(env), author, reply, intro, async (summary) => {
        results.push({ suite, r: rate(summary.run) });
        await reportTrigger(suite, summary, envName, reply);
      });
    }
    if (many && results.length) {
      const all = results.every(({ r }) => r.pct > TRIGGER.minPass);
      const lines = results.map(({ suite, r }) => `• ${SUITE_LABEL[suite] || suite}: ${fmtPct(r.pct)} % (${r.passed} de ${r.executed})`);
      await reply(`${PREFIX} ${all ? '✅ Terminaron todas las pruebas' : 'Terminaron todas las pruebas; hay suites por debajo del ' + TRIGGER.minPass + ' %'} en ${envName}:\n${lines.join('\n')}`);
    }
  })().catch((e) => reply(`${PREFIX} ⚠️ ${e.message}`));
}

const fmtPct = (pct) => (Math.floor(pct * 10) / 10).toLocaleString('es-DO');

/** Resultado de una suite del disparador: mensaje según el % de éxito y PDF de evidencia adjunto. */
async function reportTrigger(suite, summary, envName, reply) {
  const r = rate(summary.run);
  const pct = fmtPct(r.pct);
  log({ action: 'trigger-result', suite, runId: summary.run.runId, pct: r.pct, ok: r.pct > TRIGGER.minPass });
  const what = SUITE_LABEL[suite] || `pruebas (${suite})`;
  if (r.pct > TRIGGER.minPass) {
    await reply(`${PREFIX} ✅ Las ${what} fueron ejecutadas exitosamente en ${envName}: ${pct} % de casos exitosos (${r.passed} de ${r.executed}).`);
  } else {
    await reply(`${PREFIX} Las ${what} en ${envName} terminaron con ${pct} % de casos exitosos (${r.passed} de ${r.executed}), por debajo del ${TRIGGER.minPass} %. Estoy revisando las fallas antes de dar el visto bueno.`);
  }
  // Evidencia: el PDF del qa-board (resultado de cada caso + captura final, datos personales enmascarados).
  try {
    const file = await evidencePdf(summary.run, envName, suite);
    await reply(`${PREFIX} 📎 Evidencia de las ${what} (resultado por caso y capturas de pantalla).`, file);
    log({ action: 'evidence', suite, runId: summary.run.runId, file: path.basename(file) });
  } catch (e) {
    log({ action: 'evidence-error', suite, runId: summary.run.runId, error: e.message });
    console.error('No pude generar la evidencia:', e.message);
  }
}

const SUITE_LABEL = { critical: 'pruebas de regresión críticas', regression: 'pruebas de regresión', smoke: 'pruebas smoke', postprod: 'pruebas post-producción', clarobot: 'pruebas del ClaroBot' };

/** Descarga el PDF de evidencia de la corrida y devuelve la ruta (reports/evidencia/, ignorada por git). */
async function evidencePdf(run, envName, suite = TRIGGER_SUITES[0]) {
  const res = await fetch(`${BOARD}/api/runs/${encodeURIComponent(run.runId)}/export.pdf?shots=all`);
  if (!res.ok) throw new Error(`el qa-board respondió ${res.status} al exportar el PDF`);
  const dir = path.join(ROOT, 'reports', 'evidencia');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = run.runId.slice(0, 13); // AAAAMMDD-HHMM
  const name = `Evidencia-${suite}-${normalize(envName).replace(/ /g, '-').toUpperCase()}-${stamp}.pdf`;
  const file = path.join(dir, name);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

async function validate(suiteName, envArg) {
  const env = String(envArg || '').toLowerCase();
  if (!ENVS.includes(env)) return `${PREFIX} 🚫 El ambiente "${envArg}" no está permitido desde Teams. Permitidos: ${ENVS.join(', ')}.`;
  if (!(await resolveSuite(suiteName))) return `${PREFIX} No conozco la suite "${suiteName}". Escribe /qa suites.`;
  return null;
}

async function runSuite(suiteName, env, author, reply, intro = '▶️ Inicié', onDone) {
  const suite = await resolveSuite(suiteName);
  const body = suite.builtIn ? { kind: 'group', group: suite.id, env } : { kind: 'suite', suite: suite.id, env };
  const started = await board('POST', '/api/run', body);
  log({ action: 'run', author, suite: suite.id, env });
  await reply(`${PREFIX} ${intro} ${started.started} en ${envLabel(env)} (${started.count} casos). Aviso al terminar.`);
  return waitAndReport(reply, onDone).catch((e) => reply(`${PREFIX} No pude seguir la corrida: ${e.message}`));
}

// ---------- corridas programadas ----------
const SCHEDULES = path.join(ROOT, 'agent', 'schedules.json');
const readSchedules = () => { try { return JSON.parse(fs.readFileSync(SCHEDULES, 'utf8')); } catch { return []; } };
const writeSchedules = (list) => fs.writeFileSync(SCHEDULES, JSON.stringify(list, null, 2) + '\n');
const RETRY_WINDOW_MIN = 60; // si a la hora hay otra corrida, reintenta hasta 60 minutos después

/** Lanza las programaciones que tocan ahora. Una vez por día cada una. */
async function checkSchedules(reply) {
  const now = new Date();
  const today = now.toLocaleDateString('en-CA'); // AAAA-MM-DD, hora local
  const minutes = now.getHours() * 60 + now.getMinutes();
  const weekday = now.getDay(); // 0 domingo, 6 sábado
  const list = readSchedules();
  for (const s of list) {
    if (s.lastRun === today) continue;
    if (s.days === 'laborables' && (weekday === 0 || weekday === 6)) continue;
    const [h, m] = s.time.split(':').map(Number);
    const late = minutes - (h * 60 + m);
    if (late < 0 || late > RETRY_WINDOW_MIN) continue;
    const st = await board('GET', '/api/state');
    if (st.running) continue; // espera a que termine la otra y reintenta en el próximo ciclo
    s.lastRun = today;
    writeSchedules(list);
    log({ action: 'scheduled-run', id: s.id, suite: s.suite, env: s.env });
    await runSuite(s.suite, s.env, `programación #${s.id}`, reply, `⏰ Corrida programada #${s.id}:`).catch((e) => reply(`${PREFIX} ⚠️ La corrida programada #${s.id} no pudo iniciar: ${e.message}`));
    return; // una por ciclo
  }
}

async function handle(text, author, reply) {
  const [, cmd = 'ayuda', ...args] = text.trim().split(/\s+/);
  switch (cmd.toLowerCase()) {
    case 'suites': {
      const list = await board('GET', '/api/suites');
      return reply([`${PREFIX} Suites:`, ...list.map((s) => `• ${s.id} — ${s.name} (${s.count} casos)`)].join('\n'));
    }
    case 'ambientes': {
      const envs = (await board('GET', '/api/environments')).filter((e) => ENVS.includes(e.id));
      return reply([`${PREFIX} Ambientes permitidos:`, ...envs.map((e) => `• ${e.id} — ${e.label}${e.hasCredentials ? '' : ' (sin credenciales)'}`)].join('\n'));
    }
    case 'estado': {
      const st = await board('GET', '/api/state');
      if (!st.running) return reply(`${PREFIX} No hay nada corriendo.`);
      const p = st.running.progress;
      const done = p ? ` · ${p.done ?? '?'}/${p.total ?? st.running.count}` : '';
      return reply(`${PREFIX} ⏳ Corriendo ${st.running.name} en ${st.running.envLabel}${done} (desde ${new Date(st.running.startedAt).toLocaleTimeString('es-DO')})`);
    }
    case 'ultima': {
      const runs = await board('GET', '/api/runs');
      if (!runs.length) return reply(`${PREFIX} Todavía no hay corridas.`);
      return reply(fmtRun(await board('GET', `/api/runs/${runs[0].runId}`)));
    }
    case 'detener': {
      await board('POST', '/api/stop');
      return reply(`${PREFIX} Deteniendo la corrida…`);
    }
    case 'correr': {
      const [suiteName, envArg = ENVS[0]] = args;
      if (!suiteName) return reply(`${PREFIX} Falta la suite. Ej.: /qa correr smoke qa`);
      const err = await validate(suiteName, envArg);
      if (err) return reply(err);
      return runSuite(suiteName, envArg.toLowerCase(), author, reply);
    }
    case 'programar': {
      // /qa programar <suite> <ambiente> <HH:MM> [diario|laborables]
      const [suiteName, envArg, time, daysArg = 'diario'] = args;
      if (!suiteName || !envArg || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(time || '')) {
        return reply(`${PREFIX} Uso: /qa programar <suite> <ambiente> <HH:MM> [diario|laborables]\nEj.: /qa programar smoke qa 04:00 laborables`);
      }
      const days = daysArg.toLowerCase().startsWith('lab') ? 'laborables' : 'diario';
      const err = await validate(suiteName, envArg);
      if (err) return reply(err);
      const list = readSchedules();
      const id = String(Math.max(0, ...list.map((s) => Number(s.id) || 0)) + 1);
      const [h, m] = time.split(':');
      list.push({ id, suite: suiteName.toLowerCase(), env: envArg.toLowerCase(), time: `${h.padStart(2, '0')}:${m}`, days, by: author, createdAt: new Date().toISOString(), lastRun: null });
      writeSchedules(list);
      log({ action: 'schedule', author, id, suite: suiteName, env: envArg, time, days });
      return reply(`${PREFIX} ⏰ Programada #${id}: ${suiteName} en ${envArg.toUpperCase()} a las ${time} (${days}). Resultado en este chat.`);
    }
    case 'programadas': {
      const list = readSchedules();
      if (!list.length) return reply(`${PREFIX} No hay corridas programadas.`);
      return reply([`${PREFIX} Corridas programadas:`, ...list.map((s) => `• #${s.id} ${s.suite} · ${s.env.toUpperCase()} · ${s.time} (${s.days})${s.lastRun ? ` · última: ${s.lastRun}` : ''}`)].join('\n'));
    }
    case 'desprogramar': {
      const list = readSchedules();
      const id = String(args[0] || '').replace('#', '');
      if (!list.some((s) => s.id === id)) return reply(`${PREFIX} No existe la programación #${id}. Escribe /qa programadas.`);
      writeSchedules(list.filter((s) => s.id !== id));
      log({ action: 'unschedule', author, id });
      return reply(`${PREFIX} 🗑 Programación #${id} eliminada.`);
    }
    default:
      return reply(HELP);
  }
}

// ---------- Teams Web ----------
/** Nombre de chat como expresión: tolera guiones distintos (- – —) y espacios extra. */
function nameRegex(name) {
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // En la lista, Teams puede mostrar el nombre de un grupo con una coma al final ("...Grupo 17,").
  return new RegExp('^\\s*' + name.split(/[\s\-–—]+/).filter(Boolean).map(esc).join('[\\s\\-–—]+') + '[\\s,]*$', 'i');
}
// El chat se busca solo en la lista de chats de la izquierda (no en los mensajes, donde el
// nombre de una persona también aparece como autora).
// Las secciones de la lista ("Chats", "Fijados") también son treeitem y contienen a los chats:
// se toma solo el treeitem más interno, que es el chat en sí.
const chatItem = (page, name) => page.locator('[role="treeitem"]:not(:has([role="treeitem"]))').filter({ has: page.getByText(nameRegex(name)) }).first();

/** ¿El chat abierto es el pedido? Compara el título del chat (sin tildes ni puntuación; "(Usted)" puede faltar). */
async function titleMatches(page, name) {
  const t = normalize((await page.locator('[data-tid="chat-title"]').first().textContent().catch(() => '')) || '');
  const n = normalize(name).replace(/ (usted|tu|you)$/, '');
  return !!t && (t.includes(n) || n.includes(t));
}
async function waitForTitle(page, name, ms = 10_000) {
  for (let waited = 0; waited < ms; waited += 500) {
    if (await titleMatches(page, name)) return true;
    await sleep(500);
  }
  return false;
}

let currentChat = null;
/** Cambia al chat indicado. Devuelve false si no está en la lista (ej. el chat directo aún no existe). */
async function selectChat(page, name) {
  if (currentChat === name) return true;
  const item = chatItem(page, name);
  if (!(await item.isVisible().catch(() => false))) return false;
  await item.click();
  // Espera a que el título del chat abierto sea el pedido, para no leer mensajes del chat anterior.
  if (!(await waitForTitle(page, name))) throw new Error(`Se abrió otro chat en vez de "${name}"; no leo ni escribo nada ahí.`);
  await page.locator(SEL.compose).first().waitFor({ timeout: 20_000 });
  await sleep(1500); // deja que carguen los mensajes
  currentChat = name;
  return true;
}

async function openChat(page) {
  await page.goto(TEAMS_URL);
  console.log('Si Teams pide iniciar sesión, hazlo en la ventana (solo la primera vez). Esperando hasta 5 minutos...');
  const chat = chatItem(page, CHAT_NAME);
  // Lo que pase primero: aparece el chat por nombre, o el usuario abre uno a mano.
  const compose = page.locator(SEL.compose).first();
  const first = await Promise.race([
    chat.waitFor({ timeout: 5 * 60_000 }).then(() => 'chat', () => 'none'),
    compose.waitFor({ timeout: 5 * 60_000 }).then(() => 'compose', () => 'none'),
  ]);
  // Aunque Teams abra solo el último chat, si existe el chat del agente, se usa ese.
  if (first === 'chat' || (first === 'compose' && (await chat.isVisible().catch(() => false)))) await chat.click();
  else if (first === 'none') console.log(`No encontré el chat "${CHAT_NAME}". Ábrelo a mano en la ventana de Teams (tienes 5 minutos).`);
  try {
    await page.locator(SEL.compose).first().waitFor({ timeout: 5 * 60_000 });
  } catch (e) {
    // Guarda evidencia para ajustar los selectores y no falla a ciegas.
    await page.screenshot({ path: path.join(ROOT, '.secrets', 'teams-screen.png') }).catch(() => {});
    await discover(page).catch(() => {});
    throw new Error(`No encontré la caja para escribir del chat. Revisa .secrets/teams-screen.png y .secrets/teams-dom.json (URL: ${page.url()})`);
  }
  // Seguridad: nunca vigilar un chat distinto del configurado (ej. que Teams abra solo el último chat).
  for (let attempt = 0; attempt < 3 && !(await titleMatches(page, CHAT_NAME)); attempt++) {
    // La lista de chats puede tardar más que el chat que Teams abre solo: espera la entrada y la abre.
    if (await chat.waitFor({ timeout: 60_000 }).then(() => true, () => false)) await chat.click().catch(() => {});
    await waitForTitle(page, CHAT_NAME, 15_000);
  }
  if (!(await titleMatches(page, CHAT_NAME))) throw new Error(`El chat abierto no es "${CHAT_NAME}". Me detengo para no escribir en otro chat.`);
  await sleep(3000); // deja que carguen los mensajes
  currentChat = CHAT_NAME;
  console.log('Chat abierto.');
}

async function readMessages(page) {
  // Teams puede abrir el chat en una posición vieja y solo dibuja lo que está en pantalla:
  // se baja al final para que los mensajes nuevos existan en la página.
  await page.evaluate(() => {
    const vp = document.querySelector('[data-tid="message-pane-list-viewport"]');
    if (vp) vp.scrollTop = vp.scrollHeight;
  }).catch(() => {});
  await sleep(400);
  return page.evaluate((SEL) => {
    let lastAuthor = '';
    return [...document.querySelectorAll(SEL.message)].map((el) => {
      const item = el.closest(SEL.item) || el.parentElement;
      const at = item?.querySelector('time[datetime]')?.getAttribute('datetime') || null;
      const author = item?.querySelector(SEL.author)?.textContent?.trim() || lastAuthor;
      lastAuthor = author;
      const body = el.querySelector(SEL.body) || el;
      const text = (body.innerText || '').trim();
      // Teams marca con data-at-mention="me" cuando el mensaje te etiqueta.
      const mentionsMe = !!body.querySelector('[data-at-mention="me"]');
      return { id: body.id || el.id || `${author}|${text}`.slice(0, 300), author, text, mentionsMe, at };
    });
  }, SEL);
}

async function send(page, text, chat, file) {
  // Última barrera: solo escribe si el chat abierto es el que corresponde.
  if (chat && !(await titleMatches(page, chat))) throw new Error(`No envío: el chat abierto no es "${chat}".`);
  const box = page.locator(SEL.compose).first();
  await box.click();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    await page.keyboard.insertText(lines[i]);
    if (i < lines.length - 1) await page.keyboard.press('Shift+Enter');
  }
  if (file) await attach(page, file);
  await page.keyboard.press('Enter');
  if (file) {
    // Confirma que el archivo quedó publicado en el chat.
    const posted = await page.locator(SEL.item).filter({ hasText: path.basename(file) }).last()
      .waitFor({ timeout: 90_000 }).then(() => true, () => false);
    console.log(posted ? `Adjunto publicado: ${path.basename(file)}` : `⚠️ No confirmé que el adjunto se publicara: ${path.basename(file)}`);
  }
}

/** Adjunta un archivo del equipo en la caja de mensaje: Adjuntar archivos → Cargar desde este dispositivo. */
async function attach(page, file) {
  await page.locator('[data-tid="sendMessageCommands-FilePicker"]').click();
  const chooser = page.waitForEvent('filechooser', { timeout: 15_000 });
  await page.locator('[role="menuitem"]').filter({ hasText: /dispositivo|device|equipo/i }).first().click();
  await (await chooser).setFiles(file);
  // Espera a que termine de subir: aparece el nombre en la caja y no queda barra de progreso.
  const name = path.basename(file);
  await page.getByText(name, { exact: false }).first().waitFor({ timeout: 60_000 });
  for (let waited = 0; waited < 120_000; waited += 1000) {
    const uploading = await page.locator('[role="progressbar"]').count().catch(() => 0);
    const canSend = await page.locator('[data-tid="sendMessageCommands-send"]').isEnabled().catch(() => true);
    if (!uploading && canSend) break;
    await sleep(1000);
  }
  await sleep(1500);
  await page.locator(SEL.compose).first().click(); // el Enter se envía desde la caja de texto
}

async function discover(page) {
  const dump = await page.evaluate(() => {
    const tids = {};
    for (const el of document.querySelectorAll('[data-tid]')) tids[el.getAttribute('data-tid')] = (tids[el.getAttribute('data-tid')] || 0) + 1;
    const boxes = [...document.querySelectorAll('[contenteditable="true"], [role="textbox"]')].map((b) => `${b.tagName} role=${b.getAttribute('role')} tid=${b.getAttribute('data-tid')} aria=${b.getAttribute('aria-label')}`);
    return { tids, boxes };
  });
  const out = path.join(ROOT, '.secrets', 'teams-dom.json');
  fs.writeFileSync(out, JSON.stringify(dump, null, 1));
  console.log(`Estructura guardada en ${out}`);
  // Solo el último mensaje y recortado: el chat puede tener datos sensibles.
  const msgs = await readMessages(page);
  const last = msgs.at(-1);
  console.log(`Mensajes visibles: ${msgs.length}. Último de "${last?.author}": "${(last?.text || '').slice(0, 40)}"`);
}

async function main() {
  await ensureBoard();
  fs.mkdirSync(PROFILE, { recursive: true });
  const ctx = await chromium.launchPersistentContext(PROFILE, { headless: false, viewport: null, args: ['--start-maximized'] });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await openChat(page);

  if (process.argv.includes('--discover')) {
    await discover(page);
    await ctx.close();
    return;
  }

  // Cada respuesta va al chat de donde vino la orden (aunque llegue horas después).
  const queue = [];
  const replyTo = (chat) => async (text, file) => { queue.push({ chat, text, file }); };
  const seen = new Map(); // chat -> ids ya vistos; lo que ya estaba al abrir el chat no se procesa
  const STARTED_AT = Date.now() - 30_000; // margen por diferencia de reloj con Teams
  const beat = new Map();
  const recentTriggers = new Map(); // autor|texto -> hora: Teams a veces dibuja dos veces el mismo mensaje
  console.log(`Agente listo. Vigila: ${CHATS.map((c) => `"${c}"`).join(', ')}. Ctrl+C para salir.`);
  log({ action: 'start', chats: CHATS });

  for (;;) {
    for (const chat of CHATS) {
      try {
        if (CHATS.length > 1 && !(await selectChat(page, chat))) continue; // ese chat no está en la lista
        const reply = replyTo(chat);
        for (let i = queue.findIndex((q) => q.chat === chat); i !== -1; i = queue.findIndex((q) => q.chat === chat)) {
          const q = queue.splice(i, 1)[0];
          await send(page, q.text, chat, q.file);
          await sleep(800);
        }
        if (chat === CHAT_NAME) await checkSchedules(reply).catch((e) => console.error('Programación:', e.message));
        const msgs = await readMessages(page);
        // Latido cada minuto: cuántos mensajes ve y la hora del último (nunca el contenido).
        if (Date.now() - (beat.get(chat) || 0) > 60_000) {
          beat.set(chat, Date.now());
          const lastAt = msgs.map((m) => m.at).filter(Boolean).at(-1);
          console.log(`[latido ${new Date().toLocaleTimeString('es-DO')}] ${chat}: ${msgs.length} mensajes visibles, último ${lastAt ? new Date(lastAt).toLocaleTimeString('es-DO') : '?'}`);
        }
        if (!seen.has(chat)) { seen.set(chat, new Set(msgs.map((m) => m.id))); continue; }
        const ids = seen.get(chat);
        for (const m of msgs) {
          if (ids.has(m.id)) continue;
          ids.add(m.id);
          // Mensajes viejos que Teams carga después (historial): nunca se procesan.
          if (m.at && Date.parse(m.at) < STARTED_AT) continue;
          if (m.text.startsWith(PREFIX)) continue; // respuestas del propio agente
          const trigger = isTrigger(m, chat !== CHAT_NAME);
          if (!trigger && !/^\/qa\b/i.test(m.text)) continue;
          if (trigger) {
            const key = `${chat}|${m.author}|${normalize(m.text)}`;
            if (Date.now() - (recentTriggers.get(key) || 0) < 3 * 60_000) continue; // el mismo pedido repetido
            recentTriggers.set(key, Date.now());
          }
          if (!isAllowed(m.author)) {
            // Sin responder: en el grupo del cambio no se publica nada que nadie pidió.
            console.log(`(ignorado: ${m.author || 'autor desconocido'} no está en TEAMS_ALLOWED)`);
            log({ action: 'denied', chat, author: m.author });
            continue;
          }
          console.log(`> [${chat}] ${m.author}: ${trigger ? '(inicio de pruebas)' : m.text}`);
          log({ action: trigger ? 'trigger' : 'command', chat, author: m.author, text: m.text.slice(0, 200) });
          await (trigger ? runTrigger(m.text, m.author, reply) : handle(m.text, m.author, reply)).catch((e) => reply(`${PREFIX} ⚠️ ${e.message}`));
        }
      } catch (e) {
        currentChat = null; // ante cualquier error, vuelve a abrir el chat en el próximo ciclo
        console.error(`Error en el ciclo (${chat}):`, e.message);
        if (page.isClosed()) return;
      }
    }
    await sleep(POLL_MS);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
