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
  const hostiles0 = await ev(() => { const g = window.__melimos.game, w = g.world, p = g.player; for (const e of w.entities) if (e.kind === 'mob') e.removed = true; w.t = (9 - 7) * 35 + Math.floor((w.t + 7 * 35) / 840) * 840; p.invulnerable = true; const h = g.difficulty.hostiles; g.difficulty.hostiles = false; return h; });
  const find = (ids, not = []) => ev(([ids, not]) => {
    const g = window.__melimos.game, w = g.world, p = g.player; let best = null, bd = 1e9;
    for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) { const tx = Math.floor(p.x) + x, ty = Math.floor(p.y) + y; if (ids.includes(w.obj(tx, ty)) && !not.includes(tx + ',' + ty)) { const d = Math.hypot(x, y); if (d < bd) { bd = d; best = [tx, ty]; } } }
    return best;
  }, [ids, not]);
  const count = (id) => ev((id) => window.__melimos.game.player.inv.count(id), id);
  const gatherAll = async (ids, want, item, max = 4) => {
    const t0 = Date.now(), done = [];
    for (let k = 0; k < max && (await count(item)) < want; k++) {
      const at = await find(ids, done); if (!at) break;
      await hold(null); await clickTile(at[0], at[1], 300);
      for (let i = 0; i < 80 && (await ev(([x, y]) => window.__melimos.game.world.obj(x, y), at)); i++) await page.waitForTimeout(250);
      done.push(at[0] + ',' + at[1]);
      await page.waitForTimeout(1200);  // drops fly out and get picked up
    }
    return { [item]: await count(item), s: Math.round((Date.now() - t0) / 1000), n: done.length };
  };
  const wood = await gatherAll([1, 2, 3, 4, 5, 7, 8, 21, 31], 8, 'wood');
  const stone = await gatherAll([12, 13], 8, 'stone', 5);
  const fiber = await gatherAll([10, 9, 22], 3, 'fiber', 6);
  await shot('23-gathered');
  await page.keyboard.press('KeyC'); await page.waitForTimeout(400);
  await page.locator('.panel input.text').first().fill('stone axe'); await page.waitForTimeout(300);
  await shot('24-craft');
  await page.locator('.panel .card:not(.off) .btn.small').first().click();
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
  await ev((h) => { const g = window.__melimos.game; g.difficulty.hostiles = h; g.player.invulnerable = false; }, hostiles0);
  console.log('start', JSON.stringify({ wood, stone, fiber, axe, buildCards: cards, fire }));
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
  const raid2 = await ev(() => { const g = window.__melimos.game, w = g.world; const r = w.entities.filter((e) => e.kind === 'mob' && e.raid && !e.removed); const tur = [...w.structs.values()].find((s) => s.key === 'turret_gun'); return { raiders: r.length, near: r.map((e) => Math.round(Math.hypot(e.x - g.player.x, e.y - g.player.y))), bullets: tur ? tur.ins.count('bullet') : -1, killed: g.stats.killed || 0 }; });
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
const perf = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else r(Math.round(60000 / (performance.now() - t))); }; requestAnimationFrame(f); }));
console.log('fps (headless, approx):', perf);
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 30).join('\n') : 'no console errors');
await browser.close();
