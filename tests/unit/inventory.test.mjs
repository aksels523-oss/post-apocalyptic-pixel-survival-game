import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Inventory } from '../../src/game/inventory.js';

test('remove() returns how many it took; add() returns what did not fit', () => {
  const inv = new Inventory(4);
  assert.equal(inv.add('bullet', 5), 0);
  assert.equal(inv.remove('bullet', 2), 2);
  assert.equal(inv.remove('bullet', 9), 3);
  assert.equal(inv.remove('bullet', 1), 0);
  assert.equal(inv.count('bullet'), 0);
});

test('take() uses up exactly n, or nothing', () => {
  const inv = new Inventory(4);
  inv.add('bullet', 3);
  assert.equal(inv.take('bullet'), true);
  assert.equal(inv.count('bullet'), 2);
  assert.equal(inv.take('bullet', 5), false);
  assert.equal(inv.count('bullet'), 2, 'a failed take leaves the stack alone');
  assert.equal(inv.take('bullet', 2), true);
  assert.equal(inv.take('bullet'), false);
  assert.equal(inv.take('bullet', 0), false);
  assert.ok(inv.isEmpty());
});

// The game once treated remove()'s count as "what is missing" in eight places: turrets, guns, bows,
// the rover, blueprints, selling, the bloom emitter and the Terraformer each threw the item away and
// only worked when you had none. Paying for something must go through take().
test('no code compares the result of remove() with a number', () => {
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  walk(new URL('../../src', import.meta.url).pathname);
  const bad = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (/\.remove\([^()]*\)\s*(===|!==|==|!=|>=|<=|>|<)\s*\d/.test(line) && !/classList/.test(line)) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, [], 'use inv.take(id, n) to pay for things');
});
