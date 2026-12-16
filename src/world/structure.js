// A placed structure (machine, furniture, station, belt...). Behaviour lives in systems keyed by def.kind.
import { STRUCT, footprint } from '../data/structures.js';
import { Inventory } from '../game/inventory.js';
import { isFuel } from '../data/items.js';

export class Structure {
  constructor(id, key, x, y, rot = 0) {
    const def = STRUCT[key];
    if (!def) throw new Error('unknown structure ' + key);
    this.id = id; this.key = key; this.def = def;
    this.x = x; this.y = y; this.rot = def.rotates || def.rotatesFree ? rot & 3 : 0;
    const [w, h] = footprint(def, this.rot);
    this.w = w; this.h = h;
    this.hp = def.hp; this.paint = 0; this.name = '';
    this.st = {};            // system state (JSON-safe)
    this.frame = 0;          // animation frame (render)
    this.animT = 0;
    this.working = false;    // drives animation, light, noise
    this.powered = false;    // set by power system
    this.power = 1;          // satisfaction 0..1
    this.net = null;         // power network (runtime)
    this.inv = null;         // storage inventory
    this.ins = null; this.outs = null; this.fuel = null; // machine slots
    this.flash = 0;          // hit flash timer
    const sl = def.slots;
    if (sl) {
      if (sl.store) this.inv = new Inventory(sl.store);
      if (sl.in) this.ins = new Inventory(sl.in);
      if (sl.out) this.outs = new Inventory(sl.out);
      if (sl.fuel) this.fuel = new Inventory(sl.fuel, { filter: (id) => isFuel(id) });
    }
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  covers(tx, ty) { return tx >= this.x && ty >= this.y && tx < this.x + this.w && ty < this.y + this.h; }
  // Tiles in front of the facing edge (for output), or behind (for input).
  frontTiles() { return edgeTiles(this, this.rot); }
  backTiles() { return edgeTiles(this, (this.rot + 2) & 3); }
  allInvs() { return [this.inv, this.ins, this.outs, this.fuel].filter(Boolean); }
  toJSON() {
    const o = { i: this.id, k: this.key, x: this.x, y: this.y };
    if (this.rot) o.r = this.rot;
    if (this.hp !== this.def.hp) o.hp = Math.round(this.hp);
    if (this.paint) o.p = this.paint;
    if (this.name) o.n = this.name;
    if (this.inv && !this.inv.isEmpty()) o.inv = this.inv.toJSON();
    if (this.ins && !this.ins.isEmpty()) o.in = this.ins.toJSON();
    if (this.outs && !this.outs.isEmpty()) o.out = this.outs.toJSON();
    if (this.fuel && !this.fuel.isEmpty()) o.fu = this.fuel.toJSON();
    if (Object.keys(this.st).length) o.st = this.st;
    return o;
  }
  static fromJSON(o) {
    if (!STRUCT[o.k]) return null;
    const s = new Structure(o.i, o.k, o.x, o.y, o.r || 0);
    if (o.hp != null) s.hp = o.hp;
    s.paint = o.p || 0; s.name = o.n || '';
    if (o.inv && s.inv) s.inv.load(o.inv);
    if (o.in && s.ins) s.ins.load(o.in);
    if (o.out && s.outs) s.outs.load(o.out);
    if (o.fu && s.fuel) s.fuel.load(o.fu);
    if (o.st) s.st = o.st;
    return s;
  }
}


// Tiles just outside the footprint edge facing direction d (0=E 1=S 2=W 3=N).
export function edgeTiles(s, d) {
  const out = [];
  if (d === 0) for (let j = 0; j < s.h; j++) out.push([s.x + s.w, s.y + j]);
  else if (d === 2) for (let j = 0; j < s.h; j++) out.push([s.x - 1, s.y + j]);
  else if (d === 1) for (let i = 0; i < s.w; i++) out.push([s.x + i, s.y + s.h]);
  else for (let i = 0; i < s.w; i++) out.push([s.x + i, s.y - 1]);
  // centre-out order so a 2-wide machine prefers its middle
  if (out.length > 2) { const m = Math.floor((out.length - 1) / 2); out.sort((a, b) => Math.abs(out.indexOf(a) - m) - Math.abs(out.indexOf(b) - m)); }
  return out;
}
