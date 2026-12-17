import test from 'node:test';
import assert from 'node:assert/strict';
import { Inventory } from '../../src/game/inventory.js';
import { isFuel } from '../../src/data/items.js';
import { nextFuel, fuelToAdd, addFuel, hasFuel } from '../../src/game/fuel.js';

// A campfire's fuel slot: one slot that takes only fuel.
const fuelSlot = (n = 1) => new Inventory(n, { filter: (id) => isFuel(id) });

test('the fuel button moves wood from the bag into an empty campfire', () => {
  const bag = new Inventory(10); bag.add('wood', 12); bag.add('stone', 5);
  const fuel = fuelSlot();
  assert.deepEqual(fuelToAdd(bag, fuel), { id: 'wood', n: 5 });
  assert.deepEqual(addFuel(bag, fuel), { id: 'wood', n: 5 });
  assert.equal(bag.count('wood'), 7);
  assert.equal(fuel.count('wood'), 5);
  assert.equal(bag.count('stone'), 5);
});

test('wood before coal, more of what already burns, never fuel cells', () => {
  const bag = new Inventory(10); bag.add('coal', 3); bag.add('wood', 2); bag.add('fuel_cell', 4);
  const fuel = fuelSlot();
  assert.equal(nextFuel(bag, fuel), 'wood');
  fuel.add('coal', 1);   // the one slot holds coal, so only coal fits
  assert.equal(nextFuel(bag, fuel), 'coal');
  const cells = new Inventory(10); cells.add('fuel_cell', 4);
  assert.equal(nextFuel(cells, fuelSlot()), null);
  assert.equal(hasFuel(cells, fuelSlot()), false);
});

test('a full slot takes nothing, an empty bag gives nothing, a short bag gives what it has', () => {
  const bag = new Inventory(10); bag.add('wood', 50);
  const full = fuelSlot(); full.add('wood', 99);
  assert.equal(addFuel(bag, full), null);
  assert.equal(bag.count('wood'), 50);
  assert.equal(hasFuel(bag, full), true);   // the button says "slot full", not "no fuel"
  assert.equal(addFuel(new Inventory(5), fuelSlot()), null);
  const two = new Inventory(10); two.add('wood', 2);
  assert.deepEqual(addFuel(two, fuelSlot()), { id: 'wood', n: 2 });
  assert.equal(two.count('wood'), 0);
});
