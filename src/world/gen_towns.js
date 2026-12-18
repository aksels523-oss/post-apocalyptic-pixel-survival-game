// Towns: living settlements of the four factions. At most one per 384-tile cell (odds by biome),
// plus the first town: a Caravan market town 210+ tiles from spawn, on the far side from the
// start camp. A town is a 64x64 square aligned to 64 (exactly 2x2 chunks, one "superchunk").
// Its Stamp owns the land and only readies the ground; everything that stands on it is drawn by
// the towns system from the town's plan (town_plan.js), as the townsfolk build it.
//
// Towns never take land a player already knows: setBlock(keys) takes superchunk keys
// (blockKey) and must be called before the first chunk is generated. An older save passes the
// land it has seen; a new world passes nothing.
import { hash2, RNG } from '../util/rng.js';
import { BIOMES } from '../data/biomes.js';
import { G } from '../data/ground.js';
import { FACTION_BY_BIOME } from '../data/towns.js';
import { Memo, K2, Stamp } from './gen_util.js';
import { BI, F_U } from './gen_fields.js';
import { nameFor } from './gen_names.js';

export const TOWN_SIZE = 64;
const TS = 384;                 // cell size: a town sits inside its cell with a 64-tile margin
const MARGIN = 64;
const TOWN_P = { [BI.meadow]: 0.62, [BI.pines]: 0.5, [BI.forest_dead]: 0.42, [BI.tundra]: 0.3, [BI.wasteland]: 0.36, [BI.canyons]: 0.3, [BI.suburbs]: 0.34 };
// ground a town would not live on, and what it becomes
const FIX = new Map([[G.tar, G.dirt], [G.mud, G.dirt], [G.rock_floor, G.gravel], [G.cracked_earth, G.dirt], [G.dead_soil, G.dirt], [G.ice, G.snow]].filter(([a, b]) => a && b));

export const blockKey = (sx, sy) => K2(sx, sy);
// the superchunk keys of a set of chunk keys, grown by one chunk (what the player saw from there)
export function townBlockFromChunks(chunkKeys, ckeyX, ckeyY) {
  const out = new Set();
  for (const k of chunkKeys) {
    const cx = ckeyX(k), cy = ckeyY(k);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.add(blockKey((cx + dx) >> 1, (cy + dy) >> 1));
  }
  return [...out];
}

export function makeTowns(ctx) {
  const S = ctx.seed;
  let block = new Set();
  let memo = new Memo(4000), stamps = new Memo(64), first;
  const blocked = (x0, y0) => block.has(blockKey(x0 >> 6, y0 >> 6));

  // no water, roads, city or mountain anywhere on the square (or just outside it)
  function siteOk(x0, y0) {
    if (blocked(x0, y0)) return false;
    if (ctx.fields.at(x0 + 32, y0 + 32, F_U) > 0.12) return false;
    let rock = 0, n = 0;
    for (let y = y0 - 2; y <= y0 + 65; y += 2) for (let x = x0 - 2; x <= x0 + 65; x += 2) {
      n++;
      if (ctx.water.waterAt(x, y) >= 1 || ctx.urban.roadAt(x, y)) return false;
      if (((x - x0) & 7) === 0 && ((y - y0) & 7) === 0 && ctx.fields.at(x, y, F_U) > 0.15) return false;
      if (ctx.rockAt(x, y)) rock++;
    }
    if (rock > n * 0.25) return false;
    // nothing of the old towns' outposts on it
    const near = ctx.urban.sitesNear(x0 + 32, y0 + 32, 120);
    for (const s of near) if (s.kind === 'outpost' && Math.abs(s.x - (x0 + 32)) < 32 + 46 + 4 && Math.abs(s.y - (y0 + 32)) < 32 + 46 + 4) return false;
    return true;
  }
  function makeSite(x0, y0, h, faction, isFirst) {
    const biome = BIOMES[ctx.fields.biomeIdAt(x0 + 32, y0 + 32)].key;
    return { id: 'T' + (x0 >> 6) + '_' + (y0 >> 6), x0, y0, cx: x0 + 32, cy: y0 + 32, seed: h, faction, biome, first: !!isFirst, name: nameFor('living', h, faction) };
  }
  function pickFaction(r, biome) {
    const odds = FACTION_BY_BIOME[biome] || FACTION_BY_BIOME.meadow;
    let q = r.next() * Object.values(odds).reduce((a, b) => a + b, 0);
    for (const [k, p] of Object.entries(odds)) { if (q < p) return k; q -= p; }
    return 'caravan';
  }
  // the first town: the nearest good square on the far side from the start camp
  function firstTown() {
    if (first !== undefined) return first;
    first = null;
    const a0 = ctx.plan.campAngle + Math.PI;
    const turns = [0]; for (let k = 1; k <= 8; k++) turns.push(k * 0.35, -k * 0.35);
    outer: for (let d = 210; d <= 620; d += 26) for (const da of turns) {
      const cx = Math.cos(a0 + da) * d, cy = Math.sin(a0 + da) * d;
      const x0 = Math.round((cx - 32) / 64) * 64, y0 = Math.round((cy - 32) / 64) * 64;
      if (!siteOk(x0, y0)) continue;
      first = makeSite(x0, y0, hash2(x0, y0, S ^ 0x70e2), 'caravan', true);
      break outer;
    }
    return first;
  }
  function cell(i, j) {
    const key = K2(i, j);
    let s = memo.get(key);
    if (s !== undefined) return s;
    s = null;
    const h = hash2(i, j, S ^ 0x70c3), r = new RNG(h);
    const b0 = ctx.fields.biomeIdAt(i * TS + TS / 2, j * TS + TS / 2);
    if (r.next() < (TOWN_P[b0] || 0)) {
      const lo = (v) => Math.ceil((v * TS + MARGIN) / 64), hi = (v) => Math.floor(((v + 1) * TS - MARGIN - 64) / 64);
      const f = firstTown();
      for (let t = 0; t < 6 && !s; t++) {
        const x0 = r.int(lo(i), hi(i)) * 64, y0 = r.int(lo(j), hi(j)) * 64;
        if (Math.hypot(x0 + 32, y0 + 32) < 280) continue;
        if (f && Math.hypot(x0 - f.x0, y0 - f.y0) < 260) continue;
        if (!siteOk(x0, y0)) continue;
        const bk = BIOMES[ctx.fields.biomeIdAt(x0 + 32, y0 + 32)].key;
        if (bk === 'city') continue;
        s = makeSite(x0, y0, h, pickFaction(r, bk), false);
      }
    }
    return memo.set(key, s);
  }
  // every town whose square touches [x0,x1] x [y0,y1]
  function townsIn(x0, y0, x1, y1, out = []) {
    for (let j = Math.floor((y0 - 64) / TS); j <= Math.floor(y1 / TS); j++) for (let i = Math.floor((x0 - 64) / TS); i <= Math.floor(x1 / TS); i++) {
      const s = cell(i, j);
      if (s && s.x0 <= x1 && s.x0 + 63 >= x0 && s.y0 <= y1 && s.y0 + 63 >= y0) out.push(s);
    }
    const f = firstTown();
    if (f && f.x0 <= x1 && f.x0 + 63 >= x0 && f.y0 <= y1 && f.y0 + 63 >= y0 && !out.includes(f)) out.push(f);
    return out;
  }
  const townAt = (x, y) => townsIn(Math.floor(x), Math.floor(y), Math.floor(x), Math.floor(y))[0] || null;
  function townsNear(x, y, rad) {
    return townsIn(Math.floor(x - rad), Math.floor(y - rad), Math.ceil(x + rad), Math.ceil(y + rad)).filter((s) => Math.hypot(s.cx - x, s.cy - y) <= rad);
  }
  // does a square of half-size rad around (x,y) come within 10 tiles of a town?
  const clash = (x, y, rad) => townsIn(x - rad - 10, y - rad - 10, x + rad + 10, y + rad + 10).length > 0;
  function stampOf(s) {
    let st = stamps.get(s.id);
    if (st) return st;
    st = new Stamp(s.x0, s.y0, TOWN_SIZE, TOWN_SIZE, 40, 'T' + s.id);
    st.m.fill(1);
    st.fixGround = FIX;
    st.town = s.id;
    st.pois.push({ kind: 'town', x: s.cx, y: s.cy, name: s.name, town: s.id, faction: s.faction });
    return stamps.set(s.id, st);
  }
  function stampsForChunk(x0, y0, out) {
    for (const s of townsIn(x0, y0, x0 + 31, y0 + 31)) out.push(stampOf(s));
  }
  function setBlock(keys) {
    block = new Set(keys || []);
    memo = new Memo(4000); stamps = new Memo(64); first = undefined;
  }
  return { stampsForChunk, townAt, townsNear, townsIn, clash, firstTown, setBlock };
}
