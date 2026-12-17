// Progression reachability: starting from what the world gives (gathering, loot, mobs, fishing, the
// trader), with no research done, can a player reach every research, every recipe and the
// Terraformer? Each pass adds what the stations, machines, drills and research known so far allow,
// until nothing changes. A dead end anywhere in the data shows up as a named failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES } from '../../src/data/recipes.js';
import { RESEARCH } from '../../src/data/research.js';
import { STRUCTURES } from '../../src/data/structures.js';
import { OBJECTS } from '../../src/data/objects.js';
import { ORES } from '../../src/data/ores.js';
import { MOBS } from '../../src/data/mobs.js';
import { LOOT, TRADER_STOCK } from '../../src/data/loot.js';
import { ITEMS, ITEM } from '../../src/data/items.js';
import { BLOCKS } from '../../src/data/blocks.js';
import { GROUND } from '../../src/data/ground.js';

const POWER_KINDS = new Set(['generator', 'solar', 'wind']);

function worldSources() {
  const raw = new Set();
  for (const o of OBJECTS) {
    for (const d of o.drops || []) raw.add(d.item);
    if (o.harvest) raw.add(o.harvest.item);
    if (o.crop) { raw.add(o.crop.item); raw.add(o.crop.seed); }
  }
  for (const b of BLOCKS) for (const d of b.drops || []) raw.add(d.item);           // rock walls and ore veins (pickaxe)
  for (const g of GROUND) if (g.dig && g.dig.item) raw.add(g.dig.item);            // shovel: dirt, sand...
  for (const o of ORES) if (!o.drill) raw.add(o.item);                                // surface deposits by hand
  for (const m of Object.values(MOBS)) for (const d of m.drops || []) raw.add(d.item);
  for (const t of Object.values(LOOT)) for (const e of t.entries || []) raw.add(e.item);
  for (const e of TRADER_STOCK) raw.add(e.item);
  for (const id of ['fish', 'scrap', 'relic_scrap', 'blueprint']) raw.add(id);  // fishing, settler finds
  return raw;
}

function solve() {
  const have = worldSources(), done = new Set(), how = new Map();
  for (const id of have) how.set(id, 'world');
  const add = (id, why) => { if (!have.has(id)) { have.add(id); how.set(id, why); return true; } return false; };
  for (let pass = 0; pass < 200; pass++) {
    let changed = false;
    const built = STRUCTURES.filter((d) => have.has(d.key));
    const power = built.some((d) => POWER_KINDS.has(d.kind));
    const ok = (d) => !(d.power > 0) || power;
    const at = new Set(['hand']);
    for (const d of built) {
      if (d.station) at.add(d.station);
      if (d.kind === 'machine' && d.group && ok(d)) { at.add(d.group); if (d.group === 'cook') { at.add('kitchen'); at.add('fire'); } }
    }
    // drills mine the deposits; the pump draws water
    for (const d of built) {
      if (d.kind === 'drill' && ok(d)) for (const o of ORES) if ((o.drill ? o.drill === d.key : d.onOre === true) || d.onOre === o.key) changed = add(o.item, d.key) || changed;
      if (d.kind === 'pump' && ok(d)) changed = add('dirty_water', d.key) || changed;
    }
    for (const r of RECIPES) {
      if (r.unlock && !done.has(r.unlock)) continue;
      if (!r.at.some((a) => at.has(a))) continue;
      if (!Object.keys(r.inputs).every((id) => have.has(id))) continue;
      changed = add(r.out, 'recipe ' + r.id) || changed;
    }
    const lab = built.some((d) => d.kind === 'lab');
    for (const n of RESEARCH) {
      if (done.has(n.key) || !lab) continue;
      if (!n.req.every((k) => done.has(k)) || !n.disks.every((id) => have.has(id))) continue;
      done.add(n.key); changed = true;
    }
    if (!changed) break;
  }
  return { have, done, how };
}

const { have, done } = solve();

test('every research can be completed from a fresh start', () => {
  const stuck = RESEARCH.filter((n) => !done.has(n.key)).map((n) => `${n.key} (needs ${[...n.req, ...n.disks.filter((d) => !have.has(d))].join(', ')})`);
  assert.deepEqual(stuck, []);
});

test('every recipe can be made once its research is done', () => {
  const stuck = RECIPES.filter((r) => !have.has(r.out)).map((r) => `${r.id} at ${r.at.join('/')} needs ${Object.keys(r.inputs).filter((id) => !have.has(id)).join(', ') || '(a station or machine)'}`);
  assert.deepEqual(stuck, []);
});

test('the Terraformer and its fuel are reachable', () => {
  assert.ok(have.has('terraformer'), 'terraformer');
  assert.ok(have.has('bio_gel'), 'bio_gel');
});

test('every item can be obtained somewhere', () => {
  const internal = new Set(['big_pack']);   // the bag you drop when you faint
  const missing = ITEMS.map((i) => i.id).filter((id) => !have.has(id) && !internal.has(id) && ITEM[id]);
  assert.deepEqual(missing, []);
});
