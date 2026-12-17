// Hand-made content written into Stamps: ruined buildings, camps, caches, shrines, farms.
// All randomness comes from the RNG passed in (seeded from global feature ids by the caller).
import { G } from '../data/ground.js';
import { B } from '../data/blocks.js';
import { O } from '../data/objects.js';
import { F } from '../data/floors.js';
import { hf } from './gen_util.js';
import { nameFor } from './gen_names.js';

const N4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const CROPS = [O.crop_potato, O.crop_carrot, O.crop_corn, O.crop_wheat, O.crop_tomato];

// Ruined building outline [x0..x1]x[y0..y1] (inclusive, walls on the perimeter).
// o: { mat, floor, style, doors: [0=N 1=E 2=S 3=W], rng, seed, over (overgrowth 0..1) }
// Returns the list of placed loot objects [{x,y,o}].
export function building(st, x0, y0, x1, y1, o) {
  const r = o.rng, mat = o.mat, fl = o.floor;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const keep = new Set();
  const key = (x, y) => x + ',' + y;
  const setOpen = (x, y, floor) => { const i = st.own(x, y); if (i < 0) return; st.b[i] = 0; st.o[i] = 0; st.f[i] = floor; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (x === x0 || x === x1 || y === y0 || y === y1) st.block(x, y, mat);
    else setOpen(x, y, fl);
  }
  // kitchen corner (houses)
  let kit = null;
  if (o.style === 'house' && w >= 7 && h >= 6) {
    const kx = r.next() < 0.5 ? x0 + 1 : x1 - 3, ky = (o.doors[0] === 0) ? y1 - 3 : y0 + 1;
    kit = [kx, ky, kx + 2, ky + 2];
    for (let y = ky; y <= ky + 2; y++) for (let x = kx; x <= kx + 2; x++) setOpen(x, y, F.floor_tile);
  }
  // doors
  const doorTiles = [];
  for (const side of o.doors) {
    const dw = (o.style === 'office' || o.style === 'shop' || o.style === 'barn') && (side & 1 ? h : w) >= 8 ? 2 : 1;
    const along = side & 1 ? h : w;
    if (along < dw + 2) continue;
    const p = 1 + r.int(0, along - 2 - dw);
    for (let t = 0; t < dw; t++) {
      let x, y, ix, iy, ox, oy;
      if (side === 0) { x = x0 + p + t; y = y0; ix = x; iy = y + 1; ox = x; oy = y - 1; }
      else if (side === 2) { x = x0 + p + t; y = y1; ix = x; iy = y - 1; ox = x; oy = y + 1; }
      else if (side === 1) { x = x1; y = y0 + p + t; ix = x - 1; iy = y; ox = x + 1; oy = y; }
      else { x = x0; y = y0 + p + t; ix = x + 1; iy = y; ox = x - 1; oy = y; }
      setOpen(x, y, fl);
      keep.add(key(x, y)); keep.add(key(ix, iy)); keep.add(key(ox, oy));
      if (st.has(ox, oy)) { const i = st.own(ox, oy); st.b[i] = 0; st.o[i] = 0; }
      (st.keep || (st.keep = new Set())).add(key(ox, oy));
      doorTiles.push([x, y]);
    }
  }
  // interior partitions with a doorway
  if (w >= 12 && r.next() < 0.6) {
    const px = x0 + 4 + r.int(0, w - 9), gy = y0 + 1 + r.int(0, h - 4);
    for (let y = y0 + 1; y < y1; y++) if (!keep.has(key(px, y)) && (y < gy || y > gy + 1)) st.block(px, y, mat);
    for (let y = gy; y <= gy + 1; y++) { keep.add(key(px - 1, y)); keep.add(key(px, y)); keep.add(key(px + 1, y)); }
  }
  if (h >= 11 && r.next() < 0.5) {
    const py = y0 + 4 + r.int(0, h - 9), gx = x0 + 1 + r.int(0, w - 4);
    for (let x = x0 + 1; x < x1; x++) if (!keep.has(key(x, py)) && (x < gx || x > gx + 1) && st.getB(x, py) !== mat) st.block(x, py, mat);
    for (let x = gx; x <= gx + 1; x++) { keep.add(key(x, py - 1)); keep.add(key(x, py)); keep.add(key(x, py + 1)); }
  }
  // collapse: broken wall stretches + sometimes a fallen corner
  const nC = r.next() < 0.85 ? r.int(1, 3) : 0;
  for (let c = 0; c < nC; c++) {
    const side = r.int(0, 3), along = side & 1 ? h : w, len = r.int(2, Math.max(2, Math.min(5, along - 3)));
    const s0 = r.int(1, Math.max(1, along - len - 1));
    for (let t = s0; t < s0 + len; t++) {
      const x = side === 0 || side === 2 ? x0 + t : side === 1 ? x1 : x0;
      const y = side === 1 || side === 3 ? y0 + t : side === 0 ? y0 : y1;
      if (st.getB(x, y) !== mat) continue;
      const i = st.idx(x, y); st.b[i] = 0;
      if (r.next() < 0.45 && !keep.has(key(x, y))) { st.o[i] = O.rubble; st.od[i] = 0; }
    }
  }
  if (r.next() < 0.3 && w >= 6 && h >= 6) {
    const a = r.int(3, Math.min(6, w - 2)), b = r.int(3, Math.min(6, h - 2)), cx = r.int(0, 1), cy = r.int(0, 1);
    const xa = cx ? x1 - a + 1 : x0, ya = cy ? y1 - b + 1 : y0;
    for (let y = ya; y < ya + b; y++) for (let x = xa; x < xa + a; x++) {
      if (keep.has(key(x, y))) continue;
      const i = st.idx(x, y);
      if (st.b[i] === mat) { st.b[i] = 0; if (r.next() < 0.35) st.o[i] = O.rubble; }
      else if (r.next() < 0.6) { st.f[i] = 0; const q = r.next(); st.o[i] = q < 0.2 ? O.rubble : q < 0.42 ? O.tall_grass : 0; }
    }
  }
  // overgrowth: floor gone, plants through the cracks
  const over = o.over ?? 0.15;
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
    const i = st.idx(x, y);
    if (st.b[i] || st.o[i] || keep.has(key(x, y))) continue;
    if (hf(x, y, o.seed) < over) {
      st.f[i] = 0;
      const q = hf(x, y, o.seed ^ 0x77);
      const nearWall = N4.some(([dx, dy]) => st.getB(x + dx, y + dy));
      if (q < 0.4) st.o[i] = O.tall_grass;
      else if (q < 0.47) st.o[i] = O.flowers, st.od[i] = (x ^ y) & 3;
      else if (q < 0.55) st.o[i] = O.bush;
      else if (q < 0.6 && !nearWall && w * h > 60) st.o[i] = r.next() < 0.7 ? O.tree_oak : O.tree_birch;
    } else if (hf(x, y, o.seed ^ 0x99) < 0.025) st.o[i] = O.rubble;
  }
  // loot & furniture along the inner walls
  const cand = [];
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
    if (!st.free(x, y) || keep.has(key(x, y))) continue;
    let wall = false, door = false;
    for (const [dx, dy] of N4) {
      if (st.getB(x + dx, y + dy)) wall = true;
      if (doorTiles.some(([a, b]) => a === x + dx && b === y + dy)) door = true;
    }
    if (wall && !door) cand.push([x, y]);
  }
  r.shuffle(cand);
  const placed = [];
  const put = (id, od = 0, pred) => {
    for (let n = 0; n < cand.length; n++) {
      const [x, y] = cand[n];
      if (!st.free(x, y) || (pred && !pred(x, y))) continue;
      st.obj(x, y, id, od); placed.push({ x, y, o: id }); cand.splice(n, 1); return true;
    }
    return false;
  };
  const inKit = kit ? (x, y) => x >= kit[0] && x <= kit[2] && y >= kit[1] && y <= kit[3] : null;
  const n = (a, b) => r.int(a, b);
  switch (o.style) {
    case 'office':
      for (let k = n(1, 3); k > 0; k--) put(O.cabinet_loot);
      for (let k = n(0, 2); k > 0; k--) put(O.crate_loot);
      if (r.next() < (o.terminalP ?? 0.06)) put(O.terminal_old);
      if (r.next() < 0.25) put(O.vending);
      break;
    case 'shop':
      for (let k = n(1, 3); k > 0; k--) put(O.crate_loot);
      if (r.next() < 0.45) put(O.vending);
      if (r.next() < 0.4) put(O.cabinet_loot);
      if (r.next() < 0.3) put(O.barrel);
      break;
    case 'house':
      if (r.next() < 0.85) { if (!(inKit && put(O.fridge_loot, 0, inKit))) put(O.fridge_loot); }
      for (let k = n(0, 2); k > 0; k--) put(O.cabinet_loot);
      if (r.next() < 0.5) put(O.crate_loot);
      break;
    case 'station':
      if (r.next() < 0.75) put(O.terminal_old);
      for (let k = n(1, 2); k > 0; k--) put(O.cabinet_loot);
      put(O.crate_loot);
      break;
    case 'barn':
      for (let k = n(1, 3); k > 0; k--) put(O.crate_loot);
      if (r.next() < 0.5) put(O.barrel);
      if (r.next() < 0.3) put(O.tires);
      break;
    case 'truckstop':
      put(O.vending); for (let k = n(1, 2); k > 0; k--) put(O.crate_loot);
      if (r.next() < 0.5) put(O.cabinet_loot);
      if (r.next() < 0.35) put(O.fridge_loot);
      break;
    case 'bunker':
      put(O.terminal_old); put(O.cabinet_loot);
      if (r.next() < 0.5) put(O.crate_loot);
      break;
    default:
      for (let k = n(1, 2); k > 0; k--) put(O.crate_loot);
      if (r.next() < 0.5) put(O.cabinet_loot);
      if (r.next() < 0.3) put(O.barrel);
  }
  if (r.next() < (o.loreP ?? 0.05)) put(O.lore_cache);
  if (r.next() < 0.15) put(O.bones);
  // pillars in big halls
  if (o.style === 'office' && w >= 12 && h >= 10 && r.next() < 0.5) {
    for (let y = y0 + 3; y <= y1 - 3; y += 4) for (let x = x0 + 3; x <= x1 - 3; x += 4) {
      if (st.free(x, y) && !keep.has(key(x, y)) && r.next() < 0.75) st.obj(x, y, O.pillar);
    }
  }
  return placed;
}

// Pick a door side from the streets available (sides: list of 0..3), at least one.
export function doorsFor(r, sides, big) {
  if (!sides.length) sides = [r.int(0, 3)];
  const d = [r.pick(sides)];
  if (big && r.next() < 0.6) { const s2 = r.pick([0, 1, 2, 3].filter((s) => s !== d[0])); d.push(s2); }
  return d;
}

const structAdd = (st, type, x, y, data = {}) => { st.structures.push({ type, x, y, rot: 0, data }); };
function reserveRect(st, x, y, w, h, g) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = st.own(x + i, y + j); if (k >= 0) { st.b[k] = 0; st.o[k] = 0; st.f[k] = 0; if (g) st.g[k] = g; } }
}
function placeEntity(st, r, cx, cy, type, data, taken, rad = 2) {
  for (let t = 0; t < 30; t++) {
    const x = cx + r.int(-rad, rad), y = cy + r.int(-rad, rad);
    if (Math.floor(x / 32) !== Math.floor(cx / 32) || Math.floor(y / 32) !== Math.floor(cy / 32)) continue;
    if (!st.free(x, y) || taken.has(x + ',' + y)) continue;
    taken.add(x + ',' + y);
    st.entities.push({ type, x, y, data });
    return true;
  }
  return false;
}

// Raider camp: ring of sandbags, tents, campfire, big crate, 3-5 raiders. (cx,cy) must already be
// fitted so that the structure cluster [cx-4..cx+4]x[cy-4..cy+4] lies inside one chunk.
export function raiderCamp(st, cx, cy, r, opt) {
  const R = 6.5 + r.next();
  const ent = [r.next() * Math.PI * 2]; ent.push(ent[0] + Math.PI * (0.7 + r.next() * 0.6));
  const ext = Math.ceil(R) + 2;
  for (let dy = -ext; dy <= ext; dy++) for (let dx = -ext; dx <= ext; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy), x = cx + dx, y = cy + dy;
    if (d > R + 1.6) continue;
    if (Math.abs(d - R) < 0.55) {
      const a = Math.atan2(dy, dx);
      const gap = ent.some((e) => Math.abs(Math.atan2(Math.sin(a - e), Math.cos(a - e))) < 1.25 / R);
      if (gap) st.ground(x, y, G.dirt, 0); else st.block(x, y, B.sandbags);
    } else if (d < R) st.ground(x, y, hf(x, y, opt.seed) < 0.25 ? G.gravel : G.dirt, 0);
    else st.own(x, y);
  }
  // structures
  const taken = new Set();
  const S2 = (type, x, y, w, h, data) => { reserveRect(st, x, y, w, h); for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) taken.add((x + i) + ',' + (y + j)); structAdd(st, type, x, y, data); };
  S2('campfire', cx, cy, 1, 1, {});
  S2('tent', cx - 4, cy - 4, 2, 2, {});
  if (r.next() < 0.75) S2('tent', cx + 2, cy - 4, 2, 2, {});
  S2('crate_large', cx + 2, cy + 2, 2, 1, { loot: 'raider_camp' });
  // clutter inside the ring
  const clutter = [O.barrel, O.barrel, O.tires, O.scrap_heap, O.crate_loot, O.bones];
  for (let k = 0; k < 6; k++) {
    const a = r.next() * Math.PI * 2, d = R - 1.6 - r.next() * 0.8;
    const x = cx + Math.round(Math.cos(a) * d), y = cy + Math.round(Math.sin(a) * d);
    if (st.free(x, y) && !taken.has(x + ',' + y)) st.obj(x, y, clutter[k]);
  }
  // outside: bones, warning sign at an entrance, tires
  for (let k = 0; k < 5; k++) {
    const a = r.next() * Math.PI * 2, d = R + 1.2 + r.next() * 0.4;
    const x = cx + Math.round(Math.cos(a) * d), y = cy + Math.round(Math.sin(a) * d);
    if (st.free(x, y)) st.obj(x, y, k === 0 ? O.sign_old : k < 3 ? O.bones : O.tires, k === 0 ? r.int(0, 2) : 0);
  }
  const dist = opt.dist;
  const nR = r.int(3, 5);
  for (let k = 0; k < nR; k++) {
    const g = r.next();
    const pg = dist < 350 ? 0 : Math.min(0.3, (dist - 350) / 1600);
    const pa = dist < 220 ? 0.15 : 0.3;
    const type = g < pg ? 'raider_gunner' : g < pg + pa ? 'raider_archer' : 'raider';
    placeEntity(st, r, cx, cy, type, { home: { x: cx, y: cy }, campR: Math.round(R) }, taken, 3);
  }
  st.pois.push({ kind: 'raider', x: cx, y: cy, name: opt.name });
}

// Survivor camp: tent, campfire, small crate, a little garden, 1-2 recruitable settlers.
export function survivorCamp(st, cx, cy, r, opt) {
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 6.3) continue;
    if (d < 2.6) st.ground(cx + dx, cy + dy, G.dirt); else st.own(cx + dx, cy + dy);
  }
  const taken = new Set();
  const S2 = (type, x, y, w, h, data) => { reserveRect(st, x, y, w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken.add((x + i) + ',' + (y + j)); structAdd(st, type, x, y, data); };
  S2('campfire', cx, cy, 1, 1, {});
  S2('tent', cx - 3, cy - 3, 2, 2, {});
  S2('crate_small', cx + 2, cy - 2, 1, 1, { loot: 'survivor_camp' });
  // garden
  const crop = r.pick(CROPS);
  for (let y = cy + 2; y <= cy + 4; y++) for (let x = cx + 1; x <= cx + 4; x++) {
    st.ground(x, y, G.tilled, 2); taken.add(x + ',' + y);
    if (r.next() < 0.8) st.obj(x, y, crop, r.int(1, 4));
  }
  if (r.next() < 0.6) S2('scarecrow', cx, cy + 3, 1, 1, {});
  if (st.free(cx - 4, cy + 1)) st.obj(cx - 4, cy + 1, O.barrel);
  if (r.next() < 0.6 && st.free(cx + 5, cy - 4)) st.obj(cx + 5, cy - 4, O.crate_loot);
  const nS = r.next() < 0.35 ? 3 : 2;
  for (let k = 0; k < nS; k++) placeEntity(st, r, cx, cy, 'settler', { recruitable: true, home: { x: cx, y: cy } }, taken, 3);
  st.pois.push({ kind: 'camp', x: cx, y: cy, name: opt.name });
}

// Wanderer's camp: a bedroll by a small fire and one traveller (sometimes two) who might join you.
// (cx,cy) must be fitted so [cx-3..cx+3]x[cy-3..cy+3] lies inside one chunk.
export function wandererCamp(st, cx, cy, r, opt) {
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 4.3) continue;
    if (d < 1.7) st.ground(cx + dx, cy + dy, G.dirt); else st.own(cx + dx, cy + dy);
  }
  const taken = new Set();
  const S2 = (type, x, y, w, h, data) => { reserveRect(st, x, y, w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken.add((x + i) + ',' + (y + j)); structAdd(st, type, x, y, data); };
  S2('campfire', cx, cy, 1, 1, {});
  S2('bed_straw', cx - 2, cy - 1, 1, 2, {});
  if (r.next() < 0.5) S2('crate_small', cx + 2, cy - 2, 1, 1, { loot: 'survivor_camp' });
  if (r.next() < 0.4 && st.free(cx + 2, cy + 1)) st.obj(cx + 2, cy + 1, O.barrel);
  const n = r.next() < 0.25 ? 2 : 1;
  for (let k = 0; k < n; k++) placeEntity(st, r, cx, cy, 'settler', { recruitable: true, home: { x: cx, y: cy } }, taken, 2);
  st.pois.push({ kind: 'camp', x: cx, y: cy, name: opt.name });
}

export function cacheSite(st, cx, cy, r, opt) {
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 10) st.own(cx + dx, cy + dy);
  st.obj(cx, cy, O.cache_buried);
  if (r.next() < 0.6) st.obj(cx + 1, cy - 1, O.sign_old, r.int(0, 2));
  for (let k = 0; k < 4; k++) {
    const a = r.next() * Math.PI * 2, x = cx + Math.round(Math.cos(a) * 2.4), y = cy + Math.round(Math.sin(a) * 2.4);
    if (st.free(x, y)) st.obj(x, y, k < 2 ? O.rock_small : opt.cold ? O.rock_small : O.bones);
  }
  if (r.next() < 0.5) { const x = cx - 2, y = cy + 1; if (st.free(x, y)) st.obj(x, y, O.cache_buried); }
  st.pois.push({ kind: 'cache', x: cx, y: cy, name: opt.name });
}

export function loreSite(st, cx, cy, r, opt) {
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (dx * dx + dy * dy <= 30) st.own(cx + dx, cy + dy);
  const v = r.int(0, 2);
  if (v === 0) { // stone circle of broken pillars
    const n = r.int(6, 8), R = 4;
    for (let k = 0; k < n; k++) {
      if (r.next() < 0.2) continue;
      const a = (k / n) * Math.PI * 2, x = cx + Math.round(Math.cos(a) * R), y = cy + Math.round(Math.sin(a) * R);
      st.obj(x, y, r.next() < 0.75 ? O.pillar : O.rubble);
    }
    st.obj(cx, cy, O.lore_cache);
    for (let k = 0; k < 8; k++) { const x = cx + r.int(-3, 3), y = cy + r.int(-3, 3); if (st.free(x, y) && (x !== cx || y !== cy)) st.obj(x, y, opt.dead ? O.glowcap : O.flowers, r.int(0, 3)); }
  } else if (v === 1) { // a sleeping machine with a datapad beside it
    st.obj(cx, cy - 1, O.robot_wreck); st.obj(cx + 1, cy + 1, O.lore_cache);
    for (let k = 0; k < 7; k++) { const x = cx + r.int(-3, 3), y = cy + r.int(-2, 3); if (st.free(x, y)) st.obj(x, y, k < 3 ? (opt.dead ? O.glowcap : O.flowers) : k < 5 ? O.scrap_heap : O.bones, r.int(0, 3)); }
  } else { // little memorial: three walls around a datapad
    const m = opt.cold ? B.ruin_concrete : B.ruin_brick;
    for (let x = cx - 2; x <= cx + 2; x++) st.block(x, cy - 2, m);
    for (let y = cy - 1; y <= cy + 1; y++) { st.block(cx - 2, y, m); st.block(cx + 2, y, m); }
    if (r.next() < 0.6) st.block(cx + 2, cy, 0);
    st.obj(cx, cy, O.lore_cache);
    for (let k = 0; k < 6; k++) { const x = cx + r.int(-4, 4), y = cy + r.int(1, 4); if (st.free(x, y)) st.obj(x, y, opt.dead ? O.glowcap : O.flowers, r.int(0, 3)); }
  }
  st.pois.push({ kind: 'lore', x: cx, y: cy, name: opt.name });
}

export function terminalSite(st, cx, cy, r, opt) {
  for (let dy = -6; dy <= 6; dy++) for (let dx = -7; dx <= 7; dx++) st.own(cx + dx, cy + dy);
  const tp = building(st, cx - 3, cy - 3, cx + 3, cy + 2, { mat: B.ruin_concrete, floor: F.floor_concrete, style: 'bunker', doors: [2], rng: r, seed: opt.seed, over: 0.1, loreP: 0.3 });
  const t = tp.find((p) => p.o === O.terminal_old);
  if (r.next() < 0.6 && st.free(cx + 5, cy + 3)) st.obj(cx + 5, cy + 3, O.robot_wreck);
  for (let k = 0; k < 4; k++) { const x = cx + r.int(-6, 6), y = cy + r.int(3, 6); if (st.free(x, y)) st.obj(x, y, k < 2 ? O.scrap_heap : O.barrel); }
  st.pois.push({ kind: 'terminal', x: t ? t.x : cx, y: t ? t.y : cy, name: opt.name });
}

// Overgrown farmstead: farmhouse, barn, broken field walls, an old orchard and wild wheat.
export function farmSite(st, cx, cy, r, opt) {
  const ok = opt.ok;
  for (let dy = -16; dy <= 16; dy++) for (let dx = -16; dx <= 16; dx++) if (ok(cx + dx, cy + dy)) st.own(cx + dx, cy + dy);
  const hx = cx - 9, hy = cy - 8;
  building(st, hx, hy, hx + 8, hy + 6, { mat: B.ruin_brick, floor: F.floor_parquet, style: 'house', doors: [2], rng: r, seed: opt.seed, over: 0.25 });
  const bx = cx + 2, by = cy - 9;
  building(st, bx, by, bx + 10, by + 7, { mat: r.next() < 0.5 ? B.ruin_brick : B.ruin_concrete, floor: F.floor_concrete, style: 'barn', doors: [2], rng: r, seed: opt.seed ^ 5, over: 0.4 });
  // yard
  for (let x = hx; x <= bx + 10; x++) for (let y = cy; y <= cy + 1; y++) if (st.free(x, y) && hf(x, y, opt.seed) < 0.7) st.ground(x, y, G.dirt);
  // field with broken walls and wild wheat / tall grass
  const fx0 = cx - 13, fy0 = cy + 4, fx1 = cx + 2, fy1 = cy + 14;
  for (let y = fy0; y <= fy1; y++) for (let x = fx0; x <= fx1; x++) {
    if (!ok(x, y)) continue;
    const edge = x === fx0 || x === fx1 || y === fy0 || y === fy1;
    if (edge) { if (hf(x, y, opt.seed ^ 3) < 0.55 && !(y === fy0 && x > fx0 + 5 && x < fx0 + 9)) st.block(x, y, B.ruin_brick); }
    else { const q = hf(x, y, opt.seed ^ 4); if (q < 0.25) st.obj(x, y, O.crop_wheat, 4); else if (q < 0.6) st.obj(x, y, O.tall_grass); }
  }
  // orchard rows
  for (let y = cy + 5; y <= cy + 13; y += 3) for (let x = cx + 5; x <= cx + 14; x += 3) {
    if (ok(x, y) && st.free(x, y) && r.next() < 0.8) st.obj(x, y, r.next() < 0.75 ? O.tree_fruit : O.sapling, 2);
  }
  if (r.next() < 0.5 && st.free(cx - 1, cy + 2) && st.free(cx, cy + 2)) { const x = (cx - 1) & ~1; if (st.free(x, cy + 2) && st.free(x + 1, cy + 2)) { st.obj(x, cy + 2, O.wreck_car_l); st.obj(x + 1, cy + 2, O.wreck_car_r); } }
  // homesteaders: people still living at the old farm, who might join you
  if (r.next() < 0.6) {
    const taken = new Set(), yx = cx - 4, n = r.next() < 0.4 ? 2 : 1;   // in the yard
    for (let k = 0; k < n; k++) placeEntity(st, r, yx, cy + 1, 'settler', { recruitable: true, home: { x: yx, y: cy + 1 } }, taken, 3);
  }
  st.pois.push({ kind: 'ruin', x: cx, y: cy, name: opt.name });
}

export { nameFor };
