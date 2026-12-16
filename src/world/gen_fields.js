// Climate / biome fields. Large-scale fields are evaluated on a global 8-tile lattice and
// bilinearly interpolated (identically in the chunk path and the point evaluators), plus a
// per-tile fine noise that makes biome borders ragged. North = -y.
import { makeNoise2, fbm } from '../util/noise.js';
import { hash2, RNG } from '../util/rng.js';
import { BIOME, BIOME_IDS } from '../data/biomes.js';
import { smooth, K2, bil, Memo } from './gen_util.js';

export const BI = BIOME_IDS;
// field indices
export const F_LAT = 0, F_U = 1, F_D = 2, F_C = 3, F_F = 4, F_M = 5, F_H = 6, F_BAND = 7, NF = 8;
export const LAT_TUNDRA = -500, LAT_PINES = -250, LAT_SOUTH = 300;
export const TEMPERATE = new Set([BI.meadow, BI.city, BI.suburbs, BI.forest_dead]);

export function biomeOf(lat, u, d, c) {
  if (lat < LAT_TUNDRA) return BI.tundra;
  if (lat < LAT_PINES) return BI.pines;
  if (lat >= LAT_SOUTH) return c > 0.1 ? BI.canyons : BI.wasteland;
  if (u > 0.55) return BI.city;
  if (u > 0.25) return BI.suburbs;
  if (d > 0.2) return BI.forest_dead;
  return BI.meadow;
}

// Hand-placed features around spawn (0,0) that guarantee variety close to the start.
export function makePlan(seed) {
  const r = new RNG(hash2(7, 77, seed));
  const east = r.next() < 0.5;
  const a0 = (east ? 0 : Math.PI) + (r.next() - 0.5) * 0.6;
  const r1 = 80 + r.next() * 25, r2 = r1 + 70 + r.next() * 20;
  const dCity = r2 + 100 + r.next() * 12;
  const city = { x: Math.round(Math.cos(a0) * dCity), y: Math.round(Math.sin(a0) * dCity), r1, r2 };
  const aD = a0 + Math.PI + (r.next() - 0.5) * 0.7;
  const dDead = 180 + r.next() * 30;
  const dead = { x: Math.round(Math.cos(aD) * dDead), y: Math.round(Math.sin(aD) * dDead), r: 120 };
  const side = r.next() < 0.5 ? 1 : -1;
  const aL = a0 + side * Math.PI / 2 + (r.next() - 0.5) * 0.5;
  const dL = 62 + r.next() * 16;
  const lake = { x: Math.round(Math.cos(aL) * dL), y: Math.round(Math.sin(aL) * dL), r: 11 + r.next() * 4 };
  const campAngle = a0 - side * Math.PI / 2 + (r.next() - 0.5) * 0.4;
  const types = r.shuffle(['iron', 'copper', 'coal', 'stone']);
  const ores = types.map((t, i) => {
    const a = a0 + Math.PI / 4 + i * Math.PI / 2 + (r.next() - 0.5) * 0.3;
    const d = 24 + r.next() * 20;
    return { type: t, x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d), r: 4.2 + r.next() * 1.3 };
  });
  return {
    a0, city, dead, lake, campAngle, ores,
    deadBump(x, y) {
      const dx = x - dead.x, dy = y - dead.y;
      const q = Math.sqrt(dx * dx + dy * dy) / dead.r;
      return q >= 1 ? 0 : 0.62 * smooth(1, 0.35, q);
    },
  };
}

export function makeFields(ctx) {
  const S = ctx.seed;
  const nz = (k) => makeNoise2(hash2(k, 0x51f1e1d, S));
  const nLatA = nz(1), nLatB = nz(2), nDead = nz(3), nCan = nz(4), nFor = nz(5), nMoist = nz(6), nHill = nz(7);
  const nUwx = nz(8), nUwy = nz(9), nFine = nz(10), nDet = nz(11);
  const cache = new Memo(80000);
  // raw (non-lattice) formulas, shared with the lattice so both agree exactly on lattice points
  const latF = (x, y) => y + 70 * fbm(nLatA, x / 700, y / 700, 3) + 18 * nLatB(x / 180, y / 180);
  const canF = (x, y, lat) => fbm(nCan, x / 420, y / 420, 3) + 0.25 * smooth(380, 800, lat) - 0.05;

  // all fields at lattice point (gx, gy), multiples of 8
  function grid(gx, gy) {
    const key = K2(gx >> 3, gy >> 3);
    let v = cache.get(key);
    if (v !== undefined) return v;
    v = new Float64Array(NF);
    const lat = latF(gx, gy);
    const r0 = Math.sqrt(gx * gx + gy * gy);
    const band = smooth(-255, -195, lat) * (1 - smooth(245, 300, lat));
    const wx = 26 * nUwx(gx / 140, gy / 140), wy = 26 * nUwy(gx / 140, gy / 140);
    v[F_LAT] = lat;
    v[F_U] = ctx.urban.urbanRaw(gx + wx, gy + wy) * band * smooth(46, 76, r0);
    v[F_D] = fbm(nDead, gx / 520, gy / 520, 3) + ctx.plan.deadBump(gx, gy) - 0.9 * (1 - smooth(50, 86, r0));
    v[F_C] = canF(gx, gy, lat);
    v[F_F] = fbm(nFor, gx / 95, gy / 95, 3);
    v[F_M] = fbm(nMoist, gx / 260, gy / 260, 2);
    v[F_H] = fbm(nHill, gx / 280, gy / 280, 2);
    v[F_BAND] = band;
    cache.set(key, v);
    return v;
  }
  // Interpolate every field over a chunk: out[f] is a Float64Array(1024).
  const cg = new Array(25);
  function chunkFields(x0, y0, out) {
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) cg[j * 5 + i] = grid(x0 + i * 8, y0 + j * 8);
    for (let f = 0; f < NF; f++) {
      const o = out[f];
      for (let ly = 0; ly < 32; ly++) {
        const j = ly >> 3, fy = ly & 7;
        for (let lx = 0; lx < 32; lx++) {
          const i = lx >> 3, fx = lx & 7;
          o[ly * 32 + lx] = bil(cg[j * 5 + i][f], cg[j * 5 + i + 1][f], cg[j * 5 + i + 5][f], cg[j * 5 + i + 6][f], fx, fy, 8);
        }
      }
    }
  }
  function at(x, y, f) {
    const gx = x & ~7, gy = y & ~7;
    return bil(grid(gx, gy)[f], grid(gx + 8, gy)[f], grid(gx, gy + 8)[f], grid(gx + 8, gy + 8)[f], x & 7, y & 7, 8);
  }
  // non-integer coords: round to the tile
  const ti = (v) => Math.floor(v);
  const fineAt = (x, y) => nFine(x * 0.137, y * 0.137);
  const detailAt = (x, y) => nDet(x * 0.0855, y * 0.0855);
  function biomeTile(lat, u, d, c, fn) { return biomeOf(lat + 9 * fn, u + 0.02 * fn, d + 0.035 * fn, c + 0.04 * fn); }
  function biomeIdAt(x, y) {
    x = ti(x); y = ti(y);
    return biomeTile(at(x, y, F_LAT), at(x, y, F_U), at(x, y, F_D), at(x, y, F_C), fineAt(x, y));
  }
  // smooth base temperature (deg C, noon, clear weather)
  const T_ANCH = [
    [-1100, BIOME.tundra.temp - 8], [-680, BIOME.tundra.temp], [-375, BIOME.pines.temp], [-215, BIOME.meadow.temp - 4],
    [0, BIOME.meadow.temp], [240, BIOME.meadow.temp + 3], [460, BIOME.wasteland.temp], [1000, BIOME.wasteland.temp + 4],
  ];
  function tempAt(x, y) {
    x = ti(x); y = ti(y);
    const lat = at(x, y, F_LAT), u = at(x, y, F_U), d = at(x, y, F_D), c = at(x, y, F_C), band = at(x, y, F_BAND);
    let t;
    if (lat <= T_ANCH[0][0]) t = T_ANCH[0][1];
    else if (lat >= T_ANCH[T_ANCH.length - 1][0]) t = T_ANCH[T_ANCH.length - 1][1];
    else for (let i = 1; i < T_ANCH.length; i++) {
      if (lat <= T_ANCH[i][0]) { const [a, ta] = T_ANCH[i - 1], [b, tb] = T_ANCH[i]; t = ta + (tb - ta) * (lat - a) / (b - a); break; }
    }
    t += (BIOME.forest_dead.temp - BIOME.meadow.temp) * smooth(0.1, 0.3, d) * band;
    t += (BIOME.city.temp - BIOME.meadow.temp) * smooth(0.45, 0.7, u);
    t += (BIOME.canyons.temp - BIOME.wasteland.temp) * smooth(0.02, 0.2, c) * smooth(LAT_SOUTH - 40, LAT_SOUTH + 40, lat);
    return Math.round(t * 10) / 10;
  }
  // coarse biome key at a point without the urban field (used to classify settlement sites)
  function rawLat(x, y) { return latF(x, y); }
  function rawC(x, y) { return canF(x, y, latF(x, y)); }
  return { grid, chunkFields, at, fineAt, detailAt, biomeTile, biomeIdAt, tempAt, rawLat, rawC };
}
