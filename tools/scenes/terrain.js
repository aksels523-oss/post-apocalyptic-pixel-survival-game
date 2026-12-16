// Extra preview scenes owned by the terrain art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
//   tshow    lake + shallow rim + river + shores (sand/grass/mud), pits, all land types, road, snow
//   tpair    --prefix a,b : type a over type b test pattern (single tiles, lines, L, holes)
//   tfield   --prefix a,b,c : big fields (mask-15 variant mix)
//   tblocks  rock masses with ore veins, sandstone, ruins, ice + crack overlays
//   tfloors  rooms/paths with every connectivity mask, painted floors, floor icons
//   tores    ore patches on matching ground
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import { hash2 } from '../../src/util/rng.js';
import { B } from '../../src/data/blocks.js';
import { FLOORS } from '../../src/data/floors.js';
import { ORES } from '../../src/data/ores.js';

// integer-safe organic blob
function iblob(m, cx, cy, r, v, seed = 1) {
  const R = Math.ceil(r) + 1;
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    const d = Math.hypot(x - cx, y - cy) + ((hash2(x, y, seed) % 100) / 100) * 1.2 - 0.6;
    if (d <= r) m.set(x, y, v);
  }
}
// A test pattern of type A over type B: single tiles, diagonals, lines, L shapes, blobs, holes.
function pairMap(A, Bt, W = 24, H = 16) {
  const m = gridMap(W, H, Bt);
  const set = (x, y) => m.set(x, y, A);
  set(2, 2); set(5, 2); set(6, 3); set(9, 2); set(10, 2); set(11, 2); set(9, 3);
  for (let y = 5; y < 8; y++) for (let x = 2; x < 6; x++) set(x, y);
  for (let x = 8; x < 14; x++) set(x, 6);
  for (let y = 9; y < 14; y++) set(3, y);
  iblob(m, 17, 5, 3, A, 7);
  for (let y = 9; y < 15; y++) for (let x = 7; x < 14; x++) set(x, y);
  m.set(10, 11, Bt); m.set(9, 12, Bt); m.set(10, 12, Bt);
  iblob(m, 19, 12, 2, A, 3);
  return m;
}
function floorMap(W, H) { return gridMap(W, H, 0); }
// drawGround variant with a custom precedence (used to preview 'pit' drawn above other land:
// --prefix pittop). Same logic as src/render/dualgrid.js drawGround.
import { GROUND_RENDER } from '../../src/data/ground.js';
function drawGroundRank(g, typeAt, W, H, rank, frame) {
  const t = [0, 0, 0, 0], water = new Set([RI('water_deep'), RI('water_shallow')]);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    t[0] = typeAt(i - 1, j - 1); t[1] = typeAt(i, j - 1); t[2] = typeAt(i - 1, j); t[3] = typeAt(i, j);
    const uniq = [...new Set(t)].sort((a, b) => rank(a) - rank(b));
    const dx = i * 16 - 8, dy = j * 16 - 8, h = hash2(i, j, 0x51ed);
    if (water.has(uniq[0])) {
      let first = true, land = 0;
      for (const T of uniq) { if (!water.has(T)) continue; const mask = first ? 15 : (t[0] === T ? 1 : 0) | (t[1] === T ? 2 : 0) | (t[2] === T ? 4 : 0) | (t[3] === T ? 8 : 0); S.draw(g, `g:${GROUND_RENDER[T]}:${mask}:${frame}`, dx, dy); first = false; }
      for (let k = 0; k < 4; k++) if (!water.has(t[k])) land |= 1 << k;
      if (land) S.draw(g, `g:shore:${land}:${frame}`, dx, dy);
    }
    uniq.forEach((T, k) => {
      if (water.has(T)) return;
      const mask = k === 0 ? 15 : (t[0] === T ? 1 : 0) | (t[1] === T ? 2 : 0) | (t[2] === T ? 4 : 0) | (t[3] === T ? 8 : 0);
      const pre = `g:${GROUND_RENDER[T]}:${mask}:`, n = S.count(pre);
      S.draw(g, pre + (n > 1 ? h % n : 0), dx, dy);
    });
  }
}

export default {
  tpair() {
    const [a, b] = (O.prefix || 'grass,dirt').split(',');
    const W = 24, H = 16;
    const m1 = pairMap(RI(a), RI(b), W, H), m2 = pairMap(RI(b), RI(a), W, H);
    const g = canvas(W * 16, H * 32);
    drawGround(g, S, (x, y) => m1.get(x, y), 0, 0, W - 1, H - 1, 0, 0, { waterFrame: O.frame || 0 });
    drawGround(g, S, (x, y) => m2.get(x, y), 0, 0, W - 1, H - 1, 0, H * 16, { waterFrame: O.frame || 0 });
    label(g, a + ' on ' + b, 2, 2); label(g, b + ' on ' + a, 2, H * 16 + 2);
  },
  tfield() {
    const types = (O.prefix || 'grass').split(',');
    const W = 12, H = 10;
    const g = canvas(W * 16 * types.length, H * 16);
    types.forEach((t, k) => {
      const m = gridMap(W, H, RI(t));
      drawGround(g, S, (x, y) => m.get(x, y), 0, 0, W - 1, H - 1, k * W * 16, 0, {});
      label(g, t, k * W * 16 + 2, 2);
    });
  },
  tshow() {
    const W = 44, H = 30;
    const m = gridMap(W, H, RI('grass'));
    // lake with shallow rim, sand beach on the south, mud on the west, a river flowing east
    iblob(m, 9, 9, 7, RI('water_shallow'), 2); iblob(m, 9, 9, 4, RI('water_deep'), 3);
    for (let x = 14; x < 30; x++) { const y = 9 + Math.round(Math.sin(x / 3) * 1.5); m.set(x, y, RI('water_shallow')); m.set(x, y + 1, RI('water_shallow')); }
    for (let x = 3; x < 15; x++) for (let y = 16; y < 18; y++) if (m.get(x, y) !== RI('water_shallow')) m.set(x, y, RI('sand'));
    for (let y = 5; y < 13; y++) { if (m.get(1, y) === RI('grass')) m.set(1, y, RI('mud')); if (m.get(2, y) === RI('grass')) m.set(2, y, RI('mud')); }
    // pits: a trench from the river (floods) and a lone hole in grass
    for (let x = 22; x < 27; x++) { m.set(x, 12, RI('pit')); m.set(x, 13, RI('pit')); }
    m.set(33, 4, RI('pit')); m.set(34, 4, RI('pit')); m.set(33, 5, RI('pit')); m.set(34, 5, RI('pit'));
    // patches of every land type
    const land = ['ice', 'tar', 'mud', 'rock_floor', 'gravel', 'asphalt', 'pavement', 'cracked_earth', 'sand', 'dirt', 'dead_soil', 'tilled', 'tilled_wet', 'moss', 'grass_dry', 'grass_lush', 'snow'];
    land.forEach((k, i) => { const cx = 3 + (i % 9) * 4.5 | 0, cy = 21 + Math.floor(i / 9) * 5; iblob(m, cx + 1, cy, 1.6, RI(k), i + 5); });
    // road through grass with pavement kerbs, dirt encroaching
    for (let x = 30; x < W; x++) { m.set(x, 14, RI('pavement')); m.set(x, 15, RI('asphalt')); m.set(x, 16, RI('asphalt')); m.set(x, 17, RI('pavement')); }
    iblob(m, 38, 16, 1.5, RI('dirt'), 9);
    // snowfield drifting over dirt, rock floor and ice
    iblob(m, 38, 6, 4, RI('snow'), 11); iblob(m, 40, 6, 1.5, RI('ice'), 12); m.set(35, 8, RI('rock_floor')); m.set(36, 8, RI('rock_floor'));
    const g = canvas(W * 16, H * 16);
    if (O.prefix === 'pittop') { const P = RI('pit'); drawGroundRank(g, (x, y) => m.get(x, y), W, H, (T) => (T === P ? 99 : T), O.frame || 0); }
    else drawGround(g, S, (x, y) => m.get(x, y), 0, 0, W - 1, H - 1, 0, 0, { waterFrame: O.frame || 0 });
    if (!O.nolabel) land.forEach((k, i) => { const cx = 3 + (i % 9) * 4.5 | 0, cy = 21 + Math.floor(i / 9) * 5; label(g, k, cx * 16 - 8, (cy + 2) * 16 + 2); });
  },
  tblocks() {
    const W = 30, H = 20;
    const gm = gridMap(W, H, RI('grass'));
    iblob(gm, 22, 14, 4, RI('sand'), 4); iblob(gm, 6, 15, 3, RI('dirt'), 5); iblob(gm, 26, 4, 3, RI('snow'), 6);
    const bm = gridMap(W, H, 0);
    for (let y = 1; y < 10; y++) for (let x = 1; x < 14; x++) { const d = Math.hypot(x - 7, (y - 5) * 1.3) + (hash2(x, y, 3) % 100) / 60; if (d < 5.5) bm.set(x, y, B.rock); }
    bm.set(4, 3, B.rock_iron); bm.set(5, 3, B.rock_iron); bm.set(5, 4, B.rock_iron); bm.set(9, 6, B.rock_copper); bm.set(10, 6, B.rock_copper); bm.set(6, 7, B.rock_coal); bm.set(7, 7, B.rock_coal); bm.set(10, 3, B.rock_relic); bm.set(9, 2, B.rock_relic);
    for (let y = 11; y < 15; y++) for (let x = 18; x < 25; x++) if ((x * 7 + y * 3) % 11 !== 0) bm.set(x, y, B.sandstone);
    for (let x = 15; x < 22; x++) { if (x !== 18) bm.set(x, 2, B.ruin_concrete); bm.set(x, 7, x % 3 ? B.ruin_brick : 0); }
    for (let y = 2; y < 8; y++) bm.set(15, y, B.ruin_concrete);
    bm.set(23, 3, B.ice_block); bm.set(24, 3, B.ice_block); bm.set(24, 4, B.ice_block); bm.set(27, 5, B.ice_block);
    // isolated singles + a 1-wide wall of each for masks
    const keys = ['rock', 'rock_iron', 'sandstone', 'ruin_concrete', 'ruin_brick', 'ice_block'];
    keys.forEach((k, i) => { bm.set(1 + i * 2, 13, B[k]); bm.set(1 + i * 2, 16, B[k]); bm.set(1 + i * 2, 17, B[k]); });
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawBlockAt(g, bm, x, y, 0, 0);
    // crack overlays on a few blocks
    [[2, 5, 0], [3, 5, 1], [4, 5, 2], [5, 5, 3], [16, 2, 2], [20, 12, 3]].forEach(([x, y, l]) => { if (bm.get(x, y)) S.draw(g, 'crack:' + l, x * 16, y * 16); });
  },
  tfloors() {
    const W = 30, H = 18;
    const gm = gridMap(W, H, RI('grass'));
    iblob(gm, 24, 12, 3, RI('dirt'), 8);
    const fm = floorMap(W, H);
    const F = Object.fromEntries(FLOORS.map((f) => [f.key, f.id]));
    // rooms of each interior floor (some painted), paths and roads
    const rooms = ['floor_wood', 'floor_parquet', 'floor_brick', 'floor_concrete', 'floor_metal', 'floor_carpet', 'floor_tile'];
    rooms.forEach((k, i) => { const x0 = 1 + (i % 4) * 7, y0 = 1 + Math.floor(i / 4) * 5; for (let y = y0; y < y0 + 3; y++) for (let x = x0; x < x0 + 5; x++) fm.set(x, y, F[k]); fm.set(x0 + 2, y0 + 3, F[k]); });
    for (let x = 0; x < W; x++) { fm.set(x, 12, F.road_asphalt); fm.set(x, 13, F.road_asphalt); }
    for (let y = 9; y < 18; y++) fm.set(9, y, F.path_dirt);
    for (let x = 14; x < 22; x++) fm.set(x, 15, F.path_gravel);
    for (let y = 14; y < 18; y++) { fm.set(25, y, F.road_brick); fm.set(26, y, F.road_brick); }
    fm.set(16, 16, F.path_gravel); fm.set(3, 16, F.path_dirt); fm.set(5, 16, F.path_gravel);
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    const byId = Object.fromEntries(FLOORS.map((f) => [f.id, f.key]));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const id = fm.get(x, y); if (!id) continue;
      const n = (fm.get(x, y - 1) === id ? 1 : 0) | (fm.get(x + 1, y) === id ? 2 : 0) | (fm.get(x, y + 1) === id ? 4 : 0) | (fm.get(x - 1, y) === id ? 8 : 0);
      const paint = x >= 1 && x < 6 && y === 3 ? 8 : x >= 8 && x < 13 && y === 2 ? 13 : y === 7 && x >= 15 && x < 20 ? 6 : 0;
      S.draw(g, `f:${byId[id]}:${n}`, x * 16, y * 16, false, paint);
    }
    FLOORS.forEach((f, i) => { S.draw(g, 'i:' + f.key, 4 + i * 20, H * 16 - 20); });
  },
  tores() {
    const W = 28, H = 9;
    const gm = gridMap(W, H, RI('grass'));
    const om = gridMap(W, H, 0);
    const ground = { iron: 'dirt', copper: 'gravel', coal: 'dead_soil', stone: 'rock_floor', oil: 'cracked_earth', relic: 'asphalt', sand: 'sand' };
    ORES.forEach((o, i) => {
      const cx = 2 + i * 4, cy = 4;
      iblob(gm, cx, cy, 2, RI(ground[o.key] || 'dirt'), i + 1);
      for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 1; x <= cx + 1; x++) if ((hash2(x, y, 5) % 5) || (x === cx && y === cy)) om.set(x, y, o.id);
    });
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    const byId = Object.fromEntries(ORES.map((o) => [o.id, o.key]));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const id = om.get(x, y); if (id) S.draw(g, `ore:${byId[id]}:${hash2(x, y, 9) % 3}`, x * 16, y * 16); }
    ORES.forEach((o, i) => label(g, o.key, (1 + i * 4) * 16, 8 * 16 - 4));
  },
};
