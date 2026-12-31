// node tools/preload.mjs   Lists every script the page needs in index.html, so the browser asks for them all at once
// instead of finding each inside the last. Run it after adding or removing an import. `check` only says whether the list is right.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const home = join(dirname(fileURLToPath(import.meta.url)), '..'), page = join(home, 'index.html'), found = [];
(function walk(name) {
  for (const [, next] of readFileSync(join(home, name), 'utf8').matchAll(/^(?:import|export\b[^;]*?from|import\b[^;]*?from) '\.\/([\w-]+\.js)'/gm)) if (next !== 'app.js' && !found.includes(next)) { found.push(next); walk(next); }
})('app.js');
const was = readFileSync(page, 'utf8'), list = found.sort().map(f => `<link rel="modulepreload" href="${f}">`).join('\n');
const now = was.replace(/(<!-- scripts -->\n)[\s\S]*?(<!-- \/scripts -->)/, `$1${list}\n$2`);
if (process.argv[2] === 'check') { console.log(now === was ? `right: ${found.length} scripts` : 'out of date: run node tools/preload.mjs'); process.exitCode = +(now !== was); }
else { writeFileSync(page, now); console.log(`${found.length} scripts: ${found.join(', ')}`); }
