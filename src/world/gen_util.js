// Shared helpers for the world generator (pure functions + the Stamp raster).
// Everything here is deterministic: no Math.random, no hidden state that affects results.
import { hash2 } from '../util/rng.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, v) {
  let t = (v - a) / (b - a);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}
// Unique numeric key for two integer coords (|b| < 2^21, |a| < 2^30).
export const K2 = (a, b) => a * 4194304 + (b + 2097152);
// Hash -> float in [0,1).
export const hf = (x, y, s) => hash2(x, y, s) / 4294967296;
// Bilinear interpolation on an n-spaced lattice; fx, fy are integers in [0, n).
// Used by both the chunk path and the point evaluators, so results are bit-identical.
export function bil(c00, c10, c01, c11, fx, fy, n) {
  return ((c00 * (n - fx) + c10 * fx) * (n - fy) + (c01 * (n - fx) + c11 * fx) * fy) / (n * n);
}
// Cheap smooth value noise in [0,1) from hashed lattice points (cell size cs).
export function vnoise(x, y, s, cs) {
  const gx = Math.floor(x / cs), gy = Math.floor(y / cs);
  const fx = (x - gx * cs) / cs, fy = (y - gy * cs) / cs;
  const a = hf(gx, gy, s), b = hf(gx + 1, gy, s), c = hf(gx, gy + 1, s), d = hf(gx + 1, gy + 1, s);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}
// Memo map that simply empties itself when full (values are pure, so this never changes results).
export class Memo {
  constructor(max) { this.max = max; this.m = new Map(); }
  get(k) { return this.m.get(k); }
  set(k, v) { if (this.m.size >= this.max) this.m.clear(); this.m.set(k, v); return v; }
}
// Squared distance from point to segment.
export function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return ex * ex + ey * ey;
}

// A Stamp is a small raster of hand-placed content (a ruin, a camp, a city block...) in world
// tile coordinates. Owned cells (m=1) replace natural content: no natural blocks/objects/ores;
// the stamp's own ground (g, 0 = keep natural), life (l-1, 0 = keep), floor, block, obj + odata
// are written instead. Structures / entities / POIs are emitted by the chunk containing them.
export class Stamp {
  constructor(x0, y0, w, h, prio, id) {
    this.x0 = x0; this.y0 = y0; this.w = w; this.h = h; this.prio = prio; this.id = id;
    const n = w * h;
    this.m = new Uint8Array(n); this.g = new Uint8Array(n); this.l = new Uint8Array(n);
    this.f = new Uint8Array(n); this.b = new Uint8Array(n); this.o = new Uint8Array(n); this.od = new Uint8Array(n);
    this.structures = []; this.entities = []; this.pois = [];
  }
  has(x, y) { return x >= this.x0 && y >= this.y0 && x < this.x0 + this.w && y < this.y0 + this.h; }
  idx(x, y) { return (y - this.y0) * this.w + (x - this.x0); }
  own(x, y) { if (!this.has(x, y)) return -1; const i = this.idx(x, y); this.m[i] = 1; return i; }
  owned(x, y) { return this.has(x, y) && this.m[this.idx(x, y)] === 1; }
  ground(x, y, g, life) { const i = this.own(x, y); if (i < 0) return; this.g[i] = g; if (life !== undefined) this.l[i] = life + 1; }
  floor(x, y, f) { const i = this.own(x, y); if (i >= 0) this.f[i] = f; }
  block(x, y, b) { const i = this.own(x, y); if (i >= 0) { this.b[i] = b; this.o[i] = 0; this.od[i] = 0; } }
  obj(x, y, o, od = 0) { const i = this.own(x, y); if (i >= 0) { this.o[i] = o; this.od[i] = od; this.b[i] = 0; } }
  getB(x, y) { return this.has(x, y) ? this.b[this.idx(x, y)] : 0; }
  getO(x, y) { return this.has(x, y) ? this.o[this.idx(x, y)] : 0; }
  getF(x, y) { return this.has(x, y) ? this.f[this.idx(x, y)] : 0; }
  // owned, no block, no object
  free(x, y) { if (!this.has(x, y)) return false; const i = this.idx(x, y); return this.m[i] === 1 && !this.b[i] && !this.o[i]; }
  // in bounds and nothing solid placed by the stamp (unowned counts as free)
  open(x, y) { if (!this.has(x, y)) return false; const i = this.idx(x, y); return !this.b[i] && !this.o[i]; }
}

// Shift a cluster [cx-hw, cx+hw] so it lies inside one 32-tile chunk (and inside [lo, hi]).
export function fitChunk(c, hw, lo, hi) {
  const base = Math.floor(c / 32) * 32;
  let v = c;
  if (v - hw < base) v = base + hw;
  if (v + hw > base + 31) v = base + 31 - hw;
  if (lo !== undefined && (v - hw < lo || v + hw > hi)) {
    // try the neighbouring chunk that overlaps more of [lo, hi]
    const alt = v - hw < lo ? base + 32 + hw : base - 1 - hw;
    if (alt - hw >= lo && alt + hw <= hi && Math.floor((alt - hw) / 32) === Math.floor((alt + hw) / 32)) return alt;
    return null;
  }
  return v;
}
