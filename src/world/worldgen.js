// TODO (worldgen):
// - [x] gen_urban.js: settlement sites, highways, city/suburb street grids + blocks, outposts
// - [x] gen_pois.js: survivor/raider camps, caches, lore sites, terminals, farms
// - [x] tools/mapview.mjs (overview / biome / close-up PNGs) + tests/unit/worldgen.test.mjs (8 tests pass)
// - [ ] optional polish: more building variety, bridges with railings, seasonal tweaks
//
// Procedural, infinite world generator. Deterministic and chunk-order independent: every value is
// a pure function of (seed, world coords); multi-chunk features come from global feature grids.
// createWorldgen(seed) -> { seed, generateChunk(chunk), biomeAt(x,y), baseTempAt(x,y), findSpawn() }
import { Chunk } from './chunk.js';
import { makeNoise2, fbm } from '../util/noise.js';
import { hash2, hashStr } from '../util/rng.js';
import { G } from '../data/ground.js';
import { B } from '../data/blocks.js';
import { O } from '../data/objects.js';
import { ORE } from '../data/ores.js';
import { BIOMES } from '../data/biomes.js';
import { hf, smooth } from './gen_util.js';
import { makePlan, makeFields, BI, NF, F_LAT, F_U, F_C, F_F, F_M, F_H, LAT_SOUTH, TEMPERATE } from './gen_fields.js';
import { makeWater } from './gen_water.js';
import { makeOres } from './gen_ores.js';
import { makeUrban } from './gen_urban.js';
import { makePois } from './gen_pois.js';
import { makeTowns } from './gen_towns.js';

const OUT_THR = { [BI.meadow]: 0.3, [BI.forest_dead]: 0.24, [BI.pines]: 0.17, [BI.tundra]: 0.2, [BI.wasteland]: 0.26 };
const T = 1024;

// plants the starter ring around the spawn point may replace
const SOFT_START = new Set([O.flowers, O.tall_grass, O.bush, O.mushroom, O.dead_bush].filter(Boolean));

export function createWorldgen(seedIn = 1) {
  const seed = typeof seedIn === 'string' ? hashStr(seedIn) : (Number(seedIn) >>> 0);
  const S = seed;
  const ctx = { seed };
  ctx.plan = makePlan(seed);
  ctx.urban = makeUrban(ctx);
  ctx.towns = makeTowns(ctx);
  ctx.pois = makePois(ctx);
  ctx.fields = makeFields(ctx);
  ctx.water = makeWater(ctx);
  ctx.ores = makeOres(ctx);
  const { fields, water, ores, plan } = ctx;
  const urban = () => ctx.urban, pois = () => ctx.pois;

  const nz = (k) => makeNoise2(hash2(k, 0x70c4, S));
  const nMesa = nz(1), nGorge = nz(2), nOut = nz(3), nVein = nz(4), nProv = nz(5), nRelic = nz(6), nIce = nz(7);
  const nDune = nz(8), nTar = nz(9), nFlow = nz(10), nFlC = nz(11), nTG = nz(12), nBer = nz(13), nGlow = nz(14);

  // ------------------------------------------------------------------ rock masses
  const mesaGrid = (gx, gy, out, o) => { out[o] = fbm(nMesa, gx / 85, gy / 85, 3); out[o + 1] = 1 - Math.abs(nGorge(gx / 240, gy / 240)); };
  let rockM = 0; // canyon mesa value of the last rockDecide call (for aprons)
  function nearPlanOre(x, y) {
    for (const p of plan.ores) { const dx = x - p.x, dy = y - p.y; if (dx * dx + dy * dy < (p.r + 4) * (p.r + 4)) return true; }
    return false;
  }
  function rockDecide(x, y, b, u, C, H, fn, mv, gv) {
    rockM = -1;
    if (b === BI.city || b === BI.suburbs || u > 0.15) return 0;
    let depth;
    if (b === BI.canyons) {
      const m = mv + 0.35 * (C - 0.1) + 0.05 * fn;
      rockM = m;
      if (!(m > 0.16 && gv < 0.93)) return 0;
      depth = m - 0.16;
    } else {
      const thr = OUT_THR[b];
      if (thr === undefined || H <= thr) return 0;
      const o = fbm(nOut, x / 17, y / 17, 2) + (H - thr) * 1.4;
      if (o <= 0.42) return 0;
      depth = o - 0.42;
    }
    if (x * x + y * y < 900 || nearPlanOre(x, y)) return 0;
    if (depth > 0.02 && Math.abs(nVein(x / 13, y / 13)) < 0.075) {
      if ((b === BI.tundra || b === BI.canyons) && nRelic(x / 45, y / 45) > 0.55) return B.rock_relic;
      const p = nProv(x / 150, y / 150);
      return p < -0.2 ? B.rock_coal : p < 0.22 ? B.rock_iron : B.rock_copper;
    }
    if (b === BI.canyons) return depth < 0.07 ? B.sandstone : B.rock;
    if (b === BI.wasteland) return B.sandstone;
    if (b === BI.tundra && nIce(x / 60, y / 60) > 0.25) return B.ice_block;
    return B.rock;
  }
  const pmg = new Float64Array(8);
  function rockAt(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    const fn = fields.fineAt(x, y), u = fields.at(x, y, F_U), C = fields.at(x, y, F_C);
    const b = fields.biomeTile(fields.at(x, y, F_LAT), u, fields.at(x, y, 2), C, fn);
    let mv = 0, gv = 0;
    if (b === BI.canyons) {
      const gx = x & ~3, gy = y & ~3;
      mesaGrid(gx, gy, pmg, 0); mesaGrid(gx + 4, gy, pmg, 2); mesaGrid(gx, gy + 4, pmg, 4); mesaGrid(gx + 4, gy + 4, pmg, 6);
      mv = bil4(pmg[0], pmg[2], pmg[4], pmg[6], x & 3, y & 3); gv = bil4(pmg[1], pmg[3], pmg[5], pmg[7], x & 3, y & 3);
    }
    return rockDecide(x, y, b, u, C, fields.at(x, y, F_H), fn, mv, gv);
  }
  ctx.rockAt = rockAt;

  // ------------------------------------------------------------------ chunk scratch
  const FA = []; for (let f = 0; f < NF; f++) FA.push(new Float64Array(T));
  const aFn = new Float64Array(T), aFd = new Float64Array(T);
  const aW = new Uint8Array(T), aWK = new Uint8Array(T), aRd = new Float64Array(T), aRhw = new Float64Array(T);
  const aRoad = new Uint8Array(T), aInfo = new Uint8Array(T), aOwn = new Uint8Array(T);
  const mesa = new Float64Array(81 * 2);
  const lakeList = [], depList = [], stampList = [];

  function baseGround(chunk, i, x, y, b, lat, m, h, fn, fd) {
    let g = G.grass, l = 2;
    switch (b) {
      case BI.meadow:
        l = m > 0.26 + 0.1 * fd ? 3 : m < -0.3 + 0.1 * fd ? 1 : 2;
        if (fd > 0.62) g = G.dirt;
        else if (fd < -0.72 && h > 0.1) g = G.gravel;
        else if (m > 0.3 && fd < -0.5) g = G.moss;
        if (lat < -215 && smooth(-215, -290, lat) + 0.35 * fn > 0.55) { g = G.snow; l = 2; }
        if (lat > 230) { const dr = smooth(230, 300, lat); if (dr + 0.35 * fn > 0.62) { g = G.cracked_earth; l = 0; } else if (dr > 0.3) l = 1; }
        break;
      case BI.city: g = fd > 0.55 ? G.dirt : fd < -0.6 ? G.gravel : m > 0.3 && fd < -0.25 ? G.moss : G.grass; l = m > 0 ? 2 : 1; break;
      case BI.suburbs: g = fd > 0.62 ? G.dirt : G.grass; l = m > -0.25 ? 2 : 1; break;
      case BI.forest_dead:
        g = fd > 0.45 ? G.grass : fd < -0.55 ? G.moss : fn > 0.62 ? G.dirt : G.dead_soil;
        l = g === G.grass || g === G.moss ? 1 : 0;
        break;
      case BI.wasteland:
        l = 0; g = G.cracked_earth;
        if (nDune(x / 55, y / 22) > 0.25 + 0.1 * fn) g = G.sand;
        else if (nTar(x / 15, y / 15) > 0.8) g = G.tar;
        else if (fd < -0.62) g = G.gravel;
        else if (fd > 0.7) g = G.dirt;
        if (lat < 345 && smooth(345, 290, lat) + 0.4 * fn > 0.6) { g = G.grass; l = 1; }
        break;
      case BI.canyons: l = 0; g = fd > 0.5 ? G.sand : fd < -0.45 ? G.rock_floor : G.cracked_earth; break;
      case BI.pines:
        g = G.snow;
        if (lat > -290 && smooth(-215, -290, lat) + 0.35 * fn <= 0.55) g = G.grass;
        else if (fd < -0.65) g = G.gravel; else if (fd > 0.72) g = G.moss;
        break;
      case BI.tundra: l = 1; g = G.snow; if (fd < -0.58) g = G.gravel; else if (fd > 0.7 && h > 0) g = G.rock_floor; break;
    }
    chunk.ground[i] = g; chunk.life[i] = l;
  }

  // object pick helpers (q = hash in [0,1), walked cumulatively)
  let q = 0, acc = 0;
  const pk = (p) => { acc += p; return q < acc; };

  function generateChunk(chunk) {
    const x0 = chunk.x0, y0 = chunk.y0, cx = chunk.cx, cy = chunk.cy;
    const { ground, life, block, obj, odata, floor, ore, oreAmt, biome } = chunk;
    const res = { structures: [], entities: [], pois: [] };
    fields.chunkFields(x0, y0, FA);
    const LAT = FA[F_LAT], U = FA[F_U], Cc = FA[F_C], FF = FA[F_F], M = FA[F_M], H = FA[F_H], D = FA[2];
    let anyCanyon = false;
    aOwn.fill(0); aRoad.fill(0); aInfo.fill(0);
    // ---- biome + base ground
    for (let i = 0; i < T; i++) {
      const x = x0 + (i & 31), y = y0 + (i >> 5);
      const fn = fields.fineAt(x, y), fd = fields.detailAt(x, y);
      aFn[i] = fn; aFd[i] = fd;
      const b = fields.biomeTile(LAT[i], U[i], D[i], Cc[i], fn);
      biome[i] = b;
      if (b === BI.canyons) anyCanyon = true;
      baseGround(chunk, i, x, y, b, LAT[i] + 9 * fn, M[i], H[i], fn, fd);
    }
    // ---- water (lakes, ponds, rivers)
    const lakes = water.lakesNear(x0, y0, x0 + 31, y0 + 31, lakeList);
    water.chunkRiverGrid(x0, y0);
    for (let i = 0; i < T; i++) {
      const r = water.riverChunkTile(i & 31, i >> 5);
      let lv = water.riverLevel(r), kind = lv ? 2 : 0;
      aRd[i] = r.d; aRhw[i] = r.hw;
      if (lakes.length) { const l2 = water.lakeLevel(x0 + (i & 31), y0 + (i >> 5), lakes); if (l2 && l2 >= lv) { lv = l2; kind = 1; } }
      aW[i] = lv; aWK[i] = kind;
      if (!lv) continue;
      const b = biome[i], fd = aFd[i], lat = LAT[i] + 9 * aFn[i];
      if (kind === 2 && lat > LAT_SOUTH - 25) { // rivers dry out into sandy washes in the south
        const dry = smooth(LAT_SOUTH - 25, LAT_SOUTH + 55, lat);
        if (!(lv >= 2 && r.d < r.hw * (1 - dry))) {
          ground[i] = lv >= 2 ? (fd > -0.2 ? G.sand : G.gravel) : fd > 0.3 ? G.gravel : ground[i];
          life[i] = 0; aW[i] = 0; aWK[i] = 3;
          continue;
        }
        lv = 2;
      }
      if (b === BI.tundra) { ground[i] = lv >= 2 ? G.ice : fd > 0.2 ? G.gravel : G.snow; life[i] = 1; continue; }
      if (lv === 3) { ground[i] = G.water_deep; life[i] = 2; continue; }
      if (lv === 2) { ground[i] = b === BI.pines && fd > 0.25 ? G.ice : G.water_shallow; life[i] = 2; continue; }
      // shore
      if (b === BI.pines) ground[i] = fd > 0.3 ? G.gravel : G.snow;
      else if (b === BI.wasteland || b === BI.canyons) ground[i] = fd > -0.3 ? G.sand : G.gravel;
      else if (b === BI.forest_dead) { ground[i] = fd > 0.35 ? G.dead_soil : G.mud; }
      else { ground[i] = fd < -0.15 ? G.mud : fd > 0.3 ? G.sand : G.grass; life[i] = 3; }
    }
    // ---- rock masses (mesas in canyons, outcrops elsewhere)
    if (anyCanyon) for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) mesaGrid(x0 + k * 4, y0 + j * 4, mesa, (j * 9 + k) * 2);
    for (let i = 0; i < T; i++) {
      if (aW[i] >= 2) continue;
      const b = biome[i], lx = i & 31, ly = i >> 5;
      let mv = 0, gv = 0;
      if (b === BI.canyons) {
        const o = ((ly >> 2) * 9 + (lx >> 2)) * 2;
        mv = bil4(mesa[o], mesa[o + 2], mesa[o + 18], mesa[o + 20], lx & 3, ly & 3);
        gv = bil4(mesa[o + 1], mesa[o + 3], mesa[o + 19], mesa[o + 21], lx & 3, ly & 3);
      }
      const bk = rockDecide(x0 + lx, y0 + ly, b, U[i], Cc[i], H[i], aFn[i], mv, gv);
      if (bk) block[i] = bk;
      else if (b === BI.canyons && aW[i] === 0 && (gv >= 0.93 || rockM > 0.06)) ground[i] = G.rock_floor;
    }
    // ---- roads (streets, highways, bridges)
    if (urban().roadsChunk(x0, y0, aRoad, aInfo)) {
      for (let i = 0; i < T; i++) {
        const rc = aRoad[i];
        if (!rc) continue;
        const x = x0 + (i & 31), y = y0 + (i >> 5), b = biome[i], fd = aFd[i], fn = aFn[i];
        const wet = aW[i] >= 2;
        if (rc === 4) { // highway shoulder
          if (wet) { aRoad[i] = 0; continue; }
          block[i] = 0;
          if (hf(x, y, S ^ 0x5401) < 0.55) ground[i] = b === BI.pines || b === BI.tundra ? G.snow : G.gravel;
          continue;
        }
        block[i] = 0;
        if (wet) { ground[i] = rc === 1 ? G.pavement : G.asphalt; aW[i] = 0; life[i] = 1; continue; } // bridge
        let g = rc === 1 ? G.pavement : G.asphalt;
        const qq = hf(x, y, S ^ 0x40ad);
        if (b === BI.pines || b === BI.tundra) { if (fd + 0.6 * fn > 0.2) g = G.snow; }
        else if (b === BI.wasteland || b === BI.canyons) { if (qq < 0.1 || nDune(x / 55, y / 22) > 0.32) g = G.sand; else if (qq < 0.14) g = G.cracked_earth; }
        else if (b === BI.forest_dead) { if (qq < 0.1 + 0.25 * Math.max(0, fd - 0.4)) g = G.dead_soil; else if (qq < 0.14) g = G.gravel; }
        else {
          const p = (b === BI.city ? 0.035 : b === BI.suburbs ? 0.06 : 0.08) + (rc === 1 ? 0.06 : 0) + 0.3 * Math.max(0, fd - 0.45);
          if (qq < p) g = G.grass; else if (qq < p + 0.035) g = G.gravel;
        }
        ground[i] = g;
        if (aW[i] === 1) aW[i] = 0;
      }
    }
    // ---- stamps: city blocks, outposts, camps, sites (sorted for a stable overlap order)
    stampList.length = 0;
    urban().stampsForChunk(x0, y0, stampList);
    pois().stampsForChunk(x0, y0, stampList);
    ctx.towns.stampsForChunk(x0, y0, stampList);
    stampList.sort((a, b) => a.prio - b.prio || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const st of stampList) applyStamp(chunk, st, res);
    // ---- ore deposits
    const deps = ores.near(x0, y0, x0 + 31, y0 + 31, depList);
    for (let i = 0; i < T; i++) {
      if (block[i] || floor[i] || aOwn[i] || aW[i] >= 2 || (aRoad[i] && aRoad[i] !== 4)) continue;
      const x = x0 + (i & 31), y = y0 + (i >> 5);
      if (deps.length) {
        const r = ores.at(x, y, deps, aFd[i]);
        if (r.ore) { ore[i] = r.ore; oreAmt[i] = r.amt; continue; }
      }
      if (aW[i] === 1 && ground[i] === G.sand && hf(x, y, S ^ 0x5a4d) < 0.45) { ore[i] = ORE.sand; oreAmt[i] = 400 + (hash2(x, y, S ^ 0x5a4e) % 500); }
    }
    // ---- natural objects
    for (let i = 0; i < T; i++) {
      if (block[i] || obj[i] || aOwn[i] || ore[i] || floor[i] || aW[i] >= 2) continue;
      const lx = i & 31, ly = i >> 5, x = x0 + lx, y = y0 + ly;
      const b = biome[i], rc = aRoad[i], fd = aFd[i], fn = aFn[i];
      q = hf(x, y, S ^ 0x5a11); acc = 0;
      if (rc === 2 || rc === 3) { // asphalt: wrecks, weeds, the odd tree
        if ((x & 1) === 0 && lx < 31 && (aRoad[i + 1] === 2 || aRoad[i + 1] === 3) && !obj[i + 1] && !block[i + 1] && !ore[i + 1]) {
          const pc = (rc === 3 ? 0.008 : b === BI.city ? 0.02 : 0.009) * (1 + 2.5 * Math.max(0, fd));
          if (hf(x, y, S ^ 0xca5) < pc) {
            obj[i] = O.wreck_car_l; obj[i + 1] = O.wreck_car_r;
            if (ly > 0 && hf(x, y, S ^ 0xca6) < 0.18 && !obj[i - 32] && !block[i - 32] && aW[i - 32] < 2 && !aOwn[i - 32]) obj[i - 32] = b === BI.pines || b === BI.tundra ? O.tree_pine : b === BI.forest_dead ? O.tree_dead : O.tree_oak;
            continue;
          }
        }
        if (b === BI.pines || b === BI.tundra || b === BI.wasteland || b === BI.canyons) { if (pk(0.004)) obj[i] = O.dead_bush; else if (pk(0.001)) obj[i] = O.tires; continue; }
        if (pk(0.004)) obj[i] = b === BI.forest_dead ? O.tree_dead : O.tree_oak;
        else if (pk(0.012)) obj[i] = O.bush;
        else if (pk(0.035)) obj[i] = O.tall_grass;
        else if (pk(b === BI.city ? 0.006 : 0.002)) obj[i] = O.rubble;
        else if (pk(0.002)) obj[i] = O.barrel;
        else if (pk(0.002)) obj[i] = O.tires;
        continue;
      }
      if (rc === 1) { // sidewalk: streetlights, vending machines, signs, weeds
        const inf = aInfo[i];
        if ((inf & 1) && hf(x, y, S ^ 0x5717) < 0.8) obj[i] = O.streetlight;
        else if ((inf & 2) && pk(b === BI.city ? 0.012 : 0)) obj[i] = O.vending;
        else if (pk(0.003)) obj[i] = O.sign_old, odata[i] = hash2(x, y, S) % 3;
        else if (pk(0.05)) obj[i] = O.tall_grass;
        else if (pk(0.006)) obj[i] = O.bush;
        continue;
      }
      if (rc === 4) { if (pk(0.002)) obj[i] = O.sign_old, odata[i] = hash2(x, y, S) % 3; else if (pk(0.02)) obj[i] = b === BI.wasteland || b === BI.canyons ? O.dead_bush : O.tall_grass; continue; }
      if (aW[i] === 1) { // shore
        if (b === BI.tundra || b === BI.canyons) continue;
        if (b === BI.pines) { if (pk(0.06)) obj[i] = O.reeds; continue; }
        if (pk(0.32)) obj[i] = O.reeds; else if (b !== BI.wasteland && pk(0.03)) obj[i] = O.bush;
        continue;
      }
      natural(chunk, i, x, y, b, FF[i], M[i], LAT[i], fn, fd, ground[i]);
    }
    // ---- spawn: clear the start tile area, and make sure trees and stone are close by
    if (x0 <= 14 && x0 + 31 >= -14 && y0 <= 14 && y0 + 31 >= -14) spawnArea(chunk);
    // ---- wildlife that belongs to the map (stray dogs ~1 per 6 chunks in temperate land)
    const hd = hash2(cx, cy, S ^ 0xd06);
    if (hd % 6 === 0) {
      const i = ((hd >>> 13) & 31) * 32 + ((hd >>> 8) & 31);
      if (TEMPERATE.has(biome[i]) && !block[i] && !obj[i] && aW[i] < 2 && !aOwn[i]) res.entities.push({ type: 'stray_dog', x: x0 + (i & 31), y: y0 + (i >> 5), data: {} });
    }
    // ---- POIs of settlements and lakes centred in this chunk
    urban().sitePois(x0, y0, res.pois);
    water.lakePois(x0, y0, res.pois);
    fixPairs(chunk);
    res.structures.sort(byPos); res.entities.sort(byPos); res.pois.sort(byPos);
    return res;
  }

  function natural(chunk, i, x, y, b, ff, m, lat, fn, fd, g) {
    const { obj, odata } = chunk;
    // tree density per biome; trees sit on a jittered 2x2 grid so they never clump into a wall
    let dens;
    switch (b) {
      case BI.meadow: dens = 0.02 + 0.78 * smooth(0.08, 0.42, ff + 0.08 * fn); break;
      case BI.pines: dens = 0.08 + 0.84 * smooth(-0.3, 0.15, ff + 0.08 * fn); break;
      case BI.forest_dead: dens = 0.06 + 0.7 * smooth(-0.25, 0.2, ff + 0.08 * fn); break;
      case BI.tundra: dens = 0.004 + 0.3 * smooth(0.3, 0.6, ff); break;
      case BI.city: dens = 0.03 + 0.12 * smooth(0.2, 0.5, ff); break;
      case BI.suburbs: dens = 0.04 + 0.25 * smooth(0.1, 0.4, ff); break;
      default: dens = 0;
    }
    if (g === G.tar || g === G.rock_floor) dens = 0;
    const ch = hash2(x >> 1, y >> 1, S ^ 0x7ee);
    if (dens > 0 && (x & 1) === (ch & 1) && (y & 1) === ((ch >>> 1) & 1) && ((ch >>> 8) & 0xffff) / 65536 < dens) {
      const s = hf(x, y, S ^ 0x5bec);
      let t;
      switch (b) {
        case BI.meadow: {
          const birch = 0.2 + 0.25 * smooth(-80, -220, lat);
          if (s < 0.012) t = O.tree_fruit; else if (s < 0.05) { obj[i] = O.sapling; odata[i] = s < 0.03 ? 0 : 3; return; } else t = s < 0.05 + birch ? O.tree_birch : O.tree_oak;
          break;
        }
        case BI.pines: if (s < 0.05) t = O.tree_dead; else if (s < 0.08) { obj[i] = O.sapling; odata[i] = 1; return; } else t = O.tree_pine; break;
        case BI.forest_dead: t = s < 0.75 ? O.tree_dead : s < 0.92 ? O.tree_birch : s < 0.95 ? O.tree_pine : O.tree_oak; break;
        case BI.tundra: t = s < 0.45 ? O.tree_pine : O.tree_dead; break;
        case BI.city: t = s < 0.55 ? O.tree_oak : s < 0.85 ? O.tree_birch : O.tree_dead; break;
        default: t = s < 0.6 ? O.tree_oak : s < 0.8 ? O.tree_birch : s < 0.9 ? O.tree_fruit : O.tree_dead;
      }
      obj[i] = t;
      return;
    }
    let o = 0, od = 0;
    switch (b) {
      case BI.meadow: {
        const fl = nFlow(x / 30, y / 30), tg = nTG(x / 26, y / 26), be = nBer(x / 40, y / 40);
        if (pk(fl > 0.3 ? 0.02 + 0.22 * smooth(0.3, 0.55, fl) : 0.008)) { o = O.flowers; od = Math.floor((nFlC(x / 22, y / 22) + 1) * 2) & 3; }
        else if (pk(tg > 0.2 ? 0.02 + 0.35 * smooth(0.2, 0.5, tg) : 0.025)) o = O.tall_grass;
        else if (pk(0.01 + 0.04 * dens)) o = O.bush;
        else if (pk(be > 0.45 ? 0.1 : 0.0015)) o = O.berry_bush;
        else if (pk(0.0065)) o = O.rock_small;
        else if (pk(dens > 0.4 ? 0.02 : 0)) o = O.mushroom;
        else if (pk(0.0003)) o = O.bones;
        else if (pk(0.00004)) o = O.lore_cache;
        else if (pk(0.00004)) o = O.robot_wreck;
        break;
      }
      case BI.pines:
        if (pk(0.025)) o = O.bush; else if (pk(0.008)) o = O.rock_small; else if (pk(0.003)) o = O.berry_bush;
        else if (pk(0.008 * dens)) o = O.mushroom; else if (pk(0.03)) o = O.tall_grass; else if (pk(0.004)) o = O.dead_bush;
        else if (pk(0.0005)) o = O.bones; else if (pk(0.00004)) o = O.lore_cache;
        break;
      case BI.tundra:
        if (pk(0.01)) o = O.rock_small; else if (pk(0.01)) o = O.dead_bush; else if (pk(0.01)) o = O.tall_grass;
        else if (pk(0.002)) o = O.bones; else if (pk(0.00008)) o = O.robot_wreck; else if (pk(0.00006)) o = O.lore_cache;
        break;
      case BI.forest_dead: {
        const gl = nGlow(x / 24, y / 24);
        if (pk(gl > 0.25 ? 0.07 : 0.008)) o = O.glowcap; else if (pk(0.02 + 0.02 * dens)) o = O.mushroom;
        else if (pk(0.03)) o = O.dead_bush; else if (pk(0.008)) o = O.bush; else if (pk(0.03)) o = O.tall_grass;
        else if (pk(0.0025)) o = O.bones; else if (pk(0.004)) o = O.rock_small; else if (pk(0.00008)) o = O.lore_cache;
        break;
      }
      case BI.wasteland:
        if (g === G.tar) break;
        if (pk(0.022)) o = O.dead_bush; else if (pk(0.006)) o = O.cactus; else if (pk(0.005)) o = O.spineweed;
        else if (pk(0.0025)) o = O.bones; else if (pk(0.004)) o = O.rock_small; else if (pk(0.0015)) o = O.scrap_heap;
        else if (pk(0.0008)) o = O.tires; else if (pk(0.0008)) o = O.barrel; else if (pk(0.0004)) o = O.cache_buried;
        else if (pk(0.00005)) o = O.robot_wreck; else if (pk(0.0015)) o = O.tree_dead;
        break;
      case BI.canyons:
        if (pk(0.012)) o = O.dead_bush; else if (pk(0.004)) o = O.cactus; else if (pk(0.012)) o = O.rock_small;
        else if (pk(0.0015)) o = O.bones; else if (pk(0.003)) o = O.spineweed; else if (pk(0.0005)) o = O.scrap_heap;
        break;
      case BI.city:
        if (pk(0.16)) o = O.tall_grass; else if (pk(0.04)) o = O.bush; else if (pk(0.02)) o = O.rubble;
        else if (pk(0.02)) { o = O.flowers; od = (x >> 3 ^ y >> 3) & 3; } else if (pk(0.004)) o = O.scrap_heap;
        else if (pk(0.002)) o = O.tires; else if (pk(0.002)) o = O.barrel; else if (pk(0.001)) o = O.bones;
        break;
      case BI.suburbs:
        if (pk(0.12)) o = O.tall_grass; else if (pk(0.04)) { o = O.flowers; od = (x >> 3 ^ y >> 3) & 3; }
        else if (pk(0.04)) o = O.bush; else if (pk(0.008)) o = O.berry_bush; else if (pk(0.004)) o = O.rubble;
        break;
    }
    if (o) { obj[i] = o; odata[i] = od; }
  }

  function applyStamp(chunk, st, res) {
    const x0 = chunk.x0, y0 = chunk.y0;
    const ax = Math.max(x0, st.x0), bx = Math.min(x0 + 31, st.x0 + st.w - 1);
    const ay = Math.max(y0, st.y0), by = Math.min(y0 + 31, st.y0 + st.h - 1);
    if (ax > bx || ay > by) return;
    const { ground, life, block, obj, odata, floor } = chunk;
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const si = (y - st.y0) * st.w + (x - st.x0);
      if (!st.m[si]) continue;
      const i = (y - y0) * 32 + (x - x0);
      if (aW[i] >= 2 || aRoad[i] === 2 || aRoad[i] === 3) continue;
      aOwn[i] = 1;
      if (st.g[si]) ground[i] = st.g[si];
      if (st.fixGround) { const fg = st.fixGround.get(ground[i]); if (fg) ground[i] = fg; }
      if (st.l[si]) life[i] = st.l[si] - 1;
      floor[i] = st.f[si]; block[i] = st.b[si]; obj[i] = st.o[si]; odata[i] = st.od[si];
      if (aW[i] === 1) aW[i] = 0;
    }
    const inC = (x, y) => x >= x0 && x < x0 + 32 && y >= y0 && y < y0 + 32;
    for (const s of st.structures) if (inC(s.x, s.y)) res.structures.push({ type: s.type, x: s.x, y: s.y, rot: s.rot || 0, data: { ...s.data } });
    for (const e of st.entities) if (inC(e.x, e.y)) res.entities.push({ type: e.type, x: e.x, y: e.y, data: JSON.parse(JSON.stringify(e.data || {})) });
    for (const p of st.pois) if (inC(p.x, p.y)) res.pois.push({ ...p });
  }

  // Spawn: a clear grassy circle around (0,0), with a few trees and boulders just outside it.
  function spawnArea(chunk) {
    const { ground, life, block, obj, odata, floor, ore, oreAmt, x0, y0 } = chunk;
    for (let i = 0; i < T; i++) {
      const x = x0 + (i & 31), y = y0 + (i >> 5), d2 = x * x + y * y;
      if (d2 <= 36) {
        block[i] = 0; obj[i] = 0; odata[i] = 0; ore[i] = 0; oreAmt[i] = 0; floor[i] = 0;
        if (aW[i] || !aRoad[i]) { ground[i] = G.grass; life[i] = 2; aW[i] = 0; }
      }
    }
    const r = hash2(1, 2, S ^ 0x5a5a);
    for (let k = 0; k < 14; k++) {
      const a = ((r >>> (k % 24)) & 1023) / 1023 * Math.PI * 2 + k * 2.39996, d = 7.5 + (k % 5) * 1.4;
      const x = Math.round(Math.cos(a) * d), y = Math.round(Math.sin(a) * d);
      if (x < x0 || x >= x0 + 32 || y < y0 || y >= y0 + 32) continue;
      const i = (y - y0) * 32 + (x - x0);
      // the ring may replace soft plants (meadows are full of grass and flowers), never anything solid
      if (block[i] || ore[i] || floor[i] || aW[i] || aRoad[i] || aOwn[i]) continue;
      if (obj[i] && !SOFT_START.has(obj[i])) continue;
      obj[i] = k < 6 ? O.rock_small : k < 12 ? (k % 3 === 0 ? O.tree_birch : O.tree_oak) : O.berry_bush; odata[i] = 0;
    }
  }

  // wreck_car_l at x must have wreck_car_r at x+1 (same chunk) and vice versa
  function fixPairs(chunk) {
    const { obj } = chunk;
    for (let i = 0; i < T; i++) {
      if (obj[i] === O.wreck_car_l && ((i & 31) === 31 || obj[i + 1] !== O.wreck_car_r)) obj[i] = 0;
      else if (obj[i] === O.wreck_car_r && ((i & 31) === 0 || obj[i - 1] !== O.wreck_car_l)) obj[i] = 0;
    }
  }

  // ------------------------------------------------------------------ public queries
  function biomeAt(x, y) { return BIOMES[fields.biomeIdAt(x, y)].key; }
  function baseTempAt(x, y) { return fields.tempAt(x, y); }
  let spawn = null;
  // A walkable meadow tile near (0,0) with open space around it. Returned as [x, y] (also .x / .y).
  function findSpawn() {
    if (!spawn) {
      const cache = new Map();
      const get = (x, y) => {
        const cx = x >> 5, cy = y >> 5, k = cx + ',' + cy;
        let c = cache.get(k);
        if (!c) { c = new Chunk(cx, cy); generateChunk(c); cache.set(k, c); }
        return [c, (y & 31) * 32 + (x & 31)];
      };
      const open = (x, y) => { const [c, i] = get(x, y); return !c.block[i] && !c.obj[i] && !c.floor[i] && c.ground[i] !== G.water_deep && c.ground[i] !== G.water_shallow; };
      const good = (x, y) => {
        const [c, i] = get(x, y);
        if (c.biome[i] !== BI.meadow && c.biome[i] !== BI.suburbs) return false;
        if (c.ground[i] !== G.grass && c.ground[i] !== G.dirt) return false;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!open(x + dx, y + dy)) return false;
        return true;
      };
      search: for (let r = 0; r <= 60; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (good(dx, dy)) { spawn = [dx | 0, dy | 0]; break search; }
        }
      }
      if (!spawn) spawn = [0, 0];
    }
    const out = [spawn[0], spawn[1]];
    out.x = spawn[0]; out.y = spawn[1];
    return out;
  }

  return {
    seed, generateChunk, biomeAt, baseTempAt, findSpawn,
    // living towns (gen_towns.js): sites only; the towns system draws and runs them
    towns: { townAt: ctx.towns.townAt, townsNear: ctx.towns.townsNear, townsIn: ctx.towns.townsIn, firstTown: ctx.towns.firstTown },
    sitesNear: (x, y, rad, kind) => ctx.pois.sitesNear(x, y, rad, kind),
    setTownBlock: (keys) => ctx.towns.setBlock(keys),
    // tools / tests only
    debug: { ctx, rockAt, waterAt: (x, y) => water.waterAt(x, y), roadAt: (x, y) => ctx.urban.roadAt(x, y), plan },
  };
}

function bil4(a, b, c, d, fx, fy) { return ((a * (4 - fx) + b * fx) * (4 - fy) + (c * (4 - fx) + d * fx) * fy) / 16; }
const byPos = (a, b) => a.y - b.y || a.x - b.x || (a.type || a.kind || '').localeCompare(b.type || b.kind || '');
