// Browser entry for the art preview tool. Options come from window.SHEET_OPTS.
import { buildArt, S } from '../src/art/index.js';
import * as chars from '../src/art/characters.js';
import { GROUND_RENDER, G, groundRenderType } from '../src/data/ground.js';
import { BLOCKS, B, BLOCK_BY_ID } from '../src/data/blocks.js';
import { OBJECTS } from '../src/data/objects.js';
import { STRUCTURES, footprint } from '../src/data/structures.js';
import { ITEMS } from '../src/data/items.js';
import { FLOORS } from '../src/data/floors.js';
import { drawGround, blockSpriteKey } from '../src/render/dualgrid.js';
import { hash2 } from '../src/util/rng.js';
import { O, RI, canvas, label, drawBlockAt, gridMap, blob } from './scene_util.js';
import terrainScenes from './scenes/terrain.js';
import structuresScenes from './scenes/structures.js';
import machinesScenes from './scenes/machines.js';
import itemsScenes from './scenes/items.js';
import objectsScenes from './scenes/objects.js';
import charactersScenes from './scenes/characters.js';

const info = buildArt();
console.log('[sheet] art built', JSON.stringify(info));

const scenes = {
  keys() {
    const keys = S.keys().filter((k) => !k.includes('|') && (O.prefix ? O.prefix.split(',').some((p) => k.startsWith(p)) : true)).sort();
    const cell = O.cell || 40, cols = O.cols || 16;
    const rows = Math.ceil(keys.length / cols);
    const g = canvas(cols * cell, rows * (cell + 10) + 4);
    g.fillStyle = O.bg || '#5c7a4a'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    keys.forEach((k, i) => {
      const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + 10);
      const e = S.get(k);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      S.draw(g, k, x + Math.floor((cell - e.w) / 2) + e.ax, y + Math.floor((cell - e.h) / 2) + e.ay);
      g.font = '6px monospace'; g.fillStyle = '#fff'; g.fillText(k.length > 14 ? k.slice(-14) : k, x + 1, y + cell + 7);
    });
  },
  ground() {
    const W = 60, H = 36;
    const m = gridMap(W, H, RI('grass'));
    // lake
    blob(m, 8, 8, 6, RI('water_shallow'), 2); blob(m, 8, 8, 4, RI('water_deep'), 3);
    for (let x = 14; x < 22; x++) m.set(x, 8, RI('pit')), m.set(x, 9, RI('pit')); m.set(14, 8, RI('water_shallow')); m.set(15, 8, RI('water_shallow'));
    // patches of each land type in a grid
    const land = GROUND_RENDER.filter((k) => !k.startsWith('water') && k !== 'grass');
    land.forEach((k, i) => { const cx = 26 + (i % 6) * 6, cy = 4 + Math.floor(i / 6) * 7; blob(m, cx, cy, 2.3, RI(k), i + 5); });
    // road
    for (let x = 0; x < W; x++) { m.set(x, 31, RI('asphalt')); m.set(x, 32, RI('asphalt')); m.set(x, 30, RI('pavement')); m.set(x, 33, RI('pavement')); }
    // tilled rows
    for (let y = 18; y < 24; y++) for (let x = 3; x < 12; x++) m.set(x, y, x % 3 === 2 ? RI('dirt') : RI(y < 21 ? 'tilled' : 'tilled_wet'));
    // snow field with ice
    blob(m, 18, 22, 5, RI('snow'), 9); blob(m, 18, 22, 2, RI('ice'), 10);
    // dry/lush grass mix
    blob(m, 6, 28, 3, RI('grass_dry'), 11); blob(m, 12, 27, 2.5, RI('grass_lush'), 12);
    const g = canvas(W * 16, H * 16);
    g.fillStyle = '#000'; g.fillRect(0, 0, W * 16, H * 16);
    drawGround(g, S, (x, y) => m.get(x, y), 0, 0, W - 1, H - 1, 0, 0, { waterFrame: O.frame || 0 });
    land.forEach((k, i) => { const cx = 26 + (i % 6) * 6, cy = 4 + Math.floor(i / 6) * 7; label(g, k, cx * 16 - 16, (cy + 3) * 16); });
  },
  blocks() {
    const W = 48, H = 30;
    const gm = gridMap(W, H, RI('grass'));
    blob(gm, 30, 22, 6, RI('snow'), 4); blob(gm, 10, 22, 6, RI('dirt'), 5);
    const bm = gridMap(W, H, 0);
    // rock mass with veins
    for (let y = 2; y < 12; y++) for (let x = 2; x < 16; x++) { const d = Math.hypot(x - 9, (y - 7) * 1.3) + (hash2(x, y, 3) % 100) / 60; if (d < 6) bm.set(x, y, B.rock); }
    bm.set(6, 5, B.rock_iron); bm.set(7, 5, B.rock_iron); bm.set(10, 8, B.rock_copper); bm.set(11, 8, B.rock_copper); bm.set(8, 9, B.rock_coal); bm.set(12, 5, B.rock_relic);
    for (let y = 3; y < 8; y++) for (let x = 18; x < 22; x++) if ((x + y) % 5) bm.set(x, y, B.sandstone);
    // ruins
    for (let x = 24; x < 34; x++) { if (x !== 28) bm.set(x, 2, B.ruin_concrete); if (x % 3) bm.set(x, 10, B.ruin_brick); }
    for (let y = 2; y < 11; y++) { bm.set(24, y, B.ruin_concrete); if (y !== 6) bm.set(33, y, B.ruin_brick); }
    // built room
    const walls = [B.wall_wood, B.wall_brick, B.wall_metal, B.wall_concrete];
    walls.forEach((w, k) => { const x0 = 2 + k * 11, y0 = 15; for (let x = x0; x < x0 + 8; x++) { bm.set(x, y0, w); bm.set(x, y0 + 5, w); } for (let y = y0; y <= y0 + 5; y++) { bm.set(x0, y, w); bm.set(x0 + 7, y, w); } bm.set(x0 + 3, y0 + 5, k < 2 ? B.door_wood : B.door_metal); bm.set(x0 + 7, y0 + 2, k < 2 ? B.door_wood : B.door_metal); bm.set(x0 + 5, y0, B.window); });
    for (let x = 2; x < 20; x++) bm.set(x, 24, x === 9 ? B.gate_wood : B.fence_wood);
    for (let x = 22; x < 34; x++) bm.set(x, 24, B.fence_metal);
    for (let x = 2; x < 10; x++) bm.set(x, 27, B.sandbags);
    for (let x = 12; x < 20; x++) bm.set(x, 27, B.hedge);
    for (let y = 21; y < 25; y++) for (let x = 36; x < 40; x++) bm.set(x, y, B.ice_block);
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawBlockAt(g, bm, x, y, 0, 0);
  },
  objects() {
    const list = [];
    for (const o of OBJECTS) {
      if (o.crop) { for (let s = 0; s < (o.crop.stages || 5); s++) list.push([`o:${o.key}:${s}`, o.key + s]); continue; }
      const n = Math.max(1, S.count(`o:${o.key}:`));
      for (let v = 0; v < Math.min(n, 4); v++) list.push([`o:${o.key}:${v}`, o.key + (n > 1 ? ':' + v : '')]);
      for (const vv of o.variants || []) list.push([`o:${o.key}:${vv}`, o.key + ':' + vv]);
    }
    const cols = 14, cw = 3, ch = 4;
    const W = cols * cw, H = Math.ceil(list.length / cols) * ch + 1;
    const gm = gridMap(W, H, RI('grass'));
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    list.forEach(([k, name], i) => { const tx = (i % cols) * cw + 1, ty = Math.floor(i / cols) * ch + 2; S.draw(g, k, tx * 16 + 8, ty * 16 + 16); });
    list.forEach(([k, name], i) => { const tx = (i % cols) * cw + 1, ty = Math.floor(i / cols) * ch + 2; label(g, name, tx * 16 - 12, ty * 16 + 18); });
  },
  structures() {
    const list = [];
    for (const s of STRUCTURES) {
      const rots = s.rotates ? [0, 1, 2, 3] : [0];
      for (const r of rots) list.push([s, r]);
    }
    let x = 1, y = 2, rowH = 0; const placed = []; const W = 64;
    for (const [s, r] of list) {
      const [w, h] = footprint(s, r);
      if (x + w + 1 > W) { x = 1; y += rowH + 3; rowH = 0; }
      placed.push([s, r, x, y]); x += w + 2; rowH = Math.max(rowH, h + Math.ceil((s.art.top || 0) / 16));
    }
    const H = y + rowH + 3;
    const gm = gridMap(W, H, RI('grass'));
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    const fr = O.frame || 0;
    for (const [s, r, tx, ty] of placed) {
      const [w, h] = footprint(s, r);
      const fk = s.kind === 'belt' ? `s:${s.key}:${r}:s:${fr % 8}` : `s:${s.key}:${r}:${Math.min(fr, (s.art.frames || 1) - 1)}`;
      S.draw(g, fk, tx * 16, ty * 16, false, (tx + ty) % 4 === 0 ? 7 : 0);
    }
    for (const [s, r, tx, ty] of placed) { const [w, h] = footprint(s, r); label(g, s.key + (s.rotates ? ' r' + r : ''), tx * 16, (ty + h) * 16 + 1); }
  },
  belts() {
    const W = 20, H = 14;
    const gm = gridMap(W, H, RI('grass'));
    const g = canvas(W * 16, H * 16);
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    const fr = O.frame || 0;
    // a rectangular loop (clockwise) using curves, plus a straight line of fast belts
    const loop = [];
    for (let x = 2; x < 10; x++) loop.push([x, 2, 0]);
    for (let y = 2; y < 8; y++) loop.push([10, y, 1]);
    for (let x = 10; x > 2; x--) loop.push([x, 8, 2]);
    for (let y = 8; y > 2; y--) loop.push([2, y, 3]);
    const at = new Map(loop.map(([x, y, r]) => [x + ',' + y, r]));
    for (const [x, y, r] of loop) {
      // input direction: from the tile behind; a curve if the feeding belt comes from a side
      const back = [[-1, 0], [0, -1], [1, 0], [0, 1]][r];
      const behind = at.get((x + back[0]) + ',' + (y + back[1]));
      let shape = 's';
      if (behind === undefined) {
        const left = [[0, -1], [1, 0], [0, 1], [-1, 0]][r], right = [[0, 1], [-1, 0], [0, -1], [1, 0]][r];
        if (at.get((x + left[0]) + ',' + (y + left[1])) === (r + 1) % 4) shape = 'l';
        else if (at.get((x + right[0]) + ',' + (y + right[1])) === (r + 3) % 4) shape = 'r';
      }
      S.draw(g, `s:conveyor:${r}:${shape}:${fr % 8}`, x * 16, y * 16);
    }
    for (let x = 12; x < 19; x++) S.draw(g, `s:conveyor_fast:0:s:${fr % 8}`, x * 16, 11 * 16);
    for (let y = 2; y < 10; y++) S.draw(g, `s:conveyor:1:s:${fr % 8}`, 15 * 16, y * 16);
  },
  chars() {
    const g = canvas(640, 520);
    g.fillStyle = '#5c7a4a'; g.fillRect(0, 0, 640, 520);
    if (!chars.characterSprite) { label(g, 'characters.js has no characterSprite()', 10, 10); return; }
    const specs = [chars.DEFAULT_SPEC];
    let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 7; i++) specs.push(chars.randomSpec ? chars.randomSpec(rnd) : chars.DEFAULT_SPEC);
    const dirs = ['down', 'up', 'left', 'right'];
    specs.forEach((sp, si) => {
      dirs.forEach((d, di) => {
        const anims = [['idle', 2], ['walk', 4], ['use', 3]];
        let fx = 0;
        anims.forEach(([a, n]) => { for (let f = 0; f < n; f++) { S.draw(g, chars.characterSprite(sp, d, a, f), 12 + (di * 9 + fx) * 17 / 1, 30 + si * 60 + 0); fx++; } });
      });
    });
    let y = 520 - 70; let x = 10;
    for (const k of S.keys().filter((k) => k.startsWith('m:') && k.endsWith(':0') && k.includes(':down:') && !k.includes('|'))) {
      S.draw(g, k, x + S.get(k).ax, y + S.get(k).ay); label(g, k.split(':')[1], x, y + 32); x += 40; if (x > 600) { x = 10; y += 44; }
    }
  },
  items() {
    const its = ITEMS.filter((i) => !O.prefix || i.id.startsWith(O.prefix));
    const cols = 12, cw = 52, ch = 34;
    const g = canvas(cols * cw, Math.ceil(its.length / cols) * ch + 4);
    g.fillStyle = '#2a2030'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    its.forEach((it, i) => {
      const x = (i % cols) * cw + 2, y = Math.floor(i / cols) * ch + 2;
      g.fillStyle = '#3d2c36'; g.fillRect(x, y, 18, 18);
      S.draw(g, 'i:' + it.id, x + 1, y + 1);
      S.draw(g, 'im:' + it.id, x + 22, y + 5);
      g.font = '6px monospace'; g.fillStyle = '#ddd'; g.fillText(it.id.slice(0, 13), x, y + 26);
    });
  },
};
Object.assign(scenes, terrainScenes, structuresScenes, machinesScenes, itemsScenes, objectsScenes, charactersScenes);
try { (scenes[O.scene] || scenes.keys)(); } catch (e) { console.error('[sheet] scene error', e && e.stack || e); }
window.__sheetDone = true;
