// Settler jobs: what each job looks for at the outpost (find) and what finishing a task does (done).
// Everything works from the outpost's crates: farmers plant seeds from them and put the harvest
// back, cooks turn the food in them into meals, crafters and machinists use and fill them.
//   find(sys, st, base) -> task | null (st.why says why there is nothing to do)
//   done(sys, st, t)    -> the task's outcome, once the settler has worked it for t.time seconds
// A task: { kind, x, y (where to stand), tx, ty (the tile, claimed while worked), time, skill, label }.
// sys is the People system: base(), storages(), store(), claim()/isClaimed()/release(), g (the game).
import { ITEM } from '../data/items.js';
import { O, OBJ_BY_ID, SEED_TO_CROP, SAPLING_TYPES } from '../data/objects.js';
import { ORE_BY_ID } from '../data/ores.js';
import { G, GROUND_BY_ID } from '../data/ground.js';
import { HAND_RECIPES, handRecipesFor } from '../game/crafting.js';
import { itemName } from '../ui/ui.js';
import { ACTIVE_R } from '../game/game.js';
import { RESEARCH_BY } from '../data/research.js';

export const JOB_LIST = [
  ['farm', 'Farmer', 'Tills fields, plants seeds from your crates, waters every day, harvests and replants. A scarecrow marks where a field goes.'],
  ['cook', 'Cook', 'Cooks meals at a campfire or kitchen stove from the food in your crates, and keeps the campfire burning.'],
  ['wood', 'Woodcutter', 'Chops trees around the outpost for wood and plants saplings back.'],
  ['mine', 'Miner', 'Breaks rocks, rubble and scrap heaps, and digs ore from deposits around the outpost.'],
  ['hunt', 'Hunter', 'Hunts boar, deer and hares near the outpost and brings back meat, leather and bone.'],
  ['craft', 'Crafter', 'Makes planks, rope, cloth, torches, bandages and research data at your benches from what is in the crates.'],
  ['machines', 'Machinist', 'Keeps machines running: fuels them, loads ore, data and ammo from the crates and empties their outputs.'],
  ['build', 'Builder', 'Builds what you plan (P in build mode) from the crates, repairs cracked walls and damaged buildings, and rebuilds walls enemies knock down.'],
  ['study', 'Scholar', 'Studies at a research terminal: adds to the current research without data disks (three sessions make a unit).'],
  ['haul', 'Hauler', 'Carries loose items around the outpost into your crates.'],
  ['guard', 'Guard', 'Patrols the outpost and fights anything hostile.'],
  ['rest', 'Rest', 'Takes it easy around the outpost.'],
];
export const JOB_NAME = Object.fromEntries(JOB_LIST.map(([k, n]) => [k, n]));

export function defaultJobFor(trait) {
  return { green_thumb: 'farm', forager: 'hunt', strong_back: 'haul', born_cook: 'cook', big_appetite: 'cook', brawler: 'guard', old_soldier: 'guard', night_owl: 'guard',
    tinkerer: 'build', hard_worker: 'wood', grumbler: 'mine', homebody: 'craft' }[trait] || 'farm';
}

// how much of each thing workers keep in the crates before they stop making it
const STOCK_CAP = { wood: 400, stone: 400, raw_meat: 24 };
const COOK_KEEP = { clean_water: 10, flour: 8 };      // meals: 12 of each
const CRAFT_KEEP = [['plank', 40], ['rope', 12], ['torch', 20], ['cloth', 12], ['bandage', 8]];
// the data disks the chosen research uses (Salvage data when none is chosen), kept while there is a terminal
function researchDisks(g) {
  const R = g.sys.research, n = R && R.cur && !R.isDone(R.cur) ? RESEARCH_BY[R.cur] : null;
  return n ? n.disks : ['data_red'];
}
const craftKeep = (g) => [...CRAFT_KEEP, ...researchDisks(g).map((d) => [d, 6, 'lab'])];
const TREES = new Set(['tree_oak', 'tree_pine', 'tree_dead', 'tree_birch']);
const ROCKS = new Set(['rock_small', 'rubble', 'scrap_heap']);
const SOFT = new Set(['tall_grass', 'flowers', 'dead_bush', 'reeds', 'mushroom']);   // cleared when tilling
export const PREY = new Set(['boar', 'buck', 'hare']);
const SEEDS = Object.keys(SEED_TO_CROP).filter((id) => id !== 'flower_seeds' && ITEM[id]);
const COOKING = HAND_RECIPES.filter((r) => r.at.includes('fire') || r.at.includes('kitchen'));
// cooked food (what a campfire or kitchen makes): a varied diet of it cheers people up
export const COOKED = new Set(COOKING.map((r) => r.out).filter((id) => ITEM[id] && ITEM[id].food && ITEM[id].food.hunger));

// ------------------------------------------------------------------ the crates
export function stockMap(sys) {
  const m = new Map();
  for (const s of sys.storages()) for (const sl of s.inv.slots) if (sl && !sl.d) m.set(sl.id, (m.get(sl.id) || 0) + sl.n);
  return m;
}
export const stock = (sys, id) => { let n = 0; for (const s of sys.storages()) n += s.inv.count(id); return n; };
// Takes up to n of id out of the outpost's crates; returns how many it took.
export function takeStock(sys, id, n) {
  let left = n;
  for (const s of sys.storages()) { if (left <= 0) break; const k = s.inv.remove(id, left); if (k) { left -= k; sys.g.world.touchStruct(s); } }
  return n - left;
}
const hasInputs = (m, r, k = 1) => Object.entries(r.inputs).every(([id, n]) => (m.get(id) || 0) >= n * k);
// Puts n of id in the crates; what does not fit is carried (one kind) or dropped at the settler.
function keep(sys, st, id, n) {
  if (n <= 0) return;
  const left = sys.store(id, n, null, st);
  if (left <= 0) return;
  if (!st.carry) st.carry = { id, n: left };
  else if (st.carry.id === id) st.carry.n += left;
  else sys.g.spawnDrop(st.x, st.y, id, left);
}
// A drop table (objects, mobs) straight into the crates.
function rollInto(sys, st, table) {
  const g = sys.g;
  for (const d of table || []) {
    if (d.p !== undefined && g.rng() > d.p) continue;
    const lo = d.n ? d.n[0] : 1, hi = d.n ? d.n[1] : 1;
    keep(sys, st, d.item, lo + Math.floor(g.rng() * (hi - lo + 1)));
  }
}

// ------------------------------------------------------------------ the outpost
const loadedScan = (w, cx, cy, R, fn) => {
  const x0 = Math.floor(cx - R), x1 = Math.floor(cx + R), y0 = Math.floor(cy - R), y1 = Math.floor(cy + R);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (w.isLoaded(x, y) && fn(x, y)) return;
};
const structsNear = (sys, base, R = base.r) => sys.g.world.structsIn(Math.floor(base.x - R), Math.floor(base.y - R), Math.floor(base.x + R), Math.floor(base.y + R)).filter((s) => !s.removed);
const stationsIn = (sys, base, station) => structsNear(sys, base).filter((s) => s.def.station === station);
const standAt = (s) => ({ x: s.x + s.w / 2, y: s.y + s.h + 0.35 });
function nearestOf(list, st) { let best = null, bd = 1e9; for (const s of list) { const d = Math.hypot(s.x + s.w / 2 - st.x, s.y + s.h / 2 - st.y); if (d < bd) { bd = d; best = s; } } return best; }
const raining = (g) => { const wi = g.weatherInfo ? g.weatherInfo() : null; return !!(wi && (wi.wet || wi.kind === 'rain' || wi.kind === 'storm')); };
// claims the task's tile (or structure) so two settlers do not work the same thing
function claimed(sys, t) { sys.claim(t.tx, t.ty); return t; }
const onStruct = (s, t) => ({ ...standAt(s), tx: s.x, ty: s.y, s, ...t });

// ------------------------------------------------------------------ farming
// Ground a field can go on: tillable, dry land, nothing built there, at most soft plants to clear.
function tillable(w, x, y) {
  const g = GROUND_BY_ID[w.ground(x, y)];
  if (!g || !g.till || g.water || w.floor(x, y) || w.block(x, y)) return false;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (w.structAt(x + i, y + j)) return false;   // a path round buildings
  const o = w.obj(x, y); return !o || SOFT.has(OBJ_BY_ID[o] && OBJ_BY_ID[o].key);
}
const isTilled = (w, x, y) => { const g = w.ground(x, y); return g === G.tilled || g === G.tilled_wet; };
// The seed to plant next: the one the crates hold most of.
function seedToPlant(m) { let best = null, bn = 0; for (const id of SEEDS) { const n = m.get(id) || 0; if (n > bn) { bn = n; best = id; } } return best; }
// How big the fields grow: scarecrow areas decide, else 12 tiles plus 8 per farmer.
const fieldTarget = (sys) => Math.min(48, 12 + 8 * sys.settlers.filter((s) => s.joined && !s.removed && s.job === 'farm').length);
// The next tile to till: inside a scarecrow's area, else beside the fields, else a fresh field near the flag.
function tillSpot(sys, base) {
  const w = sys.g.world, scare = structsNear(sys, base).filter((s) => s.def.kind === 'scarecrow');
  let best = null, bd = 1e9;
  const try1 = (x, y, d) => { if (d < bd && !sys.isClaimed(x, y) && tillable(w, x, y)) { bd = d; best = [x, y]; } };
  if (scare.length) {
    for (const s of scare) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) try1(s.x + dx, s.y + dy, Math.abs(dx) + Math.abs(dy));
    return best;
  }
  let sx = 0, sy = 0, n = 0;
  loadedScan(w, base.x, base.y, base.r, (x, y) => { if (isTilled(w, x, y)) { sx += x; sy += y; n++; } return false; });
  if (n) {
    const cx = sx / n, cy = sy / n;
    loadedScan(w, base.x, base.y, base.r, (x, y) => {
      if (!isTilled(w, x, y)) return false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) try1(x + dx, y + dy, Math.abs(x + dx - cx) + Math.abs(y + dy - cy) * 1.4);
      return false;
    });
    if (best) return best;
  }
  // a fresh field: a tillable 3x3 patch near the flag
  for (let r = 3; r <= 12 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = Math.floor(base.x) + dx, y = Math.floor(base.y) + dy + 2;
    let ok = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (tillable(w, x + i, y + j)) ok++;
    if (ok >= 8) try1(x, y, r);
  }
  return best;
}
function farmFind(sys, st, base) {
  const w = sys.g.world, m = stockMap(sys), seed = seedToPlant(m), wet = raining(sys.g);
  let best = null, bd = 1e9, tilled = 0, waiting = 0;
  const consider = (t, x, y, bonus) => { if (sys.isClaimed(x, y)) return; const d = Math.abs(x - st.x) + Math.abs(y - st.y) + bonus; if (d < bd) { bd = d; best = { ...t, x: x + 0.5, y: y + 0.5, tx: x, ty: y }; } };
  loadedScan(w, base.x, base.y, base.r, (x, y) => {
    const o = w.obj(x, y), d = o ? OBJ_BY_ID[o] : null, til = isTilled(w, x, y);
    if (til) tilled++;
    if (d && d.crop) {
      const od = w.get('odata', x, y);
      if ((od & 7) >= 4) consider({ kind: 'harvest', time: 1.2, skill: 'farm', label: 'Harvesting ' + d.name.toLowerCase() }, x, y, -12);
      else if (w.ground(x, y) === G.tilled && !wet) consider({ kind: 'water', time: 0.8, skill: 'farm', label: 'Watering crops' }, x, y, -4);
    } else if (d && d.harvest && !(w.get('odata', x, y) & 128) && ITEM[d.harvest.item] && (m.get(d.harvest.item) || 0) < 60) {
      consider({ kind: 'pick', time: 1.2, skill: 'gather', label: 'Picking ' + itemName(d.harvest.item).toLowerCase() }, x, y, 8);
    } else if (!o && til && !w.structAt(x, y)) {
      waiting++;
      if (seed) { const c = OBJ_BY_ID[O[SEED_TO_CROP[seed]]]; consider({ kind: 'plant', seed, time: 0.9, skill: 'farm', label: 'Planting ' + (c ? c.name.toLowerCase() : 'seeds') }, x, y, 0); }
    }
    return false;
  });
  // more field, while there are seeds to sow and no tilled soil is waiting for them
  if (seed && waiting < 2 && tilled < fieldTarget(sys) && (!best || bd > 8)) {
    const t = tillSpot(sys, base);
    if (t) consider({ kind: 'till', time: 1.3, skill: 'farm', label: 'Tilling a field' }, t[0], t[1], 2);
  }
  st.why = best ? '' : seed ? 'Fields are all sown and watered' : 'No seeds in the crates';
  return best ? claimed(sys, best) : null;
}
function farmDone(sys, st, t) {
  const g = sys.g, w = g.world, o = w.obj(t.tx, t.ty), d = OBJ_BY_ID[o], od = w.get('odata', t.tx, t.ty);
  if (t.kind === 'till') {
    if (!tillable(w, t.tx, t.ty)) return;
    if (o) { rollInto(sys, st, d && d.drops); w.setObj(t.tx, t.ty, 0); }
    w.setGround(t.tx, t.ty, G.tilled); if (w.life(t.tx, t.ty) < 1) w.setLife(t.tx, t.ty, 1);
    g.sfxAt('till', t.x, t.y, { vol: 0.5 });
  } else if (t.kind === 'plant') {
    const crop = O[SEED_TO_CROP[t.seed]];
    if (o || !isTilled(w, t.tx, t.ty) || !crop || takeStock(sys, t.seed, 1) < 1) return;
    w.setObj(t.tx, t.ty, crop, 0);
    g.sfxAt('plant', t.x, t.y, { vol: 0.5 });
    g.events.emit('planted', t.seed, t.tx, t.ty);
  } else if (t.kind === 'water' && d && d.crop) {
    w.setOdata(t.tx, t.ty, od | 8);
    if (w.ground(t.tx, t.ty) === G.tilled) w.setGround(t.tx, t.ty, G.tilled_wet);
    g.sfxAt('water_splash', t.x, t.y, { vol: 0.4 });
  } else if (t.kind === 'harvest' && d && d.crop && (od & 7) >= 4) {
    keep(sys, st, d.crop.item, roll(g, d.crop.n) + (od & 16 ? 1 : 0));
    const seeds = roll(g, d.crop.seedBack || [0, 0]);
    w.setObj(t.tx, t.ty, 0); g.events.emit('cropHarvested', d, t.tx, t.ty);
    if (seeds > 0) { w.setObj(t.tx, t.ty, o, 0); keep(sys, st, d.crop.seed, seeds - 1); }   // replanted at once
    g.sfxAt('harvest', t.x, t.y, { vol: 0.5 });
  } else if (t.kind === 'pick' && d && d.harvest && !(od & 128)) {
    keep(sys, st, d.harvest.item, roll(g, d.harvest.n));
    w.setOdata(t.tx, t.ty, od | 128);
    g.sfxAt('harvest', t.x, t.y, { vol: 0.5 });
  }
}
const roll = (g, a) => (a ? a[0] + Math.floor(g.rng() * (a[1] - a[0] + 1)) : 0);

// ------------------------------------------------------------------ cooking
const litOrFed = (s) => s.working || (s.fuel && !s.fuel.isEmpty());
function cookFind(sys, st, base) {
  const fires = stationsIn(sys, base, 'fire'), kitchens = stationsIn(sys, base, 'kitchen'), m = stockMap(sys);
  if (!fires.length && !kitchens.length) { st.why = 'Needs a campfire or kitchen stove at the outpost'; return null; }
  // a campfire running low: feed it
  const fuel = ['wood', 'coal', 'plank'].find((id) => (m.get(id) || 0) > 0);
  for (const f of fires) if (f.fuel && f.fuel.isEmpty() && !(f.st.burn > 40) && fuel && !sys.isClaimed(f.x, f.y)) return claimed(sys, onStruct(f, { kind: 'fuel', fuel, time: 0.8, skill: 'work', label: 'Feeding the fire' }));
  const lit = fires.filter(litOrFed);
  let best = null, bs = 0;
  for (const r of COOKING) {
    const at = r.at.includes('kitchen') && kitchens.length ? kitchens : r.at.includes('fire') && lit.length ? lit : null;
    if (!at || !hasInputs(m, r) || (r.unlock && !sys.g.unlocks.has(r.unlock))) continue;
    const have = m.get(r.out) || 0, want = COOK_KEEP[r.out] ?? 12;
    if (have >= want) continue;
    const f = ITEM[r.out] && ITEM[r.out].food;
    const value = (f ? (f.hunger || 0) + (f.thirst || 0) * 0.4 + (f.health || 0) * 0.3 : 8) * r.n;
    const score = value / (1 + have);
    if (score > bs) { bs = score; best = { r, s: nearestOf(at, st) }; }
  }
  if (!best) { st.why = lit.length || kitchens.length ? 'Nothing to cook: no ingredients in the crates' : 'The campfire is out and there is no wood'; return null; }
  return onStruct(best.s, { kind: 'cook', r: best.r, time: Math.max(2, best.r.time * 1.5), skill: 'cook', label: 'Cooking ' + itemName(best.r.out).toLowerCase(), tx: -1e6, ty: -1e6 });
}
function cookDone(sys, st, t) {
  const g = sys.g;
  if (t.kind === 'fuel') {
    const f = t.s; if (f.removed || !f.fuel) return;
    const n = takeStock(sys, t.fuel, Math.min(6, f.fuel.room(t.fuel)));
    if (n > 0) { f.fuel.add(t.fuel, n); g.world.touchStruct(f); }
    return;
  }
  // cook and craft: the inputs leave the crates, the result goes into them
  const r = t.r;
  if (!hasInputs(stockMap(sys), r)) return;
  for (const [id, n] of Object.entries(r.inputs)) takeStock(sys, id, n);
  keep(sys, st, r.out, r.n);
  g.stats.crafted = (g.stats.crafted || 0) + 1;
  g.sfxAt('craft', t.x, t.y, { vol: 0.35 });
}

// ------------------------------------------------------------------ woodcutting and mining
function nearestObj(sys, st, base, R, test) {
  const w = sys.g.world; let best = null, bd = 1e9;
  loadedScan(w, base.x, base.y, R, (x, y) => {
    const o = w.obj(x, y); if (!o) return false;
    const d = OBJ_BY_ID[o]; if (!d || !test(d, x, y) || sys.isClaimed(x, y)) return false;
    const dd = Math.abs(x - st.x) + Math.abs(y - st.y); if (dd < bd) { bd = dd; best = { x, y, d }; }
    return false;
  });
  return best;
}
function woodFind(sys, st, base) {
  const w = sys.g.world, m = stockMap(sys);
  // plant saplings back: on bare fertile ground at the edge of the outpost, away from fields and buildings
  const sapling = Object.keys(SAPLING_TYPES).find((id) => id !== 'sapling_fruit' && (m.get(id) || 0) > 0);
  if (sapling && (st._sow = (st._sow || 0) + 1) % 3 === 0) {
    let spot = null, bd = 1e9;
    loadedScan(w, base.x, base.y, base.r + 6, (x, y) => {
      const r = Math.max(Math.abs(x - base.x), Math.abs(y - base.y));
      if (r < base.r - 6 || sys.isClaimed(x, y) || w.obj(x, y) || w.floor(x, y) || w.block(x, y) || w.structAt(x, y) || isTilled(w, x, y)) return false;
      const g = GROUND_BY_ID[w.ground(x, y)]; if (!g || !g.fertile || g.water) return false;
      if ((x * 7 + y * 13) % 5) return false;   // spread them out
      const d = Math.abs(x - st.x) + Math.abs(y - st.y); if (d < bd) { bd = d; spot = [x, y]; }
      return false;
    });
    if (spot) return claimed(sys, { kind: 'sow', sapling, x: spot[0] + 0.5, y: spot[1] + 0.5, tx: spot[0], ty: spot[1], time: 1, skill: 'farm', label: 'Planting a sapling' });
  }
  if ((m.get('wood') || 0) >= STOCK_CAP.wood) { st.why = 'The crates hold plenty of wood'; return null; }
  const tr = nearestObj(sys, st, base, base.r + 12, (d) => TREES.has(d.key));
  if (!tr) { st.why = 'No trees near the outpost'; return null; }
  return claimed(sys, { kind: 'chop', x: tr.x + 0.5, y: tr.y + 0.9, tx: tr.x, ty: tr.y, time: tr.d.key === 'tree_dead' ? 3.5 : 4.5, skill: 'gather', stop: 1.1, label: 'Chopping a ' + tr.d.name.toLowerCase() });
}
function mineFind(sys, st, base) {
  const w = sys.g.world, m = stockMap(sys);
  const rock = nearestObj(sys, st, base, base.r + 12, (d) => ROCKS.has(d.key) && (d.key !== 'rock_small' || (m.get('stone') || 0) < STOCK_CAP.stone));
  if (rock) return claimed(sys, { kind: 'break', x: rock.x + 0.5, y: rock.y + 0.9, tx: rock.x, ty: rock.y, time: rock.d.key === 'scrap_heap' ? 4 : 3.5, skill: 'gather', stop: 1.1, label: 'Breaking ' + rock.d.name.toLowerCase() });
  // ore: the deposits nearest the outpost that no drill sits on
  let best = null, bd = 1e9;
  loadedScan(w, base.x, base.y, base.r + 8, (x, y) => {
    const ore = w.ore(x, y); if (!ore) return false;
    const od = ORE_BY_ID[ore]; if (!od || od.drill || w.structAt(x, y) || w.block(x, y) || w.obj(x, y) || sys.isClaimed(x, y)) return false;
    if ((m.get(od.item) || 0) >= (STOCK_CAP[od.item] || 300)) return false;   // enough of that ore
    const d = Math.abs(x - st.x) + Math.abs(y - st.y) + (od.slow ? 6 : 0); if (d < bd) { bd = d; best = { x, y, od }; }
    return false;
  });
  if (!best) { st.why = 'No rocks or ore near the outpost'; return null; }
  return claimed(sys, { kind: 'dig', x: best.x + 0.5, y: best.y + 0.9, tx: best.x, ty: best.y, time: 3 * (best.od.slow || 1), skill: 'gather', stop: 1.1, label: 'Digging ' + itemName(best.od.item).toLowerCase() });
}
function gatherDone(sys, st, t) {
  const g = sys.g, w = g.world;
  if (t.kind === 'sow') {
    if (w.obj(t.tx, t.ty) || takeStock(sys, t.sapling, 1) < 1) return;
    w.setObj(t.tx, t.ty, O.sapling, SAPLING_TYPES[t.sapling] & 3);
    g.sfxAt('plant', t.x, t.y, { vol: 0.4 });
    return;
  }
  if (t.kind === 'dig') {
    const od = ORE_BY_ID[w.ore(t.tx, t.ty)]; if (!od) return;
    const amt = w.get('oreAmt', t.tx, t.ty), n = Math.min(amt, 2);
    keep(sys, st, od.item, n);
    w.setOre(t.tx, t.ty, amt - n > 0 ? od.id : 0, Math.max(0, amt - n));
    g.sfxAt('mine', t.x, t.y, { vol: 0.45 });
    return;
  }
  const d = OBJ_BY_ID[w.obj(t.tx, t.ty)];
  if (!d || !(t.kind === 'chop' ? TREES.has(d.key) : ROCKS.has(d.key))) return;
  w.setObj(t.tx, t.ty, 0);
  rollInto(sys, st, d.drops);
  g.events.emit('objBroken', d, t.tx, t.ty);
  g.fx.burst(t.tx + 0.5, t.ty + 0.6, d.color || '#8a6a4a', 8);
  g.sfxAt(t.kind === 'chop' ? 'chop' : 'mine', t.x, t.y, { vol: 0.5, pitch: t.kind === 'chop' ? 0.7 : 1 });
}

// ------------------------------------------------------------------ hunting (the chase itself is Settler._hunt)
// Game near the outpost that is awake: animals (and arrows) far from the player stand still, so a
// hunter only hunts while the player is around.
export function preyFor(sys, st, base) {
  if (stock(sys, 'raw_meat') >= STOCK_CAP.raw_meat) { st.why = 'The crates hold plenty of meat'; return null; }
  const p = sys.g.player, awake = (e) => !p || Math.abs(e.x - p.x) + Math.abs(e.y - p.y) < ACTIVE_R - 4;
  const prey = sys.g.world.nearest(base.x, base.y, base.r + 16, (e) => e.kind === 'mob' && !e.dead && !e.removed && e.team === 'wild' && PREY.has(e.type) && awake(e));
  if (!prey) st.why = 'No game near the outpost';
  return prey;
}
function huntFind(sys, st, base) {
  // what the last kill dropped: carry it home
  const w = sys.g.world;
  const isCatch = (e) => e.kind === 'drop' && !e.removed && !e.bag && (e.pickDelay || 0) <= 0 && ['raw_meat', 'leather', 'bone', 'feather'].includes(e.item.id) && !sys.isClaimed(Math.floor(e.x), Math.floor(e.y));
  const drops = w.near(st.x, st.y, 9, isCatch);
  if (st.catchAt) drops.push(...w.near(st.catchAt.x, st.catchAt.y, 4, isCatch));   // where the last kill fell
  if (!drops.length) { st.catchAt = null; st.why = st.why || 'No game near the outpost'; return null; }
  const e = drops.sort((a, b) => Math.hypot(a.x - st.x, a.y - st.y) - Math.hypot(b.x - st.x, b.y - st.y))[0];
  return claimed(sys, { kind: 'pickup', ent: e, x: e.x, y: e.y, tx: Math.floor(e.x), ty: Math.floor(e.y), time: 0.4, stop: 0.6, skill: 'haul', label: 'Carrying the catch' });
}

// ------------------------------------------------------------------ crafting
function craftFind(sys, st, base) {
  const near = structsNear(sys, base), m = stockMap(sys), g = sys.g;
  const st8 = new Set(['hand']); for (const s of near) if (s.def.station) st8.add(s.def.station);
  const lab = near.some((s) => s.def.kind === 'lab');
  let best = null, bs = 1e9;
  for (const [id, want, need] of craftKeep(g)) {
    if (need === 'lab' && !lab) continue;
    const have = m.get(id) || 0; if (have >= want) continue;
    const r = HAND_RECIPES.find((x) => x.out === id && x.at.some((a) => st8.has(a)) && (!x.unlock || g.unlocks.has(x.unlock) || g.difficulty.freeBuild) && hasInputs(m, x));
    if (!r) continue;
    const score = have / want;
    if (score < bs) { bs = score; best = r; }
  }
  if (!best) { st.why = 'Nothing to make: the crates lack materials or are well stocked'; return null; }
  const where = best.at.includes('hand') ? sys.storages() : near.filter((s) => best.at.includes(s.def.station));
  const s = nearestOf(where, st);
  if (!s) { st.why = 'Needs a crate or bench at the outpost'; return null; }
  return onStruct(s, { kind: 'craft', r: best, time: Math.max(1.5, best.time * 2), skill: 'work', label: 'Making ' + itemName(best.out).toLowerCase(), tx: -1e6, ty: -1e6 });
}

// ------------------------------------------------------------------ machines
function machinesFind(sys, st, base) {
  const g = sys.g, F = g.sys.factory, m = stockMap(sys);
  const list = structsNear(sys, base).filter((s) => !sys.isClaimed(s.x, s.y) && (s.outs || s.fuel || s.ins) && !s.inv);
  let best = null, bp = -1;
  const offer = (p, s, t) => { if (p > bp) { bp = p; best = onStruct(s, t); } };
  for (const s of list) {
    const k = s.def.kind;
    // empty what a machine made (urgent when full)
    if (s.outs && !s.outs.isEmpty()) offer(s.outs.freeSlots() === 0 ? 9 : 4, s, { kind: 'unload', time: 0.8, skill: 'haul', label: 'Emptying the ' + s.def.name.toLowerCase() });
    // fuel (the cook looks after campfires; machines prefer coal)
    if (s.fuel && k !== 'campfire') {
      let have = 0; for (const sl of s.fuel.slots) if (sl) have += sl.n;
      const fuel = ['coal', 'wood', 'plank'].find((id) => (m.get(id) || 0) > 0 && s.fuel.room(id) > 0);
      if (have < 5 && fuel) offer(have === 0 ? 8 : 5, s, { kind: 'refuel', fuel, time: 0.8, skill: 'haul', label: 'Fuelling the ' + s.def.name.toLowerCase() });
    }
    if (!s.ins) continue;
    let inside = 0; for (const sl of s.ins.slots) if (sl) inside += sl.n;
    if (k === 'lab') {
      // each disk the chosen research uses, the one the terminal is lowest on first (a terminal full of
      // Salvage data still needs its Circuit data for tier 2)
      const d = researchDisks(g).filter((x) => s.ins.count(x) < 4 && (m.get(x) || 0) > 0 && s.ins.room(x) > 0).sort((a, b) => s.ins.count(a) - s.ins.count(b))[0];
      if (d) offer(s.ins.count(d) === 0 ? 7 : 3, s, { kind: 'load', id: d, time: 0.8, skill: 'haul', label: 'Loading ' + itemName(d).toLowerCase() + ' into the ' + s.def.name.toLowerCase() });
      continue;
    }
    if (inside >= 4) continue;
    // what goes in: ore for smelters (stone only when there is plenty), data for labs, ammo for turrets
    let id = null;
    if (k === 'machine' && F) {
      for (const [iid, n] of m) {
        if (!F.usesInput(s, iid)) continue;
        // keep what people need: building stone, plates for crafting, food for eating
        if ((iid === 'stone' && n < 120) || (iid === 'iron_plate' && n < 40) || (ITEM[iid].food && n < 30)) continue;
        id = iid; break;
      }
    } else if (k === 'turret') id = (m.get(s.def.ammo) || 0) > 0 ? s.def.ammo : null;
    else if (k === 'bloomer') id = (m.get('fertilizer') || 0) > 0 ? 'fertilizer' : null;
    else if (k === 'terraformer') id = (m.get('bio_gel') || 0) > 0 ? 'bio_gel' : null;
    if (id) offer(inside === 0 ? 7 : 3, s, { kind: 'load', id, time: 0.8, skill: 'haul', label: 'Loading ' + itemName(id).toLowerCase() + ' into the ' + s.def.name.toLowerCase() });
  }
  if (!best) { st.why = 'Machines are fuelled, fed and empty'; return null; }
  best.tx = best.s.x; best.ty = best.s.y;
  return claimed(sys, best);
}
function machinesDone(sys, st, t) {
  const s = t.s, g = sys.g; if (!s || s.removed) return;
  if (t.kind === 'unload' && s.outs) {
    for (let i = 0; i < s.outs.size; i++) { const sl = s.outs.slots[i]; if (!sl) continue; s.outs.slots[i] = null; keep(sys, st, sl.id, sl.n); }
    s.outs.changed();
  } else if (t.kind === 'refuel' && s.fuel) {
    const n = takeStock(sys, t.fuel, Math.min(10, s.fuel.room(t.fuel))); if (n) s.fuel.add(t.fuel, n);
  } else if (t.kind === 'load' && s.ins) {
    const n = takeStock(sys, t.id, Math.min(t.id === s.def.ammo ? 40 : 10, s.ins.room(t.id))); if (n) s.ins.add(t.id, n);
  }
  g.world.touchStruct(s);
}

// ------------------------------------------------------------------ dispatch
// ------------------------------------------------------------------ building
// How the crates can pay for one id: the thing itself, or a recipe planned on the crates' contents
// (intermediates included: planks from wood for a wall). { used, extra, n, direct } or null.
function makeFromCrates(sys, id, m = stockMap(sys)) {
  if ((m.get(id) || 0) > 0) return { used: new Map([[id, 1]]), extra: new Map(), n: 1, direct: true };
  const cr = sys.g.crafting, stations = cr.knownStations();
  for (const r of handRecipesFor(id)) {
    if (!cr.usable(r, stations)) continue;
    const pl = cr.plan(r, 1, stations, m);
    if (pl.ok) return { used: pl.used, extra: pl.extra, n: r.n, direct: false };
  }
  return null;
}
function payFromCrates(sys, st, id, how) {
  const m = stockMap(sys);
  for (const [k, n] of how.used) if ((m.get(k) || 0) < n) return false;
  for (const [k, n] of how.used) takeStock(sys, k, n);
  for (const [k, n] of how.extra) keep(sys, st, k, n);
  if (!how.direct && how.n > 1) keep(sys, st, id, how.n - 1);
  return true;
}
// sys.rebuild: walls enemies broke inside the outpost, { x, y, id (block id), key, data (paint) }
function buildFind(sys, st, base) {
  const g = sys.g, w = g.world, m = stockMap(sys);
  let best = null, bd = 1e9;
  const consider = (t, x, y, bonus) => { if (sys.isClaimed(x, y)) return; const d = Math.abs(x - st.x) + Math.abs(y - st.y) + bonus; if (d < bd) { bd = d; best = { ...t, tx: x, ty: y }; } };
  // walls to put back: with the wall itself from the crates, or what it is made of
  if (sys.rebuild) sys.rebuild = sys.rebuild.filter((r) => !(w.isLoaded(r.x, r.y) && w.block(r.x, r.y)));   // (someone already did)
  for (const r of sys.rebuild || []) {
    if (w.block(r.x, r.y) || w.structAt(r.x, r.y)) continue;
    const how = makeFromCrates(sys, r.key, m); if (!how) continue;
    consider({ kind: 'rebuild', r, how, x: r.x + 0.5, y: r.y + 1.4, time: 2.2, skill: 'work', stop: 1.3, label: 'Rebuilding a wall' }, r.x, r.y, -6);
  }
  // cracked walls
  loadedScan(w, base.x, base.y, base.r, (x, y) => { if (w.block(x, y) && w.get('bhp', x, y) > 0) consider({ kind: 'mend', x: x + 0.5, y: y + 1.4, time: 1.6, skill: 'work', stop: 1.3, label: 'Mending a wall' }, x, y, 0); return false; });
  // damaged buildings
  for (const s of structsNear(sys, base)) if (s.def.hp && s.hp < s.def.hp - 0.5) consider({ kind: 'mend', s, ...standAt(s), time: 2, skill: 'work', stop: 1.3, label: 'Repairing the ' + s.def.name.toLowerCase() }, s.x, s.y, 0);
  // plans (P in build mode) inside the outpost, when the crates hold the thing or what it is made of
  let missing = null;
  if (!best && sys.plans && sys.plans.length) {
    const how = new Map();   // one plan per kind of thing (they cost the same)
    for (const p of sys.plans) {
      if (Math.abs(p.x + p.w / 2 - base.x) > base.r + 4 || Math.abs(p.y + p.h / 2 - base.y) > base.r + 4) continue;
      if (!how.has(p.id)) how.set(p.id, makeFromCrates(sys, p.id, m));
      const hw = how.get(p.id);
      if (!hw) { missing = missing || p; continue; }
      consider({ kind: 'construct', p, how: hw, x: p.x + p.w / 2, y: p.y + p.h + 0.35, time: p.w * p.h > 1 ? 3 : 1.4, skill: 'work', stop: 1.35, label: 'Building ' + itemName(p.id).toLowerCase() }, p.x, p.y, 4);
    }
  }
  if (!best) { st.why = missing ? 'The plans need ' + itemName(missing.id).toLowerCase() + ' (or its materials) in the crates' : 'Nothing to build or mend'; return null; }
  return claimed(sys, best);
}
function buildDone(sys, st, t) {
  const g = sys.g, w = g.world;
  if (t.kind === 'construct') {
    const p = t.p; if (!sys.plans.includes(p)) return;
    if (!payFromCrates(sys, st, p.id, t.how)) return;
    if (!g.build.buildPlan(p)) for (const [id, n] of t.how.used) keep(sys, st, id, n);   // something is in the way: materials back
    return;
  }
  if (t.kind === 'mend') {
    if (t.s) { if (!t.s.removed) { t.s.hp = t.s.def.hp; w.touchStruct(t.s); } }
    else if (w.block(t.tx, t.ty)) w.set('bhp', t.tx, t.ty, 0);
    g.sfxAt('place', t.x, t.y, { vol: 0.35 });
    return;
  }
  // rebuild: pay with the wall from the crates, or its materials
  const r = t.r;
  if (w.block(r.x, r.y) || w.structAt(r.x, r.y) || w.near(r.x + 0.5, r.y + 0.5, 0.7, (e) => !e.removed && e.kind !== 'drop' && e.r).length) return;
  if (!payFromCrates(sys, st, r.key, t.how)) return;
  w.setBlock(r.x, r.y, r.id, (r.data || 0) & ~128);   // (shut, if it was a door)
  sys.rebuild = sys.rebuild.filter((x) => x !== r);
  g.sfxAt('place', t.x, t.y, { vol: 0.5 });
}

// ------------------------------------------------------------------ study
function studyFind(sys, st, base) {
  const R = sys.g.sys.research, labs = structsNear(sys, base).filter((s) => s.def.kind === 'lab');
  if (!labs.length) { st.why = 'Needs a research terminal at the outpost'; return null; }
  if (!R || !R.cur || R.isDone(R.cur)) { st.why = 'No research chosen (press T)'; return null; }
  const s = nearestOf(labs.filter((l) => !sys.isClaimed(l.x, l.y)), st) || nearestOf(labs, st);
  return onStruct(s, { kind: 'study', time: 10, skill: 'work', label: 'Studying at the terminal', tx: -1e6, ty: -1e6 });
}
function studyDone(sys, st, t) { const R = sys.g.sys.research; if (R && !t.s.removed) R.study(); }

const FIND = { farm: farmFind, cook: cookFind, wood: woodFind, mine: mineFind, hunt: huntFind, craft: craftFind, machines: machinesFind, study: studyFind, build: buildFind };
export function jobFind(sys, st, base) { const f = FIND[st.job]; return f ? f(sys, st, base) : null; }
const DONE = { till: farmDone, plant: farmDone, water: farmDone, harvest: farmDone, pick: farmDone, fuel: cookDone, cook: cookDone, craft: cookDone,
  chop: gatherDone, break: gatherDone, dig: gatherDone, sow: gatherDone, unload: machinesDone, refuel: machinesDone, load: machinesDone, study: studyDone, mend: buildDone, rebuild: buildDone, construct: buildDone };
// true when it was one of these tasks
export function jobDone(sys, st, t) { const f = DONE[t.kind]; if (!f) return false; f(sys, st, t); return true; }
