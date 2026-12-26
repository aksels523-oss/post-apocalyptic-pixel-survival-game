// Smoke test: open dist/index.html, create a world, play a little, take screenshots, report errors.
//   node tools/smoke.mjs [--steps=walk,menus,build] [--out=out/smoke] [--dpr=1] [--w=1280] [--h=800]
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
const page = await browser.newPage({ viewport: { width: +arg('w', 1280), height: +arg('h', 800) }, deviceScaleFactor: +arg('dpr', 1) });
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
// shared helpers: click a world tile with the real mouse, pick a hotbar slot by item (null = an empty slot)
const tileXY = (x, y) => page.evaluate(([x, y]) => { const c = window.__melimos.game.camera; return [((x + 0.5) * 16 - c.left) * c.scale / c.dpr, ((y + 0.5) * 16 - c.top) * c.scale / c.dpr]; }, [x, y]);
const clickTile = async (x, y, wait = 900) => { const [sx, sy] = await tileXY(x, y); await page.mouse.move(sx, sy); await page.waitForTimeout(60); await page.mouse.click(sx, sy); await page.waitForTimeout(wait); };
const hold = async (id) => {
  const i = await page.evaluate((id) => window.__melimos.game.player.inv.slots.findIndex((s, i) => i < 10 && (id ? s && s.id === id : !s)), id);
  if (i < 0) return false;
  await page.keyboard.press(i === 9 ? 'Digit0' : 'Digit' + (i + 1)); await page.waitForTimeout(120); return true;
};
const ev = (fn, arg) => page.evaluate(fn, arg);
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
    // start clean: morning, no leftover mobs from the combat step, full health
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    w.t = (9 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; p.hp = p.maxHp;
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
    const t0 = w.t, rt0 = performance.now(); let frames = 0; const fc = () => { frames++; if (performance.now() - rt0 < 7000) requestAnimationFrame(fc); }; requestAnimationFrame(fc);
    await new Promise((res) => setTimeout(res, 7000));
    g.timeScale = 1;
    window.__factoryClock = { gameSeconds: Math.round(w.t - t0), fps: Math.round(frames / 7), paused: [...g.pauseReasons], ents: w.entities.length };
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
  console.log('factory clock', JSON.stringify(await page.evaluate(() => window.__factoryClock)));
  await page.waitForTimeout(400);
  await shot('10-factory');
  await page.keyboard.press('KeyT'); await page.waitForTimeout(350);
  await shot('11-research');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
}
if (steps.includes('people')) {
  // Outpost with a flag, beds and a crate; a survivor joins and farms; the trader visits; radio; notes; rover; ending.
  const r = await page.evaluate(async () => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    const X = Math.floor(p.x) - 8, Y = Math.floor(p.y) + 3;
    for (let y = Y - 2; y < Y + 12; y++) for (let x = X - 2; x < X + 18; x++) { const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setObj(x, y, 0); w.set('block', x, y, 0); }
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    w.t = (9 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;    // 09:00 today
    const flag = w.addStructure('outpost_flag', X, Y, 0);
    w.addStructure('bed', X + 3, Y, 0); w.addStructure('bed', X + 4, Y, 0);
    const crate = w.addStructure('crate_small', X + 6, Y, 0); crate.inv.add('bread', 5);
    for (let i = 0; i < 4; i++) { w.setGround(X + 2 + i, Y + 5, 11); w.setObj(X + 2 + i, Y + 5, 40, i < 2 ? 4 : 1); }   // 2 ripe potatoes, 2 dry seedlings
    const s = w.entityFactory({ t: 'settler', x: X + 8.5, y: Y + 3.5, data: { recruitable: true, home: { x: X + 8, y: Y + 3 } }, fresh: true });
    w.addEntity(s);
    const why = P.invite(s); s.job = 'farm';
    w.addStructure('trade_post', X + 10, Y, 0); P.trader.next = w.day;
    p.inv.add('scrip', 60);
    const gen = w.addStructure('burner_generator', X + 13, Y + 4, 0); gen.fuel.add('coal', 5);
    w.addStructure('power_pole', X + 12, Y + 2, 0); w.addStructure('radio_station', X + 13, Y + 1, 0);
    g.events.emit('loreFound', { x: X, y: Y, kind: 'lore' });
    g.timeScale = 4;
    await new Promise((res) => setTimeout(res, 6000));
    g.timeScale = 1;
    P.radioT = 0; await new Promise((res) => setTimeout(res, 300));
    const tiles = [0, 1, 2, 3].map((i) => w.get('obj', X + 2 + i, Y + 5) + ':' + (w.get('odata', X + 2 + i, Y + 5) & 15));
    const tr = P.traderEnt;
    const stock = P.trader.visit ? P.trader.visit.stock.map((e) => e.id + 'x' + e.n + '@' + e.price) : null;
    const cheap = P.trader.visit && P.trader.visit.stock.find((e) => e.price <= 60);
    const bought = cheap ? P.buy(cheap, 1) : 'none';
    return { why, joined: s.joined, job: s.job, doing: s.doing, settlers: P.settlers.length, bed: s.bedId, crate: JSON.stringify([...crate.inv.totals()]), tiles,
      trader: tr ? [!!tr.removed, +tr.x.toFixed(1), +tr.y.toFixed(1), tr.say] : null, stock, bought, scrip: p.inv.count('scrip'),
      radio: P.log.length ? P.log[P.log.length - 1].text.slice(0, 60) : null, notes: P.notes.length, goal: P.currentGoal() && P.currentGoal().id, done: [...P.done] };
  });
  console.log('people', JSON.stringify(r));
  await page.waitForTimeout(300);
  await shot('12-outpost');
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(300); await shot('13-journal'); await page.keyboard.press('Escape');
  await page.keyboard.press('KeyK'); await page.waitForTimeout(300); await shot('14-colony'); await page.keyboard.press('Escape');
  await page.evaluate(() => { const g = window.__melimos.game, P = g.sys.people; g.ui.open(P.tradePanel()); });
  await page.waitForTimeout(300); await shot('15-trade'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // rover
  const rv = await page.evaluate(async () => {
    const g = window.__melimos.game, w = g.world, p = g.player, V = g.sys.vehicles;
    const v = w.entityFactory({ t: 'rover', x: p.x + 1.5, y: p.y }); w.addEntity(v); V.rovers.push(v); v.fuel.add('coal', 3);
    V.getIn(v); const x0 = p.x, f0 = v.burn + v.fuel.count('coal') * 40;
    return { x0, f0, riding: !!V.riding };
  });
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1200); await page.keyboard.up('KeyD');
  await shot('16-rover');
  const rv2 = await page.evaluate(() => { const g = window.__melimos.game, p = g.player, V = g.sys.vehicles, v = V.rovers[0]; const out = { x1: p.x, fuel: v.burn + v.fuel.count('coal') * 40 }; V.getOut(); out.after = [!!V.riding, !!p.inVehicle]; return out; });
  console.log('rover', JSON.stringify({ ...rv, ...rv2, tilesDriven: +(rv2.x1 - rv.x0).toFixed(1) }));
  // ending
  await page.evaluate(() => window.__melimos.game.events.emit('terraformed', 0, 0));
  await page.waitForTimeout(5200); await shot('17-ending');
  console.log('ending open:', await page.evaluate(() => window.__melimos.game.ui.isOpen('ending')));
  await page.keyboard.press('Escape');
}
if (steps.includes('start')) {
  // The first minutes with only clicks and keys, on a fresh world with the basic kit: chop a tree and break
  // rocks by hand, pick grass for fiber, craft a stone axe in the craft menu (C), then build a campfire from
  // the build menu (B). Reports how long each part took in real seconds.
  // After other steps the spot is an outpost with its trees gone: walk on to untouched land first, with
  // trees and rocks in view (the player keeps their bag).
  const moved = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, x0 = Math.floor(p.x), y0 = Math.floor(p.y);
    const built = (x, y, r) => { for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (w.structAt(xx, yy)) return true; return false; };
    if (!built(x0, y0, 24)) return null;
    // things in the part of the screen the HUD leaves clear, as the gathering below looks for them
    // (screen position with the camera centred on the player at x, y: the camera itself only moves on its next update)
    const k = g.camera.scale / g.camera.dpr;
    const seen = (x, y, tx, ty) => { const sx = innerWidth / 2 + (tx - x) * 16 * k, sy = innerHeight / 2 + ((ty - y) * 16 + 6) * k; return sx > 240 && sx < innerWidth - 170 && sy > 60 && sy < innerHeight - 110; };
    const count = (x, y, ids) => { let n = 0; for (let yy = y - 11; yy <= y + 11; yy++) for (let xx = x - 18; xx <= x + 18; xx++) if (ids.includes(w.obj(xx, yy)) && seen(x, y, xx, yy)) n++; return n; };
    // the spot with the most trees and rocks in view (and some grass), 60 to 300 tiles away
    // (8 stone takes 3 or 4 rocks, 8 wood 2 trees)
    const score = (x, y) => Math.min(count(x, y, [1, 2, 3, 4]), 3) + Math.min(count(x, y, [12, 13]), 6) + (count(x, y, [10, 9, 22]) >= 3 ? 1 : 0);
    let best = null, bs = -1;
    for (let d = 60; d <= 300; d += 30) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = x0 + dx * d, y = y0 + dy * d;
      for (let cy = (y >> 5) - 1; cy <= (y >> 5) + 1; cy++) for (let cx = (x >> 5) - 1; cx <= (x >> 5) + 1; cx++) w.getChunk(cx, cy);   // 32-tile chunks
      if (w.isWater(x, y) || w.isSolid(x, y) || w.obj(x, y) || built(x, y, 20)) continue;
      const sc = score(x, y);
      if (sc > bs) { bs = sc; best = [x, y]; }
      if (sc >= 10) break;
    }
    if (!best) return 'none';
    p.x = best[0] + 0.5; p.y = best[1] + 0.5; g.camera.follow(p.x, p.y, 0, true);
    // a new world puts starter rocks by the spawn: do the same here
    let rocks = 0;
    for (const [dx, dy] of [[3, 2], [5, -2], [-4, 3], [6, 1], [-5, -2], [2, -3], [-3, -1]]) {
      if (rocks >= 4) break;
      const x = best[0] + dx, y = best[1] + dy;
      if (!w.obj(x, y) && !w.isWater(x, y) && !w.structAt(x, y) && !w.block(x, y)) { w.setObj(x, y, 12); rocks++; }
    }
    return { at: best, score: bs, from: [x0, y0] };
  });
  if (moved) { console.log('start: moved to fresh land at', JSON.stringify(moved)); await page.waitForTimeout(600); }
  const hostiles0 = await ev(() => { const g = window.__melimos.game, w = g.world, p = g.player; for (const e of w.entities) if (e.kind === 'mob') e.removed = true; w.t = (9 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; p.invulnerable = true; const h = g.difficulty.hostiles; g.difficulty.hostiles = false; return h; });
  const find = (ids, not = []) => ev(([ids, not]) => {
    const g = window.__melimos.game, w = g.world, p = g.player; let best = null, bd = 1e9;
    // skip spots where something stands (earlier steps park a rover and bring settlers and a trader):
    // a click there opens that thing's window instead
    const busy = (tx, ty) => w.entities.some((e) => e !== p && !e.removed && Math.abs(e.x - tx - 0.5) < 1.6 && Math.abs(e.y - ty - 0.5) < 2.2);
    // and spots off screen or under the HUD (stats, buttons, hotbar): a click there never reaches the world
    const c = g.camera, W = innerWidth, H = innerHeight;
    const seen = (tx, ty) => { const sx = ((tx + 0.5) * 16 - c.left) * c.scale / c.dpr, sy = ((ty + 0.5) * 16 - c.top) * c.scale / c.dpr; return sx > 240 && sx < W - 170 && sy > 60 && sy < H - 110; };
    for (let y = -11; y <= 11; y++) for (let x = -18; x <= 18; x++) { const tx = Math.floor(p.x) + x, ty = Math.floor(p.y) + y; if (ids.includes(w.obj(tx, ty)) && !not.includes(tx + ',' + ty) && !busy(tx, ty) && seen(tx, ty)) { const d = Math.hypot(x, y); if (d < bd) { bd = d; best = [tx, ty]; } } }
    return best;
  }, [ids, not]);
  const count = (id) => ev((id) => window.__melimos.game.player.inv.count(id), id);
  const gatherAll = async (ids, want, item, max = 4) => {
    const t0 = Date.now(), done = [];
    for (let k = 0; k < max && (await count(item)) < want; k++) {
      const at = await find(ids, done); if (!at) break;
      await hold(null); await clickTile(at[0], at[1], 300);
      if (await ev(() => window.__melimos.game.ui.modal)) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
      for (let i = 0; i < 160 && (await ev(([x, y]) => window.__melimos.game.world.obj(x, y), at)); i++) await page.waitForTimeout(250);   // an oak by hand takes about 25 s
      done.push(at[0] + ',' + at[1]);
      await page.waitForTimeout(1200);  // drops fly out and get picked up
    }
    return { [item]: await count(item), s: Math.round((Date.now() - t0) / 1000), n: done.length };
  };
  // trees only (oak, pine, dead, birch): a click on a berry bush or an apple tree picks its fruit instead,
  // and shrubs, spineweed and cacti give little or no wood
  const wood = await gatherAll([1, 2, 3, 4], 8, 'wood');
  const stone = await gatherAll([12, 13], 8, 'stone', 7);
  const fiber = await gatherAll([10, 9, 22], 3, 'fiber', 6);
  await shot('23-gathered');
  await page.keyboard.press('KeyC'); await page.waitForTimeout(400);
  await page.locator('.panel input.text').first().fill('stone axe'); await page.waitForTimeout(300);
  await shot('24-craft');
  if (await page.locator('.panel .card:not(.off) .btn.small').count()) await page.locator('.panel .card:not(.off) .btn.small').first().click();
  else console.log('START FAIL: cannot craft a stone axe', JSON.stringify({ wood, stone, fiber }));
  for (let i = 0; i < 12 && !(await count('axe_stone')); i++) await page.waitForTimeout(250);
  const axe = await count('axe_stone');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.keyboard.press('KeyB'); await page.waitForTimeout(400);
  const cards = await page.locator('.panel .card').count();
  await page.evaluate(() => { const c = [...document.querySelectorAll('.panel .card')].find((c) => /Campfire/.test(c.textContent)); if (c) c.click(); });
  await page.waitForTimeout(300);
  const spot = await ev(() => { const g = window.__melimos.game, p = g.player; return [Math.floor(p.x) + 2, Math.floor(p.y) + 1]; });
  await ev(([x, y]) => { const w = window.__melimos.game.world; w.setObj(x, y, 0); }, spot);
  await clickTile(spot[0], spot[1], 600);
  await ev(() => window.__melimos.game.build.cancel());
  const fire = await ev(([x, y]) => { const g = window.__melimos.game, s = g.world.structAt(x, y); return { built: s && s.key, wood: g.player.inv.count('wood'), stone: g.player.inv.count('stone'), goals: [...(g.sys.people.done || [])] }; }, spot);
  await shot('25-campfire');
  // a surface ore deposit by hand with a stone pickaxe
  const oreAt = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player; g.giveItem('pick_stone', 1);
    for (let r = 1; r < 40; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (Math.max(Math.abs(x), Math.abs(y)) !== r) continue;
      const tx = Math.floor(p.x) + x, ty = Math.floor(p.y) + y;
      if (w.ore(tx, ty) && w.ore(tx, ty) !== 5 && !w.obj(tx, ty) && !w.block(tx, ty) && !w.structAt(tx, ty)) { p.x = tx + 0.5; p.y = ty + 2.5; g.camera.follow(p.x, p.y, 0, true); return [tx, ty, w.ore(tx, ty), w.get('oreAmt', tx, ty)]; }
    }
    return null;
  });
  let ore = null;
  if (oreAt) {
    await page.waitForTimeout(300);
    const items0 = await ev(() => [...window.__melimos.game.player.inv.totals()].reduce((a, [, n]) => a + n, 0));
    await hold(null); await clickTile(oreAt[0], oreAt[1], 6000);
    ore = await ev(([x, y, id, amt0, items0]) => { const g = window.__melimos.game, w = g.world; return { ore: id, amt0, amt1: w.get('oreAmt', x, y), gained: [...g.player.inv.totals()].reduce((a, [, n]) => a + n, 0) - items0, hint: g.controller.hover && g.controller.hover.res ? g.controller.hover.res.info.label : null }; }, [...oreAt, items0]);
  }
  await ev((h) => { const g = window.__melimos.game; g.difficulty.hostiles = h; g.player.invulnerable = false; }, hostiles0);
  console.log('start', JSON.stringify({ wood, stone, fiber, axe, buildCards: cards, fire, ore }));
  if (moved && moved.from) await ev((xy) => { const g = window.__melimos.game, p = g.player; p.x = xy[0] + 0.5; p.y = xy[1] + 0.5; g.camera.follow(p.x, p.y, 0, true); }, moved.from);
}
if (steps.includes('life')) {
  // A longer stretch of ordinary play, driven by real clicks on tiles: farming, sleeping, a raid,
  // fainting, then save -> quit -> load and a full page reload, comparing the world before and after.
  const setup = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    w.t = (8 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840 + 840; p.hp = p.maxHp; p.invulnerable = true;
    g.ui.closeAll && g.ui.closeAll();
    const X = Math.floor(p.x), Y = Math.floor(p.y);
    for (let y = Y - 4; y <= Y + 4; y++) for (let x = X - 5; x <= X + 5; x++) { const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setObj(x, y, 0); w.set('block', x, y, 0); w.setGround(x, y, 1); }
    w.setGround(X - 2, Y, 8);                       // a puddle of shallow water to fill the can
    p.x = X + 0.5; p.y = Y + 0.5; g.camera.follow(p.x, p.y, 0, true);
    p.inv.slots.fill(null); p.inv.changed();
    for (const [id, n] of [['hoe', 1], ['seed_potato', 3], ['watering_can', 1], ['bed', 1], ['outpost_flag', 1], ['bread', 5]]) if (n) g.giveItem(id, n);
    return { X, Y, ground: w.ground(X + 1, Y), slots: p.inv.slots.slice(0, 6).map((s) => s && s.id) };
  });
  const { X, Y } = setup;
  await hold('hoe'); await clickTile(X + 1, Y, 1800);
  const tilled = await ev(([x, y]) => window.__melimos.game.world.ground(x, y), [X + 1, Y]);
  await hold('seed_potato'); await clickTile(X + 1, Y, 1000);
  await hold('watering_can'); await clickTile(X - 2, Y, 1200); await clickTile(X + 1, Y, 1200);
  const farm1 = await ev(([x, y]) => { const w = window.__melimos.game.world; return { ground: w.ground(x, y), obj: w.obj(x, y), od: w.odata(x, y), can: JSON.stringify((window.__melimos.game.player.inv.slots.find((s) => s && s.id === 'watering_can') || {}).d || null) }; }, [X + 1, Y]);
  // let the crop grow: the terrain system's own hourly tick, 70 game hours
  const grown = await ev(([x, y]) => { const g = window.__melimos.game, w = g.world; let h = 0; for (; h < 90 && (w.odata(x, y) & 7) < 4; h++) g.sys.terrain._hour(g); return { hours: h, stage: w.odata(x, y) & 7 }; }, [X + 1, Y]);
  await hold(null);
  const potatoes0 = await ev(() => window.__melimos.game.player.inv.count('potato'));
  await clickTile(X + 1, Y, 1600);
  const harvest = await ev(([x, y]) => { const g = window.__melimos.game, w = g.world; return { potatoes: g.player.inv.count('potato'), seeds: g.player.inv.count('seed_potato'), obj: w.obj(x, y), drops: w.entities.filter((e) => e.kind === 'drop').map((e) => e.item && e.item.id).join(',') }; }, [X + 1, Y]);
  console.log('farm', JSON.stringify({ tilled, ...farm1, grown, potatoes0, harvest }));
  await shot('18-farm');
  // build: flag and bed placed by clicking with them held
  await hold('outpost_flag'); await clickTile(X + 3, Y - 2, 700);
  await hold('bed'); await clickTile(X + 3, Y + 1, 700);
  await ev(() => window.__melimos.game.build.cancel());
  const built = await ev(([x, y]) => { const w = window.__melimos.game.world; const f = w.structAt(x + 3, y - 2), b = w.structAt(x + 3, y + 1); return { flag: f && f.key, bed: b && b.key }; }, [X, Y]);
  // sleep at night in the bed
  await ev(() => { const g = window.__melimos.game, w = g.world; w.t = Math.floor((w.t + 7 * 35) / 840) * 840 + (22.5 - 7) * 35; for (const e of w.entities) if (e.kind === 'mob') e.removed = true; });
  await hold(null);
  const d0 = await ev(() => window.__melimos.game.world.day);
  await clickTile(X + 3, Y + 1, 200);
  for (let i = 0; i < 20 && !(await ev(() => window.__melimos.game.player.sleeping)); i++) await page.waitForTimeout(200);
  const slept = await ev(() => window.__melimos.game.player.sleeping);
  for (let i = 0; i < 30; i++) { if (!(await ev(() => window.__melimos.game.player.sleeping))) break; await page.waitForTimeout(500); }
  const sleep = await ev(() => { const g = window.__melimos.game, w = g.world, p = g.player; return { hour: +w.hour.toFixed(1), day: w.day, bed: !!p.bed, energy: Math.round(p.stats.energy), timeScale: g.timeScale }; });
  console.log('sleep', JSON.stringify({ built, slept, d0, ...sleep }));
  await shot('19-morning');
  // a raid on the outpost, with a gun turret by the flag
  const raid0 = await ev(([x, y]) => {
    const g = window.__melimos.game, w = g.world, C = g.sys.creatures;
    const tur = w.addStructure('turret_gun', x + 5, y - 2, 0); tur.ins.add('bullet', 40);
    // raids go for your first outpost: keep only this one (earlier steps may have placed another)
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag' && !(s.x === x + 3 && s.y === y - 2)) w.removeStructure(s);
    C.raid.next = w.day; C.raid.warned = false; C.raid.active = false;
    w.t = Math.floor((w.t + 7 * 35) / 840) * 840 + (17.5 - 7) * 35;
    return { next: C.raid.next, flag: !!C._flag() };
  }, [X, Y]);
  await page.waitForTimeout(800);
  const warned = await ev(() => window.__melimos.game.sys.creatures.raid.warned);
  await ev(() => { const w = window.__melimos.game.world; w.t += (21.7 - 17.5) * 35; });
  await page.waitForTimeout(800);
  const raid1 = await ev(() => { const g = window.__melimos.game, w = g.world; const r = w.entities.filter((e) => e.kind === 'mob' && e.raid && !e.removed); return { active: g.sys.creatures.raid.active, raiders: r.length, near: r.map((e) => Math.round(Math.hypot(e.x - g.player.x, e.y - g.player.y))) }; });
  await page.waitForTimeout(6000);
  const raid2 = await ev(() => { const g = window.__melimos.game, w = g.world; const r = w.entities.filter((e) => e.kind === 'mob' && e.raid && !e.removed); const tur = [...w.structs.values()].find((s) => s.key === 'turret_gun'); return { raiders: r.length, toTurret: r.map((e) => Math.round(Math.hypot(e.x - tur.x - 0.5, e.y - tur.y - 0.5))), bullets: tur ? tur.ins.count('bullet') : -1, killed: g.stats.killed || 0 }; });
  await shot('20-raid');
  await ev(() => { const w = window.__melimos.game.world; w.t = Math.floor((w.t + 7 * 35) / 840) * 840 + 840 + (5.2 - 7) * 35; });
  await page.waitForTimeout(800);
  const raid3 = await ev(() => { const g = window.__melimos.game, w = g.world; return { active: g.sys.creatures.raid.active, left: w.entities.filter((e) => e.kind === 'mob' && e.raid && !e.removed).length, next: g.sys.creatures.raid.next, day: w.day }; });
  console.log('raid', JSON.stringify({ raid0, warned, raid1, raid2, raid3 }));
  // fainting and waking up in bed
  await ev(() => { const g = window.__melimos.game, p = g.player; p.invulnerable = false; g.hurt(p, 9999, null); });
  await page.waitForTimeout(1500);
  const dead = await ev(() => { const g = window.__melimos.game; return { dead: g.player.dead, panel: g.ui.isOpen('dead'), paused: [...g.pauseReasons] }; });
  await shot('21-fainted');
  await page.locator('.panel .row.end .btn.primary').last().click(); await page.waitForTimeout(800);
  const woke = await ev(([x, y]) => { const g = window.__melimos.game, p = g.player; return { dead: p.dead, hp: Math.round(p.hp), atBed: Math.hypot(p.x - (x + 3.5), p.y - (y + 3.5)) < 2.5, paused: [...g.pauseReasons], inv: p.inv.slots.filter(Boolean).length, bags: g.world.entities.filter((e) => e.isBag).length }; }, [X, Y]);
  console.log('faint', JSON.stringify({ dead, woke }));
  // save -> quit to title -> load, then a full page reload, comparing the world each time
  const snap = () => ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    const near = w.structsIn(Math.floor(p.x) - 24, Math.floor(p.y) - 24, Math.floor(p.x) + 24, Math.floor(p.y) + 24).map((s) => s.key).sort().join(',');
    const inv = [...p.inv.totals()].sort().map(([k, n]) => k + 'x' + n).join(',');
    return { id: g.worldId, x: +p.x.toFixed(1), y: +p.y.toFixed(1), hp: Math.round(p.hp), day: w.day, hour: Math.round(w.hour), inv, near, unlocks: g.unlocks.size, bed: !!p.bed, raidNext: g.sys.creatures.raid.next, goals: (g.sys.people.done || []).length, kind: window.__melimos.app.saves.kind };
  });
  const before = await snap();
  await ev(() => window.__melimos.app.quitToTitle());
  await page.waitForTimeout(1200);
  await ev((id) => window.__melimos.app.play(id), before.id);
  await page.waitForFunction(() => window.__melimos.game.running, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const after = await snap();
  await ev(() => window.__melimos.game.saveNow('reload-test'));
  await page.reload();
  await page.waitForSelector('.screen:not(.hidden) .btn', { timeout: 30000 });
  const listed = await ev(async (id) => (await window.__melimos.app.saves.listWorlds()).some((w) => w.id === id), before.id);
  await ev((id) => window.__melimos.app.play(id), before.id);
  await page.waitForFunction(() => window.__melimos && window.__melimos.game.running, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const reloaded = await snap();
  const diff = (a, b) => Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`);
  console.log('roundtrip', JSON.stringify({ kind: before.kind, listed, quitLoad: diff(before, after), pageReload: diff(before, reloaded), structsNear: before.near.split(',').length }));
  await shot('22-reloaded');
}
if (steps.includes('pay')) {
  // Everything that uses up an item to work: each must take exactly what it needs, and refuse when there is none.
  await ev(() => { const g = window.__melimos.game, w = g.world, p = g.player; g.difficulty.hostiles = false; for (const e of w.entities) if (e.kind === 'mob') e.removed = true; p.invulnerable = true; p.hp = p.maxHp; w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; });
  const field = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    const X = Math.floor(p.x) + 6, Y = Math.floor(p.y) - 12;
    for (let y = Y - 10; y <= Y + 10; y++) for (let x = X - 14; x <= X + 12; x++) { const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setObj(x, y, 0); w.set('block', x, y, 0); w.setOre(x, y, 0, 0); }
    return [X, Y];
  });
  const [X, Y] = field;
  // ranged weapons, picked on the hotbar with the number keys: a crossbow spends one bolt a shot,
  // the arc lance one cell per 25 shots, and neither fires with nothing to shoot
  const ranged = {};
  for (const [wpn, ammo, n] of [['crossbow', 'bolt', 3], ['arc_lance', 'power_cell', 1]]) {
    await ev(([wpn, ammo, n]) => {
      const g = window.__melimos.game, p = g.player;
      p.inv.remove(ammo, 999); if (!p.inv.count(wpn)) g.giveItem(wpn, 1); g.giveItem(ammo, n);
      const i = p.inv.slots.findIndex((s) => s && s.id === wpn);
      if (i >= 10) { const a = p.inv.slots[9], b = p.inv.slots[i]; p.inv.set(9, b); p.inv.set(i, a); } // onto the hotbar
    }, [wpn, ammo, n]);
    await hold(wpn);
    ranged[wpn] = await ev(([wpn, ammo]) => {
      const g = window.__melimos.game, p = g.player, C = g.sys.creatures, w = g.world;
      const shots = () => w.entities.filter((e) => e.kind === 'proj' && e.owner === p && !e.removed).length;
      if (!p.held || p.held.id !== wpn) return { held: p.held && p.held.id };
      if (wpn === 'arc_lance') p.held.d = { shots: 0 };
      const s0 = shots(); C.playerAttack({ x: p.x + 4, y: p.y });
      const out = { fired: shots() - s0, ammoLeft: p.inv.count(ammo), shotsLeft: p.held.d && p.held.d.shots };
      if (wpn === 'crossbow') { p.inv.remove('bolt', 99); const s1 = shots(); C.playerAttack({ x: p.x + 4, y: p.y }); out.firedEmpty = shots() - s1; }
      return out;
    }, [wpn, ammo]);
  }
  // the rover: park it by clicking with it held
  await ev(() => { const g = window.__melimos.game; g.giveItem('rover', 1); });
  await hold('rover');
  const rov0 = await ev(() => window.__melimos.game.sys.vehicles.rovers.length);
  const [px, py] = await ev(() => [Math.floor(window.__melimos.game.player.x), Math.floor(window.__melimos.game.player.y)]);
  await ev(([x, y]) => { const w = window.__melimos.game.world; for (let dx = 1; dx <= 3; dx++) for (let dy = -1; dy <= 1; dy++) w.setObj(x + dx, y + dy, 0); }, [px, py]);   // room to park
  await clickTile(px + 2, py, 700);
  const rover = await ev((r0) => { const g = window.__melimos.game; return { parked: g.sys.vehicles.rovers.length - r0, inBag: g.player.inv.count('rover') }; }, rov0);
  await hold(null);
  // a blueprint teaches one thing; selling pays scrip
  const paper = await ev(() => {
    const g = window.__melimos.game, p = g.player, R = g.sys.research, P = g.sys.people;
    g.giveItem('blueprint', 1); const before = new Set(g.unlocks);
    const used = R.useBlueprint();
    const id = ['scrap', 'iron_plate', 'cloth', 'rope'].find((k) => P.sellPrice(k) > 0);
    p.inv.remove(id, 999); g.giveItem(id, 4); const sc0 = p.inv.count('scrip');
    const sold = P.sell(id, 3);
    return { used, learned: [...g.unlocks].filter((k) => !before.has(k)).length, blueprints: p.inv.count('blueprint'), sold, item: id, left: p.inv.count(id), scrip: p.inv.count('scrip') - sc0, price: P.sellPrice(id) * 3 };
  });
  // the bloom emitter and the Terraformer on four generators: one fertilizer / one bio-gel each, not one a frame
  const green0 = await ev(([X, Y]) => {
    const g = window.__melimos.game, w = g.world;
    const tf = w.addStructure('terraformer', X, Y, 0); tf.ins.add('bio_gel', 5);
    for (const [dx, dy] of [[5, 0], [5, 2], [7, 0], [7, 2]]) w.addStructure('burner_generator', X + dx, Y + dy, 0).fuel.add('coal', 20);
    const bl = w.addStructure('bloom_emitter', X + 5, Y + 4, 0); bl.ins.add('fertilizer', 5);
    return true;
  }, [X, Y]);
  await page.waitForTimeout(4000);
  const green = await ev(([X, Y]) => {
    const g = window.__melimos.game, w = g.world, tf = w.structAt(X, Y), bl = w.structAt(X + 5, Y + 4);
    return { terraformer: { working: tf.working, power: +tf.power.toFixed(2), gelLeft: tf.ins.count('bio_gel'), r: +(tf.st.r || 0).toFixed(2) }, bloom: { working: bl.working, fertLeft: bl.ins.count('fertilizer') } };
  }, [X, Y]);
  // a gun turret with 20 bullets against three raiders in the open: 4 hits each, 2 shots a bullet
  const tur = await ev(async ([X, Y]) => {
    const g = window.__melimos.game, w = g.world;
    const tx = X - 6, ty = Y + 7;
    // open ground between them, and settlers out of the way (raiders go for whoever they meet)
    for (let yy = ty - 5; yy <= ty + 5; yy++) for (let xx = tx - 9; xx <= tx + 1; xx++) { w.setObj(xx, yy, 0); w.setBlock(xx, yy, 0); const s0 = w.structAt(xx, yy); if (s0) w.removeStructure(s0); }
    for (const st of g.sys.people.settlers) { st.x = X + 30; st.y = Y - 20; st.path = null; }
    const t = w.addStructure('turret_gun', tx, ty, 0); t.ins.add('bullet', 20);
    const made = [];
    for (let i = 0; i < 3; i++) { const m = w.entityFactory({ t: 'raider', x: tx - 7, y: ty - 3 + i * 3 }); m.persistent = false; m.raid = { x: tx + 0.5, y: ty + 0.5 }; w.addEntity(m); made.push(m); }
    const t0 = performance.now();
    while (performance.now() - t0 < 12000 && !made.every((m) => m.dead || m.removed)) await new Promise((r) => setTimeout(r, 100));
    return { killed: made.filter((m) => m.dead || m.removed).length, bulletsUsed: 20 - t.ins.count('bullet'), seconds: +((performance.now() - t0) / 1000).toFixed(1) };
  }, [X, Y]);
  await shot('23-pay');
  const ok = {
    crossbow: ranged.crossbow.fired === 1 && ranged.crossbow.ammoLeft === 2 && ranged.crossbow.firedEmpty === 0,
    arcLance: ranged.arc_lance.fired === 1 && ranged.arc_lance.ammoLeft === 0 && ranged.arc_lance.shotsLeft === 24,
    rover: rover.parked === 1 && rover.inBag === 0,
    blueprint: paper.used === true && paper.learned >= 1 && paper.blueprints === 0,
    sell: paper.sold === true && paper.left === 1 && paper.scrip === paper.price,
    terraformer: green.terraformer.working && green.terraformer.gelLeft === 4,
    bloom: green.bloom.working && green.bloom.fertLeft >= 3,
    turret: tur.killed === 3 && tur.bulletsUsed <= 9,
  };
  console.log('pay', JSON.stringify({ ranged, rover, paper, green, turret: tur }));
  console.log('pay checks', JSON.stringify(ok), Object.values(ok).every(Boolean) ? 'ALL OK' : 'PAY FAIL');
}
if (steps.includes('fuel')) {
  // Fuel through the windows with the real mouse: a campfire (its "Add 5 wood" button, its empty
  // slot, lighting), a smelter (shift-click sends coal to the fuel and ore to the input, bread
  // nowhere), a gun turret (only bullets go in) and the rover's fuel button.
  // Prints `fuel checks ... ALL OK` or `FUEL FAIL`.
  const fu = {};
  const spot = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, V = g.sys.vehicles;
    g.ui.closeAll(); p.invulnerable = true; if (V.riding) V.getOut();
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const clear = (x0, y0) => { for (let x = x0; x < x0 + 12; x++) for (let y = y0; y < y0 + 7; y++) if (w.isWater(x, y) || w.block(x, y) || w.structAt(x, y)) return false; return true; };
    for (let r = 0; r < 24; r += 3) for (let a = 0; a < 8; a++) {
      const x0 = Math.floor(p.x) + Math.round(Math.cos(a * Math.PI / 4) * r), y0 = Math.floor(p.y) - 3 + Math.round(Math.sin(a * Math.PI / 4) * r);
      if (!clear(x0, y0)) continue;
      for (let x = x0; x < x0 + 12; x++) for (let y = y0; y < y0 + 7; y++) w.setObj(x, y, 0);
      p.x = x0 + 1.5; p.y = y0 + 3.5; g.camera.follow(p.x, p.y, 0, true);
      for (let i = 0; i < p.inv.size; i++) p.inv.slots[i] = null;
      p.inv.changed();
      g.giveItem('wood', 12); g.giveItem('coal', 4); g.giveItem('iron_ore', 3); g.giveItem('bread', 2); g.giveItem('bullet', 30);
      const fire = w.addStructure('campfire', x0 + 4, y0 + 3, 0);
      return { x0, y0, fire: [fire.x, fire.y] };
    }
    return null;
  });
  if (!spot) console.log('fuel checks FUEL FAIL: no clear spot');
  else {
    await page.waitForTimeout(400);
    const fire = () => ev(([x, y]) => { const g = window.__melimos.game, s = g.world.structAt(x, y); return { lit: !!s.working && s.st.burn > 0, inFire: s.fuel.count('wood'), bag: g.player.inv.count('wood') }; }, spot.fire);
    await clickTile(spot.fire[0], spot.fire[1], 1500);   // walk over; the click opens its window
    fu.opened = (await ev(() => { const t = document.querySelector('.panel .panel-title'); return t ? t.textContent : ''; })) === 'Campfire';
    fu.label = (await page.locator('.panel button.primary', { hasText: 'Add' }).first().textContent()).trim();
    await shot('30-campfire-window');
    await page.locator('.panel button.primary', { hasText: 'Add' }).first().click(); await page.waitForTimeout(200);
    const a = await fire();
    fu.status = await ev(() => [...document.querySelectorAll('.panel .dim')].map((e) => e.textContent).find((t) => /Burning|Out\./.test(t)) || '');
    fu.button = a.lit && a.inFire === 4 && a.bag === 7 && /^Burning/.test(fu.status);
    const slot = page.locator('.panel .slot').first();
    await slot.click({ modifiers: ['Shift'] }); await page.waitForTimeout(150);    // the wood goes back to the bag
    const b = await fire();
    await slot.click(); await page.waitForTimeout(150);                            // an empty fuel slot: adds fuel
    const c = await fire();
    fu.slot = b.inFire === 0 && b.bag === 11 && c.inFire === 5 && c.bag === 6 && c.lit;
    await shot('31-campfire-lit');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const shiftBag = async (id) => {
      const i = await ev((id) => window.__melimos.game.player.inv.find(id), id);
      if (i < 0) return false;
      await page.locator('.panel .grid').last().locator('.slot').nth(i).click({ modifiers: ['Shift'] }); await page.waitForTimeout(150);
      return true;
    };
    const sm = await ev(([x0, y0]) => { const g = window.__melimos.game, s = g.world.addStructure('smelter', x0 + 7, y0 + 1, 0); g.openStruct(s); return [s.x, s.y]; }, [spot.x0, spot.y0]);
    await page.waitForTimeout(300);
    await shiftBag('coal'); await shiftBag('iron_ore'); await shiftBag('bread');
    const d = await ev(([x, y]) => { const g = window.__melimos.game, s = g.world.structAt(x, y), p = g.player; return { fuel: s.fuel.count('coal'), insCoal: s.ins.count('coal'), ore: s.ins.count('iron_ore'), bread: s.ins.count('bread'), bagBread: p.inv.count('bread') }; }, sm);
    fu.smelter = d.fuel === 4 && d.insCoal === 0 && d.ore === 3 && d.bread === 0 && d.bagBread === 2;
    await shot('32-smelter-window');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const tu = await ev(([x0, y0]) => { const g = window.__melimos.game, s = g.world.addStructure('turret_gun', x0 + 10, y0 + 5, 0); g.openStruct(s); return [s.x, s.y]; }, [spot.x0, spot.y0]);
    await page.waitForTimeout(300);
    await shiftBag('wood'); await shiftBag('bullet');
    const e2 = await ev(([x, y]) => { const g = window.__melimos.game, s = g.world.structAt(x, y); return { bullets: s.ins.count('bullet'), wood: s.ins.count('wood'), bag: g.player.inv.count('wood') }; }, tu);
    fu.turret = e2.bullets === 30 && e2.wood === 0 && e2.bag === 6;
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await ev(([x0, y0]) => { const g = window.__melimos.game, w = g.world, V = g.sys.vehicles; const v = w.entityFactory({ t: 'rover', x: x0 + 2.5, y: y0 + 5.5 }); w.addEntity(v); V.rovers.push(v); g.ui.open(V.panel(v)); }, [spot.x0, spot.y0]);
    await page.waitForTimeout(300);
    await page.locator('.panel button.primary', { hasText: 'Add' }).first().click(); await page.waitForTimeout(200);
    const r = await ev(() => { const g = window.__melimos.game, V = g.sys.vehicles, v = V.rovers[V.rovers.length - 1]; return { fuel: v.fuel.count('wood'), bag: g.player.inv.count('wood'), text: document.querySelector('.panel') ? document.querySelector('.panel').textContent.includes('tiles of driving') : false }; });
    fu.rover = r.fuel === 5 && r.bag === 1 && r.text;
    await shot('33-rover-fuel');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const ok = Object.values(fu).filter((v) => typeof v === 'boolean');
    console.log('fuel checks', JSON.stringify(fu), ok.every(Boolean) ? 'ALL OK' : 'FUEL FAIL');
  }
}
if (steps.includes('storage')) {
  // Crafting and building with the materials in a crate beside the player and none in the bag: the
  // craft menu (C) makes a campfire, the build menu (B) places a workbench, and from 15 tiles away the
  // crate no longer counts. Prints `storage checks ... ALL OK` or `STORAGE FAIL`.
  const st = {};
  const spot = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, V = g.sys.vehicles;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true; if (V.riding) V.getOut();
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const clear = (x0, y0) => { for (let x = x0; x < x0 + 12; x++) for (let y = y0; y < y0 + 7; y++) if (w.isWater(x, y) || w.block(x, y) || w.structAt(x, y)) return false; return true; };
    const crafting = (x0, y0) => { for (let x = x0 - 8; x < x0 + 20; x++) for (let y = y0 - 8; y < y0 + 15; y++) { const s = w.structAt(x, y); if (s && (s.inv || s.def.station)) return true; } return false; };
    for (let r = 0; r < 40; r += 3) for (let a = 0; a < 8; a++) {
      const x0 = Math.floor(p.x) + Math.round(Math.cos(a * Math.PI / 4) * r), y0 = Math.floor(p.y) - 3 + Math.round(Math.sin(a * Math.PI / 4) * r);
      if (!clear(x0, y0) || crafting(x0, y0)) continue;
      for (let x = x0; x < x0 + 12; x++) for (let y = y0; y < y0 + 7; y++) w.setObj(x, y, 0);
      p.x = x0 + 4.5; p.y = y0 + 3.5; g.camera.follow(p.x, p.y, 0, true);
      for (let i = 0; i < p.inv.size; i++) p.inv.slots[i] = null;
      p.inv.changed();
      const box = w.addStructure('crate_small', x0 + 2, y0 + 3, 0);
      box.inv.add('wood', 30); box.inv.add('stone', 20);
      return { x0, y0, box: [box.x, box.y] };
    }
    return null;
  });
  if (!spot) console.log('storage checks STORAGE FAIL: no clear spot');
  else {
    await page.waitForTimeout(400);
    const now = () => ev(([x, y]) => { const g = window.__melimos.game, s = g.world.structAt(x, y), p = g.player; return { wood: s.inv.count('wood'), stone: s.inv.count('stone'), bagWood: p.inv.count('wood'), campfire: p.inv.count('campfire') }; }, spot.box);
    await page.keyboard.press('KeyC'); await page.waitForTimeout(400);
    st.note = await ev(() => [...document.querySelectorAll('.panel .dim')].map((e) => e.textContent).find((t) => /container/.test(t)) || '');
    await page.locator('.panel input.text').first().fill('campfire'); await page.waitForTimeout(300);
    await shot('34-craft-from-crate');
    if (await page.locator('.panel .card:not(.off) .btn.small').count()) {
      await page.locator('.panel .card:not(.off) .btn.small').first().click();
      for (let i = 0; i < 20 && !(await now()).campfire; i++) await page.waitForTimeout(200);
    }
    const a = await now();
    st.crafted = a.campfire === 1 && a.wood === 26 && a.stone === 15 && a.bagWood === 0;
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    // the build menu: a workbench (8 wood, 4 stone) from the crate
    await page.keyboard.press('KeyB'); await page.waitForTimeout(400);
    st.buildNote = await ev(() => [...document.querySelectorAll('.panel .dim')].map((e) => e.textContent).find((t) => /container/.test(t)) || '');
    const wbCard = await ev(() => { const c = [...document.querySelectorAll('.panel .card')].find((c) => /^Workbench/.test(c.textContent)); if (!c) return null; const off = c.classList.contains('off'); c.click(); return { off }; });
    await page.waitForTimeout(300);
    await clickTile(spot.x0 + 7, spot.y0 + 2, 600);
    await ev(() => window.__melimos.game.build.cancel());
    const b = await now();
    st.built = !!wbCard && !wbCard.off && (await ev(([x, y]) => { const s = window.__melimos.game.world.structAt(x, y); return s ? s.key : null; }, [spot.x0 + 7, spot.y0 + 2])) === 'workbench' && b.wood === 18 && b.stone === 11;
    await shot('35-built-from-crate');
    // 15 tiles away the crate is out of reach: nothing to craft a campfire with
    await ev(() => { const g = window.__melimos.game, p = g.player; p.x += 15; g.camera.follow(p.x, p.y, 0, true); });
    await page.waitForTimeout(300);
    st.away = await ev(() => { const g = window.__melimos.game, cr = g.crafting; return cr.count('wood') === 0 && cr.nearStorage().length === 0; });
    await ev(() => { const g = window.__melimos.game, p = g.player; p.x -= 15; g.camera.follow(p.x, p.y, 0, true); });
    const ok = Object.values(st).filter((v) => typeof v === 'boolean');
    console.log('storage checks', JSON.stringify(st), ok.every(Boolean) && /container/.test(st.note) && /container/.test(st.buildNote) ? 'ALL OK' : 'STORAGE FAIL');
  }
}
if (steps.includes('doors')) {
  // A walled room with a door and a bed: at bedtime a settler outside walks in through the door
  // (no teleport through the wall), and a click inside walks the player in through it too.
  // Prints `doors checks ... ALL OK` or `DOORS FAIL`.
  const dr = {};
  const room = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
    for (const st of P.settlers) st.removed = true;
    P.settlers = [];
    const clear = (x0, y0) => { for (let x = x0; x < x0 + 16; x++) for (let y = y0; y < y0 + 14; y++) if (w.isWater(x, y) || w.block(x, y) || w.structAt(x, y)) return false; return true; };
    for (let r = 0; r < 40; r += 3) for (let a = 0; a < 8; a++) {
      const x0 = Math.floor(p.x) + Math.round(Math.cos(a * Math.PI / 4) * r), y0 = Math.floor(p.y) - 6 + Math.round(Math.sin(a * Math.PI / 4) * r);
      if (!clear(x0, y0)) continue;
      for (let x = x0; x < x0 + 16; x++) for (let y = y0; y < y0 + 14; y++) { w.setObj(x, y, 0); w.setFloor(x, y, 0); }
      const rx = x0 + 5, ry = y0 + 3;   // the room: 5x5 walls, door in the middle of the bottom wall
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i === 0 || j === 0 || i === 4 || j === 4) w.setBlock(rx + i, ry + j, i === 2 && j === 4 ? 27 : 20);
      const bed = w.addStructure('bed', rx + 1, ry + 1, 0);
      w.addStructure('outpost_flag', x0 + 2, y0 + 10, 0);
      const st = w.entityFactory({ t: 'settler', x: x0 + 12.5, y: y0 + 11.5, joined: true });
      st.joined = true; st.global = true; st.alwaysActive = true; st.job = 'rest'; st.bedId = bed.id;   // the bed in the room (others may be left from earlier steps)
      w.addEntity(st); P.settlers.push(st);
      p.x = x0 + 2.5; p.y = y0 + 12.5; g.camera.follow(p.x, p.y, 0, true);
      w.t = (21.7 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;   // bedtime
      return { rx, ry, door: [rx + 2, ry + 4], bed: [bed.x, bed.y], name: st.name };
    }
    return null;
  });
  if (!room) console.log('doors checks DOORS FAIL: no clear spot');
  else {
    let jump = 0, opened = false, inBed = false, last = null;
    for (let i = 0; i < 150 && !inBed; i++) {
      await page.waitForTimeout(200);
      const s = await ev((d) => { const g = window.__melimos.game, st = g.sys.people.settlers[0]; return { x: st.x, y: st.y, inBed: st.inBed, doing: st.doing, open: g.world.doorOpen(d[0], d[1]) }; }, room.door);
      if (last) jump = Math.max(jump, Math.hypot(s.x - last.x, s.y - last.y));
      opened = opened || s.open; inBed = s.inBed; last = s;
    }
    dr.settler = inBed && opened && jump < 1.5;
    dr.settlerInfo = { inBed, opened, jump: +jump.toFixed(2), doing: last && last.doing };
    await shot('36-doors-settler');
    // the player: click a tile inside the room
    // the settler leaves the stage (at noon they would walk out through the door); the door shuts
    await ev(() => { const g = window.__melimos.game, w = g.world, P = g.sys.people; for (const st of P.settlers) st.removed = true; P.settlers = []; w.t = (12 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; });
    await page.waitForTimeout(1500);
    const shut = await ev((d) => !window.__melimos.game.world.doorOpen(d[0], d[1]), room.door);
    await hold(null);
    await clickTile(room.rx + 3, room.ry + 2, 200);
    let inside = false;
    for (let i = 0; i < 40 && !inside; i++) { await page.waitForTimeout(200); inside = await ev((r) => { const p = window.__melimos.game.player; return p.x > r.rx + 1 && p.x < r.rx + 4 && p.y > r.ry + 1 && p.y < r.ry + 4; }, room); }
    dr.player = shut && inside;
    await shot('37-doors-player');
    const ok = Object.values(dr).filter((v) => typeof v === 'boolean');
    console.log('doors checks', JSON.stringify(dr), ok.every(Boolean) ? 'ALL OK' : 'DOORS FAIL');
  }
}
if (steps.includes('power')) {
  // A generator, a pole 6 tiles away, an electric lamp 4 tiles past the pole and an arc smelter by it:
  // both get power, and wires run pole-generator, pole-lamp and pole-smelter. Then a pole held in
  // build mode shows its area. Prints `power checks ... ALL OK` or `POWER FAIL`.
  const pw = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const clear = (x0, y0) => { for (let x = x0; x < x0 + 20; x++) for (let y = y0; y < y0 + 10; y++) if (w.isWater(x, y) || w.block(x, y) || w.structAt(x, y)) return false; return true; };
    for (let r = 0; r < 40; r += 3) for (let a = 0; a < 8; a++) {
      const x0 = Math.floor(p.x) + Math.round(Math.cos(a * Math.PI / 4) * r) - 8, y0 = Math.floor(p.y) - 5 + Math.round(Math.sin(a * Math.PI / 4) * r);
      if (!clear(x0, y0)) continue;
      for (let x = x0; x < x0 + 20; x++) for (let y = y0; y < y0 + 10; y++) w.setObj(x, y, 0);
      const gen = w.addStructure('burner_generator', x0 + 1, y0 + 4, 0); gen.fuel.add('coal', 10);
      const pole = w.addStructure('power_pole', x0 + 8, y0 + 4, 0);
      const lamp = w.addStructure('electric_lamp', x0 + 12, y0 + 4, 0);
      const sm = w.addStructure('electric_smelter', x0 + 7, y0 + 6, 0); sm.ins.add('copper_ore', 6);
      p.x = x0 + 9.5; p.y = y0 + 2.5; g.camera.follow(p.x, p.y, 0, true);
      w.t = (22 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;   // night, so the lamp wants power
      return { gen: gen.id, pole: pole.id, lamp: lamp.id, sm: sm.id, at: [x0, y0] };
    }
    return null;
  });
  if (!pw) console.log('power checks POWER FAIL: no clear spot');
  else {
    await page.waitForTimeout(2500);
    const r = await ev((ids) => {
      const g = window.__melimos.game, w = g.world, F = g.sys.factory, S = (id) => w.structs.get(id);
      const wired = (a, b) => (F.wires || []).some(([x, y]) => (x.id === a && y.id === b) || (x.id === b && y.id === a));
      return { lamp: S(ids.lamp).powered, smelter: S(ids.sm).powered && S(ids.sm).working, poleGen: wired(ids.pole, ids.gen), poleLamp: wired(ids.pole, ids.lamp), poleSmelter: wired(ids.pole, ids.sm), wires: (F.wires || []).length };
    }, pw);
    await shot('38-power-wires');
    // a pole in hand: the build preview shows the area it powers
    await ev(() => { const g = window.__melimos.game; g.giveItem('power_pole', 1); });
    await hold('power_pole');
    const [sx, sy] = await tileXY(pw.at[0] + 14, pw.at[1] + 6); await page.mouse.move(sx, sy); await page.waitForTimeout(400);
    await shot('39-power-placing');
    await hold(null);
    const ok = [r.lamp, r.smelter, r.poleGen, r.poleLamp, r.poleSmelter];
    console.log('power checks', JSON.stringify(r), ok.every(Boolean) ? 'ALL OK' : 'POWER FAIL');
  }
}
if (steps.includes('lab')) {
  // A research terminal holding 9 Salvage data on a tier-2 project (Electric industry, which also needs
  // Circuit data), wired to a fuelled generator. Clicking it opens its own window (once a generic machine
  // window took over and only showed "0% satisfied", which read as "no power"): it says what it needs, how
  // to make it, and that the grid is connected; it stays powered on standby; the generator lists what is
  // on its grid. With Circuit data it researches at full power. Then a machinist brings Circuit data to a
  // terminal full of Salvage data and a crafter makes Circuit data. Prints `lab checks ... ALL OK` or `LAB FAIL`.
  const L = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, R = g.sys.research, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    window.__labWas = { unlocks: [...g.unlocks], cur: R.cur, done: { ...R.done }, settlers: P.settlers.slice() };
    const ok = (x0, y0) => { for (let x = x0; x < x0 + 22; x++) for (let y = y0; y < y0 + 14; y++) if (w.isWater(x, y) || w.block(x, y) || w.structAt(x, y)) return false; return true; };
    for (let r = 0; r < 60; r += 4) for (let a = 0; a < 8; a++) {
      const x0 = Math.floor(p.x) + Math.round(Math.cos(a * Math.PI / 4) * r) - 11, y0 = Math.floor(p.y) - 7 + Math.round(Math.sin(a * Math.PI / 4) * r);
      if (!ok(x0, y0)) continue;
      for (let x = x0; x < x0 + 22; x++) for (let y = y0; y < y0 + 14; y++) { w.setObj(x, y, 0); w.setFloor(x, y, 0); }
      const at = (k, dx, dy) => w.addStructure(k, x0 + dx, y0 + dy, 0);
      const gen = at('burner_generator', 1, 4); gen.fuel.add('coal', 10);
      const pole = at('power_pole', 7, 4), lab = at('research_terminal', 9, 6);
      lab.ins.add('data_red', 9);
      for (const k of ['electricity', 'mechanization', 'fabrication']) { g.unlocks.add(k); R.done[k] = 99; }
      R.cur = 'electric_industry';
      w.t = (9 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840 + 840;   // tomorrow, 09:00
      p.x = x0 + 10; p.y = y0 + 9.6; g.camera.follow(p.x, p.y, 0, true);
      return { x0, y0, gen: gen.id, pole: pole.id, lab: lab.id };
    }
    return null;
  });
  if (!L) console.log('lab checks LAB FAIL: no clear spot');
  else {
    await page.waitForTimeout(1200);
    const lb = {};
    const center = (id) => ev((id) => { const g = window.__melimos.game, s = g.world.structs.get(id), c = g.camera; return [((s.x + s.w / 2) * 16 - c.left) * c.scale / c.dpr, ((s.y + s.h / 2) * 16 - c.top) * c.scale / c.dpr]; }, id);
    const panelText = () => ev(() => { const p = document.querySelector('.panel'); return p ? p.innerText.replace(/\n+/g, ' | ') : ''; });
    const hintText = () => ev(() => { const h = document.querySelector('.hint'); return h && !h.classList.contains('hidden') ? h.textContent : ''; });
    lb.standby = await ev((id) => { const s = window.__melimos.game.world.structs.get(id); return s.powered === true && !s.wantsPower && !s.working; }, L.lab);
    let [sx, sy] = await center(L.lab);
    await page.mouse.move(sx, sy); await page.waitForTimeout(350);
    lb.hint = await hintText();
    await page.mouse.click(sx, sy); await page.waitForTimeout(800);
    lb.labWin = await panelText();
    await shot('39b-lab-window');
    await ev(() => window.__melimos.game.ui.closeAll());
    await ev(([x0, y0]) => { const g = window.__melimos.game, p = g.player; p.x = x0 + 2; p.y = y0 + 7.6; g.camera.follow(p.x, p.y, 0, true); }, [L.x0, L.y0]);
    await page.waitForTimeout(500);
    [sx, sy] = await center(L.gen);
    await page.mouse.move(sx, sy); await page.waitForTimeout(250); await page.mouse.click(sx, sy); await page.waitForTimeout(800);
    lb.genWin = await panelText();
    await ev(() => window.__melimos.game.ui.closeAll());
    // with Circuit data it starts a unit at full power and the generator burns
    await ev((id) => window.__melimos.game.world.structs.get(id).ins.add('data_green', 3), L.lab);
    await page.waitForTimeout(1500);
    lb.run = await ev(([lid, gid]) => { const w = window.__melimos.game.world, s = w.structs.get(lid), gen = w.structs.get(gid); return { unit: s.st.unit, powered: s.powered, power: s.power, gen: gen.working }; }, [L.lab, L.gen]);
    // settlers: the terminal holds Salvage data only; a crate has Circuit data, circuits and grabber arms
    await ev((L) => {
      const g = window.__melimos.game, w = g.world, P = g.sys.people, R = g.sys.research, lab = w.structs.get(L.lab);
      lab.ins.remove('data_green', 99); lab.st.unit = null; lab.st.t = 0; R.done.electric_industry = 0;
      for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
      for (const st of P.settlers) st.removed = true;
      P.settlers = [];
      const at = (k, dx, dy) => w.addStructure(k, L.x0 + dx, L.y0 + dy, 0);
      at('outpost_flag', 13, 3); at('workbench', 15, 6);
      const cr = at('crate_large', 13, 8); cr.inv.add('data_green', 4); cr.inv.add('circuit', 3); cr.inv.add('arm', 3);
      window.__labCrate = cr.id;
      for (const [i, job] of [[0, 'machines'], [1, 'craft']]) {
        at('bed', 16 + i * 2, 1);
        const st = w.entityFactory({ t: 'settler', x: L.x0 + 14.5 + i * 2, y: L.y0 + 11.5, joined: true });
        st.joined = true; st.global = true; st.alwaysActive = true; st.job = job; st.hunger = 90;
        w.addEntity(st); P.settlers.push(st);
      }
      g.timeScale = 30;
    }, L);
    await page.waitForTimeout(9000);
    lb.settlers = await ev((L) => {
      const g = window.__melimos.game, w = g.world, R = g.sys.research, lab = w.structs.get(L.lab), cr = w.structs.get(window.__labCrate);
      g.timeScale = 1;
      return { labGreen: lab.ins.count('data_green'), unit: lab.st.unit, units: R.units('electric_industry'), crateGreen: cr.inv.count('data_green'), circuits: cr.inv.count('circuit'), why: g.sys.people.settlers.map((s) => s.job + ': ' + (s.task ? s.task.label : s.why || '')) };
    }, L);
    await shot('39c-lab-settlers');
    // put things back for the steps after this one
    await ev((L) => {
      const g = window.__melimos.game, w = g.world, P = g.sys.people, R = g.sys.research, was = window.__labWas;
      for (const st of P.settlers) st.removed = true;
      P.settlers = was.settlers;
      for (let x = L.x0; x < L.x0 + 22; x++) for (let y = L.y0; y < L.y0 + 14; y++) { const s = w.structAt(x, y); if (s) w.removeStructure(s); }
      g.unlocks.clear(); for (const k of was.unlocks) g.unlocks.add(k);
      R.cur = was.cur; R.done = was.done;
    }, L);
    const res = {
      standby: lb.standby,
      hint: /needs Circuit data/.test(lb.hint),
      labWindow: /Researching Electric industry/.test(lb.labWin) && /Needs Circuit data/.test(lb.labWin) && /Make Circuit data at a workbench or fabricator/.test(lb.labWin) && /Grid: connected/.test(lb.labWin) && !/satisfied/.test(lb.labWin),
      genWindow: /Ready/.test(lb.genWin) && /On this grid: Research terminal \(needs Circuit data\)/.test(lb.genWin),
      researches: lb.run.unit === 'electric_industry' && lb.run.powered && lb.run.power === 1 && lb.run.gen,
      machinistLoads: lb.settlers.labGreen > 0 || !!lb.settlers.unit || lb.settlers.units > 0,
      crafterMakes: lb.settlers.circuits < 3,
    };
    console.log('lab checks', JSON.stringify({ ...res, hintText: lb.hint, run: lb.run, settlers: lb.settlers }), Object.values(res).every(Boolean) ? 'ALL OK' : 'LAB FAIL');
    if (!Object.values(res).every(Boolean)) console.log('lab windows', JSON.stringify({ lab: lb.labWin.slice(0, 400), gen: lb.genWin.slice(0, 400) }));
  }
}
if (steps.includes('lights')) {
  // Torches and glowcaps go in the ground: hold a torch and click (a standing torch, one torch used),
  // pick it up again (the torch comes back), hold a glowcap and click (it is planted, glowing).
  // Prints `lights checks ... ALL OK` or `LIGHTS FAIL`.
  const lt = {};
  const at = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const x0 = Math.floor(p.x), y0 = Math.floor(p.y);
    for (let x = x0 - 2; x <= x0 + 5; x++) for (let y = y0 - 2; y <= y0 + 3; y++) { w.setObj(x, y, 0); const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setBlock(x, y, 0); if (w.isWater(x, y)) w.setGround(x, y, 1); }
    for (const id of ['torch', 'glowcap']) p.inv.remove(id, 999);
    g.giveItem('torch', 5); g.giveItem('glowcap', 3);
    w.t = (22 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    return [x0, y0];
  });
  await page.waitForTimeout(300);
  const count = (id) => ev((id) => window.__melimos.game.player.inv.count(id), id);
  await hold('torch'); await page.waitForTimeout(200);
  await clickTile(at[0] + 2, at[1], 500);
  const placed = await ev(([x, y]) => { const s = window.__melimos.game.world.structAt(x, y); return s ? s.key : null; }, [at[0] + 2, at[1]]);
  lt.torchPlaced = placed === 'torch_stand' && (await count('torch')) === 4;
  await hold('glowcap'); await page.waitForTimeout(200);
  await clickTile(at[0] + 3, at[1] + 1, 900);
  lt.glowcapPlanted = (await ev(([x, y]) => window.__melimos.game.world.obj(x, y), [at[0] + 3, at[1] + 1])) === 23 && (await count('glowcap')) === 2;
  await hold(null);
  await ev(() => { const g = window.__melimos.game, p = g.player; p.x -= 3; g.camera.follow(p.x, p.y, 0, true); });   // step aside for the picture
  await page.waitForTimeout(600);
  await shot('40-torch-and-glowcap');
  await ev(() => { const g = window.__melimos.game, p = g.player; p.x += 3; g.camera.follow(p.x, p.y, 0, true); });
  await page.waitForTimeout(300);
  // pick-up mode gives the torch back
  await ev(() => window.__melimos.game.build.toggleRemove());
  await clickTile(at[0] + 2, at[1], 500);
  await ev(() => window.__melimos.game.build.cancel());
  lt.torchBack = !(await ev(([x, y]) => !!window.__melimos.game.world.structAt(x, y), [at[0] + 2, at[1]])) && (await count('torch')) === 5;
  console.log('lights checks', JSON.stringify(lt), Object.values(lt).every(Boolean) ? 'ALL OK' : 'LIGHTS FAIL');
}
if (steps.includes('jobs')) {
  // A settlement of eight with one of each working job, run for two game days at 30x: farmers till,
  // sow (seeds from the crates) and water; the cook makes meals and feeds the fire; the woodcutter,
  // miner and hunter bring wood, stone and meat; the crafter makes planks; the machinist fuels and
  // loads a smelter and empties it. Prints `jobs checks ... ALL OK` or `JOBS FAIL`.
  const setup = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob' && e.team !== 'wild') e.removed = true;
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
    for (const st of P.settlers) st.removed = true;
    P.settlers = [];
    const ok = (x0, y0) => { let bad = 0; for (let x = x0; x < x0 + 22; x++) for (let y = y0; y < y0 + 14; y++) if (w.isWater(x, y) || w.block(x, y) || w.structAt(x, y)) bad++; return bad === 0; };
    for (let r = 0; r < 60; r += 4) for (let a = 0; a < 8; a++) {
      const x0 = Math.floor(p.x) + Math.round(Math.cos(a * Math.PI / 4) * r) - 11, y0 = Math.floor(p.y) - 7 + Math.round(Math.sin(a * Math.PI / 4) * r);
      if (!ok(x0, y0)) continue;
      for (let x = x0; x < x0 + 22; x++) for (let y = y0; y < y0 + 8; y++) { w.setObj(x, y, 0); w.setFloor(x, y, 0); }
      const at = (k, dx, dy) => w.addStructure(k, x0 + dx, y0 + dy, 0);
      at('outpost_flag', 10, 3);
      for (let i = 0; i < 10; i++) at('bed', 1 + i * 2, 0);
      const c1 = at('crate_large', 4, 4), c2 = at('crate_large', 7, 4);
      for (const [id, n] of [['seed_potato', 10], ['seed_carrot', 20], ['wood', 60], ['coal', 20], ['potato', 10], ['raw_meat', 4], ['iron_ore', 30], ['bread', 10], ['fiber', 30]]) (c1.inv.canAdd(id, n) ? c1 : c2).inv.add(id, n);
      at('campfire', 13, 4); at('workbench', 15, 5); at('research_terminal', 19, 5);
      const R = g.sys.research; R.cur = 'mechanization'; window.__units0 = R.units('mechanization');
      const sm = at('smelter', 18, 2);
      const jobs = ['farm', 'farm', 'cook', 'wood', 'mine', 'craft', 'machines', 'hunt', 'study', 'guard'];
      for (let i = 0; i < jobs.length; i++) {
        const st = w.entityFactory({ t: 'settler', x: x0 + 3 + i * 2 + 0.5, y: y0 + 6.5, joined: true });
        st.joined = true; st.global = true; st.alwaysActive = true; st.job = jobs[i]; st.hunger = 90;
        w.addEntity(st); P.settlers.push(st);
      }
      // some game for the hunter
      for (let i = 0; i < 3; i++) { const e = w.entityFactory({ t: i ? 'hare' : 'boar', x: x0 + 26 + i * 2, y: y0 + 10 }); e.persistent = false; w.addEntity(e); }
      p.x = x0 + 10.5; p.y = y0 + 9.5; g.camera.follow(p.x, p.y, 0, true);
      w.t = (6.5 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840 + 840;   // tomorrow, 06:30
      const count = () => { const m = new Map(); for (const s of P.storages()) for (const sl of s.inv.slots) if (sl) m.set(sl.id, (m.get(sl.id) || 0) + sl.n); return Object.fromEntries(m); };
      window.__jobsCount = count; window.__jobsEv = { kills: 0, harvests: 0 };
      g.events.on('mobKilled', (m, src) => { if (src && src.kind === 'settler') { window.__jobsEv.kills++; if (src.job === 'hunt' && m.team === 'wild') window.__jobsEv.hunted = (window.__jobsEv.hunted || 0) + 1; } });
      g.events.on('cropHarvested', () => { window.__jobsEv.harvests++; });
      return { x0, y0, sm: sm.id, before: count() };
    }
    return null;
  });
  if (!setup) console.log('jobs checks JOBS FAIL: no clear spot');
  else {
    await ev(() => { window.__melimos.game.timeScale = 30; });
    const samples = []; let nightGuard = null;
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(5000);
      samples.push(await ev(() => { const g = window.__melimos.game; return g.world.hour.toFixed(1) + ' ' + g.sys.people.settlers.map((s) => s.job + ':' + (s.doing || '').slice(0, 40) + (s.job === 'hunt' ? ' why=' + s.why + ' rest=' + Math.round((s.huntRest || 0) - g.world.t) + ' prey=' + (s.prey ? s.prey.type : '-') : '')).join(' | '); }));
      // wildlife does not spawn by day at 30x: keep a little game about, as normal play would
      await ev(([x0, y0]) => { const g = window.__melimos.game, w = g.world; if (w.isNight) return; const n = w.entities.filter((e) => e.kind === 'mob' && !e.dead && !e.removed && e.team === 'wild').length; if (n < 2) { const e = w.entityFactory({ t: Math.random() < 0.5 ? 'hare' : 'buck', x: x0 + 24 + Math.random() * 6, y: y0 + 10 + Math.random() * 4 }); e.persistent = false; w.addEntity(e); } }, [setup.x0, setup.y0]);
      const gd = await ev(() => { const g = window.__melimos.game, h = g.world.hour; if (!(h >= 22 || h < 5)) return null; const s = g.sys.people.settlers.find((x) => x.job === 'guard'); return s ? s.doing || 'idle' : null; });
      if (gd && !nightGuard) nightGuard = gd;
      if (i === 3) await shot('41-jobs-day1');
    }
    await ev(() => { window.__melimos.game.timeScale = 1; });
    const r = await ev(([x0, y0, smId]) => {
      const g = window.__melimos.game, w = g.world, P = g.sys.people;
      let tilled = 0, crops = 0, wet = 0;
      for (let y = y0 - 30; y < y0 + 40; y++) for (let x = x0 - 30; x < x0 + 50; x++) { const gr = w.ground(x, y); if (gr === 18 || gr === 19 || /tilled/.test(String(gr))) {} }
      const G = window.__melimos.game.world;
      return { now: window.__jobsCount(), hunger: P.settlers.map((s) => Math.round(s.hunger)), sm: (() => { const s = w.structs.get(smId); return { fuel: s.fuel.slots.filter(Boolean).map((x) => x.id + x.n), ins: s.ins.slots.filter(Boolean).map((x) => x.id + x.n), outs: s.outs.slots.filter(Boolean).map((x) => x.id + x.n) }; })(), day: w.day, hour: +w.hour.toFixed(1) };
    }, [setup.x0, setup.y0, setup.sm]);
    const field = await ev(([x0, y0]) => {
      const w = window.__melimos.game.world; let tilled = 0, crops = 0, ripe = 0;
      for (let y = y0 - 30; y < y0 + 40; y++) for (let x = x0 - 30; x < x0 + 50; x++) {
        const k = w.ground(x, y); const name = (window.__groundKey || (window.__groundKey = {}))[k];
        const o = w.obj(x, y); if (o >= 40 && o <= 46) { crops++; if ((w.get('odata', x, y) & 7) >= 4) ripe++; }
      }
      return { crops, ripe };
    }, [setup.x0, setup.y0]);
    await shot('42-jobs-day3');
    await page.keyboard.press('KeyK'); await page.waitForTimeout(500);
    await shot('43-jobs-colony');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const b = setup.before, n = r.now, d = (id) => (n[id] || 0) - (b[id] || 0), ev2 = await ev(() => window.__jobsEv);
    const res = {
      farmed: field.crops >= 8, seedsUsed: d('seed_potato') + d('seed_carrot') < -6,
      cooked: (n.baked_potato || 0) + (n.cooked_meat || 0) + (n.jerky || 0) + (n.roast_corn || 0) > 0,
      wood: d('wood') > 0 || (n.plank || 0) > 0, stone: (n.stone || 0) > 0, planks: (n.plank || 0) > 0,
      smelted: (n.iron_plate || 0) > 0, hunted: (ev2.hunted || 0) > 0, harvested: ev2.harvests > 0,   // (wildlife does not spawn by day at 30x: the hunter has what was set out)
      fed: r.hunger.every((h) => h > 25), studied: (await ev(() => { const R = window.__melimos.game.sys.research; return R.units('mechanization') + (R.isDone('mechanization') ? 99 : 0) - window.__units0; })) > 0,
      guardAwake: nightGuard && !/Sleeping/.test(nightGuard),
      skilled: await ev(() => window.__melimos.game.sys.people.settlers.some((s) => s.level() >= 1)),
    };
    console.log('jobs field', JSON.stringify(field), 'smelter', JSON.stringify(r.sm), 'hunger', JSON.stringify(r.hunger), 'at day', r.day, r.hour);
    console.log('jobs stock', JSON.stringify(n), 'events', JSON.stringify(ev2));
    console.log('jobs skills', await ev(() => window.__melimos.game.sys.people.settlers.map((s) => s.job + ':' + s.level() + '(' + (s.xp[s.job] || 0) + ')').join(' ')));
    console.log('jobs doing', samples[samples.length - 1]);
    if (process.env.SMOKE_DEBUG) for (const x of samples) console.log('JD', x.split(' | ').filter((t) => /^hunt/.test(t)).join(''));
    console.log('jobs checks', JSON.stringify(res), Object.values(res).every(Boolean) ? 'ALL OK' : 'JOBS FAIL');
  }
}
if (steps.includes('npcs')) {
  // A traveller turns up while the player is out exploring: the toast says where, a click on them
  // opens their window, and "Invite" makes them join the outpost (it has free beds).
  // Prints `npcs checks ... ALL OK` or `NPCS FAIL`.
  const np = {};
  const at = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    for (const e of w.entities) if (e.kind === 'settler' && !e.joined) e.removed = true;
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
    const x0 = Math.floor(p.x), y0 = Math.floor(p.y);
    w.addStructure('outpost_flag', x0, y0 - 6, 0); w.addStructure('bed', x0 + 2, y0 - 6, 0); w.addStructure('bed', x0 + 4, y0 - 6, 0);
    p.x += 45; g.camera.follow(p.x, p.y, 0, true);
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    return [x0, y0];
  });
  await page.waitForTimeout(1200);
  await ev(() => { const g = window.__melimos.game; for (const e of g.world.entities) if (e.kind === 'settler' && !e.joined) e.removed = true; });
  np.spawned = await ev(() => window.__melimos.game.sys.people._traveller(window.__melimos.game));
  await page.waitForTimeout(300);
  np.toast = await ev(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent).find((t) => /Woodsmoke/.test(t)) || '');
  const who = await ev(() => { const g = window.__melimos.game, p = g.player; const s = g.world.near(p.x, p.y, 40, (e) => e.kind === 'settler' && !e.joined && !e.removed)[0]; if (!s) return null; p.x = s.x - 2.5; p.y = s.y + 0.3; g.camera.follow(p.x, p.y, 0, true); return [Math.floor(s.x), Math.floor(s.y), s.name]; });
  np.found = !!who;
  if (who) {
    await page.waitForTimeout(500);
    await hold(null);
    // click their body, as a player would (the sprite stands above the tile)
    const [bx, by] = await ev((name) => { const g = window.__melimos.game, c = g.camera, s = g.world.near(g.player.x, g.player.y, 10, (e) => e.kind === 'settler' && e.name === name)[0]; return [(s.x * 16 - c.left) * c.scale / c.dpr, ((s.y - 0.55) * 16 - c.top) * c.scale / c.dpr]; }, who[2]);
    await page.mouse.move(bx, by); await page.waitForTimeout(80); await page.mouse.click(bx, by); await page.waitForTimeout(900);
    np.window = await ev(() => window.__melimos.game.ui.isOpen('settler'));
    await shot('44-traveller');
    const inv = page.locator('.panel button', { hasText: 'Invite' });
    if (await inv.count()) { await inv.first().click(); await page.waitForTimeout(400); }
    np.joined = await ev((name) => window.__melimos.game.sys.people.settlers.some((s) => s.name === name && s.joined), who[2]);
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  console.log('npcs checks', JSON.stringify(np), np.spawned && np.toast && np.found && np.window && np.joined ? 'ALL OK' : 'NPCS FAIL');
}
if (steps.includes('builder')) {
  // A builder at a walled outpost: a ghoul cracks one wall and breaks another, and a crate gets
  // damaged; the builder mends the crack, repairs the crate and rebuilds the broken wall with the
  // wall from the crate. Prints `builder checks ... ALL OK` or `BUILDER FAIL`.
  const bt = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
    for (const st of P.settlers) st.removed = true;
    P.settlers = []; P.rebuild = [];
    const x0 = Math.floor(p.x) - 6, y0 = Math.floor(p.y) - 6;
    for (let x = x0; x < x0 + 14; x++) for (let y = y0; y < y0 + 12; y++) { w.setObj(x, y, 0); const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setBlock(x, y, 0); }
    for (let i = 0; i < 9; i++) w.setBlock(x0 + 2 + i, y0 + 1, 20);   // a wall
    w.addStructure('outpost_flag', x0 + 6, y0 + 5, 0); w.addStructure('bed', x0 + 9, y0 + 5, 0);
    const crate = w.addStructure('crate_large', x0 + 2, y0 + 5, 0); crate.inv.add('wall_wood', 2); crate.inv.add('wood', 20);
    const st = w.entityFactory({ t: 'settler', x: x0 + 7.5, y: y0 + 8.5, joined: true });
    st.joined = true; st.global = true; st.alwaysActive = true; st.job = 'build';
    w.addEntity(st); P.settlers.push(st);
    const ghoul = { team: 'hostile', kind: 'mob' };
    g.damageBlock(x0 + 4, y0 + 1, 60, ghoul);           // cracked
    g.damageBlock(x0 + 7, y0 + 1, 999, ghoul);          // broken
    g.damageStruct(crate, 50, ghoul);                   // dented
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    g.timeScale = 6;
    return { x0, y0, crate: crate.id, queued: P.rebuild.length };
  });
  await page.waitForTimeout(12000);
  const b = await ev(([x0, y0, cid]) => {
    const g = window.__melimos.game, w = g.world, c = w.structs.get(cid); g.timeScale = 1;
    return { crack: w.get('bhp', x0 + 4, y0 + 1), rebuilt: w.block(x0 + 7, y0 + 1), crateHp: c ? Math.round(c.hp) + '/' + c.def.hp : null, walls: c ? c.inv.count('wall_wood') : -1, doing: g.sys.people.settlers[0].doing };
  }, [bt.x0, bt.y0, bt.crate]);
  await shot('45-builder');
  const res = { queued: bt.queued === 1, mended: b.crack === 0, rebuilt: b.rebuilt === 20 && b.walls <= 2,   /* (the broken wall's own drop may be hauled into the crate first) */ repaired: /^(\d+)\/\1$/.test(b.crateHp || '') };
  console.log('builder checks', JSON.stringify({ ...res, ...b }), Object.values(res).every(Boolean) ? 'ALL OK' : 'BUILDER FAIL');
}
if (steps.includes('plans')) {
  // Plan mode with the real mouse: B, pick a wooden wall, P, drag a line of five; a crate planned
  // too. The outpost's builder builds them from the wood in a crate. Pick-up mode cancels a plan.
  // Prints `plans checks ... ALL OK` or `PLANS FAIL`.
  const pt = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
    for (const st of P.settlers) st.removed = true;
    P.settlers = []; P.plans = []; P.rebuild = [];
    for (const s of [...w.structs.values()]) if (s.inv && Math.abs(s.x - p.x) < 50 && Math.abs(s.y - p.y) < 50) w.removeStructure(s);   // only our crate pays
    const x0 = Math.floor(p.x) - 6, y0 = Math.floor(p.y) - 5;
    for (let x = x0; x < x0 + 14; x++) for (let y = y0; y < y0 + 11; y++) { w.setObj(x, y, 0); const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setBlock(x, y, 0); w.setFloor(x, y, 0); }
    w.addStructure('outpost_flag', x0 + 1, y0 + 8, 0); w.addStructure('bed', x0 + 12, y0 + 7, 0);
    const crate = w.addStructure('crate_large', x0 + 4, y0 + 8, 0); crate.inv.add('wood', 60);
    const st = w.entityFactory({ t: 'settler', x: x0 + 8.5, y: y0 + 9.5, joined: true });
    st.joined = true; st.global = true; st.alwaysActive = true; st.job = 'build';
    w.addEntity(st); P.settlers.push(st);
    for (let i = 0; i < p.inv.size; i++) p.inv.slots[i] = null;
    p.inv.changed();
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    return { x0, y0, crate: crate.id };
  });
  await page.waitForTimeout(400);
  const pl = {};
  await page.keyboard.press('KeyB'); await page.waitForTimeout(400);
  await page.locator('.panel .tab', { hasText: 'Walls' }).first().click(); await page.waitForTimeout(300);
  await ev(() => { const c = [...document.querySelectorAll('.panel .card')].find((c) => /^Wooden wall/.test(c.textContent)); if (c) c.click(); });
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyP'); await page.waitForTimeout(200);
  const [ax, ay] = await tileXY(pt.x0 + 3, pt.y0 + 3), [bx2, by2] = await tileXY(pt.x0 + 7, pt.y0 + 3);
  await page.mouse.move(ax, ay); await page.waitForTimeout(80); await page.mouse.down(); await page.waitForTimeout(80);
  for (let k = 1; k <= 8; k++) { await page.mouse.move(ax + (bx2 - ax) * k / 8, ay); await page.waitForTimeout(60); }
  await page.mouse.up(); await page.waitForTimeout(200);
  pl.wallPlans = await ev(() => window.__melimos.game.sys.people.plans.filter((p) => p.id === 'wall_wood').length);
  // a crate, planned with a click
  await ev(() => window.__melimos.game.build.select('crate_small'));
  await clickTile(pt.x0 + 9, pt.y0 + 5, 300);
  // one more wall plan, then cancel it in pick-up mode
  await ev(() => window.__melimos.game.build.select('wall_wood'));
  await clickTile(pt.x0 + 3, pt.y0 + 6, 300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  pl.planned = await ev(() => window.__melimos.game.sys.people.plans.length);
  await shot('46-plans');
  await page.keyboard.press('KeyX'); await page.waitForTimeout(150);
  await clickTile(pt.x0 + 3, pt.y0 + 6, 300);
  await page.keyboard.press('KeyX'); await page.waitForTimeout(150);
  pl.cancelled = (await ev(() => window.__melimos.game.sys.people.plans.length)) === pl.planned - 1;
  await ev(() => { window.__melimos.game.timeScale = 6; });
  await page.waitForTimeout(15000);
  const r = await ev(([x0, y0, cid]) => {
    const g = window.__melimos.game, w = g.world; g.timeScale = 1;
    const walls = [3, 4, 5, 6, 7].filter((i) => w.block(x0 + i, y0 + 3) === 20).length;
    const crate2 = w.structAt(x0 + 9, y0 + 5);
    return { walls, crate2: crate2 ? crate2.key : null, left: g.sys.people.plans.length, wood: w.structs.get(cid).inv.count('wood'), doing: g.sys.people.settlers[0].doing };
  }, [pt.x0, pt.y0, pt.crate]);
  await shot('47-plans-built');
  const res = { wallPlans: pl.wallPlans === 5, planned: pl.planned === 7, cancelled: pl.cancelled, built: r.walls === 5 && r.crate2 === 'crate_small' && r.left === 0, paid: r.wood === 60 - 10 - 10 };
  console.log('plans checks', JSON.stringify({ ...res, ...r }), Object.values(res).every(Boolean) ? 'ALL OK' : 'PLANS FAIL');
}
if (steps.includes('mood')) {
  // A settler whose bed has a floor, a proper frame and decor round it, who has eaten varied cooked
  // meals, is happy; the settler window says why, and hovering them names their job and task.
  // Prints `mood checks ... ALL OK` or `MOOD FAIL`.
  const md = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, P = g.sys.people;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    for (const s of [...w.structs.values()]) if (s.def.kind === 'flag') w.removeStructure(s);
    for (const st of P.settlers) st.removed = true;
    P.settlers = [];
    const x0 = Math.floor(p.x) - 5, y0 = Math.floor(p.y) - 5;
    for (let x = x0; x < x0 + 12; x++) for (let y = y0; y < y0 + 10; y++) { w.setObj(x, y, 0); const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setBlock(x, y, 0); w.setFloor(x, y, 0); }
    for (let x = x0 + 1; x < x0 + 8; x++) for (let y = y0 + 1; y < y0 + 7; y++) w.setFloor(x, y, 1);
    w.addStructure('outpost_flag', x0 + 10, y0 + 8, 0);
    const bed = w.addStructure('bed', x0 + 3, y0 + 2, 0);
    for (const [k, dx, dy] of [['potted_plant', 1, 1], ['potted_plant', 5, 1], ['rug', 4, 3], ['chair', 1, 4], ['table', 5, 5], ['bookshelf', 6, 1]]) w.addStructure(k, x0 + dx, y0 + dy, 0);
    const st = w.entityFactory({ t: 'settler', x: x0 + 8.5, y: y0 + 8.5, joined: true });
    st.joined = true; st.global = true; st.alwaysActive = true; st.job = 'farm'; st.bedId = bed.id; st.hunger = 90;
    st.ate = ['bread', 'baked_potato', 'veggie_stew', 'cooked_fish'];
    w.addEntity(st); P.settlers.push(st);
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
    st.rateHome(g);
    return { mood: st.mood, parts: st.moodParts().map(([v, t]) => v + ' ' + t), name: st.name };
  });
  await page.waitForTimeout(800);
  // hover them: the hint says their job; click: their window shows the mood and why
  // stand beside them (a farmer at work wanders off), then hover and click
  await ev((name) => { const g = window.__melimos.game, p = g.player, s = g.sys.people.settlers.find((x) => x.name === name); s.workT = 999; s.goal = null; s.task = null; p.x = s.x - 1.6; p.y = s.y + 0.2; g.camera.follow(p.x, p.y, 0, true); }, md.name);
  await page.waitForTimeout(300);
  const [bx, by] = await ev((name) => { const g = window.__melimos.game, c = g.camera, s = g.sys.people.settlers.find((x) => x.name === name); return [(s.x * 16 - c.left) * c.scale / c.dpr, ((s.y - 0.55) * 16 - c.top) * c.scale / c.dpr]; }, md.name);
  await page.mouse.move(bx, by); await page.waitForTimeout(400);
  const hint = await ev(() => { const h = document.querySelector('.hint'); return h && !h.classList.contains('hidden') ? h.textContent : ''; });
  await page.mouse.click(bx, by);
  for (let i = 0; i < 30 && !(await ev(() => window.__melimos.game.ui.isOpen('settler'))); i++) await page.waitForTimeout(200);   // (it may walk over first)
  const win = await ev(() => { const p = document.querySelector('.panel'); return p ? p.textContent : ''; });
  await shot('48-mood');
  await ev(() => window.__melimos.game.ui.closeAll()); await page.waitForTimeout(200);
  const res = { happy: md.mood >= 9, room: md.parts.some((t) => /lovely room|cosy corner/.test(t)), floor: md.parts.some((t) => /real floor/.test(t)), meals: md.parts.some((t) => /varied cooked meals/.test(t)), hint: /\(Farmer/.test(hint), window: /Happy/.test(win) && /lovely room|cosy corner/.test(win) };
  console.log('mood checks', JSON.stringify({ ...res, mood: md.mood, parts: md.parts, hint }), Object.values(res).every(Boolean) ? 'ALL OK' : 'MOOD FAIL');
}
if (steps.includes('tame')) {
  // A stray dog: without meat the hover says how to tame it (not "Attack"); holding raw meat, three
  // clicks on it make it a pet; an angry dog can still be attacked with a click.
  // Prints `tame checks ... ALL OK` or `TAME FAIL`.
  const tm = {};
  await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const x0 = Math.floor(p.x), y0 = Math.floor(p.y);
    for (let x = x0 - 4; x <= x0 + 6; x++) for (let y = y0 - 3; y <= y0 + 3; y++) { w.setObj(x, y, 0); const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setBlock(x, y, 0); }
    for (const id of ['raw_meat', 'cooked_meat', 'jerky']) p.inv.remove(id, 999);
    const d = w.entityFactory({ t: 'stray_dog', x: p.x + 2.2, y: p.y + 0.3 }); d.persistent = false; d.think = 99; w.addEntity(d);
    window.__dog = d; window.__pets0 = g.sys.creatures.pets.length;
    w.t = (10 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840;
  });
  const dogXY = () => ev(() => { const g = window.__melimos.game, c = g.camera, d = window.__dog; return [(d.x * 16 - c.left) * c.scale / c.dpr, ((d.y - 0.55) * 16 - c.top) * c.scale / c.dpr]; });
  const hint = () => ev(() => { const h = document.querySelector('.hint'); return h && !h.classList.contains('hidden') ? h.textContent : ''; });
  await hold(null);
  let [dx, dy] = await dogXY(); await page.mouse.move(dx, dy); await page.waitForTimeout(400);
  tm.hintNoMeat = await hint();
  await shot('49a-tame-hint');
  await ev(() => { const g = window.__melimos.game; g.giveItem('raw_meat', 3); });
  await hold('raw_meat'); await page.waitForTimeout(150);
  [dx, dy] = await dogXY(); await page.mouse.move(dx, dy); await page.waitForTimeout(300);
  tm.hintMeat = await hint();
  for (let i = 0; i < 3; i++) {
    if (await ev(() => window.__dog.kind === 'pet' || window.__dog.removed)) break;
    [dx, dy] = await dogXY(); await page.mouse.move(dx, dy); await page.waitForTimeout(80); await page.mouse.click(dx, dy); await page.waitForTimeout(700);
  }
  // the third bite opens "Name your dog": type a name and press Enter
  await page.waitForTimeout(300);
  tm.named = false;
  const inp = await page.$('.panel input.text');
  if (inp) { await inp.fill('Biscuit'); await inp.press('Enter'); await page.waitForTimeout(250); }
  const r = await ev(() => { const g = window.__melimos.game, ps = g.sys.creatures.pets; return { pets: ps.length - window.__pets0, meatLeft: g.player.inv.count('raw_meat'), tame: window.__dog.tame, petName: ps.length ? ps[ps.length - 1].name : '', modal: !!g.ui.modal }; });
  tm.named = r.petName === 'Biscuit' && !r.modal;
  // an angry stray: a click attacks it
  await ev(() => { const g = window.__melimos.game, w = g.world, p = g.player; const d = w.entityFactory({ t: 'stray_dog', x: p.x - 2.2, y: p.y + 0.3 }); d.persistent = false; w.addEntity(d); d.angry = 9; d.angryAt = null; d.target = null; d.think = 99; window.__dog = d; });   // angry, but standing still for the check
  await hold(null);
  await page.waitForTimeout(150);
  [dx, dy] = await dogXY(); await page.mouse.move(dx, dy); await page.waitForTimeout(250);
  tm.hintAngry = await hint();
  await shot('49-tame');
  const res = { hintNoMeat: /hold raw meat/.test(tm.hintNoMeat) && !/^Attack/.test(tm.hintNoMeat), hintMeat: /Offer raw meat/.test(tm.hintMeat), tamed: r.pets === 1 && r.meatLeft === 0, named: tm.named, angryAttack: /Attack/.test(tm.hintAngry) };
  console.log('tame checks', JSON.stringify({ ...res, ...tm, ...r }), Object.values(res).every(Boolean) ? 'ALL OK' : 'TAME FAIL');
}
if (steps.includes('weather')) {
  // weather has to build up at normal speed (it once only started while sleeping sped time up), and the
  // sound follows it; something hunting you turns the music tense, and it calms down after
  const A = () => ev(() => { const g = window.__melimos.game, d = window.__melimos.audioDebug(), i = g.weatherInfo(); return { info: i.kind, level: +i.intensity.toFixed(2), wet: i.wet, sound: d.weather, mood: d.wantMood }; });
  await ev(() => { const g = window.__melimos.game; g.ui.closeAll(); g.build.cancel(); for (const e of g.world.entities) if (e.kind === 'mob') e.removed = true; g.sys.weather.setWeather('rain'); });
  await page.waitForTimeout(3000);
  const rain = await A();
  await shot('24-rain');
  await ev(() => { const g = window.__melimos.game, w = g.world, p = g.player; p.invulnerable = true; const m = w.entityFactory({ t: 'ghoul', x: p.x + 5, y: p.y }); w.addEntity(m); m.target = p; });
  await page.waitForTimeout(1500);
  const hunted = await A();
  await ev(() => { const g = window.__melimos.game; for (const e of g.world.entities) if (e.kind === 'mob') e.removed = true; g.sys.weather.setWeather('clear'); });
  await page.waitForTimeout(10000);
  const after = await A();
  const ok = rain.info === 'rain' && rain.level > 0.1 && rain.sound === 'rain' && hunted.mood === 'danger' && after.mood !== 'danger';
  console.log('weather', JSON.stringify({ rain, hunted, after }), ok ? 'OK' : 'WEATHER FAIL');
}
if (steps.includes('towns')) {
  // Living towns: go to the first town (a Caravan market town), see it drawn as far as its people have
  // built it, with them about; talk to someone (the town, the news), take work from the board, trade at a
  // stall, ride a caravan to a second town, help hold its gates in a raid, and check what you may not do
  // there. Prints `towns checks ... ALL OK` or `TOWNS FAIL`.
  const T = {};
  const hint = () => ev(() => { const h = document.querySelector('.hint'); return h && !h.classList.contains('hidden') ? h.textContent : ''; });
  const at = (h) => ev((h) => { const g = window.__melimos.game, w = g.world; w.t = (h - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; }, h);
  const site = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const s = w.gen.towns.firstTown(); if (!s) return null;
    const rec = sys.recFor(s), c = sys.plan(rec).center;
    p.x = c.x + 0.5; p.y = c.y + 4.5; g.camera.follow(p.x, p.y, 0, true); g._ensureChunks(true);
    for (let k = 0; k < 30 && w.collides(p.x, p.y, p.r || 0.3, p); k++) p.y += 1;
    return { id: s.id, name: s.name, x0: s.x0, y0: s.y0, faction: s.faction };
  });
  await at(10);
  await page.waitForTimeout(3000);
  Object.assign(T, await ev((id) => {
    const g = window.__melimos.game, w = g.world, sys = g.sys.towns, rec = sys.recs.get(id);
    let structs = 0; for (const s of w.structs.values()) if (s.st.town === id) structs++;
    const poi = [...w.pois.values()].find((q) => q.town === id);
    return { known: !!rec.known, poiFound: !!(poi && poi.found), people: rec.people.length, built: rec.built, structs, folk: sys.folkOf(rec).length, inTown: sys.inTown === rec };
  }, site.id));
  await shot('50-town');
  // talk to someone: hold nothing, hover them, click
  await hold(null);
  const tf = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns;
    const e = sys.folkOf(sys.inTown).find((q) => !q.inBed && q.down <= 0); if (!e) return null;
    let x = p.x + 2, y = p.y; for (let k = 0; k < 8 && w.collides(x, y, 0.3, e); k++) x += 0.5;
    e.x = x; e.y = y; e.thinkT = 999; e.goal = { x, y, act: 'idle', stay: 999, until: w.t + 9999 };
    window.__tf = e; return { name: e.name, role: e.role };
  });
  const tfXY = () => ev(() => { const g = window.__melimos.game, c = g.camera, e = window.__tf; return [(e.x * 16 - c.left) * c.scale / c.dpr, ((e.y - 0.55) * 16 - c.top) * c.scale / c.dpr]; });
  if (tf) {
    let [x, y] = await tfXY(); await page.mouse.move(x, y); await page.waitForTimeout(350);
    T.talkHint = await hint();
    await page.mouse.click(x, y); await page.waitForTimeout(500);
    T.talkOpen = await ev(() => !!document.querySelector('.panel .quote'));
    const ask = async (text) => { const b = page.locator('.panel button', { hasText: text }).first(); if (!(await b.count())) return ''; await b.click(); await page.waitForTimeout(250); return ev(() => (document.querySelector('.panel .quote') || {}).textContent || ''); };
    T.about = await ask('Tell me about');
    T.news = await ask('Heard any news?');
    await shot('51-town-talk');
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  // the board: take the first request and deliver it
  const board = await ev((id) => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns, rec = sys.recs.get(id);
    const s = [...w.structs.values()].find((q) => q.st.town === id && q.key === 'notice_board'); if (!s) return null;
    const q = sys.requestsFor(rec)[0]; g.giveItem(q.id, q.n, null, { silent: true });
    p.x = s.x + 1; p.y = s.y + s.h + 0.7; g.camera.follow(p.x, p.y, 0, true);
    return { x: s.x, y: s.y, req: q.id + ' x' + q.n, pay: q.pay, scrip: p.inv.count('scrip'), trust: sys.trust[rec.faction] };
  }, site.id);
  if (board) {
    await page.waitForTimeout(300);
    await clickTile(board.x, board.y, 600);
    T.boardOpen = await ev(() => !!document.querySelector('.panel .kv'));
    await shot('52-town-board');
    const tab = page.locator('.panel .tab', { hasText: 'Requests' }).first();
    if (await tab.count()) { await tab.click(); await page.waitForTimeout(250); }
    const del = page.locator('.panel button:not([disabled])', { hasText: 'Deliver' }).first();
    if (await del.count()) { await del.click(); await page.waitForTimeout(300); }
    const after = await ev((id) => { const g = window.__melimos.game, sys = g.sys.towns, rec = sys.recs.get(id); return { scrip: g.player.inv.count('scrip'), trust: sys.trust[rec.faction] }; }, site.id);
    T.delivered = after.scrip - board.scrip === board.pay && after.trust > board.trust;
    T.request = board.req;
    await shot('53-town-requests');
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  // a stall: buy one thing and sell one
  const stall = await ev((id) => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns, rec = sys.recs.get(id);
    const ss = [...w.structs.values()].filter((q) => q.st.town === id && q.key === 'market_stall');
    for (const s of ss) {
      let k = sys.stallKeeper(rec, s);
      if (!k) {   // bring the stallkeeper over (they may still be walking there)
        const e = sys.folkOf(rec).find((q) => q.role === 'trader' && !q.inBed); if (!e) continue;
        e.x = s.x + 1; e.y = s.y + 0.6; e.thinkT = 999; e.goal = { x: e.x, y: e.y, act: 'idle', stay: 999, until: w.t + 9999, stall: true };
        k = sys.stallKeeper(rec, s);
      }
      if (!k) continue;
      g.giveItem('scrip', 120, null, { silent: true }); g.giveItem('glass', 4, null, { silent: true });
      p.x = s.x + 1; p.y = s.y + 2.4; g.camera.follow(p.x, p.y, 0, true);
      return { x: s.x, y: s.y, keeper: k.name, scrip: p.inv.count('scrip'), glass: p.inv.count('glass'), stalls: ss.length };
    }
    return { stalls: ss.length };
  }, site.id);
  T.stalls = stall.stalls;
  if (stall.keeper) {
    await page.waitForTimeout(300);
    await clickTile(stall.x, stall.y, 600);
    T.marketOpen = await ev(() => !!document.querySelector('.panel')?.textContent.includes('Buy'));
    const buy = page.locator('.panel button:not([disabled])', { hasText: /^Buy$/ }).first();
    if (await buy.count()) { await buy.click(); await page.waitForTimeout(250); }
    const mid = await ev(() => window.__melimos.game.player.inv.count('scrip'));
    const sell = page.locator('.panel .card', { hasText: 'Glass' }).locator('button', { hasText: /^Sell$/ }).first();
    if (await sell.count()) { await sell.click(); await page.waitForTimeout(250); }
    const end = await ev(() => ({ scrip: window.__melimos.game.player.inv.count('scrip'), glass: window.__melimos.game.player.inv.count('glass') }));
    T.bought = mid < stall.scrip; T.sold = end.glass === stall.glass - 1 && end.scrip > mid;
    await shot('54-town-market');
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  // what you may not do here: build on its land, open its stores, sleep in someone's bed
  Object.assign(T, await ev((id) => {
    const g = window.__melimos.game, w = g.world, sys = g.sys.towns, rec = sys.recs.get(id);
    const store = [...w.structs.values()].find((q) => q.st.town === id && q.def.kind === 'storage');
    const info = store ? sys.structAction(store) : null;
    return { noBuild: /belongs to/.test(g.ask('denyBuild', rec.x0 + 30, rec.y0 + 30, 1, 1) || ''), noStore: !store || !!(info && info.disabled), noSpawn: g.ask('noSpawn', rec.x0 + 32, rec.y0 + 32) === true };
  }, site.id));
  // caravan: ride to a second town (made known and friendly for the check)
  const ride = await ev((id) => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns, rec = sys.recs.get(id);
    const post = [...w.structs.values()].find((q) => q.st.town === id && q.key === 'trade_post'); if (!post) return null;
    const s2 = w.gen.towns.townsNear(rec.x0 + 32, rec.y0 + 32, 1500).filter((q) => q.id !== id).sort((a, b) => Math.hypot(a.cx - rec.x0, a.cy - rec.y0) - Math.hypot(b.cx - rec.x0, b.cy - rec.y0))[0];
    if (!s2) return { post: true };
    const r2 = sys.recFor(s2); r2.known = true; sys._poi(r2).found = true;
    sys.trust[rec.faction] = Math.max(sys.trust[rec.faction], 25);
    g.giveItem('scrip', 200, null, { silent: true });
    p.x = post.x + 1; p.y = post.y + post.h + 0.7; g.camera.follow(p.x, p.y, 0, true);
    return { x: post.x, y: post.y, to: s2.id, toName: s2.name, t: w.t, toFaction: s2.faction };
  }, site.id);
  T.post = !!ride;
  if (ride && ride.to) {
    await page.waitForTimeout(300);
    await clickTile(ride.x, ride.y, 600);
    await shot('55-town-caravan');
    const b = page.locator('.panel button:not([disabled])', { hasText: /^Ride$/ }).first();
    if (await b.count()) { await b.click(); await page.waitForTimeout(2500); }
    Object.assign(T, await ev((r) => {
      const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns, r2 = sys.recs.get(r.to);
      return { rode: p.x >= r2.x0 && p.x < r2.x0 + 64 && p.y >= r2.y0 && p.y < r2.y0 + 64, rideHours: Math.round((w.t - r.t) / 35), town2: r2.name, town2People: r2.people.length, town2Built: r2.built };
    }, ride));
    await shot('56-town-arrived');
    // a raid on the second town tonight: the raiders come, you help the guards beat them
    await ev((id) => { const g = window.__melimos.game, sys = g.sys.towns, r2 = sys.recs.get(id); r2.raid = { d: sys.today(), camp: 'Rustjaw Camp', str: 6 }; window.__trust2 = sys.trust[r2.faction]; window.__log2 = r2.log.length; }, ride.to);
    await at(23.2);
    await page.waitForTimeout(2500);
    const raid = await ev((id) => { const g = window.__melimos.game, sys = g.sys.towns, L = sys.raids.get(id); return L ? { active: L.active, mobs: L.mobs.filter((m) => !m.removed && !m.dead).length } : null; }, ride.to);
    T.raidStarted = !!(raid && raid.mobs > 0);
    await page.waitForTimeout(2000);
    await shot('57-town-raid');
    await ev((id) => { const g = window.__melimos.game, sys = g.sys.towns, L = sys.raids.get(id); if (L) for (const m of L.mobs) if (!m.removed && !m.dead) g.hurt(m, 9999, g.player); }, ride.to);
    await page.waitForTimeout(2500);
    Object.assign(T, await ev((id) => {
      const g = window.__melimos.game, sys = g.sys.towns, r2 = sys.recs.get(id);
      return { raidOver: !r2.raid && !sys.raids.get(id), raidTrust: sys.trust[r2.faction] - window.__trust2, raidLog: r2.log.length > window.__log2 ? r2.log[r2.log.length - 1][1] : '' };
    }, ride.to));
    await at(10);
    await page.waitForTimeout(500);
  }
  // the journal's Towns tab and the map
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(350);
  const jt = page.locator('.panel .tab', { hasText: 'Towns' }).first();
  if (await jt.count()) { await jt.click(); await page.waitForTimeout(300); }
  T.journalTowns = await ev((n) => (document.querySelector('.panel') || {}).textContent?.includes(n), site.name);
  await shot('58-journal-towns');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  await page.keyboard.press('KeyM'); await page.waitForTimeout(400);
  T.mapTowns = await ev((n) => (document.querySelector('.panel') || {}).textContent?.includes(n), site.name);
  await shot('59-map-towns');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  // the save keeps the towns you know, and nothing it should not
  Object.assign(T, await ev(() => {
    const g = window.__melimos.game, m = g.serializeMeta(), d = m.sys.towns, s = JSON.stringify(d);
    return { saved: d.recs.length, saveKB: Math.round(s.length / 1024), saveClean: !/_camps|"mkt"|_spec/.test(s), townsV: m.townsV };
  }));
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else r(Math.round(60000 / (performance.now() - t))); }; requestAnimationFrame(f); }));
  T.fpsInTown = fps;
  const res = {
    found: T.known && T.poiFound, people: T.people >= 3, built: T.built > 0 && T.structs > 5, folk: T.folk >= 3,
    talk: /^Talk to /.test(T.talkHint || '') && T.talkOpen && (T.about || '').length > 10 && (T.news || '').length > 10,
    board: !!T.boardOpen && !!T.delivered, market: !!T.marketOpen && !!T.bought && !!T.sold, rules: T.noBuild && T.noStore && T.noSpawn,
    caravan: !!T.rode && T.rideHours >= 1, raid: !!T.raidStarted && !!T.raidOver && T.raidTrust > 0, journal: !!T.journalTowns, map: !!T.mapTowns, save: T.saved >= 2 && T.saveClean && T.townsV === 1,
  };
  console.log('towns checks', JSON.stringify({ site: site && site.name, ...res }), '\ntowns info', JSON.stringify(T), Object.values(res).every(Boolean) ? 'ALL OK' : 'TOWNS FAIL');
}
if (steps.includes('bonds')) {
  // Getting to know people: in the first town, chat with someone and hear their story, give them what
  // they love, ask them out, spend an evening together, become partners, and ask them to come and live
  // at your outpost (they arrive as a settler who remembers you); a festival with its flags and the
  // festival's own activity; two settlers become friends and have little talks; all of it saved.
  // Prints `bonds checks ... ALL OK` or `BONDS FAIL`.
  const B = {};
  const at = (h) => ev((h) => { const g = window.__melimos.game, w = g.world; w.t = (h - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; }, h);
  // an outpost by the spawn: a flag and two beds
  await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player;
    g.ui.closeAll(); g.build.cancel(); p.invulnerable = true;
    const X = Math.floor(p.spawnX) - 40, Y = Math.floor(p.spawnY) + 30;
    for (let y = Y - 2; y < Y + 8; y++) for (let x = X - 2; x < X + 10; x++) { const s = w.structAt(x, y); if (s) w.removeStructure(s); w.setObj(x, y, 0); w.set('block', x, y, 0); }
    w.addStructure('outpost_flag', X, Y, 0); w.addStructure('bed', X + 3, Y, 0); w.addStructure('bed', X + 4, Y, 0); w.addStructure('bed', X + 5, Y, 0);
    window.__base = [X, Y];
    // earlier steps may have filled the outpost (the oldest flag is the one that counts): room for this step
    const P = g.sys.people; window.__bedCap = P.bedCapacity; P.bedCapacity = () => P.settlers.filter((s) => s.joined && !s.removed).length + 3;
  });
  const site = await ev(() => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns;
    for (const e of w.entities) if (e.kind === 'mob') e.removed = true;
    const s = w.gen.towns.firstTown(), rec = sys.recFor(s), c = sys.plan(rec).center;
    p.x = c.x + 0.5; p.y = c.y + 4.5; g.camera.follow(p.x, p.y, 0, true); g._ensureChunks(true);
    for (let k = 0; k < 30 && w.collides(p.x, p.y, p.r || 0.3, p); k++) p.y += 1;
    return { id: s.id, name: s.name };
  });
  await at(10);
  await page.waitForTimeout(2500);
  const tf = await ev((id) => {
    const g = window.__melimos.game, w = g.world, p = g.player, sys = g.sys.towns, rec = sys.recs.get(id);
    const e = sys.folkOf(rec).find((q) => !q.inBed && q.down <= 0 && q.role !== 'elder'); if (!e) return null;
    let x = p.x + 2, y = p.y; for (let k = 0; k < 8 && w.collides(x, y, 0.3, e); k++) x += 0.5;
    e.x = x; e.y = y; e.thinkT = 999; e.goal = { x, y, act: 'idle', stay: 999, until: w.t + 9999 };
    window.__tf = e; return { name: e.name, role: e.role };
  }, site.id);
  B.townsperson = tf && tf.name;
  const quote = () => ev(() => (document.querySelector('.panel .quote') || {}).textContent || '');
  const aff = () => ev(() => { const g = window.__melimos.game, sys = g.sys.towns, e = window.__tf, pr = sys.person(e); return pr && pr.b ? pr.b.a : 0; });
  const press = async (text) => { const b = page.locator('.panel button', { hasText: text }).first(); if (!(await b.count())) return false; await b.click(); await page.waitForTimeout(250); return true; };
  if (tf) {
    await hold(null);
    const [x, y] = await ev(() => { const g = window.__melimos.game, c = g.camera, e = window.__tf; return [(e.x * 16 - c.left) * c.scale / c.dpr, ((e.y - 0.55) * 16 - c.top) * c.scale / c.dpr]; });
    await page.mouse.move(x, y); await page.waitForTimeout(300); await page.mouse.click(x, y); await page.waitForTimeout(500);
    B.chat = await press('How are you today?') && (await aff()) === 4;
    const bio = await ev(() => { const g = window.__melimos.game, sys = g.sys.towns, e = window.__tf, pr = sys.person(e); return window.__melimos.bioOf ? window.__melimos.bioOf(pr.s) : null; });
    await press('Tell me about yourself.');
    B.story = (await quote()).length > 20 && (await aff()) === 6;
    // a gift they love (the first of their likes)
    const like = await ev(() => { const g = window.__melimos.game, sys = g.sys.towns, pr = sys.person(window.__tf); const b = window.__melimos.bonds.bioOf(pr.s); g.giveItem(b.likes[0], 2, null, { silent: true }); return b.likes[0]; });
    await press('I brought you something.');
    await shot('60-bond-gifts');
    const card = page.locator('.panel .card', { hasText: await ev((id) => window.__melimos.itemName(id), like) }).first();
    if (await card.count()) { await card.click(); await page.waitForTimeout(300); }
    B.gift = (await aff()) === 15;
    // days of friendship later...
    await ev(() => { const g = window.__melimos.game, pr = g.sys.towns.person(window.__tf); pr.b.a = 52; pr.b.gd = -1; });
    await press('Chat a little more.');
    B.askOut = await press('go for a walk') && await ev(() => { const g = window.__melimos.game, pr = g.sys.towns.person(window.__tf); return pr.b.rom === 1 && !!g.flags.rom; });
    await at(19);
    B.date = await press('Spend some time together.') && (await aff()) > 57;
    await shot('61-bond-date');
    await ev(() => { const g = window.__melimos.game, pr = g.sys.towns.person(window.__tf); pr.b.a = 82; });
    await press('Chat a little more.');
    B.partner = await press('Will you be my partner?') && await ev(() => window.__melimos.game.sys.towns.person(window.__tf).b.rom === 2);
    await shot('62-bond-partner');
    // moving in
    const before = await ev(() => window.__melimos.game.sys.people.settlers.length);
    B.moveAsked = await press('live at my outpost');
    Object.assign(B, await ev(([n0, id]) => {
      const g = window.__melimos.game, P = g.sys.people, rec = g.sys.towns.recs.get(id), e = window.__tf;
      const st = P.settlers.find((s) => s.name === e.name);
      return { movedIn: P.settlers.length === n0 + 1 && !!st && st.joined && st.b.rom === 2 && g.flags.rom === 's' + (st && st.uid), leftTown: !rec.people.some((q) => q.n === e.name), chronicle: rec.log[rec.log.length - 1][1] };
    }, [before, site.id]));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  // a festival day: flags over the square, and the town's own way to celebrate
  await ev((id) => { const g = window.__melimos.game, sys = g.sys.towns, rec = sys.recs.get(id); rec.fest = sys.today(); window.__trust0 = sys.trust[rec.faction]; }, site.id);
  await at(12);
  await page.waitForTimeout(1500);
  await shot('63-festival');
  B.festival = await ev((id) => {
    const g = window.__melimos.game, sys = g.sys.towns, rec = sys.recs.get(id), e = sys.folkOf(rec).find((q) => !q.inBed && q.down <= 0);
    if (!e || !sys.festNow(rec)) return false;
    g.giveItem('torch', 1, null, { silent: true }); g.giveItem('gear', 1, null, { silent: true });
    const t = sys.joinFestival(rec, e);
    return rec.fj === sys.today() && sys.trust[rec.faction] > window.__trust0 && t.length > 20;
  }, site.id);
  // townsfolk talk with each other
  B.townTalk = await ev((id) => {
    const g = window.__melimos.game, sys = g.sys.towns, rec = sys.recs.get(id), fs = sys.folkOf(rec).filter((q) => !q.inBed && q.down <= 0);
    if (fs.length < 2) return false;
    fs[1].x = fs[0].x + 1; fs[1].y = fs[0].y; fs[0].sayT = fs[1].sayT = 0;
    for (const q of [fs[0], fs[1]]) { q.thinkT = 999; q.goal = { x: q.x, y: q.y, act: 'idle', stay: 999, until: g.world.t + 9999 }; }
    window.__pair = [fs[0], fs[1]];
    sys.talks.list = sys.talks.list.filter((c) => !fs.slice(0, 2).some((q) => c.a === q || c.b === q));   // not already talking to someone else
    return sys.talks.start(g, fs[0], fs[1]);
  }, site.id);
  await page.waitForTimeout(4500);
  B.townTalked = await ev(() => window.__pair && window.__pair.every((q) => q.say && q.say.length > 0));
  // two of your settlers spend time together and become friends
  Object.assign(B, await ev(() => {
    const g = window.__melimos.game, P = g.sys.people, w = g.world, [X, Y] = window.__base;
    // (after a full run the outpost's beds are taken: then they move in anyway, this checks friendships, not beds)
    const mk = (dx, name) => { const s = w.entityFactory({ t: 'settler', x: X + dx, y: Y + 3 }); s.name = name; w.addEntity(s); if (P.invite(s)) { s.joined = true; P.settlers.push(s); } s.x = X + dx; s.y = Y + 3; return s; };
    const a = mk(2.5, 'Juniper'), b = mk(3.5, 'Okoro');
    a.sitting = true; g.world.t = Math.floor((w.t + 7 * 35) / 840) * 840 + (19 - 7) * 35;
    for (let i = 0; i < 40; i++) P._social(g, 35);        // forty evening hours together
    const k = P.pairKey(a, b);
    return { friendship: Math.round(P.social[k] || 0), moodFriend: (a.socialParts || []).some(([, why]) => why === 'friends with ' + b.name || why === 'in love with ' + b.name) };
  }));
  // the settler who moved in: their window shows the bond (Talk tab)
  B.settlerWindow = await ev(() => {
    const g = window.__melimos.game, P = g.sys.people, st = P.settlers.find((s) => s.b && s.b.rom === 2);
    if (!st) return false;
    g.ui.open(P.settlerPanel(st, 'talk'));
    const t = (document.querySelector('.panel') || {}).textContent || '';
    return /partner/.test(t) && /Came from/.test(t);
  });
  await page.waitForTimeout(300);
  await shot('64-settler-talk');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  // all of it saved
  Object.assign(B, await ev(() => {
    const g = window.__melimos.game, m = g.serializeMeta(), ps = m.sys.people.settlers, sv = JSON.stringify(m);
    return { savedBond: ps.some((s) => s.b && s.b.rom === 2 && s.uid && s.seed), savedSocial: Object.keys(m.sys.people.social || {}).length > 0, savedFlag: !!m.flags.rom, saveKB: Math.round(sv.length / 1024) };
  }));
  await ev(() => { const P = window.__melimos.game.sys.people; if (window.__bedCap) P.bedCapacity = window.__bedCap; });
  const res = { chat: B.chat, story: B.story, gift: B.gift, askOut: B.askOut, date: B.date, partner: B.partner, movedIn: B.movedIn && B.leftTown, festival: B.festival, townTalk: B.townTalk && B.townTalked, friends: B.friendship >= 30 && B.moodFriend, settlerWindow: B.settlerWindow, saved: B.savedBond && B.savedSocial && B.savedFlag };
  console.log('bonds checks', JSON.stringify(res), '\nbonds info', JSON.stringify(B), Object.values(res).every(Boolean) ? 'ALL OK' : 'BONDS FAIL');
}
const perf = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else r(Math.round(60000 / (performance.now() - t))); }; requestAnimationFrame(f); }));
console.log('fps (headless, approx):', perf);
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 30).join('\n') : 'no console errors');
await browser.close();
