// Lakes, ponds (feature grids hashed by cell) and rivers (domain-warped noise contours on a
// global 4-tile lattice). Levels: 0 dry land, 1 shore, 2 shallow, 3 deep.
import { makeNoise2, fbm } from '../util/noise.js';
import { hash2 } from '../util/rng.js';
import { Memo, K2, hf, bil, smooth, clamp } from './gen_util.js';
import { BI } from './gen_fields.js';
import { nameFor } from './gen_names.js';

const LS = 176, PS = 84;
const LAKE_P = { [BI.meadow]: 0.42, [BI.pines]: 0.45, [BI.tundra]: 0.5, [BI.forest_dead]: 0.36, [BI.suburbs]: 0.18, [BI.city]: 0.06, [BI.wasteland]: 0.07, [BI.canyons]: 0.03 };
const POND_P = { [BI.meadow]: 0.24, [BI.pines]: 0.2, [BI.tundra]: 0.14, [BI.forest_dead]: 0.3, [BI.suburbs]: 0.14, [BI.city]: 0.04, [BI.wasteland]: 0.02, [BI.canyons]: 0.01 };
const GMIN = 0.00035;

export function makeWater(ctx) {
  const S = ctx.seed;
  const nz = (k) => makeNoise2(hash2(k, 0xa7e2, S));
  const nShape = nz(1), nR = nz(2), nRw1 = nz(3), nRw2 = nz(4), nRw3 = nz(5), nRw4 = nz(6), nRW = nz(7), nRM = nz(8);
  const lakeMemo = new Memo(30000), pondMemo = new Memo(60000);
  const pl = ctx.plan.lake;
  const planLake = { x: pl.x, y: pl.y, r: pl.r, id: 'L0', name: nameFor('lake', hash2(pl.x, pl.y, S), 'meadow'), big: true };

  function lakeCell(i, j) {
    const k = K2(i, j);
    let L = lakeMemo.get(k);
    if (L !== undefined) return L;
    L = null;
    const h = hash2(i, j, S ^ 0x1a4e);
    const x = i * LS + 30 + (h % (LS - 60)), y = j * LS + 30 + ((h >>> 11) % (LS - 60));
    if (x * x + y * y > 125 * 125) {
      const b = ctx.fields.biomeIdAt(x, y);
      if (hf(i, j, S ^ 0x1a4f) < LAKE_P[b]) {
        const u = hf(i, j, S ^ 0x1a50);
        const r = 9 + 18 * u * u;
        L = { x, y, r, id: 'L' + i + '_' + j, name: r >= 13 ? nameFor('lake', h, b) : null, big: true };
      }
    }
    return lakeMemo.set(k, L);
  }
  function pondCell(i, j) {
    const k = K2(i, j);
    let L = pondMemo.get(k);
    if (L !== undefined) return L;
    L = null;
    const h = hash2(i, j, S ^ 0x90d);
    const x = i * PS + 12 + (h % (PS - 24)), y = j * PS + 12 + ((h >>> 11) % (PS - 24));
    if (x * x + y * y > 42 * 42) {
      const b = ctx.fields.biomeIdAt(x, y);
      if (hf(i, j, S ^ 0x90e) < POND_P[b]) L = { x, y, r: 3 + 3.6 * hf(i, j, S ^ 0x90f), id: 'P' + i + '_' + j, name: null, big: false };
    }
    return pondMemo.set(k, L);
  }
  // lakes/ponds that can touch the rect [xa..xb] x [ya..yb]
  function lakesNear(xa, ya, xb, yb, out = []) {
    out.length = 0;
    for (let j = Math.floor((ya - 40) / LS); j <= Math.floor((yb + 40) / LS); j++)
      for (let i = Math.floor((xa - 40) / LS); i <= Math.floor((xb + 40) / LS); i++) {
        const L = lakeCell(i, j);
        if (L && L.x + L.r * 1.45 + 2 >= xa && L.x - L.r * 1.45 - 2 <= xb && L.y + L.r * 1.45 + 2 >= ya && L.y - L.r * 1.45 - 2 <= yb) out.push(L);
      }
    for (let j = Math.floor((ya - 12) / PS); j <= Math.floor((yb + 12) / PS); j++)
      for (let i = Math.floor((xa - 12) / PS); i <= Math.floor((xb + 12) / PS); i++) {
        const L = pondCell(i, j);
        if (L && L.x + L.r * 1.45 + 2 >= xa && L.x - L.r * 1.45 - 2 <= xb && L.y + L.r * 1.45 + 2 >= ya && L.y - L.r * 1.45 - 2 <= yb) out.push(L);
      }
    const L = planLake;
    if (L.x + L.r * 1.45 + 2 >= xa && L.x - L.r * 1.45 - 2 <= xb && L.y + L.r * 1.45 + 2 >= ya && L.y - L.r * 1.45 - 2 <= yb) out.push(L);
    return out;
  }
  function lakeLevel(x, y, list) {
    let lv = 0, sh = NaN;
    for (let n = 0; n < list.length; n++) {
      const L = list[n];
      const dx = x - L.x, dy = y - L.y, d2 = dx * dx + dy * dy, lim = L.r * 1.45 + 2;
      if (d2 > lim * lim) continue;
      if (sh !== sh) sh = fbm(nShape, x / 26, y / 26, 2);
      const re = L.r * (1 + 0.4 * sh), d = Math.sqrt(d2);
      let l = 0;
      if (d < re) l = L.r > 5.5 && d < re - Math.max(1.6, re * 0.33) ? 3 : 2;
      else if (d < re + 1.6) l = 1;
      if (l > lv) lv = l;
    }
    return lv;
  }

  // ---- rivers ----
  // lattice values at (gx, gy) multiples of 4: [contour value, width, presence mask]
  const OX = (hash2(5, 1, S) % 200000) - 100000 + 0.5, OY = (hash2(5, 2, S) % 200000) - 100000 + 0.5;
  function riverGrid(gx, gy, out, o) {
    const w1x = 60 * nRw1(gx / 280, gy / 280) + 10 * nRw3(gx / 55, gy / 55);
    const w1y = 60 * nRw2(gx / 280, gy / 280) + 10 * nRw4(gx / 55, gy / 55);
    out[o] = fbm(nR, (gx + w1x + OX) / 1100, (gy + w1y + OY) / 1100, 2);
    out[o + 1] = 5 + 2.3 * nRW(gx / 480, gy / 480);
    out[o + 2] = nRM(gx / 900, gy / 900);
  }
  // level offset chosen so no river runs through the spawn area
  let C = 0;
  {
    const g = new Float64Array(15);
    riverGrid(0, 0, g, 0); riverGrid(32, 0, g, 3); riverGrid(-32, 0, g, 6); riverGrid(0, 32, g, 9); riverGrid(0, -32, g, 12);
    const gr = Math.max(GMIN, Math.hypot((g[3] - g[6]) / 64, (g[9] - g[12]) / 64));
    if (Math.abs(g[0]) / gr < 80) C = clamp(g[0] >= 0 ? g[0] - 80 * gr : g[0] + 80 * gr, -0.15, 0.15);
  }
  const rv = { d: 1e9, hw: 0 };
  // distance (tiles) to the river centre line + half width, from the 4 lattice corners
  function riverFromCorners(a, i00, i10, i01, i11, fx, fy) {
    const v00 = a[i00], v10 = a[i10], v01 = a[i01], v11 = a[i11];
    const v = bil(v00, v10, v01, v11, fx, fy, 4);
    const gx = ((v10 - v00) * (4 - fy) + (v11 - v01) * fy) / 16;
    const gy = ((v01 - v00) * (4 - fx) + (v11 - v10) * fx) / 16;
    let g = Math.sqrt(gx * gx + gy * gy);
    if (g < GMIN) g = GMIN;
    rv.d = Math.abs(v - C) / g;
    const w = bil(a[i00 + 1], a[i10 + 1], a[i01 + 1], a[i11 + 1], fx, fy, 4);
    const m = bil(a[i00 + 2], a[i10 + 2], a[i01 + 2], a[i11 + 2], fx, fy, 4);
    rv.hw = 0.5 * clamp(w, 3, 7) * smooth(-0.45, -0.2, m);
    return rv;
  }
  const RG = 9; // chunk lattice is 9x9 points
  const cgrid = new Float64Array(RG * RG * 3);
  function chunkRiverGrid(x0, y0) {
    for (let j = 0; j < RG; j++) for (let i = 0; i < RG; i++) riverGrid(x0 + i * 4, y0 + j * 4, cgrid, (j * RG + i) * 3);
    return cgrid;
  }
  function riverChunkTile(lx, ly) {
    const i = lx >> 2, j = ly >> 2, b = (j * RG + i) * 3;
    return riverFromCorners(cgrid, b, b + 3, b + RG * 3, b + RG * 3 + 3, lx & 3, ly & 3);
  }
  const pg = new Float64Array(12);
  function riverAt(x, y) {
    const gx = x & ~3, gy = y & ~3;
    riverGrid(gx, gy, pg, 0); riverGrid(gx + 4, gy, pg, 3); riverGrid(gx, gy + 4, pg, 6); riverGrid(gx + 4, gy + 4, pg, 9);
    return riverFromCorners(pg, 0, 3, 6, 9, x & 3, y & 3);
  }
  function riverLevel(r) {
    if (r.hw < 0.6) return r.d < 1 + r.hw * 1.5 && r.hw > 0.25 ? 1 : 0;
    if (r.d < r.hw) return r.hw >= 2.4 && r.d < r.hw - 1.3 ? 3 : 2;
    return r.d < r.hw + 1.5 ? 1 : 0;
  }
  const tmpList = [];
  // raw water level at a tile (lakes + rivers, before biome conversion to ice / dry washes)
  function waterAt(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    const a = lakeLevel(x, y, lakesNear(x, y, x, y, tmpList));
    const b = riverLevel(riverAt(x, y));
    return a > b ? a : b;
  }
  // lake POIs whose centre lies in the chunk
  function lakePois(x0, y0, out) {
    for (const L of lakesNear(x0, y0, x0 + 31, y0 + 31, [])) {
      if (L.big && L.name && L.x >= x0 && L.x < x0 + 32 && L.y >= y0 && L.y < y0 + 32) out.push({ kind: 'lake', x: L.x, y: L.y, name: L.name });
    }
  }
  return { lakesNear, lakeLevel, chunkRiverGrid, riverChunkTile, riverAt, riverLevel, waterAt, lakePois, planLake };
}
