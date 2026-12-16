// Registers every sprite. Each art module exports register(S).
import { S } from './core.js';
import * as terrain from './terrain.js';
import * as structures from './structures.js';
import * as machines from './machines.js';
import * as items from './items.js';
import * as objects from './objects.js';
import * as characters from './characters.js';

export function buildArt() {
  const t0 = performance.now();
  const times = {};
  for (const [name, m] of [['terrain', terrain], ['structures', structures], ['machines', machines], ['items', items], ['objects', objects], ['characters', characters]]) {
    const ts = performance.now();
    try { m.register(S); } catch (e) { console.error('[art] module failed: ' + name, e && e.stack || e); }
    times[name] = Math.round(performance.now() - ts);
  }
  const t1 = performance.now();
  S.pack();
  return { ms: Math.round(performance.now() - t0), regMs: Math.round(t1 - t0), count: S.keys().length, times };
}
export { S };
