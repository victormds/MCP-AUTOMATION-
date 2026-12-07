// Guards the rules that keep the tests stable:
//   - no fixed pauses (waitForTimeout, sleep): wait for what the test needs
//     (an element, a URL, a response, networkidle, expect.poll);
//   - no locators by position or by deep CSS paths (nth-child, :nth-of-type,
//     long ">" chains, $$, page.$): use roles, labels, text or ids;
//   - no test.only left behind.
//
//   npm run check:stability
//
// Exit code 1 when a rule is broken. A line can be allowed with a comment
// containing "stability-ok:" and the reason.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['tests', 'pages', 'fixtures'];
const RULES = [
  { re: /\bwaitForTimeout\s*\(/, why: 'fixed pause: wait for a condition instead' },
  { re: /\bnew Promise\(\s*\(?\w*\)?\s*=>\s*setTimeout\b/, why: 'fixed pause: wait for a condition instead' },
  { re: /:nth-child\(|:nth-of-type\(/, why: 'locator by position: use a role, label, text or id' },
  { re: /\bpage\.\$\$?\(/, why: 'old element handle API: use a locator' },
  { re: /locator\(['"`][^'"`]*(\s>\s[^'"`]*){3,}['"`]\)/, why: 'deep CSS path: use a role, label, text or id' },
  { re: /\btest\.only\(|\bdescribe\.only\(/, why: '.only left in the code' },
];

const files = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.ts$/.test(p)) files.push(p);
  }
}
for (const d of DIRS) walk(path.join(ROOT, d));

const problems = [];
for (const f of files) {
  fs.readFileSync(f, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (/stability-ok:/.test(line) || /^\s*(\/\/|\*)/.test(line)) return;
      for (const r of RULES) if (r.re.test(line)) problems.push(`${path.relative(ROOT, f)}:${i + 1}  ${r.why}\n    ${line.trim()}`);
    });
}

console.log(`Checked ${files.length} file(s).`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('OK: no fixed pauses, no positional locators, no .only.');
