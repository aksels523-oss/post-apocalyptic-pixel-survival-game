// Built floors & paths: f:<floorKey>:<n> (n = same-floor neighbours N=1 E=2 S=4 W=8), 16x16,
// anchor (0,0), plus inventory icons i:<floorKey>. Paintable floors draw their paintable surface
// with the PAINT mask colours and pass a natural default ramp. Interior floors get a bevelled
// border on unconnected sides; paths/roads get soft ragged edges so they look laid into terrain.
import { FLOORS } from '../data/floors.js';
import { P, PA, buf, toPx, rng, pnoise } from './terrain_lib.js';
import { PAL } from './palette.js';

const M0 = P('#ff00ff'), M1 = P('#ff55ff'), M2 = P('#ffaaff');
const OL = P('#2e2128');

// ---- periodic 16x16 textures (functions fill a Uint32Array(256))
const TEX = {
  floor_wood(t) {
    const joints = [3, 11, 7, 14];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const k = y & 3, row = y >> 2, jx = joints[row];
      let c = k === 0 ? M2 : k === 3 ? M0 : M1;
      if (x === jx && k !== 3) c = M0;
      else if (x === ((jx + 1) & 15) && k !== 3 && k !== 0) c = M2;
      t[y * 16 + x] = c;
    }
    // knots / grain
    for (const [x, y] of [[6, 1], [13, 9], [1, 6], [9, 13]]) t[y * 16 + x] = M0;
    for (const [x, y] of [[7, 2], [14, 10]]) t[y * 16 + x] = M2;
  },
  floor_parquet(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const bx = x >> 2, by = y >> 2, horiz = ((bx + by) & 1) === 0;
      const u = horiz ? y & 3 : x & 3, v = horiz ? x & 3 : y & 3;
      let c = (u & 1) === 0 ? M2 : M1;
      if ((u & 1) === 1 && v === 3) c = M0;
      if ((horiz ? (x & 3) === 3 : (y & 3) === 3) && (u & 1) === 1) c = M0;
      t[y * 16 + x] = c;
    }
  },
  floor_brick(t) {
    const grout = P('#8a7c76'), groutD = P('#6e625e');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const lx = x & 7, ly = y & 7;
      let c = M1;
      if (lx === 7 || ly === 7) c = lx === 7 && ly === 7 ? groutD : grout;
      else if (lx === 0 || ly === 0) c = M2;
      else if (lx === 6 || ly === 6) c = M0;
      t[y * 16 + x] = c;
    }
    for (const [x, y] of [[3, 3], [12, 10], [10, 2]]) t[y * 16 + x] = M0;
  },
  floor_concrete(t) {
    const r = rng(77);
    t.fill(M1);
    for (let k = 0; k < 6; k++) { const x = Math.floor(r() * 14) + 1, y = Math.floor(r() * 14) + 1; t[y * 16 + x] = k & 1 ? M0 : M2; if (k % 3 === 0) t[y * 16 + x + 1] = M1 === t[y * 16 + x] ? M0 : M2; }
    for (let i = 0; i < 16; i++) { t[15 * 16 + i] = M0; t[i * 16 + 15] = M0; t[i] = t[i] === M1 ? M2 : t[i]; t[i * 16] = t[i * 16] === M1 ? M2 : t[i * 16]; }
  },
  floor_metal(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = M1;
      const a = (x & 3) === 1 && (y & 7) === 1, b = (x & 3) === 3 && (y & 7) === 5;
      const a2 = (x & 3) === 2 && (y & 7) === 2, b2 = (x & 3) === 0 && (y & 7) === 6;
      if (a || b) c = M2; else if (a2 || b2) c = M0;
      if (x === 15 || y === 15) c = M0;
      if (x === 0 || y === 0) c = M2;
      t[y * 16 + x] = c;
    }
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { t[y * 16 + x] = P('#c3cad3'); t[(y + 1) * 16 + x + 1] = M0; }
  },
  floor_carpet(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = M1;
      const d = (x + y) & 7, e = (x - y) & 7;
      if ((d === 0 || e === 0) && ((x + y) & 1) === 0) c = M0;
      if (d === 4 && e === 4) c = M2;
      t[y * 16 + x] = c;
    }
  },
  floor_tile(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dark = (((x >> 2) + (y >> 2)) & 1) === 1;
      let c = dark ? M0 : M2;
      if ((x & 3) === 0 || (y & 3) === 0) c = dark ? M0 : M2;
      if (!dark && ((x & 3) === 3 || (y & 3) === 3)) c = M1;
      t[y * 16 + x] = c;
    }
  },
  path_dirt(t) {
    const r = rng(91), b = P('dirt3'), lo = P('dirt2'), hi = P('dirt4');
    t.fill(b);
    for (let k = 0; k < 5; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); t[(y & 15) * 16 + (x & 15)] = lo; t[(y & 15) * 16 + ((x + 1) & 15)] = lo; }
    for (let k = 0; k < 4; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); t[(y & 15) * 16 + (x & 15)] = hi; t[((y + 1) & 15) * 16 + ((x + 1) & 15)] = lo; }
  },
  path_gravel(t) {
    const r = rng(93), gap = P('con1'), b = P('con2'), hi = P('con3'), lo = P('con0'), w = P('con4');
    t.fill(b);
    for (let k = 0; k < 26; k++) {
      const x = Math.floor(r() * 16), y = Math.floor(r() * 16), q = r();
      t[(y & 15) * 16 + (x & 15)] = q < 0.4 ? hi : q < 0.55 ? w : gap;
      if (q < 0.55) t[((y + 1) & 15) * 16 + ((x + 1) & 15)] = lo;
    }
  },
  road_brick(t) {
    const mortar = P('#9a8a82'), mortarD = P('#7a6c66');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 2, off = (row & 1) * 4, lx = (x + off) & 7, ly = y & 3;
      let c = M1;
      if (ly === 3) c = lx === 7 ? mortarD : mortar;
      else if (lx === 7) c = mortar;
      else if (ly === 0) c = M2;
      else if (ly === 2 && lx > 3) c = M0;
      t[y * 16 + x] = c;
    }
  },
  road_asphalt(t) {
    const r = rng(95), b = P('stn1'), agg = P('#5a6170'), lo = P('stn0');
    t.fill(b);
    for (let k = 0; k < 9; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); t[y * 16 + x] = k & 1 ? agg : lo; }
  },
};

const DEFAULT_PAINT = {
  floor_wood: ['wood2', 'wood3', 'wood4'],
  floor_parquet: ['wood1', 'wood2', 'wood3'],
  floor_brick: ['rust1', 'rust2', 'rust3'],
  floor_concrete: ['con2', 'con3', 'con4'],
  floor_metal: ['stn1', 'stn2', 'stn3'],
  floor_carpet: ['red1', 'red2', 'red3'],
  floor_tile: ['con1', 'con3', 'con4'],
  road_brick: ['rust1', 'rust2', 'rust3'],
};
const PATH_RIM = { path_dirt: ['dirt2', 'dirt1'], path_gravel: ['con1', 'con0'], road_brick: ['#7a6c66', 'con0'], road_asphalt: ['stn0', '#1f2330'] };

// Periodic 1-D ragged profile (16 samples) for path edges.
function profile(seed) { const n = pnoise(seed, 4, 16); return Array.from({ length: 16 }, (_, i) => n[i * 16]); }

function floorTile(key, tex, n, paint, path) {
  const a = tex.slice();
  const N = !(n & 1), E = !(n & 2), Sd = !(n & 4), W = !(n & 8); // true = open (not connected)
  if (path) {
    const [rim, rimD] = PATH_RIM[key].map(P);
    const pn = profile(11), ps = profile(12), pw = profile(13), pe = profile(14);
    const R = 4;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const i = y * 16 + x;
      // distance into the tile from each open side minus a ragged inset
      const dN = N ? y + 0.5 - (1.4 + 0.9 * pn[x]) : 99, dS = Sd ? 15.5 - y - (1.2 + 0.9 * ps[x]) : 99;
      const dW = W ? x + 0.5 - (1.3 + 0.9 * pw[y]) : 99, dE = E ? 15.5 - x - (1.3 + 0.9 * pe[y]) : 99;
      const dv = Math.min(dN, dS), dh = Math.min(dW, dE);
      let d = Math.min(dv, dh);
      if (dv < R && dh < R) d = R - Math.hypot(R - dv, R - dh);
      if (d < 0) a[i] = 0;
      else if (d < 1) a[i] = (dN < 1.2 || dW < 1.2) ? rimD : rim;
    }
    // soft shadow on the surrounding ground along the open north/west rims (path is sunken)
    return a;
  }
  const hi = paint ? M2 : P('con4'), sh = paint ? M0 : P('con1');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const i = y * 16 + x;
    if ((N && y === 0) || (Sd && y === 15) || (W && x === 0) || (E && x === 15)) a[i] = OL;
    else if ((N && y === 1) || (W && x === 1)) a[i] = hi;
    else if ((Sd && y === 14) || (E && x === 14)) a[i] = sh;
  }
  // rounded outer corners
  if (N && W) a[0] = 0; if (N && E) a[15] = 0; if (Sd && W) a[240] = 0; if (Sd && E) a[255] = 0;
  if (key === 'floor_carpet') {
    // woven border trim inside open edges
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const i = y * 16 + x;
      const b = (N && y === 2) || (Sd && y === 13) || (W && x === 2) || (E && x === 13);
      if (b && a[i] !== OL) a[i] = ((x + y) & 1) ? M2 : M0;
    }
  }
  return a;
}

function floorIcon(key, tex, paint, path) {
  const a = buf();
  // a small slab in 3/4: top 12x9 sample + 2px front edge, 1px outline
  const x0 = 2, y0 = 3, w = 12, h = 9;
  const front = paint ? M0 : P(path ? PATH_RIM[key][1] : 'con1');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[(y0 + y) * 16 + x0 + x] = tex[((y + 3) & 15) * 16 + ((x + 2) & 15)];
  for (let y = h; y < h + 2; y++) for (let x = 0; x < w; x++) a[(y0 + y) * 16 + x0 + x] = front;
  const ink = P('ink1');
  for (let x = x0; x < x0 + w; x++) { a[(y0 - 1) * 16 + x] = ink; a[(y0 + h + 2) * 16 + x] = ink; }
  for (let y = y0; y < y0 + h + 2; y++) { a[y * 16 + x0 - 1] = ink; a[y * 16 + x0 + w] = ink; }
  return a;
}

export function registerFloors(S) {
  for (const f of FLOORS) {
    const fn = TEX[f.key];
    const tex = buf();
    if (fn) fn(tex); else tex.fill(P(f.color || '#8e8282'));
    const paint = !!f.paint && !!DEFAULT_PAINT[f.key];
    const opts = paint ? { paint: DEFAULT_PAINT[f.key].map((c) => PAL[c] || c) } : {};
    for (let n = 0; n < 16; n++) S.add(`f:${f.key}:${n}`, toPx(floorTile(f.key, tex, n, paint, !!f.path)), 0, 0, opts);
    S.add(`i:${f.key}`, toPx(floorIcon(f.key, tex, paint, !!f.path)), 0, 0, opts);
  }
}
