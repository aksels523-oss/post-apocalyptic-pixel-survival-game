// A town's plan: every piece its people will build, in the order they build it. Pure and
// deterministic: makeTownPlan(site) depends only on the site (seed, faction, origin, biome).
//
// Layout of the 64x64 footprint (offsets from the town's top-left tile, both axes alike):
//   0-1 outside  2 palisade  3 walkway  4 verge  lots at 5,14,23,33,42,51 (8 wide)
//   lanes 13,22,41,50  main road 31-32  ... 60 walkway 61 palisade 62-63 outside
// The four middle lots (2..3 x 2..3) are the plaza; the corner lots hold lookouts. Lots beside a
// main road keep a one-tile verge toward it (lamps stand there).
//
// A piece: { id, key, kind, name, stage, lot, rect:[x,y,w,h] (world), clear: bool (wipe the rect
//   first), replaces: id|-1, cost:{wood,stone,metal}, work, beds, food, def, ops }
// ops (world tiles, in build order): [0,x,y,ground] [1,x,y,floor] [2,x,y,block,bdata]
//   [3,x,y,obj,odata] (odata -1 = a crop whose stage the town sets) [4,x,y,structKey,rot]
import { RNG, hash2 } from '../util/rng.js';
import { G } from '../data/ground.js';
import { B } from '../data/blocks.js';
import { O } from '../data/objects.js';
import { F } from '../data/floors.js';
import { STRUCT } from '../data/structures.js';

export const TOWN_SIZE = 64;
export const LOTS = [5, 14, 23, 33, 42, 51];
export const LOT = 8;
export const ROAD = 31;            // main roads: 31 and 32
const PLAZA = [23, 40];
const LANES = [13, 22, 41, 50];
const CROPS = { green: ['crop_potato', 'crop_carrot', 'crop_wheat', 'crop_corn', 'crop_tomato', 'crop_flowers'], rootline: ['crop_potato', 'crop_corn', 'crop_wheat'],
  lamp: ['crop_potato', 'crop_carrot', 'crop_flowers', 'crop_wheat', 'crop_tomato'], caravan: ['crop_wheat', 'crop_corn', 'crop_potato', 'crop_cotton', 'crop_tomato'] };
// [wood, stone, metal, work]
const COST = {
  road0: [0, 0, 0, 8], road2: [0, 22, 0, 12], road3: [0, 40, 0, 18], lanes: [0, 0, 0, 10], walk: [0, 0, 0, 10],
  pave1: [0, 18, 0, 12], pave3: [0, 44, 0, 20],
  fire: [4, 2, 0, 4], benches: [10, 0, 0, 6], well: [0, 12, 0, 10], fountain: [0, 30, 4, 16], board: [5, 0, 0, 4],
  stall: [10, 0, 1, 6], post: [20, 4, 2, 12], statue: [0, 20, 0, 10],
  tent: [6, 0, 0, 6], cabin: [28, 4, 0, 18], house: [10, 36, 2, 28],
  field: [3, 0, 0, 8], fence: [12, 0, 0, 8], orchard: [6, 0, 0, 8], garden: [8, 8, 0, 10], yard: [6, 0, 2, 8], campsite: [10, 0, 0, 8],
  workshop: [30, 8, 4, 22], store: [26, 4, 0, 18], inn: [20, 30, 2, 30], special: [24, 24, 8, 30],
  lookout: [4, 12, 0, 10],
  pal0: [14, 0, 0, 10], pal1: [26, 4, 0, 14], pal2: [0, 36, 2, 18], gates0: [6, 0, 0, 4], gates1: [8, 0, 2, 6], gates2: [6, 4, 4, 6],
  lamps0: [6, 0, 0, 6], lamps1: [4, 0, 4, 8], lamps2: [0, 6, 8, 10],
};
const SLEEPERS = { bed: 1, bed_straw: 1, bunk_bed: 2, tent: 1 };
const NAMES = {
  road0: 'the main roads', road2: 'gravel roads', road3: 'brick roads', lanes: 'the lanes', walk: 'the wall path',
  pave1: 'a gravel square', pave3: 'a paved square', fire: 'the town fire', benches: 'benches by the fire', well: 'the well',
  fountain: 'the fountain', board: 'the request board', stall: 'a market stall', post: 'the caravan post', statue: 'a statue',
  tent: 'a tent', cabin: 'a cabin', house: 'a brick house', field: 'a field', fence: 'a fenced field', orchard: 'an orchard',
  garden: 'a garden', yard: 'a salvage yard', campsite: 'a caravan camp', workshop: 'the workshop', store: 'the storehouse', inn: 'the inn',
  lookout: 'a lookout', pal0: 'a stretch of fence', pal1: 'a stretch of wall', pal2: 'a stretch of brick wall',
  gates0: 'the gates', gates1: 'the gates', gates2: 'the gates', lamps0: 'torches along the roads', lamps1: 'lanterns along the roads', lamps2: 'lamp posts along the roads',
};
const SPECIAL = { green: ['seedhouse', 'the seed house'], rootline: ['tinkerhall', 'the tinker hall'], lamp: ['clinic', 'the lamp house'], caravan: ['markethall', 'the market hall'] };

// ------------------------------------------------------------------ piece builder
class Piece {
  constructor(key, kind, stage, x0, y0, lot) {
    this.key = key; this.kind = kind; this.stage = stage; this.lot = lot || null; this.ox = x0; this.oy = y0;
    this.name = NAMES[key] || key; this.rect = null; this.clear = false; this.replaces = -1;
    const c = COST[key] || [0, 0, 0, 6];
    this.cost = { wood: c[0], stone: c[1], metal: c[2] }; this.work = c[3];
    this.beds = 0; this.food = 0; this.def = 0; this.ops = [];
  }
  at(rx, ry, w, h, clear = false) { this.rect = [this.ox + rx, this.oy + ry, w, h]; this.clear = clear; return this; }
  g(rx, ry, v) { this.ops.push([0, this.ox + rx, this.oy + ry, v]); }
  f(rx, ry, v) { this.ops.push([1, this.ox + rx, this.oy + ry, v]); }
  b(rx, ry, v, d = 0) { this.ops.push([2, this.ox + rx, this.oy + ry, v, d]); }
  o(rx, ry, v, d = 0) { this.ops.push([3, this.ox + rx, this.oy + ry, v, d]); }
  s(key, rx, ry, rot = 0) {
    if (!STRUCT[key]) throw new Error('town plan: unknown structure ' + key);
    this.ops.push([4, this.ox + rx, this.oy + ry, key, rot]);
    this.beds += SLEEPERS[key] || 0;
  }
}

// the usable part of a lot (minus the verge toward a main road)
function lotRect(i, j) {
  let x = LOTS[i], y = LOTS[j], w = LOT, h = LOT;
  if (i === 2) w--; else if (i === 3) { x++; w--; }
  if (j === 2) h--; else if (j === 3) { y++; h--; }
  return { x, y, w, h, i, j };
}
// the verge tile beside a lot toward the main roads (lamps), or null; never in front of a door
function verge(i, j) {
  if (i === 2 || i === 3) return [i === 2 ? LOTS[i] + 7 : LOTS[i], LOTS[j] + 3];
  if (j === 2 || j === 3) {
    const doorX = shellPos(lotRect(i, j), 'S').door[0];
    let x = LOTS[i] + 1; if (Math.abs(x - doorX) <= 1) x = LOTS[i] + 6;
    return [x, j === 2 ? LOTS[j] + 7 : LOTS[j]];
  }
  return null;
}

// A building shell: 7 wide x 6 tall, door in the middle of the south (S) or north (N) wall.
// Returns { hx, hy, door:[x,y], yard: y of the row outside the door }.
function shellPos(u, side) {
  const hx = u.x + (u.w > 7 ? (u.i <= 2 ? 0 : 1) : 0);
  const hy = side === 'S' ? u.y : u.y + u.h - 6;
  return { hx, hy, side, door: [hx + 3, side === 'S' ? hy + 5 : hy], yard: side === 'S' ? hy + 6 : hy - 1 };
}
function shell(p, sp, wall, floor, door, windows) {
  const { hx, hy } = sp, [dx, dy] = sp.door;
  for (let y = hy + 1; y <= hy + 4; y++) for (let x = hx + 1; x <= hx + 5; x++) p.f(x, y, floor);
  p.f(dx, dy, floor);
  const win = new Set();
  if (windows) {
    const back = sp.side === 'S' ? hy : hy + 5;
    win.add(hx + 2 + ',' + back); win.add(hx + 4 + ',' + back); win.add(hx + ',' + (hy + 2)); win.add(hx + 6 + ',' + (hy + 2));
  }
  // walls from the back row forward, so the front goes up last
  const rows = sp.side === 'S' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
  for (const ry of rows) for (let x = hx; x <= hx + 6; x++) {
    const y = hy + ry;
    if (ry !== 0 && ry !== 5 && x !== hx && x !== hx + 6) continue;
    if (x === dx && y === dy) continue;
    p.b(x, y, win.has(x + ',' + y) ? B.window : wall);
  }
  p.b(dx, dy, door, 0);
}
// furniture in door-south coordinates (rx 1..5, ry 1..4 inside), mirrored for a north door
function furn(p, sp, key, rx, ry) {
  const h = STRUCT[key].h;
  const y = sp.side === 'S' ? sp.hy + ry : sp.hy + 5 - ry - (h - 1);
  p.s(key, sp.hx + rx, y);
}
// the door (world), the free tile just inside it, and the yard tile just outside it
function setDoor(p, T, sp) {
  p.door = [T.x0 + sp.door[0], T.y0 + sp.door[1]];
  p.inside = [p.door[0], p.door[1] + (sp.side === 'S' ? -1 : 1)];
  p.outside = [p.door[0], p.door[1] + (sp.side === 'S' ? 1 : -1)];
}
function yardDecor(p, sp, left, right) {
  if (left) p.s(left, sp.hx + 1, sp.yard);
  if (right) p.s(right, sp.hx + 5, sp.yard);
}

// ------------------------------------------------------------------ lot pieces
function tent(T, u, stage) {
  const p = new Piece('tent', 'house', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const cx = u.x + Math.floor((u.w - 2) / 2), cy = u.y + Math.floor((u.h - 2) / 2);
  p.s('tent', cx - 1, cy);
  p.s('bed_straw', cx + 2, cy);
  p.o(cx + 2, cy + 3, O.barrel);
  return p;
}
function cabin(T, u, side, stage, rich) {
  const p = new Piece(rich ? 'house' : 'cabin', 'house', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const sp = shellPos(u, side), r = T.rng;
  const wall = rich ? (T.faction === 'rootline' && r.next() < 0.5 ? B.wall_metal : B.wall_brick) : B.wall_wood;
  const floor = rich ? r.pick([F.floor_parquet, F.floor_carpet, F.floor_tile, F.floor_parquet]) : F.floor_wood;
  shell(p, sp, wall, floor, B.door_wood, rich);
  furn(p, sp, rich ? 'bed' : 'bed_straw', 1, 1);
  furn(p, sp, rich ? 'bunk_bed' : 'bed_straw', 5, 1);
  furn(p, sp, 'table', 2, 1);
  furn(p, sp, rich ? 'chair' : 'stool', 4, 1);
  furn(p, sp, rich ? 'bookshelf' : 'crate_small', 1, 4);
  furn(p, sp, 'oil_lamp', 5, 4);
  if (rich) { furn(p, sp, 'potted_plant', 5, 3); furn(p, sp, r.next() < 0.5 ? 'clock' : 'wardrobe', 1, 3); }
  yardDecor(p, sp, rich ? 'garden_lantern' : null, r.pick(['flower_pot', 'flower_pot', 'planter_big', null]));
  setDoor(p, T, sp);
  return p;
}
function workshop(T, u, side, stage) {
  const p = new Piece('workshop', 'workshop', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const sp = shellPos(u, side), metal = T.faction === 'rootline';
  shell(p, sp, metal ? B.wall_metal : B.wall_wood, metal ? F.floor_metal : F.floor_concrete, B.door_wood, true);
  furn(p, sp, 'workbench', 1, 1);
  furn(p, sp, 'anvil', 4, 1);
  furn(p, sp, 'oil_lamp', 5, 1);
  furn(p, sp, 'crate_small', 1, 3);
  furn(p, sp, metal ? 'tinker_bench' : 'loom', 1, 4);
  furn(p, sp, metal ? 'loom' : 'tinker_bench', 4, 4);
  yardDecor(p, sp, 'garden_lantern', null);
  setDoor(p, T, sp);
  return p;
}
function store(T, u, side, stage) {
  const p = new Piece('store', 'store', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const sp = shellPos(u, side);
  shell(p, sp, B.wall_wood, F.floor_wood, B.door_wood, false);
  furn(p, sp, 'crate_large', 1, 1);
  furn(p, sp, 'crate_large', 4, 1);
  furn(p, sp, 'crate_small', 1, 3);
  furn(p, sp, 'shelf', 5, 3);
  furn(p, sp, 'crate_small', 1, 4);
  furn(p, sp, 'oil_lamp', 5, 4);
  setDoor(p, T, sp);
  return p;
}
function inn(T, u, side, stage) {
  const p = new Piece('inn', 'inn', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const sp = shellPos(u, side);
  shell(p, sp, B.wall_brick, F.floor_parquet, B.door_wood, true);
  furn(p, sp, 'bed', 1, 1);
  furn(p, sp, 'bed', 5, 1);
  furn(p, sp, 'kitchen', 2, 1);
  furn(p, sp, 'table', 1, 3);
  furn(p, sp, 'stool', 2, 4);
  furn(p, sp, 'potted_plant', 5, 3);
  furn(p, sp, 'oil_lamp', 5, 4);
  yardDecor(p, sp, 'garden_lantern', 'banner');
  setDoor(p, T, sp);
  p.guestBeds = 2; p.beds -= 2;    // guest beds are not homes
  return p;
}
function special(T, u, side, stage) {
  const [key, name] = SPECIAL[T.faction];
  const p = new Piece('special', 'special', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  p.name = name; p.sub = key;
  if (key === 'markethall') {
    // open air: stalls, a trade post and banners
    p.s('market_stall', u.x + 1, u.y + 1); p.s('market_stall', u.x + 4, u.y + 1);
    p.s('market_stall', u.x + 1, u.y + 4);
    p.s('banner', u.x, u.y); p.s('banner', u.x + u.w - 1, u.y);
    p.s('garden_lantern', u.x + 4, u.y + 4); p.s('crate_small', u.x + 5, u.y + 5);
    p.o(u.x + 6, u.y + 5, O.barrel);
    return p;
  }
  const sp = shellPos(u, side);
  if (key === 'seedhouse') {
    shell(p, sp, B.window, F.floor_tile, B.door_wood, false);
    furn(p, sp, 'planter_box', 1, 1); furn(p, sp, 'planter_box', 2, 1); furn(p, sp, 'planter_box', 4, 1); furn(p, sp, 'planter_box', 5, 1);
    furn(p, sp, 'potted_plant', 1, 4); furn(p, sp, 'crate_small', 5, 4); furn(p, sp, 'flower_pot', 1, 3); furn(p, sp, 'oil_lamp', 5, 3);
    yardDecor(p, sp, 'beehive', 'flower_pot');
  } else if (key === 'tinkerhall') {
    shell(p, sp, B.wall_metal, F.floor_metal, B.door_metal, true);
    furn(p, sp, 'tinker_bench', 1, 1); furn(p, sp, 'workbench', 4, 1);
    furn(p, sp, 'crate_small', 1, 4); furn(p, sp, 'electric_lamp', 5, 4); furn(p, sp, 'shelf', 5, 3); furn(p, sp, 'anvil', 1, 3);
    yardDecor(p, sp, 'lamp_post', null);
    p.o(sp.hx + 5, sp.yard, O.robot_wreck);
  } else {   // the lamp house: a healer's rooms full of lamps
    shell(p, sp, B.wall_brick, F.floor_tile, B.door_wood, true);
    furn(p, sp, 'bed', 1, 1); furn(p, sp, 'bed', 5, 1); furn(p, sp, 'table', 2, 1);
    furn(p, sp, 'oil_lamp', 1, 4); furn(p, sp, 'oil_lamp', 5, 4); furn(p, sp, 'shelf', 5, 3); furn(p, sp, 'potted_plant', 1, 3);
    yardDecor(p, sp, 'garden_lantern', 'garden_lantern');
    p.beds -= 2;
  }
  setDoor(p, T, sp);
  return p;
}
function field(T, u, stage, crop) {
  const p = new Piece('field', 'field', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const x0 = u.x + 1, y0 = u.y + 1, x1 = u.x + u.w - 2, y1 = u.y + u.h - 2;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p.g(x, y, G.tilled);
  const cid = O[crop];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!(x === x0 && y === y0)) p.o(x, y, cid, -1);
  p.s('scarecrow', x0, y0);
  p.food = crop === 'crop_flowers' ? 1 : 2.6;
  p.crop = crop; p.tiles = [T.x0 + x0, T.y0 + y0, T.x0 + x1, T.y0 + y1];
  return p;
}
function fencedField(T, u, stage, prev) {
  const p = new Piece('fence', 'field', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  p.crop = prev.crop; p.tiles = prev.tiles; p.food = prev.food + 0.6;
  const hive = T.faction === 'green' ? [T.x0 + u.x + u.w - 2, T.y0 + u.y + u.h - 2] : null;
  p.ops = prev.ops.filter((o) => !(hive && o[0] === 3 && o[1] === hive[0] && o[2] === hive[1]));
  // a fence ring on the lot edge with one gap toward the middle of the town
  const gapX = u.i <= 2 ? u.x + u.w - 1 : u.x, gapY = u.y + 3;
  for (let x = u.x; x < u.x + u.w; x++) for (const y of [u.y, u.y + u.h - 1]) p.b(x, y, B.fence_wood);
  for (let y = u.y + 1; y < u.y + u.h - 1; y++) for (const x of [u.x, u.x + u.w - 1]) if (!(x === gapX && y === gapY)) p.b(x, y, B.fence_wood);
  if (hive) p.s('beehive', hive[0] - T.x0, hive[1] - T.y0);
  return p;
}
function orchard(T, u, stage) {
  const p = new Piece('orchard', 'field', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  for (const [dx, dy] of [[1, 1], [4, 1], [1, 4], [4, 4], [6, 6], [6, 2]]) if (dx < u.w && dy < u.h) p.o(u.x + dx, u.y + dy, O.tree_fruit, 0);
  for (const [dx, dy] of [[3, 3], [2, 6]]) if (dx < u.w && dy < u.h) p.o(u.x + dx, u.y + dy, O.berry_bush, 0);
  if (T.faction === 'green' || T.faction === 'lamp') p.s('beehive', u.x + 3, u.y + 5 < u.y + u.h ? u.y + 5 : u.y + 4);
  p.food = 2;
  return p;
}
function garden(T, u, stage) {
  const p = new Piece('garden', 'garden', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true), r = T.rng;
  for (let y = u.y; y < u.y + u.h; y++) for (let x = u.x; x < u.x + u.w; x++) {
    const ring = x === u.x || y === u.y || x === u.x + u.w - 1 || y === u.y + u.h - 1;
    if (ring && (x + y) % 2 === 0) p.o(x, y, O.flowers, (x * 3 + y) & 3);
  }
  p.s('bench', u.x + 2, u.y + 2); p.s('bench', u.x + 2, u.y + u.h - 3);
  p.s(r.next() < 0.5 ? 'statue' : 'planter_big', u.x + u.w - 3, u.y + 3);
  p.s('garden_lantern', u.x + 1, u.y + 4);
  p.s('wind_chime', u.x + u.w - 2, u.y + 1);
  return p;
}
function yard(T, u, stage) {
  const p = new Piece('yard', 'yard', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  const junk = [O.scrap_heap, O.barrel, O.tires, O.robot_wreck, O.scrap_heap, O.barrel];
  let k = 0;
  for (const [dx, dy] of [[1, 1], [4, 1], [1, 4], [5, 4], [3, 6], [6, 6]]) if (dx < u.w && dy < u.h) p.o(u.x + dx, u.y + dy, junk[k++ % junk.length]);
  p.s('crate_large', u.x + 2, u.y + 3);
  p.s('torch_stand', u.x + 5, u.y + 2);
  return p;
}
function campsite(T, u, stage) {
  const p = new Piece('campsite', 'house', stage, T.x0, T.y0, u).at(u.x, u.y, u.w, u.h, true);
  p.s('tent', u.x + 1, u.y + 1); p.s('tent', u.x + 4, u.y + 4);
  p.s('crate_small', u.x + 4, u.y + 1); p.s('torch_stand', u.x + 1, u.y + 5);
  p.o(u.x + 6, u.y + 1, O.barrel);
  return p;
}
function lookout(T, i, j, stage) {
  const lx = LOTS[i], ly = LOTS[j], p = new Piece('lookout', 'lookout', stage, T.x0, T.y0, { i, j, x: lx, y: ly, w: 8, h: 8 }).at(lx, ly, 8, 8, true);
  // a sandbag ring in the lot's outer corner, open toward the town
  const cx = i === 0 ? lx + 2 : lx + 5, cy = j === 0 ? ly + 2 : ly + 5;
  const ox = i === 0 ? 1 : -1, oy = j === 0 ? 1 : -1;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
    if (dx === 2 * ox && dy === 0) continue;   // the way in
    if (dy === 2 * oy && dx === 0) continue;
    p.b(cx + dx, cy + dy, B.sandbags);
  }
  p.s('torch_stand', cx - ox, cy - oy);
  p.s('stool', cx + ox, cy - oy);
  p.def = 2; p.post = [T.x0 + cx, T.y0 + cy];
  return p;
}

// ------------------------------------------------------------------ town-wide pieces
function roads(T, key, stage) {
  const p = new Piece(key, 'road', stage, T.x0, T.y0).at(3, 3, 58, 58), fl = key === 'road0' ? F.path_dirt : key === 'road2' ? F.path_gravel : F.road_brick;
  for (let y = 3; y <= 60; y++) for (const x of [ROAD, ROAD + 1]) if (y < PLAZA[0] || y > PLAZA[1]) p.f(x, y, fl);
  for (let x = 3; x <= 60; x++) for (const y of [ROAD, ROAD + 1]) if (x < PLAZA[0] || x > PLAZA[1]) p.f(x, y, fl);
  if (key === 'road0') for (let y = PLAZA[0]; y <= PLAZA[1]; y++) for (let x = PLAZA[0]; x <= PLAZA[1]; x++) if (x === ROAD || x === ROAD + 1 || y === ROAD || y === ROAD + 1) p.f(x, y, fl);
  return p;
}
function lanes(T, stage) {
  const p = new Piece('lanes', 'road', stage, T.x0, T.y0).at(3, 3, 58, 58);
  const skip = (x, y) => x === ROAD || x === ROAD + 1 || y === ROAD || y === ROAD + 1 || (x >= PLAZA[0] && x <= PLAZA[1] && y >= PLAZA[0] && y <= PLAZA[1]);
  for (const x of LANES) for (let y = 4; y <= 59; y++) if (!skip(x, y)) p.f(x, y, F.path_dirt);
  for (const y of LANES) for (let x = 4; x <= 59; x++) if (!skip(x, y) && !LANES.includes(x)) p.f(x, y, F.path_dirt);
  return p;
}
function walkway(T, stage) {
  const p = new Piece('walk', 'road', stage, T.x0, T.y0).at(3, 3, 58, 58);
  for (let t = 3; t <= 60; t++) for (const [x, y] of [[t, 3], [t, 60], [3, t], [60, t]]) if (x !== ROAD && x !== ROAD + 1 && y !== ROAD && y !== ROAD + 1) p.f(x, y, F.path_dirt);
  return p;
}
function pave(T, key, stage) {
  const p = new Piece(key, 'road', stage, T.x0, T.y0).at(PLAZA[0], PLAZA[0], 18, 18), fl = key === 'pave1' ? F.path_gravel : F.road_brick;
  for (let y = PLAZA[0]; y <= PLAZA[1]; y++) for (let x = PLAZA[0]; x <= PLAZA[1]; x++) p.f(x, y, fl);
  return p;
}
// palisade: side 0 N 1 S 2 W 3 E, half 0/1; tier 0 fence, 1 wood wall, 2 brick
function palisade(T, side, half, tier, stage) {
  const p = new Piece('pal' + tier, 'wall', stage, T.x0, T.y0);
  const blk = tier === 0 ? B.fence_wood : tier === 1 ? B.wall_wood : (T.faction === 'rootline' ? B.wall_metal : B.wall_brick);
  // north and south runs own the corners; west and east runs stop short of them
  const a = half ? ROAD + 2 : (side <= 1 ? 2 : 3), b = half ? (side <= 1 ? 61 : 60) : ROAD - 1;
  const fixed = side === 0 ? 2 : side === 1 ? 61 : side === 2 ? 2 : 61;
  for (let t = a; t <= b; t++) { if (side <= 1) p.b(t, fixed, blk); else p.b(fixed, t, blk); }
  p.rect = side <= 1 ? [T.x0 + a, T.y0 + fixed, b - a + 1, 1] : [T.x0 + fixed, T.y0 + a, 1, b - a + 1];
  p.def = tier === 0 ? 0.5 : tier === 1 ? 1 : 1.6;
  return p;
}
function gates(T, tier, stage) {
  const p = new Piece('gates' + tier, 'wall', stage, T.x0, T.y0).at(2, 2, 60, 60);
  const blk = tier === 0 ? B.gate_wood : tier === 1 ? B.door_wood : B.door_metal;
  for (const x of [ROAD, ROAD + 1]) { p.b(x, 2, blk, 128); p.b(x, 61, blk, 128); }
  for (const y of [ROAD, ROAD + 1]) { p.b(2, y, blk, 128); p.b(61, y, blk, 128); }
  p.def = tier + 1;
  return p;
}
function lamps(T, tier, stage) {
  const p = new Piece('lamps' + tier, 'lamps', stage, T.x0, T.y0).at(3, 3, 58, 58);
  const key = tier === 0 ? 'torch_stand' : tier === 1 ? 'garden_lantern' : 'lamp_post';
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    if ((i === 2 || i === 3) && (j === 2 || j === 3)) continue;
    const v = verge(i, j);
    if (v) p.s(key, v[0], v[1]);
  }
  for (const [x, y] of [[PLAZA[0], PLAZA[0]], [PLAZA[1], PLAZA[0]], [PLAZA[0], PLAZA[1]], [PLAZA[1], PLAZA[1]]]) p.s(key, x, y);
  return p;
}
// the plaza: fixed spots in its four quarters (NW market, NE board, SW fire, SE caravan post)
const SPOT = {
  well: [ROAD, ROAD], fire: [26, 36], board: [34, 25], stalls: [[24, 25], [27, 25], [24, 28]],
  post: [37, 37], statue: [35, 35], benches: [[25, 34], [25, 38]], stools: [[24, 36], [28, 36]],
};
function plazaPiece(T, key, stage, n = 0) {
  const p = new Piece(key, 'plaza', stage, T.x0, T.y0);
  if (key === 'fire') { p.at(SPOT.fire[0], SPOT.fire[1], 1, 1); p.s('campfire', SPOT.fire[0], SPOT.fire[1]); for (const [x, y] of SPOT.stools) p.s('stool', x, y); }
  else if (key === 'benches') { p.at(23, 33, 8, 8); for (const [x, y] of SPOT.benches) p.s('bench', x, y); }
  else if (key === 'well') { p.at(SPOT.well[0], SPOT.well[1], 2, 2); p.s('well', SPOT.well[0], SPOT.well[1]); }
  else if (key === 'fountain') { p.at(SPOT.well[0], SPOT.well[1], 2, 2); p.s('fountain', SPOT.well[0], SPOT.well[1]); }
  else if (key === 'board') { p.at(SPOT.board[0], SPOT.board[1], 2, 1); p.s('notice_board', SPOT.board[0], SPOT.board[1]); }
  else if (key === 'stall') { const [x, y] = SPOT.stalls[n]; p.at(x, y, 2, 1); p.s('market_stall', x, y); p.stall = n; }
  else if (key === 'post') { p.at(SPOT.post[0], SPOT.post[1], 2, 2); p.s('trade_post', SPOT.post[0], SPOT.post[1]); }
  else if (key === 'statue') { p.at(SPOT.statue[0], SPOT.statue[1], 1, 1); p.s('statue', SPOT.statue[0], SPOT.statue[1]); }
  return p;
}

// ------------------------------------------------------------------ the plan
const LOT_MIX = {
  green: { r1: ['house', 'house', 'house', 'house', 'house', 'house', 'house', 'workshop', 'store', 'inn', 'special', 'garden'], r2: ['field', 'field', 'field', 'field', 'field', 'field', 'field', 'field', 'orchard', 'orchard', 'house', 'house', 'house', 'house', 'garden', 'field'] },
  rootline: { r1: ['house', 'house', 'house', 'house', 'house', 'house', 'house', 'workshop', 'workshop', 'store', 'inn', 'special'], r2: ['field', 'field', 'field', 'field', 'field', 'orchard', 'house', 'house', 'house', 'house', 'house', 'yard', 'yard', 'garden', 'field', 'house'] },
  lamp: { r1: ['house', 'house', 'house', 'house', 'house', 'house', 'house', 'workshop', 'store', 'inn', 'special', 'garden'], r2: ['field', 'field', 'field', 'field', 'field', 'field', 'orchard', 'house', 'house', 'house', 'house', 'house', 'garden', 'garden', 'field', 'field'] },
  caravan: { r1: ['house', 'house', 'house', 'house', 'house', 'house', 'workshop', 'store', 'store', 'inn', 'special', 'house'], r2: ['field', 'field', 'field', 'field', 'field', 'orchard', 'house', 'house', 'house', 'house', 'house', 'house', 'campsite', 'campsite', 'campsite', 'garden'] },
};

// site: { id, x0, y0, seed, faction }
export function makeTownPlan(site) {
  const r = new RNG(hash2(site.seed, 0x7041, 0x51)), faction = site.faction;
  const T = { x0: site.x0, y0: site.y0, rng: r, faction };
  const ring1 = [], ring2 = [];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    if ((i === 2 || i === 3) && (j === 2 || j === 3)) continue;
    if ((i === 0 || i === 5) && (j === 0 || j === 5)) continue;
    (i >= 1 && i <= 4 && j >= 1 && j <= 4 ? ring1 : ring2).push([i, j]);
  }
  const dist = ([i, j]) => Math.abs(i - 2.5) + Math.abs(j - 2.5) + r.next() * 0.5;
  const mix = LOT_MIX[faction];
  const kinds1 = r.shuffle(mix.r1.slice()), kinds2 = r.shuffle(mix.r2.slice());
  ring1.sort((a, b) => dist(a) - dist(b));
  const lots = [];
  ring1.forEach((l, k) => lots.push({ i: l[0], j: l[1], kind: kinds1[k], ring: 1 }));
  ring2.forEach((l, k) => lots.push({ i: l[0], j: l[1], kind: kinds2[k], ring: 2 }));
  const byKind = (k) => lots.filter((l) => l.kind === k).sort((a, b) => dist([a.i, a.j]) - dist([b.i, b.j]));
  const sideOf = (l) => (l.j <= 2 ? 'S' : 'N');
  const crops = CROPS[faction];
  const pieces = [];
  const groupLast = new Map();
  const add = (p) => {
    p.id = pieces.length; pieces.push(p);
    const g = /^pal\d$/.test(p.key) ? 'pal' + p.rect.join(',') : /^gates\d$/.test(p.key) ? 'gates' : /^lamps\d$/.test(p.key) ? 'lamps'
      : /^road\d$/.test(p.key) ? 'road' : /^pave\d$/.test(p.key) ? 'pave' : p.key === 'fountain' || p.key === 'well' ? 'well' : null;
    if (g) { const prev = groupLast.get(g); if (prev && p.replaces < 0) p.replaces = prev.id; groupLast.set(g, p); }
    return p;
  };

  // ---- stage 0: the founders' camp
  add(roads(T, 'road0', 0));
  add(plazaPiece(T, 'fire', 0));
  add(plazaPiece(T, 'well', 0));
  const houses = byKind('house'), fields = byKind('field');
  const life = new Map();   // lot -> latest piece on it
  const put = (l, p) => { const prev = life.get(l); if (prev) p.replaces = prev.id; life.set(l, p); return add(p); };
  for (let k = 0; k < 3 && k < houses.length; k++) put(houses[k], tent(T, lotRect(houses[k].i, houses[k].j), 0));
  for (let k = 0; k < 2 && k < fields.length; k++) put(fields[k], field(T, lotRect(fields[k].i, fields[k].j), 0, crops[k % crops.length]));
  add(plazaPiece(T, 'board', 0));
  if (faction === 'caravan') add(plazaPiece(T, 'stall', 0, 0));

  // ---- later stages: queues interleaved by weight
  const Q = { home: [], food: [], civic: [], defense: [] };
  const lotP = (l, fn) => () => put(l, fn(lotRect(l.i, l.j)));
  // stage 1
  for (let k = 0; k < 3 && k < houses.length; k++) Q.home.push([1, lotP(houses[k], (u) => cabin(T, u, sideOf(houses[k]), 1, false))]);
  for (let k = 3; k < 5 && k < houses.length; k++) Q.home.push([1, lotP(houses[k], (u) => tent(T, u, 1))]);
  for (let k = 2; k < 4 && k < fields.length; k++) Q.food.push([1, lotP(fields[k], (u) => field(T, u, 1, crops[k % crops.length]))]);
  for (const l of byKind('orchard').slice(0, 1)) Q.food.push([1, lotP(l, (u) => orchard(T, u, 1))]);
  for (const l of byKind('store').slice(0, 1)) Q.civic.push([1, lotP(l, (u) => store(T, u, sideOf(l), 1))]);
  for (const l of byKind('workshop').slice(0, 1)) Q.civic.push([1, lotP(l, (u) => workshop(T, u, sideOf(l), 1))]);
  if (faction !== 'caravan') Q.civic.push([1, () => add(plazaPiece(T, 'stall', 1, 0))]);
  else Q.civic.push([1, () => add(plazaPiece(T, 'post', 1))]);
  Q.civic.push([1, () => add(lanes(T, 1))]);
  Q.civic.push([1, () => add(plazaPiece(T, 'benches', 1))]);
  Q.civic.push([1, () => add(pave(T, 'pave1', 1))]);
  for (const l of byKind('campsite')) Q.home.push([1, lotP(l, (u) => campsite(T, u, 1))]);
  for (let k = 3; k < 5 && k < houses.length; k++) Q.home.push([1, lotP(houses[k], (u) => cabin(T, u, sideOf(houses[k]), 1, false))]);
  const pal = (tier, stage) => { const out = []; for (let s = 0; s < 4; s++) for (let hf = 0; hf < 2; hf++) out.push([stage, () => add(palisade(T, s, hf, tier, stage))]); return out; };
  Q.defense.push(...pal(0, 1));
  Q.defense.push([1, () => add(gates(T, 0, 1))]);
  Q.defense.push([1, () => add(lookout(T, 0, 0, 1))], [1, () => add(lookout(T, 5, 5, 1))]);
  Q.civic.push([1, () => add(lamps(T, 0, 1))]);
  // stage 2
  for (let k = 5; k < houses.length; k++) Q.home.push([2, lotP(houses[k], (u) => cabin(T, u, sideOf(houses[k]), 2, false))]);
  for (let k = 0; k < Math.min(5, houses.length); k++) Q.home.push([2, lotP(houses[k], (u) => cabin(T, u, sideOf(houses[k]), 2, true))]);
  for (let k = 4; k < fields.length; k++) Q.food.push([2, lotP(fields[k], (u) => field(T, u, 2, crops[k % crops.length]))]);
  for (const l of byKind('orchard').slice(1)) Q.food.push([2, lotP(l, (u) => orchard(T, u, 2))]);
  for (let k = 0; k < Math.min(4, fields.length); k++) Q.food.push([2, () => { const l = fields[k], prev = life.get(l); return put(l, fencedField(T, lotRect(l.i, l.j), 2, prev)); }]);
  for (const l of byKind('inn')) Q.civic.push([2, lotP(l, (u) => inn(T, u, sideOf(l), 2))]);
  for (const l of byKind('special')) Q.civic.push([2, lotP(l, (u) => special(T, u, sideOf(l), 2))]);
  for (const l of byKind('workshop').slice(1)) Q.civic.push([2, lotP(l, (u) => workshop(T, u, sideOf(l), 2))]);
  for (const l of byKind('store').slice(1)) Q.civic.push([2, lotP(l, (u) => store(T, u, sideOf(l), 2))]);
  for (const l of byKind('garden')) Q.civic.push([2, lotP(l, (u) => garden(T, u, 2))]);
  for (const l of byKind('yard')) Q.civic.push([2, lotP(l, (u) => yard(T, u, 2))]);
  Q.civic.push([2, () => add(plazaPiece(T, 'stall', 2, faction === 'caravan' ? 1 : 1))]);
  if (faction !== 'caravan') Q.civic.push([2, () => add(plazaPiece(T, 'post', 2))]);
  Q.civic.push([2, () => add(roads(T, 'road2', 2))], [2, () => add(walkway(T, 2))]);
  Q.defense.push(...pal(1, 2));
  Q.defense.push([2, () => add(gates(T, 1, 2))]);
  Q.defense.push([2, () => add(lookout(T, 5, 0, 2))], [2, () => add(lookout(T, 0, 5, 2))]);
  Q.civic.push([2, () => add(lamps(T, 1, 2))]);
  // stage 3
  for (let k = 5; k < houses.length; k++) Q.home.push([3, lotP(houses[k], (u) => cabin(T, u, sideOf(houses[k]), 3, true))]);
  for (let k = 4; k < fields.length; k++) Q.food.push([3, () => { const l = fields[k], prev = life.get(l); return put(l, fencedField(T, lotRect(l.i, l.j), 3, prev)); }]);
  Q.civic.push([3, () => add(plazaPiece(T, 'stall', 3, 2))]);
  Q.civic.push([3, () => add(plazaPiece(T, 'fountain', 3))], [3, () => add(plazaPiece(T, 'statue', 3))]);
  Q.civic.push([3, () => add(roads(T, 'road3', 3))], [3, () => add(pave(T, 'pave3', 3))]);
  Q.defense.push(...pal(2, 3));
  Q.defense.push([3, () => add(gates(T, 2, 3))]);
  Q.civic.push([3, () => add(lamps(T, 2, 3))]);

  // interleave: per stage, take from the queues in a weighted round robin
  const W = { home: 3, food: faction === 'green' ? 3 : 2, civic: 2, defense: faction === 'lamp' ? 1.5 : 2 };
  for (let stage = 1; stage <= 3; stage++) {
    const acc = { home: 0, food: 0, civic: 0, defense: 0 };
    for (;;) {
      const ready = Object.keys(Q).filter((k) => Q[k].length && Q[k][0][0] === stage);
      if (!ready.length) break;
      for (const k of ready) acc[k] += W[k] * (0.75 + r.next() * 0.5);
      const k = ready.reduce((a, b) => (acc[a] >= acc[b] ? a : b));
      acc[k] = 0;
      Q[k].shift()[1]();
    }
  }
  // which later piece replaces which; rects for pieces placed by ops only
  for (const p of pieces) p.replacedBy = -1;
  for (const p of pieces) if (p.replaces >= 0) pieces[p.replaces].replacedBy = p.id;
  for (const p of pieces) if (!p.rect) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const o of p.ops) { x0 = Math.min(x0, o[1]); y0 = Math.min(y0, o[2]); x1 = Math.max(x1, o[1]); y1 = Math.max(y1, o[2]); }
    p.rect = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  }
  const center = { x: site.x0 + ROAD + 1, y: site.y0 + ROAD + 1 };
  return {
    id: site.id, x0: site.x0, y0: site.y0, faction, pieces, lots, center,
    spots: {
      fire: { x: site.x0 + SPOT.fire[0] + 0.5, y: site.y0 + SPOT.fire[1] + 0.5 },
      board: { x: site.x0 + SPOT.board[0] + 1, y: site.y0 + SPOT.board[1] + 1.6 },
      well: { x: site.x0 + SPOT.well[0] + 1, y: site.y0 + SPOT.well[1] + 2.4 },
      post: { x: site.x0 + SPOT.post[0] + 1, y: site.y0 + SPOT.post[1] + 2.6 },
      stalls: SPOT.stalls.map(([x, y]) => ({ x: site.x0 + x + 1, y: site.y0 + y - 0.5, front: { x: site.x0 + x + 1, y: site.y0 + y + 1.7 } })),
      gates: [[ROAD + 1, 3.6], [ROAD + 1, 60.4], [3.6, ROAD + 1], [60.4, ROAD + 1]].map(([x, y]) => ({ x: site.x0 + x, y: site.y0 + y })),
      seats: [...SPOT.stools.map(([x, y]) => [x + 0.5, y + 0.5]), [25.5, 35.5], [27.5, 35.5], [25.5, 37.5], [27.5, 37.5], [26.5, 35.2], [26.5, 37.8]].map(([x, y]) => ({ x: site.x0 + x, y: site.y0 + y })),
    },
  };
}

// Crop stage 0..4 for a field tile at world time t (seconds): fields cycle sow -> ripe -> harvest.
export function cropStage(seed, pieceId, x, y, hours) {
  const cycle = 60, off = (hash2(seed, pieceId, 0x3c) % 600) / 10;
  const ph = ((hours + off + (hash2(x, y, seed) % 5)) % cycle) / cycle;   // 0..1
  return ph < 0.08 ? 0 : Math.min(4, 1 + Math.floor((ph - 0.08) / 0.2));
}
