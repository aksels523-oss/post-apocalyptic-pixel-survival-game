// Smoke test: open dist/index.html, create a world, play a little, take screenshots, report errors.
//   node tools/smoke.mjs [--steps=walk,menus,build] [--out=out/smoke]
import { chromium } from './pw.mjs';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const out = join(root, arg('out', 'out/smoke'));
mkdirSync(out, { recursive: true });
const steps = arg('steps', 'walk,menus').split(',');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
const shot = async (name) => { await page.screenshot({ path: join(out, name + '.png') }); console.log('shot', name); };
const t0 = Date.now();
await page.goto('file://' + join(root, 'dist/index.html'));
await page.waitForSelector('.screen:not(.hidden) .btn', { timeout: 20000 });
console.log('title ready in', Date.now() - t0, 'ms');
await shot('01-title');
await page.getByText('New world', { exact: true }).click();
await page.waitForTimeout(300);
await shot('02-new-world');
await page.getByText('Start', { exact: true }).click();
await page.waitForFunction(() => window.__melimos && window.__melimos.game.running, null, { timeout: 30000 });
await page.waitForTimeout(1500);
await shot('03-intro');
await page.keyboard.press('Escape');
await page.waitForTimeout(1200);
await shot('04-game');
const info = await page.evaluate(() => { const g = window.__melimos.game; return { x: g.player.x, y: g.player.y, ents: g.world.entities.length, chunks: g.world.chunks.size, structs: g.world.structs ? g.world.structs.size : -1, hour: g.world.hour, paused: g.paused, reasons: [...g.pauseReasons] }; });
console.log('state', JSON.stringify(info));
if (steps.includes('walk')) {
  await page.keyboard.down('KeyD'); await page.waitForTimeout(900); await page.keyboard.up('KeyD');
  await page.mouse.click(640 + 120, 400 - 60);
  await page.waitForTimeout(1500);
  await shot('05-walked');
  const p2 = await page.evaluate(() => { const g = window.__melimos.game; return { x: g.player.x, y: g.player.y }; });
  console.log('player moved to', JSON.stringify(p2));
}
if (steps.includes('menus')) {
  for (const [key, name] of [['Tab', 'inventory'], ['KeyB', 'build'], ['KeyC', 'craft'], ['KeyM', 'map'], ['Escape', 'pause']]) {
    await page.keyboard.press(key); await page.waitForTimeout(350);
    await shot('06-menu-' + name);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);
  await shot('07-panic');
  const ttl = await page.title();
  console.log('title while hidden:', ttl);
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);
}
if (steps.includes('combat')) {
  const r = await page.evaluate(async () => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    w.t = (22 - 7) * 35;
    const spawn = (t, dx, dy) => { const e = w.entityFactory({ t, x: p.x + dx, y: p.y + dy }); e.persistent = false; w.addEntity(e); return e; };
    const gh = spawn('ghoul', 4, 0), boar = spawn('boar', -5, 2), ra = spawn('raider_archer', 0, 6), dog = spawn('stray_dog', -2, -2);
    await new Promise((res) => setTimeout(res, 3000));
    return { ghoul: [+gh.x.toFixed(1), +gh.y.toFixed(1), gh.state, Math.round(gh.hp), !!gh.target], php: Math.round(p.hp), boar: boar.state, raider: [ra.state, !!ra.target], dog: dog.state, ents: w.entities.length, weather: g.weatherInfo().kind, temp: g.ask('playerTemperature') };
  });
  console.log('combat', JSON.stringify(r));
  await shot('08-combat');
  await page.keyboard.down('Space'); await page.waitForTimeout(2500); await page.keyboard.up('Space');
  const r2 = await page.evaluate(() => { const g = window.__melimos.game; return { php: Math.round(g.player.hp), killed: g.stats.killed, mobs: g.world.entities.filter((e) => e.kind === 'mob').map((e) => e.type + ':' + Math.round(e.hp)) }; });
  console.log('after fight', JSON.stringify(r2));
  await shot('09-fight');
}
const perf = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else r(Math.round(60000 / (performance.now() - t))); }; requestAnimationFrame(f); }));
console.log('fps (headless, approx):', perf);
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 30).join('\n') : 'no console errors');
await browser.close();
