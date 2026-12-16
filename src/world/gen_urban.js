// Settlements: sites on a 500-tile region grid (cities + towns in the temperate band, small
// outposts elsewhere), highways between neighbouring sites, a global jittered street grid that is
// "switched on" by the urban field, and per-block ruin layouts (cached Stamps keyed by block id).
import { hash2, RNG } from '../util/rng.js';
import { G } from '../data/ground.js';
import { B } from '../data/blocks.js';
import { O } from '../data/objects.js';
import { F } from '../data/floors.js';
import { Memo, K2, hf, segDist2, Stamp, fitChunk } from './gen_util.js';
import { F_U, LAT_TUNDRA, LAT_SOUTH } from './gen_fields.js';
import { nameFor } from './gen_names.js';
import { building, doorsFor, raiderCamp } from './gen_build.js';

export const RS = 500, PX = 36, PY = 32;
const NONE = 0, SUB = 1, CITY = 2;
const mod = (a, n) => ((a % n) + n) % n;

export function makeUrban(ctx) {
  const S = ctx.seed, pc = ctx.plan.city;
  const prx = Math.floor(pc.x / RS), pry = Math.floor(pc.y / RS);
  const spawnCity = { id: 'S0', kind: 'city', x: pc.x, y: pc.y, r1: pc.r1, r2: pc.r2, h: hash2(pc.x, pc.y, S), biome: 'city' };
  spawnCity.name = nameFor('city', spawnCity.h, 'city');
  const siteMemo = new Memo(20000);

  function outpostBiome(x, y, lat) {
    if (lat < LAT_TUNDRA) return 'tundra';
    if (lat < -190) return 'pines';
    if (lat >= LAT_SOUTH) return ctx.fields.rawC(x, y) > 0.1 ? 'canyons' : 'wasteland';
    return 'wasteland';
  }
  function siteAt(rx, ry) {
    if (rx === prx && ry === pry) return spawnCity;
    const k = K2(rx, ry);
    let s = siteMemo.get(k);
    if (s !== undefined) return s;
    s = null;
    const h = hash2(rx, ry, S ^ 0x517e);
    const x = rx * RS + 80 + (h % (RS - 160)), y = ry * RS + 80 + ((h >>> 11) % (RS - 160));
    if (x * x + y * y >= 430 * 430) {
      const lat = ctx.fields.rawLat(x, y);
      const u1 = hf(rx, ry, S ^ 0x5171), u2 = hf(rx, ry, S ^ 0x5172), u3 = hf(rx, ry, S ^ 0x5173);
      if (lat > -190 && lat < 240) {
        if (u1 < 0.85) {
          if (u2 < 0.45) { const r1 = 70 + 40 * u3; s = { kind: 'city', r1, r2: Math.min(200, r1 + 60 + 30 * hf(rx, ry, S ^ 0x5174)) }; }
          else s = { kind: 'town', r1: 0, r2: 60 + 50 * u3 };
        }
      } else if (u1 < 0.4) s = { kind: 'outpost', r1: 0, r2: 46 };
      if (s && Math.hypot(x - pc.x, y - pc.y) < pc.r2 + s.r2 + 60) s = null;
      if (s) {
        Object.assign(s, { id: 'R' + rx + '_' + ry, x, y, h });
        s.biome = s.kind === 'outpost' ? outpostBiome(x, y, lat) : s.kind;
        s.name = nameFor(s.kind, h, s.biome);
      }
    }
    return siteMemo.set(k, s);
  }
  function urbanRaw(x, y) {
    let u = 0;
    for (let ry = Math.floor((y - 330) / RS); ry <= Math.floor((y + 330) / RS); ry++)
      for (let rx = Math.floor((x - 330) / RS); rx <= Math.floor((x + 330) / RS); rx++) {
        const s = siteAt(rx, ry);
        if (!s || s.kind === 'outpost') continue;
        const d = Math.hypot(x - s.x, y - s.y);
        if (d > s.r2 + 125) continue;
        let v;
        if (d >= s.r2) v = 0.25 * (1 - (d - s.r2) / 125);
        else if (s.kind === 'city') v = d < s.r1 ? 0.55 + 0.45 * (1 - d / s.r1) : 0.25 + 0.3 * (s.r2 - d) / (s.r2 - s.r1);
        else v = 0.25 + 0.25 * Math.pow(1 - d / s.r2, 0.8);
        if (v > u) u = v;
      }
    return u;
  }

  // ------------------------------------------------------------------ highways
  const hwMemo = new Memo(20000);
  function makeHighway(a, b, h) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    const r = new RNG(h);
    const a1 = (r.next() - 0.5) * 0.22, a2 = (r.next() - 0.5) * 0.09;
    const K = Math.max(3, Math.ceil(L / 36));
    const pts = new Float64Array((K + 1) * 2);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i <= K; i++) {
      const t = i / K, off = L * (a1 * Math.sin(Math.PI * t) + a2 * Math.sin(2 * Math.PI * t));
      const px = a.x + dx * t + nx * off, py = a.y + dy * t + ny * off;
      pts[i * 2] = px; pts[i * 2 + 1] = py;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    return { pts, x0, y0, x1, y1 };
  }
  function edgesFrom(rx, ry) {
    const k = K2(rx, ry);
    let e = hwMemo.get(k);
    if (e !== undefined) return e;
    e = [];
    const a = siteAt(rx, ry);
    if (a) for (const [nx, ny, salt] of [[rx + 1, ry, 1], [rx, ry + 1, 2]]) {
      const b = siteAt(nx, ny);
      if (!b || hf(rx * 3 + salt, ry, S ^ 0x4e1) > 0.82) continue;
      e.push(makeHighway(a, b, hash2(rx * 3 + salt, ry, S ^ 0x4e2)));
    }
    return hwMemo.set(k, e);
  }
  // flat [ax, ay, bx, by, ...] highway centre-line segments near a rect
  function highwaySegs(xa, ya, xb, yb, out) {
    out.length = 0;
    const m = 6;
    for (let ry = Math.floor(ya / RS) - 2; ry <= Math.floor(yb / RS) + 1; ry++)
      for (let rx = Math.floor(xa / RS) - 2; rx <= Math.floor(xb / RS) + 1; rx++)
        for (const e of edgesFrom(rx, ry)) {
          if (e.x1 < xa - m || e.x0 > xb + m || e.y1 < ya - m || e.y0 > yb + m) continue;
          const p = e.pts;
          for (let i = 0; i + 3 < p.length; i += 2) {
            const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3];
            if (Math.max(ax, bx) < xa - m || Math.min(ax, bx) > xb + m || Math.max(ay, by) < ya - m || Math.min(ay, by) > yb + m) continue;
            out.push(ax, ay, bx, by);
          }
        }
    return out;
  }

  // ------------------------------------------------------------------ street grid
  const lineX = (k) => k * PX + (hash2(k, 0, S ^ 0x5717) % 11) - 5;
  const lineY = (m) => m * PY + (hash2(m, 1, S ^ 0x5718) % 9) - 4;
  let nOff = 0;
  function nearK(x) { const k0 = Math.round(x / PX); let b = k0, o = x - lineX(k0); for (const k of [k0 - 1, k0 + 1]) { const t = x - lineX(k); if (Math.abs(t) < Math.abs(o)) { b = k; o = t; } } nOff = o; return b; }
  function nearM(y) { const m0 = Math.round(y / PY); let b = m0, o = y - lineY(m0); for (const m of [m0 - 1, m0 + 1]) { const t = y - lineY(m); if (Math.abs(t) < Math.abs(o)) { b = m; o = t; } } nOff = o; return b; }
  function intK(x) { let k = Math.floor(x / PX); if (x < lineX(k)) k--; else if (x >= lineX(k + 1)) k++; return k; }
  function intM(y) { let m = Math.floor(y / PY); if (y < lineY(m)) m--; else if (y >= lineY(m + 1)) m++; return m; }
  const clsOf = (u) => (u >= 0.55 ? CITY : u >= 0.23 ? SUB : NONE);
  const segVMemo = new Memo(60000), segHMemo = new Memo(60000);
  function segV(k, m) {
    const key = K2(k, m);
    let c = segVMemo.get(key);
    if (c !== undefined) return c;
    c = clsOf(ctx.fields.at(lineX(k), (lineY(m) + lineY(m + 1)) >> 1, F_U));
    if (c === SUB && ((k & 1) !== 0 || hf(k, m, S ^ 0x5e9) < 0.1)) c = NONE;
    return segVMemo.set(key, c);
  }
  function segH(k, m) {
    const key = K2(k, m);
    let c = segHMemo.get(key);
    if (c !== undefined) return c;
    c = clsOf(ctx.fields.at((lineX(k) + lineX(k + 1)) >> 1, lineY(m), F_U));
    if (c === SUB && hf(k, m, S ^ 0x5ea) < 0.06) c = NONE;
    return segHMemo.set(key, c);
  }
  const vW = (k, c) => (c === CITY ? (mod(k, 5) === 0 ? 6 : 4) : 3), vS = (k, c) => (c === CITY && mod(k, 5) === 0 ? 2 : 1);
  const hW = (m, c) => (c === CITY ? (mod(m, 4) === 0 ? 6 : 4) : 3), hS = (m, c) => (c === CITY && mod(m, 4) === 0 ? 2 : 1);
  let sInfo = 0;
  // 0 none, 1 sidewalk, 2 asphalt; sInfo bit 1 = streetlight spot, bit 2 = outer sidewalk tile
  function streetTile(x, y, kN, offX, kI, mN, offY, mI) {
    let res = 0; sInfo = 0;
    if (offX >= -6 && offX <= 6) {
      const c = segV(kN, mI);
      if (c) {
        const w = vW(kN, c), s = vS(kN, c), lo = -(w >> 1), hi = lo + w - 1;
        if (offX >= lo && offX <= hi) res = 2;
        else if (offX >= lo - s && offX <= hi + s) {
          res = 1;
          if (offX === lo - s || offX === hi + s) { sInfo = 2; if (mod(y, 9) === hash2(kN, 7, S) % 9) sInfo |= 1; }
        }
      }
    }
    if (res < 2 && offY >= -6 && offY <= 6) {
      const c = segH(kI, mN);
      if (c) {
        const w = hW(mN, c), s = hS(mN, c), lo = -(w >> 1), hi = lo + w - 1;
        if (offY >= lo && offY <= hi) { res = 2; sInfo = 0; }
        else if (res === 0 && offY >= lo - s && offY <= hi + s) {
          res = 1;
          if (offY === lo - s || offY === hi + s) { sInfo = 2; if (mod(x, 9) === hash2(mN, 8, S) % 9) sInfo |= 1; }
        }
      }
    }
    return res;
  }
  function streetsPossible(x0, y0) {
    for (let j = -24; j <= 56; j += 40) for (let i = -24; i <= 56; i += 40) if (ctx.fields.at(x0 + i, y0 + j, F_U) >= 0.12) return true;
    return false;
  }
  const colK = new Int32Array(32), colO = new Int32Array(32), colI = new Int32Array(32);
  const rowM = new Int32Array(32), rowO = new Int32Array(32), rowI = new Int32Array(32);
  const segC = [];
  // fills aRoad: 1 sidewalk, 2 street asphalt, 3 highway asphalt, 4 highway shoulder
  function roadsChunk(x0, y0, aRoad, aInfo) {
    const segs = highwaySegs(x0, y0, x0 + 31, y0 + 31, segC);
    const streets = streetsPossible(x0, y0);
    if (!segs.length && !streets) return false;
    if (streets) for (let t = 0; t < 32; t++) {
      colK[t] = nearK(x0 + t); colO[t] = nOff; colI[t] = intK(x0 + t);
      rowM[t] = nearM(y0 + t); rowO[t] = nOff; rowI[t] = intM(y0 + t);
    }
    let any = false;
    for (let ly = 0; ly < 32; ly++) for (let lx = 0; lx < 32; lx++) {
      const x = x0 + lx, y = y0 + ly;
      let c = streets ? streetTile(x, y, colK[lx], colO[lx], colI[lx], rowM[ly], rowO[ly], rowI[ly]) : 0;
      let inf = c === 1 ? sInfo : 0;
      if (segs.length && c !== 2) {
        let d2 = 1e9;
        for (let n = 0; n < segs.length; n += 4) { const v = segDist2(x, y, segs[n], segs[n + 1], segs[n + 2], segs[n + 3]); if (v < d2) d2 = v; }
        if (d2 <= 6.76) { c = 3; inf = 0; } else if (d2 <= 13.7 && !c) c = 4;
      }
      aRoad[ly * 32 + lx] = c; aInfo[ly * 32 + lx] = inf;
      if (c) any = true;
    }
    return any;
  }
  const segP = [];
  function roadAt(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    let c = 0;
    if (ctx.fields.at(x, y, F_U) >= 0.12) {
      const kN = nearK(x), oX = nOff, mN = nearM(y), oY = nOff;
      c = streetTile(x, y, kN, oX, intK(x), mN, oY, intM(y));
    }
    if (c !== 2) {
      highwaySegs(x, y, x, y, segP);
      for (let n = 0; n < segP.length; n += 4) {
        const v = segDist2(x, y, segP[n], segP[n + 1], segP[n + 2], segP[n + 3]);
        if (v <= 6.76) return 3;
        if (v <= 13.7 && !c) c = 4;
      }
    }
    return c;
  }

  // ------------------------------------------------------------------ placement checks
  const segT = [], lakeT = [];
  function rectOk(xa, ya, xb, yb) {
    highwaySegs(xa - 4, ya - 4, xb + 4, yb + 4, segT);
    const W = ctx.water;
    const lk = W.lakesNear(xa, ya, xb, yb, lakeT);
    const rd = W.riverAt((xa + xb) >> 1, (ya + yb) >> 1).d - Math.hypot(xb - xa, yb - ya) / 2;
    const riverNear = rd < 14;
    if (!segT.length && !lk.length && !riverNear) return true;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const edge = x === xa || x === xb || y === ya || y === yb;
      if (!edge && ((x | y) & 1)) continue;
      for (let n = 0; n < segT.length; n += 4) if (segDist2(x, y, segT[n], segT[n + 1], segT[n + 2], segT[n + 3]) < 16) return false;
      if (lk.length && W.lakeLevel(x, y, lk) >= 1) return false;
      if (riverNear && W.riverLevel(W.riverAt(x, y)) >= 1) return false;
    }
    return true;
  }
  const wet = (x, y) => ctx.water.waterAt(x, y) >= 1;

  // ------------------------------------------------------------------ blocks
  const blockMemo = new Memo(6000);
  function blockAt(k, m) {
    const key = K2(k, m);
    let st = blockMemo.get(key);
    if (st !== undefined) return st;
    return blockMemo.set(key, genBlock(k, m));
  }
  function genBlock(k, m) {
    const xa = lineX(k), xb = lineX(k + 1), ya = lineY(m), yb = lineY(m + 1);
    const cls = clsOf(ctx.fields.at((xa + xb) >> 1, (ya + yb) >> 1, F_U));
    if (cls === NONE || ctx.fields.at((xa + xb) >> 1, (ya + yb) >> 1, F_U) < 0.25) return null;
    const cl = segV(k, m), cr = segV(k + 1, m), ct = segH(k, m), cb = segH(k, m + 1);
    const x0 = cl ? xa + vW(k, cl) - (vW(k, cl) >> 1) + vS(k, cl) : xa + 1;
    const x1 = cr ? xb - (vW(k + 1, cr) >> 1) - vS(k + 1, cr) - 1 : xb - 1;
    const y0 = ct ? ya + hW(m, ct) - (hW(m, ct) >> 1) + hS(m, ct) : ya + 1;
    const y1 = cb ? yb - (hW(m + 1, cb) >> 1) - hS(m + 1, cb) - 1 : yb - 1;
    if (x1 - x0 < 5 || y1 - y0 < 5) return null;
    const st = new Stamp(x0, y0, x1 - x0 + 1, y1 - y0 + 1, 10, 'B' + k + '_' + m);
    const r = new RNG(hash2(k, m, S ^ 0xb10c));
    const sides = [];
    if (ct) sides.push(0); if (cr) sides.push(1); if (cb) sides.push(2); if (cl) sides.push(3);
    const seed = hash2(k, m, S ^ 0xc17);
    if (cls === CITY) cityBlock(st, r, sides, seed); else suburbBlock(st, r, !!ct, !!cb, seed);
    return st;
  }
  const treeOf = (q) => (q < 0.55 ? O.tree_oak : q < 0.8 ? O.tree_birch : q < 0.92 ? O.tree_fruit : O.tree_dead);
  const keepHas = (st, x, y) => st.keep && st.keep.has(x + ',' + y);
  function plant(st, x, y, seed, p) { // garden / park vegetation on an owned free tile
    if (!st.free(x, y) || keepHas(st, x, y)) return;
    const q = hf(x, y, seed);
    let acc = 0;
    for (const [o, pr] of p) { acc += pr; if (q < acc) { st.obj(x, y, o, o === O.flowers ? ((x >> 2) ^ (y >> 2)) & 3 : 0); return; } }
  }
  function cityBlock(st, r, sides, seed) {
    const x0 = st.x0, y0 = st.y0, x1 = x0 + st.w - 1, y1 = y0 + st.h - 1, W = st.w, H = st.h;
    const cx = (x0 + x1) >> 1, cy = (y0 + y1) >> 1;
    const roll = r.next();
    const mat = () => (r.next() < 0.82 ? B.ruin_concrete : B.ruin_brick);
    const flo = () => r.pick([F.floor_tile, F.floor_concrete, F.floor_concrete, F.floor_carpet, F.floor_tile]);
    const all = (fn) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(x, y); };
    if (roll < 0.05 && Math.hypot(cx, cy) > 260 && W >= 17 && H >= 17) { // raider hold
      const fx = fitChunk(cx, 4, x0 + 8, x1 - 8), fy = fitChunk(cy, 4, y0 + 8, y1 - 8);
      if (fx !== null && fy !== null && rectOk(fx - 8, fy - 8, fx + 8, fy + 8)) {
        raiderCamp(st, fx, fy, r, { seed, name: nameFor('raider', seed, 'city'), dist: Math.hypot(fx, fy) });
        return;
      }
    }
    if (roll < 0.4) { // one or two big ruined towers
      const ins = r.int(0, 1), rects = [];
      if (W > 24 && r.next() < 0.6) {
        const ax = x0 + (W >> 1) - 1 + r.int(-3, 3);
        rects.push([x0 + ins, y0 + ins, ax - 1, y1 - ins, 1], [ax + 2, y0 + ins, x1 - ins, y1 - ins, 3]);
        for (let y = y0; y <= y1; y++) for (let x = ax; x <= ax + 1; x++) st.ground(x, y, hf(x, y, seed) < 0.6 ? G.pavement : G.gravel);
      } else if (H > 22 && r.next() < 0.5) {
        const ay = y0 + (H >> 1) - 1 + r.int(-3, 3);
        rects.push([x0 + ins, y0 + ins, x1 - ins, ay - 1, 2], [x0 + ins, ay + 2, x1 - ins, y1 - ins, 0]);
        for (let y = ay; y <= ay + 1; y++) for (let x = x0; x <= x1; x++) st.ground(x, y, hf(x, y, seed) < 0.6 ? G.pavement : G.gravel);
      } else rects.push([x0 + ins, y0 + ins, x1 - ins, y1 - ins, -1]);
      for (const [a, b, c, d, alley] of rects) {
        if (c - a < 4 || d - b < 4 || !rectOk(a, b, c, d)) continue;
        const sd = sides.filter((s) => (s === 0 && b === y0 + ins) || (s === 2 && d === y1 - ins) || (s === 3 && a === x0 + ins) || (s === 1 && c === x1 - ins));
        if (alley >= 0) sd.push(alley);
        building(st, a, b, c, d, { mat: mat(), floor: flo(), style: 'office', doors: doorsFor(r, sd, true), rng: r, seed: seed ^ (a * 31 + b), over: 0.12, terminalP: 0.08, loreP: 0.06 });
        terminalPoi(st, a, b, c, d, seed);
      }
      return;
    }
    if (roll < 0.68) { // rows of shops facing the streets
      const ns = sides.filter((s) => s === 0 || s === 2), ew = sides.filter((s) => s === 1 || s === 3);
      const rows = ns.length >= ew.length ? (ns.length ? ns : [0]) : ew;
      for (const side of rows) {
        const vert = side === 1 || side === 3, span = vert ? W : H;
        const d = Math.min(r.int(6, 9), rows.length > 1 ? (span >> 1) - 2 : span - 3);
        if (d < 5) continue;
        let p = (vert ? y0 : x0) + r.int(0, 1);
        const end = vert ? y1 : x1;
        while (p + 5 <= end) {
          const q1 = Math.min(p + r.int(6, 11) - 1, end);
          if (q1 - p < 5) break;
          const rc = side === 0 ? [p, y0, q1, y0 + d - 1] : side === 2 ? [p, y1 - d + 1, q1, y1] : side === 1 ? [x1 - d + 1, p, x1, q1] : [x0, p, x0 + d - 1, q1];
          if (rectOk(...rc)) building(st, rc[0], rc[1], rc[2], rc[3], { mat: mat(), floor: r.pick([F.floor_tile, F.floor_concrete]), style: 'shop', doors: [side], rng: r, seed: seed ^ (p * 17), over: 0.15, loreP: 0.04 });
          p = q1 + 1 + r.int(1, 3);
        }
      }
      return;
    }
    if (roll < 0.78) { // overgrown park with paths and a monument
      all((x, y) => { if (!wet(x, y)) st.ground(x, y, G.grass, hf(x, y, seed ^ 1) < 0.5 ? 3 : 2); });
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!st.owned(x, y)) continue;
        if ((Math.abs(x - cx) <= 0 || Math.abs(y - cy) <= 0) && hf(x, y, seed ^ 2) < 0.85) { st.ground(x, y, G.pavement); continue; }
        const ch = hash2(Math.floor(x / 3), Math.floor(y / 3), seed);
        if (x === Math.floor(x / 3) * 3 + (ch % 3) && y === Math.floor(y / 3) * 3 + ((ch >>> 4) % 3) && (ch >>> 8) % 100 < 55) { if (st.free(x, y)) st.obj(x, y, treeOf(hf(x, y, seed ^ 3))); continue; }
        plant(st, x, y, seed ^ 4, [[O.flowers, 0.07], [O.bush, 0.05], [O.tall_grass, 0.12], [O.berry_bush, 0.01]]);
      }
      if (r.next() < 0.3 && st.owned(cx + 1, cy - 1)) st.obj(cx + 1, cy - 1, O.robot_wreck);
      else if (st.owned(cx + 1, cy + 1)) st.obj(cx + 1, cy + 1, O.pillar);
      if (r.next() < 0.12 && st.owned(cx - 1, cy + 1)) st.obj(cx - 1, cy + 1, O.lore_cache);
      return;
    }
    if (roll < 0.87) { // parking lot full of wrecks
      all((x, y) => { if (!wet(x, y)) st.ground(x, y, G.asphalt, 1); });
      for (let y = y0 + 1; y <= y1 - 1; y += 3) for (let x = (x0 + 1) & ~1; x + 1 <= x1 - 1; x += 2) {
        if (st.owned(x, y) && st.owned(x + 1, y) && hf(x, y, seed ^ 5) < 0.42) { st.obj(x, y, O.wreck_car_l); st.obj(x + 1, y, O.wreck_car_r); }
      }
      all((x, y) => { if (st.owned(x, y)) plant(st, x, y, seed ^ 6, [[O.tall_grass, 0.07], [O.bush, 0.02], [O.tree_oak, 0.008], [O.barrel, 0.005], [O.tires, 0.006]]); });
      for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) if (st.free(x, y) && r.next() < 0.7) st.obj(x, y, O.streetlight);
      return;
    }
    // collapsed building: slabs, rubble, wall stumps, pillars
    all((x, y) => {
      if (wet(x, y)) return;
      st.own(x, y);
      if (hf(Math.floor(x / 4), Math.floor(y / 4), seed ^ 7) < 0.5) st.floor(x, y, F.floor_concrete);
      plant(st, x, y, seed ^ 8, [[O.rubble, 0.14], [O.tall_grass, 0.14], [O.pillar, 0.02], [O.bush, 0.03], [O.scrap_heap, 0.012], [O.tree_birch, 0.012]]);
    });
    for (let n = r.int(2, 4); n > 0; n--) {
      const horiz = r.next() < 0.5, len = r.int(3, 7), sx = r.int(x0, x1), sy = r.int(y0, y1);
      for (let t = 0; t < len; t++) { const x = horiz ? sx + t : sx, y = horiz ? sy : sy + t; if (st.owned(x, y)) st.block(x, y, B.ruin_concrete); }
    }
    if (r.next() < 0.15 && st.owned(cx, cy)) st.obj(cx, cy, O.robot_wreck);
    if (r.next() < 0.06 && st.owned(cx + 2, cy)) st.obj(cx + 2, cy, O.lore_cache);
  }
  function terminalPoi(st, a, b, c, d, seed) {
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (st.getO(x, y) === O.terminal_old) { st.pois.push({ kind: 'terminal', x, y, name: nameFor('terminal', seed ^ (x * 13 + y), 'city') }); return; }
  }
  function suburbBlock(st, r, ct, cb, seed) {
    const x0 = st.x0, y0 = st.y0, x1 = x0 + st.w - 1, y1 = y0 + st.h - 1, H = st.h;
    const mid = (y0 + y1) >> 1;
    let rows = [];
    if (ct) rows.push(0);
    if (cb) rows.push(2);
    if (!rows.length) return;
    const two = rows.length === 2 && H >= 17;
    if (rows.length === 2 && !two) rows = [r.pick(rows)];
    for (const side of rows) {
      const ya = side === 0 ? y0 : two ? mid + 1 : y0, yb = side === 0 ? (two ? mid : y1) : y1;
      let x = x0 + r.int(0, 2);
      while (x + 8 <= x1) {
        let lx1 = x + r.int(11, 15) - 1;
        if (x1 - lx1 < 8) lx1 = x1;
        lot(st, r, x, ya, lx1, yb, side, seed ^ (x * 7919));
        x = lx1 + 1;
      }
    }
  }
  function lot(st, r, xa, ya, xb, yb, side, seed) {
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (!wet(x, y)) st.own(x, y);
    const roll = r.next(), depth = yb - ya + 1;
    const each = (fn) => { for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (st.owned(x, y)) fn(x, y); };
    if (roll < 0.12 || depth < 10 || xb - xa < 9) { // overgrown empty lot
      each((x, y) => plant(st, x, y, seed, [[O.tree_oak, 0.12], [O.tree_birch, 0.05], [O.tall_grass, 0.3], [O.bush, 0.08], [O.berry_bush, 0.02]]));
      return;
    }
    if (roll < 0.2) { // burnt-out house: slab, rubble and a wall stump
      each((x, y) => { if (Math.abs(y - (ya + yb) / 2) < 3 && x > xa + 1 && x < xb - 1) st.floor(x, y, F.floor_concrete); plant(st, x, y, seed, [[O.rubble, 0.15], [O.tall_grass, 0.2], [O.bush, 0.04]]); });
      return;
    }
    const sb = r.int(2, 3), hd = Math.min(r.int(6, 8), depth - sb - 2), hw = Math.min(r.int(7, 10), xb - xa - 4);
    const left = r.next() < 0.5;
    const hx0 = left ? xa + 1 : xb - hw, hx1 = hx0 + hw - 1;
    const hy0 = side === 0 ? ya + sb : yb - sb - hd + 1, hy1 = hy0 + hd - 1;
    if (hw < 6 || hd < 5 || !rectOk(hx0, hy0, hx1, hy1)) {
      each((x, y) => plant(st, x, y, seed, [[O.tree_oak, 0.1], [O.tall_grass, 0.3], [O.bush, 0.06]]));
      return;
    }
    building(st, hx0, hy0, hx1, hy1, { mat: r.next() < 0.7 ? B.ruin_brick : B.ruin_concrete, floor: r.next() < 0.6 ? F.floor_parquet : F.floor_carpet, style: 'house', doors: [side], rng: r, seed: seed ^ 0x40, over: 0.2, loreP: 0.04 });
    // driveway (+ maybe the family car, rusted in place)
    const dx = left ? hx1 + 2 : hx0 - 3;
    if (dx >= xa && dx + 1 <= xb) {
      const dy0 = side === 0 ? ya : hy0, dy1 = side === 0 ? hy1 : yb;
      for (let y = dy0; y <= dy1; y++) for (let x = dx; x <= dx + 1; x++) if (st.owned(x, y)) { st.ground(x, y, hf(x, y, seed ^ 9) < 0.75 ? G.pavement : G.grass); (st.keep || (st.keep = new Set())).add(x + ',' + y); }
      const cy = side === 0 ? hy0 + 1 : hy1 - 1;
      if ((dx & 1) === 0 && r.next() < 0.3 && st.owned(dx, cy) && st.owned(dx + 1, cy)) { st.obj(dx, cy, O.wreck_car_l); st.obj(dx + 1, cy, O.wreck_car_r); }
    }
    // gardens: tidy-ish front, wild back with fruit trees; broken brick wall at the back
    each((x, y) => {
      const front = side === 0 ? y < hy0 : y > hy1, back = side === 0 ? y > hy1 : y < hy0;
      if (front) plant(st, x, y, seed ^ 1, [[O.flowers, 0.09], [O.bush, 0.03], [O.tall_grass, 0.06]]);
      else if (back) {
        const ch = hash2(Math.floor(x / 3), Math.floor(y / 3), seed);
        if (x % 3 === ch % 3 && y % 3 === (ch >>> 4) % 3 && (ch >>> 8) % 100 < 40 && st.free(x, y) && !keepHas(st, x, y)) st.obj(x, y, hf(x, y, seed ^ 2) < 0.3 ? O.tree_fruit : treeOf(hf(x, y, seed ^ 3)));
        else plant(st, x, y, seed ^ 4, [[O.tall_grass, 0.2], [O.berry_bush, 0.03], [O.flowers, 0.04], [O.bush, 0.05]]);
      }
    });
    if (r.next() < 0.55) {
      const fy = side === 0 ? yb : ya;
      for (let x = xa; x <= xb; x++) if (st.owned(x, fy) && !keepHas(st, x, fy) && hf(x, fy, seed ^ 5) < 0.75) st.block(x, fy, B.ruin_brick);
    }
  }

  // ------------------------------------------------------------------ outposts
  const outMemo = new Memo(3000);
  const STYLE = { tundra: 'station', pines: 'lodge', wasteland: 'truckstop', canyons: 'mine' };
  function outpostStamp(s) {
    let st = outMemo.get(s.id);
    if (st !== undefined) return st;
    const R = 46, r = new RNG(s.h ^ 0x0b7);
    st = new Stamp(s.x - R, s.y - R, 2 * R + 1, 2 * R + 1, 8, 'O' + s.id);
    const style = STYLE[s.biome] || 'truckstop', seed = s.h ^ 0x77;
    const mat = style === 'lodge' ? B.ruin_brick : B.ruin_concrete;
    const floors = style === 'lodge' ? [F.floor_parquet, F.floor_carpet] : style === 'station' ? [F.floor_tile, F.floor_concrete] : [F.floor_concrete, F.floor_tile];
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      if (dx * dx + dy * dy > 26 || wet(s.x + dx, s.y + dy)) continue;
      st.ground(s.x + dx, s.y + dy, style === 'lodge' || style === 'station' ? G.gravel : hf(dx, dy, seed) < 0.7 ? G.pavement : G.gravel);
    }
    const rects = [];
    const n = r.int(3, 7);
    for (let t = 0; t < 50 && rects.length < n; t++) {
      const bw = r.int(6, 11), bh = r.int(5, 9), a = r.next() * Math.PI * 2, d = 9 + r.next() * 26;
      const bx0 = Math.round(s.x + Math.cos(a) * d - bw / 2), by0 = Math.round(s.y + Math.sin(a) * d - bh / 2), bx1 = bx0 + bw - 1, by1 = by0 + bh - 1;
      if (!st.has(bx0 - 1, by0 - 1) || !st.has(bx1 + 1, by1 + 1)) continue;
      if (rects.some(([p, q, u, v]) => bx0 <= u + 3 && bx1 >= p - 3 && by0 <= v + 3 && by1 >= q - 3)) continue;
      if (Math.abs(bx0 + bw / 2 - s.x) < bw / 2 + 6 && Math.abs(by0 + bh / 2 - s.y) < bh / 2 + 6) continue;
      if (!rectOk(bx0 - 1, by0 - 1, bx1 + 1, by1 + 1)) continue;
      rects.push([bx0, by0, bx1, by1]);
      const ddx = s.x - (bx0 + bx1) / 2, ddy = s.y - (by0 + by1) / 2;
      const side = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 1 : 3) : ddy > 0 ? 2 : 0;
      building(st, bx0, by0, bx1, by1, { mat, floor: r.pick(floors), style: style === 'mine' ? 'barn' : style === 'lodge' ? 'house' : style, doors: [side], rng: r, seed: seed ^ (t * 101), over: 0.15, loreP: style === 'station' ? 0.15 : 0.06 });
      if (style === 'station') terminalPoi(st, bx0, by0, bx1, by1, seed ^ t);
    }
    const clutter = { station: [O.robot_wreck, O.barrel, O.scrap_heap, O.crate_loot], lodge: [O.crate_loot, O.barrel, O.tree_pine, O.rock_small], truckstop: [O.barrel, O.tires, O.scrap_heap, O.cache_buried, O.sign_old], mine: [O.scrap_heap, O.barrel, O.robot_wreck, O.rock_small, O.crate_loot] }[style];
    for (let k = 0; k < 14; k++) {
      const a = r.next() * Math.PI * 2, d = 6 + r.next() * 30, x = Math.round(s.x + Math.cos(a) * d), y = Math.round(s.y + Math.sin(a) * d);
      if (!st.has(x, y) || st.owned(x, y) || wet(x, y)) continue;
      const o = clutter[k % clutter.length];
      st.obj(x, y, o, o === O.sign_old ? r.int(0, 2) : 0);
    }
    if (style === 'truckstop') for (let k = 0; k < 4; k++) {
      const x = ((s.x - 4 + k * 3) & ~1), y = s.y + (k & 1 ? 3 : -3);
      if (st.free(x, y) && st.free(x + 1, y) && r.next() < 0.7) { st.obj(x, y, O.wreck_car_l); st.obj(x + 1, y, O.wreck_car_r); }
    }
    st.pois.push({ kind: 'ruin', x: s.x, y: s.y, name: s.name });
    return outMemo.set(s.id, st);
  }

  // ------------------------------------------------------------------ chunk API
  function stampsForChunk(x0, y0, out) {
    if (streetsPossible(x0, y0)) {
      for (let m = intM(y0); m <= intM(y0 + 31); m++) for (let k = intK(x0); k <= intK(x0 + 31); k++) { const st = blockAt(k, m); if (st) out.push(st); }
    }
    for (let ry = Math.floor((y0 - 50) / RS); ry <= Math.floor((y0 + 81) / RS); ry++)
      for (let rx = Math.floor((x0 - 50) / RS); rx <= Math.floor((x0 + 81) / RS); rx++) {
        const s = siteAt(rx, ry);
        if (s && s.kind === 'outpost' && s.x + 46 >= x0 && s.x - 46 <= x0 + 31 && s.y + 46 >= y0 && s.y - 46 <= y0 + 31) out.push(outpostStamp(s));
      }
  }
  function sitePois(x0, y0, out) {
    for (let ry = Math.floor(y0 / RS); ry <= Math.floor((y0 + 31) / RS); ry++)
      for (let rx = Math.floor(x0 / RS); rx <= Math.floor((x0 + 31) / RS); rx++) {
        const s = siteAt(rx, ry);
        if (s && s.kind !== 'outpost' && s.x >= x0 && s.x < x0 + 32 && s.y >= y0 && s.y < y0 + 32) out.push({ kind: 'ruin', x: s.x, y: s.y, name: s.name });
      }
  }
  function sitesNear(x, y, rad) {
    const res = [];
    for (let ry = Math.floor((y - rad) / RS); ry <= Math.floor((y + rad) / RS); ry++)
      for (let rx = Math.floor((x - rad) / RS); rx <= Math.floor((x + rad) / RS); rx++) { const s = siteAt(rx, ry); if (s) res.push(s); }
    return res;
  }
  return { urbanRaw, roadsChunk, roadAt, stampsForChunk, sitePois, sitesNear, highwaySegs, spawnCity };
}
