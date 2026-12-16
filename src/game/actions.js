// Click actions. Trackpad-first: one click does the obvious thing for what is under the pointer
// (chop, mine, open, harvest, attack, place...). Systems register handlers:
//   game.actions.register({ id, prio, test(game, t) -> info | null, run(game, t, info) -> bool })
// test() returns null when it does not apply, else info:
//   { label: 'Chop', icon?: 'i:axe_stone' (sprite key), reach?: tiles (default 2.2),
//     repeat?: bool (keep running while the target stays valid), cd?: seconds between repeats,
//     anim?: 'use' (player animation), face?: true (turn to face the target) }
// run() performs it once; return true to keep repeating (when info.repeat).
// The target t: { x, y (tile ints), px, py (pointer, float tiles), slot (held slot or null), hot (index),
//   ent (entity under pointer or null), struct, block (id), obj (id), odata, ground, floor, ore,
//   dist (player -> tile centre), shift, alt, viaKey: bool (E/Space instead of a click) }
export class Actions {
  constructor(game) { this.game = game; this.list = []; }
  register(h) {
    if (!h || !h.id) throw new Error('action needs an id');
    this.list = this.list.filter((x) => x.id !== h.id);
    this.list.push(h);
    this.list.sort((a, b) => (b.prio || 0) - (a.prio || 0));
    return () => { this.list = this.list.filter((x) => x !== h); };
  }
  resolve(t, filter = null) {
    for (const h of this.list) {
      if (filter && !filter(h)) continue;
      let info = null;
      try { info = h.test(this.game, t); } catch (e) { console.error('[action] test', h.id, e); }
      if (info) return { h, info };
    }
    return null;
  }
}

// Build a target description for a tile (and optional pointer position / entity).
export function makeTarget(game, x, y, px = x + 0.5, py = y + 0.5, ent = null) {
  const w = game.world, p = game.player;
  const slot = p.inv.slots[p.hot] || null;
  return {
    x, y, px, py, ent, slot, hot: p.hot,
    struct: w.structAt(x, y), block: w.block(x, y), obj: w.obj(x, y), odata: w.odata(x, y),
    ground: w.ground(x, y), floor: w.floor(x, y), ore: w.ore(x, y),
    dist: Math.hypot(x + 0.5 - p.x, y + 0.5 - (p.y - 0.2)),
    shift: false, alt: false, viaKey: false,
  };
}
