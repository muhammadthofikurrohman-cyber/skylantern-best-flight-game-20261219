// Headless audit runner: node test-audit.mjs
// Flies the 8-point technical audit against the real game physics and also
// verifies the offline rule over the shipped game files.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { runAudit } from './game/src/audit.js';

const results = runAudit();

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}
let networkRefs = 0;
for (const file of walk(new URL('./game', import.meta.url).pathname)) {
  const text = readFileSync(file, 'utf8');
  if (/https?:\/\//.test(text)) networkRefs++;
}
results.push({
  name: '1b-offline-files',
  ok: networkRefs === 0,
  detail: `${networkRefs} game files reference a network URL`,
});

let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}: ${r.detail}`);
  if (!r.ok) failed++;
}
console.log(failed === 0 ? `AUDIT ${results.length}/${results.length} PASS` : `AUDIT ${failed} FAILURES`);
process.exitCode = failed === 0 ? 0 : 1;
