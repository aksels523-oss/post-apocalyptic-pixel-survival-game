import test from 'node:test';
import assert from 'node:assert/strict';
import { Inventory } from '../../src/game/inventory.js';
import { Crafting, handRecipesFor, STORAGE_RADIUS } from '../../src/game/crafting.js';

// A crate as the world holds one: a 1x1 storage structure with its own inventory.
let nextId = 1;
const crate = (x, y, items = {}) => {
  const inv = new Inventory(16);
  for (const [id, n] of Object.entries(items)) inv.add(id, n);
  return { id: nextId++, x, y, w: 1, h: 1, cx: x + 0.5, cy: y + 0.5, inv, removed: false, def: { kind: 'storage' } };
};
// Just enough of a game for crafting by hand, with the player standing at (0.5, 0.5).
const game = (bag = {}, crates = []) => {
  const inv = new Inventory(30);
  for (const [id, n] of Object.entries(bag)) inv.add(id, n);
  const g = {
    player: { inv, x: 0.5, y: 0.5 }, difficulty: { freeBuild: false }, unlocks: new Set(), knownStations: [],
    world: { structsIn: (x0, y0, x1, y1) => crates.filter((s) => s.x + s.w > x0 && s.y + s.h > y0 && s.x <= x1 && s.y <= y1) },
    toast() {}, sfx() {}, giveItem() {}, stats: { crafted: 0 }, events: { emit() {} },
  };
  g.crafting = new Crafting(g);
  return g;
};
const campfire = handRecipesFor('campfire')[0];   // 5 stone + 4 wood, by hand

test('wood in a crate nearby counts, and is used after the wood in the bag', () => {
  const box = crate(2, 0, { wood: 10 });
  const g = game({ stone: 5, wood: 2 }, [box]);
  assert.equal(g.crafting.count('wood'), 12);
  assert.ok(g.crafting.plan(campfire).ok);
  assert.ok(g.crafting.enqueue(campfire, 1));
  assert.equal(g.player.inv.count('wood'), 0);
  assert.equal(g.player.inv.count('stone'), 0);
  assert.equal(box.inv.count('wood'), 8);
});

test('the nearest crate is used first', () => {
  const near = crate(1, 1, { wood: 3 }), far = crate(4, 0, { wood: 3 });
  const g = game({ stone: 5 }, [far, near]);
  assert.ok(g.crafting.enqueue(campfire, 1));
  assert.equal(near.inv.count('wood'), 0);
  assert.equal(far.inv.count('wood'), 2);
});

test('a crate out of reach does not count', () => {
  const box = crate(STORAGE_RADIUS + 4, 0, { wood: 10 });
  const g = game({ stone: 5 }, [box]);
  assert.equal(g.crafting.count('wood'), 0);
  assert.equal(g.crafting.plan(campfire).ok, false);
  assert.equal(g.crafting.enqueue(campfire, 1), false);
  assert.equal(box.inv.count('wood'), 10);
});

test('how many can be made counts the bag and every crate nearby', () => {
  const g = game({ stone: 10, wood: 4 }, [crate(2, 2, { wood: 4, stone: 5 }), crate(-2, 1, { wood: 4 })]);
  assert.equal(g.crafting.maxCraftable(campfire, g.crafting.nearStations()), 3);
  assert.equal(g.crafting.takeFrom('wood', 20), 12);
});
