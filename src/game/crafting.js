// Hand crafting: which recipes the player can use (by nearby stations and unlocks), a plan that
// also makes missing intermediates from raw materials (one click crafts planks for the wall),
// a timed queue, and instant crafting for the build menu. Materials come from the bag first, then
// from crates and shelves near the player (nearest first), so nothing needs taking out by hand.
import { RECIPES, recipeAt, HAND_STATIONS } from '../data/recipes.js';
import { ITEM } from '../data/items.js';

const BY_OUT = new Map();
for (const r of RECIPES) {
  if (!r.at.some((a) => HAND_STATIONS.includes(a))) continue; // machine-only recipes are not hand-craftable
  if (!BY_OUT.has(r.out)) BY_OUT.set(r.out, []);
  BY_OUT.get(r.out).push(r);
}
export const handRecipesFor = (id) => BY_OUT.get(id) || [];
export const HAND_RECIPES = RECIPES.filter((r) => r.at.some((a) => HAND_STATIONS.includes(a)));

// Storage within this many tiles of the player (to its centre, plus one, as for stations) lends its contents.
export const STORAGE_RADIUS = 5;

export class Crafting {
  constructor(game) {
    this.game = game;
    this.queue = []; // { r, count, t, time, used: Map, extra: Map }
  }
  reset() { this.queue.length = 0; }

  // Stations within reach of the player ('hand' always).
  nearStations(radius = 5) {
    const g = this.game, p = g.player, out = new Set(['hand']);
    if (g.difficulty.freeBuild) { for (const s of HAND_STATIONS) out.add(s); return out; }
    for (const s of g.world.structsIn(Math.floor(p.x - radius), Math.floor(p.y - radius), Math.floor(p.x + radius), Math.floor(p.y + radius))) {
      if (s.def.station && Math.hypot(s.cx - p.x, s.cy - p.y) <= radius + 1) out.add(s.def.station);
    }
    return out;
  }
  // Storage (crates, shelves) near the player, nearest first.
  nearStorage(radius = STORAGE_RADIUS) {
    const g = this.game, p = g.player, out = [];
    if (!p || !g.world) return out;
    const r = radius + 1;
    for (const s of g.world.structsIn(Math.floor(p.x - r), Math.floor(p.y - r), Math.floor(p.x + r), Math.floor(p.y + r))) {
      if (!s.inv || s.removed || s.def.kind !== 'storage' || (s.st && s.st.town)) continue;
      const d = Math.hypot(s.cx - p.x, s.cy - p.y);
      if (d <= r) out.push([d, s]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  }
  // Where materials come from: the bag first, then nearby storage.
  sources() { return [this.game.player.inv, ...this.nearStorage().map((s) => s.inv)]; }
  // Everything usable for crafting, by item id (items with their own data, like worn tools, never count).
  haveMap() {
    const have = new Map();
    for (const inv of this.sources()) for (const s of inv.slots) if (s && !s.d) have.set(s.id, (have.get(s.id) || 0) + s.n);
    return have;
  }
  // How many of id the player can use: the bag plus nearby storage.
  count(id) { let n = 0; for (const inv of this.sources()) n += inv.count(id); return n; }
  // Changes whenever anything crafting reads changes (to redraw lists).
  sourcesRev() { return this.nearStorage().map((s) => s.id + ':' + s.inv.rev).join(',') + '|' + this.game.player.inv.rev; }
  // Takes up to n of id: the bag first, then the nearest storage. Returns how many it took.
  takeFrom(id, n) {
    let left = n;
    for (const inv of this.sources()) { if (left <= 0) break; left -= inv.remove(id, left); }
    return n - left;
  }
  // Stations ever built (the build menu may use their recipes anywhere).
  knownStations() {
    const out = new Set(['hand', ...this.game.knownStations]);
    if (this.game.difficulty.freeBuild) for (const s of HAND_STATIONS) out.add(s);
    return out;
  }
  unlocked(r) { return !r.unlock || this.game.unlocks.has(r.unlock) || this.game.difficulty.freeBuild; }
  usable(r, stations) { return this.unlocked(r) && r.at.some((a) => stations.has(a)); }

  // Plan `times` crafts of recipe r with the bag and nearby storage (base: a haveMap() to reuse).
  // Returns { ok, used: Map(id->n to take), extra: Map(leftover intermediates), missing: Map, time, steps }
  plan(r, times = 1, stations = this.nearStations(), base = null) {
    const have = new Map(base || this.haveMap());
    const used = new Map(), extra = new Map(), missing = new Map();
    const steps = [];
    let time = 0;
    const take = (id, n) => {
      const h = have.get(id) || 0, u = Math.min(h, n);
      if (u > 0) { have.set(id, h - u); used.set(id, (used.get(id) || 0) + u); }
      return n - u;
    };
    const addExtra = (id, n) => { if (n > 0) extra.set(id, (extra.get(id) || 0) + n); };
    const takeExtra = (id, n) => { const e = extra.get(id) || 0, u = Math.min(e, n); if (u) extra.set(id, e - u); return n - u; };
    const go = (rec, k, depth, stack) => {
      for (const [id, per] of Object.entries(rec.inputs)) {
        let need = per * k;
        need = takeExtra(id, need);
        need = take(id, need);
        if (need <= 0) continue;
        const sub = depth < 4 && !stack.has(id) ? handRecipesFor(id).find((x) => this.usable(x, stations)) : null;
        if (!sub) { missing.set(id, (missing.get(id) || 0) + need); continue; }
        const kk = Math.ceil(need / sub.n);
        stack.add(id);
        go(sub, kk, depth + 1, stack);
        stack.delete(id);
        addExtra(id, kk * sub.n - need);
      }
      steps.push({ r: rec, n: k });
      time += rec.time * k;
    };
    go(r, times, 0, new Set([r.out]));
    for (const [id, n] of [...extra]) if (n <= 0) extra.delete(id);
    return { ok: missing.size === 0, used, extra, missing, time, steps };
  }
  // How many times r could be crafted right now (0..max)
  maxCraftable(r, stations, max = 99, base = null) {
    if (!this.usable(r, stations)) return 0;
    if (this.game.difficulty.freeBuild) return max;
    const have = base || this.haveMap();
    let lo = 0, hi = max;
    if (!this.plan(r, 1, stations, have).ok) return 0;
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (this.plan(r, mid, stations, have).ok) lo = mid; else hi = mid - 1; }
    return lo;
  }
  _consume(used) { for (const [id, n] of used) this.takeFrom(id, n); }
  _refund(used) { for (const [id, n] of used) this.game.giveItem(id, n, null, { silent: true }); }

  // Queue `times` crafts. Returns true if queued.
  enqueue(r, times = 1) {
    const g = this.game, stations = this.nearStations();
    if (!this.usable(r, stations)) { g.toast('You need to be near the right station', { kind: 'bad' }); return false; }
    if (g.difficulty.freeBuild) { g.giveItem(r.out, r.n * times); g.sfx('craft'); return true; }
    const pl = this.plan(r, times, stations);
    if (!pl.ok) { g.toast('Missing: ' + [...pl.missing].map(([id, n]) => `${n} ${ITEM[id] ? ITEM[id].name : id}`).join(', '), { kind: 'bad' }); g.sfx('ui_deny'); return false; }
    this._consume(pl.used);
    const last = this.queue[this.queue.length - 1];
    if (last && last.r === r && last.t === 0 && this.queue.length > 1) { last.count += times; last.time += pl.time; for (const [id, n] of pl.used) last.used.set(id, (last.used.get(id) || 0) + n); for (const [id, n] of pl.extra) last.extra.set(id, (last.extra.get(id) || 0) + n); }
    else this.queue.push({ r, count: times, t: 0, time: Math.max(0.2, pl.time), used: pl.used, extra: pl.extra });
    g.sfx('ui_click');
    return true;
  }
  cancel(i) {
    const j = this.queue[i]; if (!j) return;
    this.queue.splice(i, 1);
    this._refund(j.used);
    this.game.toast('Crafting cancelled: materials returned');
  }
  // Craft one item instantly (build menu). Returns true if the item was made and placed in hand.
  craftNow(id) {
    const g = this.game;
    if (g.difficulty.freeBuild) return true;
    const stations = this.knownStations();
    const r = handRecipesFor(id).find((x) => this.usable(x, stations));
    if (!r) return false;
    const pl = this.plan(r, 1, stations);
    if (!pl.ok) return false;
    this._consume(pl.used);
    for (const [eid, n] of pl.extra) g.giveItem(eid, n, null, { silent: true });
    if (r.n > 1) g.giveItem(id, r.n - 1, null, { silent: true }); // extra units of the placeable go to the bag
    g.stats.crafted++;
    return true;
  }
  update(dt) {
    const j = this.queue[0];
    if (!j) return;
    j.t += dt;
    const per = j.time / j.count;
    while (j.count > 0 && j.t >= per) {
      j.t -= per; j.time -= per; j.count--;
      this.game.giveItem(j.r.out, j.r.n);
      this.game.stats.crafted++;
      this.game.events.emit('crafted', j.r.out, j.r.n);
      this.game.sfx('craft');
    }
    if (j.count <= 0) {
      for (const [id, n] of j.extra) this.game.giveItem(id, n, null, { silent: true });
      this.queue.shift();
    }
  }
  save() { return this.queue.map((j) => ({ r: j.r.id, c: j.count, t: j.t, time: j.time, u: [...j.used], e: [...j.extra] })); }
  load(arr, RECIPE) {
    this.queue = [];
    for (const o of arr || []) { const r = RECIPE[o.r]; if (r) this.queue.push({ r, count: o.c, t: o.t, time: o.time, used: new Map(o.u), extra: new Map(o.e) }); }
  }
}
