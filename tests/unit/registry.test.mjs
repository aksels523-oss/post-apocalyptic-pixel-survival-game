import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM, ITEMS } from '../../src/data/items.js';
import { RECIPES } from '../../src/data/recipes.js';
import { RESEARCH, RESEARCH_BY } from '../../src/data/research.js';
import { LOOT, TRADER_STOCK } from '../../src/data/loot.js';
import { OBJECTS } from '../../src/data/objects.js';
import { BLOCKS } from '../../src/data/blocks.js';
import { ORES } from '../../src/data/ores.js';
import { MOBS } from '../../src/data/mobs.js';
import { BIOMES } from '../../src/data/biomes.js';
import { STRUCTURES } from '../../src/data/structures.js';
import { GROUND, GROUND_RENDER } from '../../src/data/ground.js';

const must = (id, where) => assert.ok(ITEM[id], `unknown item "${id}" in ${where}`);

test('recipes reference real items and research', () => {
  for (const r of RECIPES) {
    must(r.out, 'recipe ' + r.id);
    for (const k of Object.keys(r.inputs)) must(k, 'recipe ' + r.id);
    if (r.byproduct) for (const k of Object.keys(r.byproduct)) must(k, 'byproduct ' + r.id);
    if (r.unlock) assert.ok(RESEARCH_BY[r.unlock], `unknown research ${r.unlock} in recipe ${r.id}`);
    assert.ok(r.at.length > 0);
  }
});
test('research prereqs exist and every node unlocks or has effect', () => {
  for (const n of RESEARCH) {
    for (const p of n.req) assert.ok(RESEARCH_BY[p], `bad prereq ${p} in ${n.key}`);
    const unlocks = RECIPES.filter((r) => r.unlock === n.key);
    assert.ok(unlocks.length > 0 || n.effect, `research ${n.key} unlocks nothing`);
  }
});
test('drops and loot reference real items', () => {
  for (const [k, t] of Object.entries(LOOT)) for (const e of t.entries) must(e.item, 'loot ' + k);
  for (const e of TRADER_STOCK) must(e.item, 'trader');
  for (const o of OBJECTS) { for (const d of o.drops || []) must(d.item, 'obj ' + o.key); if (o.harvest) must(o.harvest.item, o.key); if (o.crop) { must(o.crop.seed, o.key); must(o.crop.item, o.key); } if (o.loot) assert.ok(LOOT[o.loot], 'loot table ' + o.loot); }
  for (const b of BLOCKS) for (const d of b.drops || []) must(d.item, 'block ' + b.key);
  for (const o of ORES) must(o.item, 'ore ' + o.key);
  for (const [k, m] of Object.entries(MOBS)) for (const d of m.drops || []) must(d.item, 'mob ' + k);
  for (const b of BIOMES) for (const s of [...b.wild, ...b.night]) assert.ok(MOBS[s.mob], 'mob ' + s.mob);
});
test('every placeable and every non-raw item can be obtained', () => {
  const craftable = new Set(RECIPES.map((r) => r.out));
  for (const r of RECIPES) if (r.byproduct) for (const k of Object.keys(r.byproduct)) craftable.add(k);
  const dropped = new Set();
  for (const o of OBJECTS) { for (const d of o.drops || []) dropped.add(d.item); if (o.harvest) dropped.add(o.harvest.item); if (o.crop) dropped.add(o.crop.item); }
  for (const b of BLOCKS) for (const d of b.drops || []) dropped.add(d.item);
  for (const o of ORES) dropped.add(o.item);
  for (const m of Object.values(MOBS)) for (const d of m.drops || []) dropped.add(d.item);
  for (const t of Object.values(LOOT)) for (const e of t.entries) dropped.add(e.item);
  for (const e of TRADER_STOCK) dropped.add(e.item);
  const special = new Set(['dirt', 'dirty_water', 'fish', 'honey', 'scrip', 'sand', 'stone', 'ice']);
  const missing = ITEMS.filter((it) => !craftable.has(it.id) && !dropped.has(it.id) && !special.has(it.id)).map((i) => i.id);
  assert.deepEqual(missing, [], 'unobtainable items: ' + missing.join(','));
});
test('ids are unique and render types cover ground', () => {
  const ids = new Set(); for (const it of ITEMS) { assert.ok(!ids.has(it.id), 'dup item ' + it.id); ids.add(it.id); }
  const sk = new Set(); for (const s of STRUCTURES) { assert.ok(!sk.has(s.key), 'dup struct ' + s.key); sk.add(s.key); }
  for (const g of GROUND) if (g.key !== 'grass') assert.ok(GROUND_RENDER.includes(g.key), 'render type ' + g.key);
});
