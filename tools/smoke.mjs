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
  const held = await page.evaluate(() => [...window.__melimos.game.pauseReasons]);
  await page.keyboard.press('ShiftLeft'); await page.waitForTimeout(200);   // coming back from the notes page waits for a key
  console.log('after panic: paused by', JSON.stringify(held), '-> after a key:', JSON.stringify(await page.evaluate(() => [...window.__melimos.game.pauseReasons])));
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
if (steps.includes('factory')) {
  // A real production line: drill on iron -> belts -> stone smelter -> arm -> crate; a generator powering an
  // arc smelter through a pole; a research terminal on its backup cell; a sorter splitting a mixed belt.
  const r = await page.evaluate(async () => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    const X = Math.floor(p.x) + 3, Y = Math.floor(p.y) - 6;
    for (let y = Y - 1; y < Y + 14; y++) for (let x = X - 1; x < X + 16; x++) { const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setObj(x, y, 0); w.set('block', x, y, 0); }
    for (let y = Y; y < Y + 2; y++) for (let x = X; x < X + 2; x++) w.setOre(x, y, 1, 50);
    const drill = w.addStructure('burner_drill', X, Y, 0); drill.fuel.add('coal', 10);
    const belts = [0, 1, 2].map((i) => w.addStructure('conveyor', X + 2 + i, Y, 0));
    const sm = w.addStructure('smelter', X + 5, Y, 0); sm.fuel.add('coal', 10);
    w.addStructure('arm', X + 7, Y, 0);
    const crate = w.addStructure('crate_small', X + 8, Y, 0);
    const gen = w.addStructure('burner_generator', X, Y + 4, 0); gen.fuel.add('coal', 10);
    w.addStructure('power_pole', X + 3, Y + 4, 0);
    w.addStructure('power_pole', X + 9, Y + 4, 0);
    const es = w.addStructure('electric_smelter', X + 5, Y + 4, 0); es.ins.add('copper_ore', 10);
    const lab = w.addStructure('research_terminal', X, Y + 8, 0); lab.ins.add('data_red', 6);
    g.sys.research.choose('mechanization');
    // sorter: a crate of mixed ore -> arm -> belt -> sorter (iron straight on, the rest to the sides)
    const src = w.addStructure('crate_small', X + 10, Y + 8, 0); src.inv.add('iron_ore', 6); src.inv.add('stone', 6);
    w.addStructure('arm', X + 11, Y + 8, 0); w.addStructure('conveyor', X + 12, Y + 8, 0);
    const sorter = w.addStructure('filter_splitter', X + 13, Y + 8, 0); sorter.st.filter = 'iron_ore';
    const straight = w.addStructure('crate_small', X + 14, Y + 8, 0), up = w.addStructure('crate_small', X + 13, Y + 7, 0), down = w.addStructure('crate_small', X + 13, Y + 9, 0);
    p.x = X + 6.5; p.y = Y + 6.5;
    g.timeScale = 8;
    await new Promise((res) => setTimeout(res, 7000));
    g.timeScale = 1;
    const f = g.sys.factory;
    return {
      drill: [drill.working, drill.outs.count('iron_ore'), w.get('oreAmt', X, Y), Math.round(drill.st.burn || 0)],
      belts: belts.map((b) => (b.st.items || []).length + ':' + b.shape),
      smelter: [sm.working, sm.ins.count('iron_ore'), sm.outs.count('iron_plate'), Math.round(sm.st.burn || 0)],
      crate: crate.inv.count('iron_plate'),
      gen: [gen.working, Math.round(gen.st.burn || 0), gen.fuel.count('coal')],
      arcSmelter: [es.powered, +es.power.toFixed(2), es.outs.count('copper_plate'), es.ins.count('copper_ore')],
      nets: f.nets.map((n) => [Math.round(n.prod), Math.round(n.demand), +n.sat.toFixed(2), n.nodes.length, n.consumers.length]), wires: f.wires.length,
      lab: [lab.working, lab.st.unit, +(lab.st.t || 0).toFixed(1), JSON.stringify(g.sys.research.done), lab.ins.count('data_red')],
      sorter: { straight: straight.inv.count('iron_ore') + '+' + straight.inv.count('stone'), up: up.inv.count('stone') + up.inv.count('iron_ore'), down: down.inv.count('stone') + down.inv.count('iron_ore'), left: src.inv.count('iron_ore') + src.inv.count('stone') },
    };
  });
  console.log('factory', JSON.stringify(r));
  await page.waitForTimeout(400);
  await shot('10-factory');
  await page.keyboard.press('KeyT'); await page.waitForTimeout(350);
  await shot('11-research');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
}
const perf = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else r(Math.round(60000 / (performance.now() - t))); }; requestAnimationFrame(f); }));
console.log('fps (headless, approx):', perf);
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 30).join('\n') : 'no console errors');
await browser.close();
