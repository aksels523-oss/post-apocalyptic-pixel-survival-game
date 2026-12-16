// Art preview: node tools/sheet.mjs --scene ground|blocks|objects|structures|belts|chars|items|keys
//   [--prefix g:grass] [--scale 3] [--frame 0] [--crop x,y,w,h] [--out out/sheet.png] [--only terrain,items]
import { build } from 'esbuild';
import { chromium } from './pw.mjs';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'out');
fs.mkdirSync(outDir, { recursive: true });
const scene = args.scene || 'keys';
const scale = Number(args.scale || 3);
const out = path.resolve(root, args.out || `out/sheet-${scene}${args.prefix ? '-' + String(args.prefix).replace(/[^a-z0-9]/gi, '_') : ''}.png`);
// --only terrain,items  -> every other art module (src/art/<name>.js) is replaced by an empty stub,
// so a half-finished module of another agent can never break your preview.
const ART_MODULES = ['terrain', 'structures', 'machines', 'items', 'objects', 'characters'];
const only = args.only && args.only !== true ? String(args.only).split(',') : null;
const stubArt = {
  name: 'stub-art',
  setup(b) {
    if (!only) return;
    b.onResolve({ filter: /(terrain|structures|machines|items|objects|characters)\.js$/ }, (a) => {
      const full = path.resolve(a.resolveDir, a.path);
      if (path.dirname(full) !== path.join(root, 'src', 'art')) return undefined;
      const name = path.basename(full, '.js');
      if (!ART_MODULES.includes(name) || only.includes(name)) return undefined;
      return { path: name, namespace: 'artstub' };
    });
    b.onLoad({ filter: /.*/, namespace: 'artstub' }, () => ({ loader: 'js', contents: 'export function register(){}\nexport const DEFAULT_SPEC={};export const CHAR_STYLES={};\nexport function randomSpec(){return {}}\nexport function characterSprite(){return "missing"}\nexport function dogSprite(){return "missing"}\nexport function mobSprite(){return "missing"}\n' }));
  },
};
await build({ entryPoints: [path.join(root, 'tools/sheet_entry.js')], bundle: true, format: 'iife', outfile: path.join(outDir, `tmp-sheet-${process.pid}.js`), logLevel: 'error', plugins: [stubArt] });
const htmlFile = path.join(outDir, `tmp-sheet-${process.pid}.html`);
fs.writeFileSync(htmlFile, `<!DOCTYPE html><html><body style="margin:0;background:#111"><canvas id="c" style="image-rendering:pixelated"></canvas><script src="tmp-sheet-${process.pid}.js"></script></body></html>`);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const opts = { scene, prefix: args.prefix === true ? '' : (args.prefix || ''), frame: Number(args.frame || 0), cols: args.cols ? Number(args.cols) : undefined, cell: args.cell ? Number(args.cell) : undefined };
await page.addInitScript((o) => { window.SHEET_OPTS = o; }, opts);
await page.goto('file://' + htmlFile);
await page.waitForFunction(() => window.__sheetDone === true, null, { timeout: 60000 }).catch(() => logs.push('[timeout] sheet did not finish'));
const dims = await page.evaluate((s) => { const c = document.getElementById('c'); c.style.width = c.width * s + 'px'; c.style.height = c.height * s + 'px'; return [c.width * s, c.height * s]; }, scale);
await page.setViewportSize({ width: Math.min(dims[0], 4000), height: Math.min(dims[1], 4000) });
let clip;
if (args.crop) { const [x, y, w, h] = String(args.crop).split(',').map(Number); clip = { x: x * scale, y: y * scale, width: w * scale, height: h * scale }; }
await page.locator('#c').screenshot({ path: out, ...(clip ? {} : {}) }).catch(async () => { await page.screenshot({ path: out }); });
if (clip) await page.screenshot({ path: out, clip });
await browser.close();
for (const f of [htmlFile, path.join(outDir, `tmp-sheet-${process.pid}.js`)]) fs.rmSync(f, { force: true });
const missing = logs.filter((l) => l.includes('missing')).length;
console.log(logs.filter((l) => !l.includes('[sprites] missing')).join('\n'));
if (missing) console.log(`(${missing} missing-sprite warnings; first ones:)\n` + logs.filter((l) => l.includes('missing')).slice(0, 15).join('\n'));
console.log('wrote', out, dims.join('x'));
