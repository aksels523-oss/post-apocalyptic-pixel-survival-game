// Quick health check: every source file must parse, and the main entry points must bundle.
// node tools/check.mjs  -> exit code 1 on any problem.
import { transform, build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
let bad = 0;
for (const f of walk(path.join(root, 'src')).filter((f) => f.endsWith('.js'))) {
  try { await transform(fs.readFileSync(f, 'utf8'), { loader: 'js', format: 'esm' }); }
  catch (e) { bad++; console.log('SYNTAX', path.relative(root, f), e.errors?.[0]?.text, 'line', e.errors?.[0]?.location?.line); }
}
const entries = process.argv.slice(2).length ? process.argv.slice(2) : ['src/main.js'];
for (const en of entries) {
  if (!fs.existsSync(path.join(root, en))) { console.log('skip (missing)', en); continue; }
  try { await build({ entryPoints: [path.join(root, en)], bundle: true, write: false, format: 'esm', logLevel: 'silent' }); console.log('bundles', en); }
  catch (e) { bad++; for (const er of e.errors || []) console.log('BUNDLE', en, er.text, er.location ? `${er.location.file}:${er.location.line}` : ''); }
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exit(bad ? 1 : 0);
