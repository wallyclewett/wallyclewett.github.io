// Makes what the watch app carries that comes from the page: its brain. From the repository's root: node watch/tools/assets.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('../../', import.meta.url).pathname, to = join(ROOT, 'watch/shared/brain.txt'); // one file that needs nothing else. It ends in .txt so Xcode copies it as it is
execFileSync('npx', ['--yes', 'esbuild@0.28.2', join(ROOT, 'watch/brain/main.js'), '--bundle', '--format=iife', '--target=es2022', '--charset=utf8', '--legal-comments=none', `--outfile=${to}`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
console.log('shared/brain.txt', `${Math.round(readFileSync(to).length / 1024)} KB`);
