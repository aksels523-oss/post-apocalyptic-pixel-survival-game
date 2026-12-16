// Points of interest on a 240-tile cell grid (at most one per cell, kind weighted by biome) plus
// the guaranteed survivor camp near spawn. Each POI is a cached Stamp keyed by its cell.
import { hash2, RNG } from '../util/rng.js';
import { BIOMES } from '../data/biomes.js';
import { Memo, K2, Stamp, fitChunk } from './gen_util.js';
import { BI, F_U } from './gen_fields.js';
import { nameFor } from './gen_names.js';
import { survivorCamp, raiderCamp, cacheSite, loreSite, terminalSite, farmSite } from './gen_build.js';

const PS = 240;
const KINDS = {
  [BI.meadow]: [['camp', 0.22], ['raider', 0.12], ['farm', 0.14], ['lore', 0.1], ['cache', 0.05], ['terminal', 0.03]],
  [BI.forest_dead]: [['camp', 0.1], ['raider', 0.14], ['lore', 0.2], ['cache', 0.06], ['terminal', 0.05]],
  [BI.pines]: [['camp', 0.22], ['raider', 0.1], ['lore', 0.12], ['cache', 0.06], ['terminal', 0.05]],
  [BI.tundra]: [['camp', 0.08], ['raider', 0.06], ['lore', 0.15], ['cache', 0.08], ['terminal', 0.16]],
  [BI.wasteland]: [['camp', 0.08], ['raider', 0.22], ['lore', 0.1], ['cache', 0.25], ['terminal', 0.04]],
  [BI.canyons]: [['camp', 0.04], ['raider', 0.3], ['lore', 0.08], ['cache', 0.1], ['terminal', 0.1]],
  [BI.suburbs]: [['camp', 0.1], ['lore', 0.1], ['cache', 0.05]],
  [BI.city]: [['lore', 0.08]],
};
const RAD = { camp: 7, raider: 10, farm: 17, lore: 6, cache: 3, terminal: 7 };

export function makePois(ctx) {
  const S = ctx.seed;
  const memo = new Memo(20000);
  function siteOk(x, y, rad) {
    if (ctx.fields.at(x, y, F_U) > 0.18) return false;
    let rock = 0, n = 0;
    for (let dy = -rad; dy <= rad; dy += 3) for (let dx = -rad; dx <= rad; dx += 3) {
      if (dx * dx + dy * dy > rad * rad) continue;
      const px = x + dx, py = y + dy;
      n++;
      if (ctx.water.waterAt(px, py) >= 1 || ctx.urban.roadAt(px, py)) return false;
      if (ctx.rockAt(px, py)) rock++;
    }
    return rock <= n * 0.2;
  }
  function build(kind, x, y, r, b, h) {
    const rad = RAD[kind] + 2;
    const st = new Stamp(x - rad, y - rad, 2 * rad + 1, 2 * rad + 1, 20, 'P' + kind + x + '_' + y);
    const opt = { seed: h, name: nameFor(kind, h, BIOMES[b].key), dist: Math.hypot(x, y), cold: b === BI.tundra || b === BI.pines, dead: b === BI.forest_dead };
    switch (kind) {
      case 'camp': survivorCamp(st, x, y, r, opt); break;
      case 'raider': raiderCamp(st, x, y, r, opt); break;
      case 'cache': cacheSite(st, x, y, r, opt); break;
      case 'lore': loreSite(st, x, y, r, opt); break;
      case 'terminal': terminalSite(st, x, y, r, opt); break;
      case 'farm': opt.ok = (px, py) => ctx.water.waterAt(px, py) < 1 && !ctx.urban.roadAt(px, py); farmSite(st, x, y, r, opt); break;
    }
    return st;
  }
  function cell(i, j) {
    const key = K2(i, j);
    let st = memo.get(key);
    if (st !== undefined) return st;
    st = null;
    const h = hash2(i, j, S ^ 0x9017), r = new RNG(h);
    const list = KINDS[ctx.fields.biomeIdAt(i * PS + PS / 2, j * PS + PS / 2)] || [];
    let q = r.next(), kind = null;
    for (const [k, p] of list) { if (q < p) { kind = k; break; } q -= p; }
    if (kind) for (let t = 0; t < 5 && !st; t++) {
      let x = i * PS + 30 + r.int(0, PS - 60), y = j * PS + 30 + r.int(0, PS - 60);
      if (kind === 'raider' || kind === 'camp') { x = fitChunk(x, 4); y = fitChunk(y, 4); }
      if (Math.hypot(x, y) < 150) continue;
      const b = ctx.fields.biomeIdAt(x, y);
      if (kind !== 'lore' && (b === BI.city || b === BI.suburbs)) continue;
      if (!siteOk(x, y, RAD[kind] + 1)) continue;
      st = build(kind, x, y, r, b, h);
    }
    return memo.set(key, st);
  }
  let spawnCamp;
  function getSpawnCamp() {
    if (spawnCamp !== undefined) return spawnCamp;
    spawnCamp = null;
    const a0 = ctx.plan.campAngle, r = new RNG(hash2(3, 3, S ^ 0xca9));
    outer: for (let d = 55; d <= 96; d += 6) for (const da of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) {
      const x = fitChunk(Math.round(Math.cos(a0 + da) * d), 4), y = fitChunk(Math.round(Math.sin(a0 + da) * d), 4);
      const d0 = Math.hypot(x, y);
      if (d0 > 98 || d0 < 40 || !siteOk(x, y, 8)) continue;
      spawnCamp = build('camp', x, y, r, BI.meadow, hash2(x, y, S ^ 0xca8));
      break outer;
    }
    return spawnCamp;
  }
  const hit = (st, x0, y0) => st.x0 <= x0 + 31 && st.x0 + st.w - 1 >= x0 && st.y0 <= y0 + 31 && st.y0 + st.h - 1 >= y0;
  function stampsForChunk(x0, y0, out) {
    for (let j = Math.floor((y0 - 20) / PS); j <= Math.floor((y0 + 51) / PS); j++)
      for (let i = Math.floor((x0 - 20) / PS); i <= Math.floor((x0 + 51) / PS); i++) {
        const st = cell(i, j);
        if (st && hit(st, x0, y0)) out.push(st);
      }
    if (x0 > -140 && x0 < 140 && y0 > -140 && y0 < 140) { const sc = getSpawnCamp(); if (sc && hit(sc, x0, y0)) out.push(sc); }
  }
  return { stampsForChunk, getSpawnCamp };
}
