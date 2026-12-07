// Checks that the real password (CLARO_PASSWORD in .env) appears in no
// report: playwright-report/, test-results/, reports/ and blob-report/.
//
//   npm run check:secrets
//
// It looks inside text files, inside ZIP files (traces, the HTML report's
// data) and inside the base64 data the HTML report embeds, for the password
// as typed, URL-encoded, JSON-escaped and base64-encoded. It prints only the
// files where it was found, never the password. Exit code 1 if found.
// The username is checked the same way and reported as a warning.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['playwright-report', 'test-results', 'reports', 'blob-report'].map((d) => path.join(ROOT, d));
const TEXT = /\.(html?|json|jsonl|md|txt|log|trace|network|stacks|js|css|xml|ya?ml)$/i;
const SKIP = /\.(png|jpe?g|gif|webp|webm|mp4|ico|woff2?|ttf)$/i;

function readEnv() {
  const env = {};
  try {
    for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {
    /* no .env */
  }
  return { ...env, ...process.env };
}

/**
 * Every form the secret can take in a report, with a name for each (the
 * value itself is never printed). Base64 forms are only searched when long
 * enough not to match random text by chance.
 */
function forms(secret) {
  const list = new Map([
    ['as typed', secret],
    ['URL-encoded', encodeURIComponent(secret)],
    ['JSON-escaped', JSON.stringify(secret).slice(1, -1)],
  ]);
  const b64 = Buffer.from(secret).toString('base64');
  if (b64.length >= 16) list.set('base64', b64);
  // base64 of the secret inside a longer text: the three possible alignments.
  ['', 'a', 'aa'].forEach((pad, i) => {
    const b = Buffer.from(pad + secret).toString('base64');
    const part = b.slice(Math.ceil((pad.length * 4) / 3), b.length - 4);
    if (part.length >= 16) list.set(`base64 (offset ${i})`, part);
  });
  return [...list.entries()].filter(([, f]) => f.length >= 4);
}

/** Entries of a ZIP file: { name, data } (stored or deflated). */
function* zipEntries(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) return;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count && p + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + size);
    try {
      yield { name, data: method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : Buffer.alloc(0) };
    } catch {
      /* unreadable entry */
    }
  }
}

function scanBuffer(buf, label, needles, hits, depth = 0) {
  if (depth > 3) return;
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) {
    for (const e of zipEntries(buf)) if (!SKIP.test(e.name)) scanBuffer(e.data, `${label} > ${e.name}`, needles, hits, depth + 1);
    return;
  }
  const text = buf.toString('utf8');
  // The HTML report's index.html is Playwright's viewer code plus the report
  // data embedded as base64: only the embedded data is about this run.
  const viewerCode = /(playwright-report|[\\/]report)[\\/]index\.html$/.test(label);
  if (!viewerCode) {
    for (const [kind, list] of Object.entries(needles)) {
      for (const [form, n] of list) {
        const where = occurrences(text, n);
        if (where.standalone) hits.push({ kind, where: `${label}  [${form}]` });
        else if (where.inWord) hits.push({ kind: `${kind}-in-word`, where: `${label}  [${form}]` });
      }
    }
  }
  // Data the HTML report embeds as base64 (a ZIP with the report data).
  for (const m of text.matchAll(/application\/zip;base64,([A-Za-z0-9+/=]{200,})/g)) {
    scanBuffer(Buffer.from(m[1], 'base64'), `${label} > embedded data`, needles, hits, depth + 1);
  }
}

/**
 * Where a needle occurs: as a value on its own (the characters around it are
 * not letters or digits), or only inside longer words, which is a coincidence
 * of characters rather than the secret.
 */
function occurrences(text, needle) {
  let standalone = 0;
  let inWord = 0;
  const word = /[\p{L}\p{N}]/u;
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) {
    const before = text[i - 1] ?? '';
    const after = text[i + needle.length] ?? '';
    if (word.test(before) || word.test(after)) inWord++;
    else standalone++;
  }
  return { standalone, inWord };
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const env = readEnv();
if (!env.CLARO_PASSWORD) {
  console.error('CLARO_PASSWORD is not set in .env: nothing to check.');
  process.exit(2);
}
const needles = { password: forms(env.CLARO_PASSWORD), username: env.CLARO_USERNAME ? forms(env.CLARO_USERNAME) : [] };

// Folders to check: the defaults, or the ones given with --dir (repeatable).
const dirArgs = process.argv.flatMap((a, i) => (a === '--dir' ? [path.resolve(process.argv[i + 1])] : []));
const json = process.argv.includes('--json');
const dirs = dirArgs.length ? dirArgs : DIRS;
// Playwright's own trace viewer code, copied into every HTML report.
const isViewer = (f) => /[\\/](playwright-report|report)[\\/]trace[\\/]/.test(f);
const files = dirs.flatMap((d) => walk(d)).filter((f) => !SKIP.test(f) && !isViewer(f));
const hits = [];
for (const f of files) {
  const buf = fs.readFileSync(f);
  if (!TEXT.test(f) && !(buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50)) continue;
  scanBuffer(buf, path.relative(ROOT, f), needles, hits);
}

const pw = hits.filter((h) => h.kind === 'password');
const user = hits.filter((h) => h.kind === 'username');
const inWord = hits.filter((h) => h.kind === 'password-in-word');
if (json) {
  // For the QA board: where, never the value.
  console.log(JSON.stringify({ ok: !pw.length, checkedFiles: files.length, password: [...new Set(pw.map((x) => x.where))], username: [...new Set(user.map((x) => x.where))], checkedAt: new Date().toISOString() }));
  process.exit(pw.length ? 1 : 0);
}
if (inWord.length) {
  console.log(`\nNote: the password's characters also occur inside longer words in ${new Set(inWord.map((x) => x.where)).size} place(s) (a coincidence of text, not the password itself).`);
}
console.log(`Checked ${files.length} report file(s) in ${dirs.map((d) => path.relative(ROOT, d)).join(', ')}.`);
if (user.length) {
  console.log(`\nWarning: the username appears in ${user.length} place(s):`);
  for (const h of [...new Set(user.map((x) => x.where))]) console.log(`  - ${h}`);
}
if (pw.length) {
  console.error(`\nFAILED: the password appears in ${pw.length} place(s):`);
  for (const h of [...new Set(pw.map((x) => x.where))]) console.error(`  - ${h}`);
  process.exit(1);
}
console.log('\nOK: the password appears in no report.');
