import test from 'node:test';
import assert from 'node:assert/strict';
import { findPath } from '../../src/world/path.js';

// a wall along x = 5 from y = -20 to 20; everything else open
const wall = (x, y) => (x === 5 && y > -20 && y < 20 ? Infinity : 0);
const last = (p) => p[p.length - 1];

test('walks around a wall', () => {
  const p = findPath(0, 0, 10, 0, wall, { radius: 40 });
  assert.ok(p && p.length > 10);
  assert.deepEqual(last(p), [10, 0]);
  assert.ok(p.every(([x, y]) => wall(x, y) === 0));
});

test('a goal past the radius: null, or with partial a path that heads for it', () => {
  assert.equal(findPath(0, 0, 60, 3, () => 0, { radius: 24 }), null);
  const p = findPath(0, 0, 60, 3, () => 0, { radius: 24, partial: true });
  assert.ok(p && p.length >= 20, 'walks most of the way to the edge of the search area');
  const [ex, ey] = last(p);
  assert.ok(Math.hypot(60 - ex, 3 - ey) < 60 - 20);
});

test('a far goal behind a wall still gets a path around it', () => {
  // raiders spawn past the search radius with trees and walls in the way
  const p = findPath(0, 0, 40, 0, wall, { radius: 24, partial: true, maxNodes: 2000 });
  assert.ok(p && p.length > 0);
  assert.ok(p.every(([x, y]) => wall(x, y) === 0));
});
