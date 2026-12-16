// Entity type registry: type -> factory(json, game) => Entity. Systems register their entity
// types at import time; the world uses this to restore saved entities and spawn worldgen ones.
// json always has t (type), x, y; fresh:true when spawned by worldgen (not loaded from a save).
const REG = new Map();
export function registerEntity(type, factory) { REG.set(type, factory); }
export function hasEntityType(type) { return REG.has(type); }
export function createEntity(json, game) {
  const f = REG.get(json.t);
  if (!f) return null;
  try { return f(json, game); } catch (e) { console.warn('[entity] could not create', json.t, e); return null; }
}
