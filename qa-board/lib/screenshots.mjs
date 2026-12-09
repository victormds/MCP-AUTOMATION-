// Screenshots of each case, read from the run's own Playwright HTML report.
//
// Every case attaches a screenshot of its end screen (fixtures/evidence.ts,
// with the login fields covered); the HTML report copies it into
// report/data/<sha1>.png and keeps, inside index.html, a zip with one JSON per
// test file that says which attachment belongs to which test. That zip is
// read here with Node's own zlib (no dependency), so old runs work too.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/** The entries of a zip file: { name: Buffer }. Only stored and deflated entries (what Playwright writes). */
function unzip(buf) {
  // End of central directory: signature 0x06054b50, within the last 64 KB.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    out[name] = method === 0 ? data : zlib.inflateRawSync(data);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const cache = new Map(); // report dir -> { mtime, shots }

/**
 * Screenshots of every test of an archived report:
 * { "<testId>": [{ name, path: "data/<sha1>.png" }] }, in the order they were taken (last retry last).
 */
export function screenshotsOf(reportDir) {
  const index = path.join(reportDir, 'index.html');
  if (!fs.existsSync(index)) return {};
  const mtime = fs.statSync(index).mtimeMs;
  const hit = cache.get(reportDir);
  if (hit && hit.mtime === mtime) return hit.shots;
  const shots = {};
  try {
    const html = fs.readFileSync(index, 'utf8');
    const m = /<template id="playwrightReportBase64">data:application\/zip;base64,([^<]+)<\/template>/.exec(html) ?? /playwrightReportBase64\s*=\s*"data:application\/zip;base64,([^"]+)"/.exec(html);
    if (m) {
      const files = unzip(Buffer.from(m[1], 'base64'));
      for (const [name, body] of Object.entries(files)) {
        if (!name.endsWith('.json') || name === 'report.json') continue;
        const file = JSON.parse(body.toString('utf8'));
        for (const t of file.tests ?? []) {
          const list = [];
          for (const r of t.results ?? []) {
            for (const a of r.attachments ?? []) {
              if (a.contentType === 'image/png' && a.path && /^data\/[0-9a-f]+\.png$/.test(a.path) && fs.existsSync(path.join(reportDir, a.path))) list.push({ name: a.name, path: a.path, retry: r.retry ?? 0 });
            }
          }
          if (list.length) shots[t.testId] = list;
        }
      }
    }
  } catch {
    // A report that cannot be read simply has no screenshots in the board.
  }
  cache.set(reportDir, { mtime, shots });
  return shots;
}

/** The screenshot that best shows how a case ended: the last one of its last attempt. */
export const finalShot = (list) => (list?.length ? list[list.length - 1] : null);
