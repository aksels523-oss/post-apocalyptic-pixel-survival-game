// Extra preview scenes owned by the machines art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import { hash2 } from '../../src/util/rng.js';
import { STRUCTURES } from '../../src/data/structures.js';

// Ground: real terrain if the terrain module registered it, else a flat stand-in.
function ground(g, W, H, kind = 'grass', ox = 0, oy = 0) {
  const real = S.has(`g:${kind}:15:0`);
  if (real) {
    const gm = gridMap(W, H, RI(kind));
    drawGround(g, S, (x, y) => gm.get(x, y), 0, 0, W - 1, H - 1, ox, oy, {});
    return;
  }
  const pal = { grass: ['#4f8f3f', '#447f38', '#5c9a45'], dirt: ['#7c5436', '#6e4a30', '#8a5e3c'], gravel: ['#8e8282', '#7f7474', '#9c9090'], concrete: ['#a39a94', '#958c86', '#b0a8a2'] }[kind] || ['#4f8f3f', '#447f38', '#5c9a45'];
  for (let y = 0; y < H * 16; y++) for (let x = 0; x < W * 16; x++) {
    const h = hash2(x, y, 9) % 100;
    g.fillStyle = h < 8 ? pal[1] : h < 14 ? pal[2] : pal[0];
    g.fillRect(ox + x, oy + y, 1, 1);
  }
}

// Belt layout helper: list of [x,y,rot]; shapes chosen like the engine/belts scene.
function beltShapes(list) {
  const at = new Map(list.map(([x, y, r]) => [x + ',' + y, r]));
  return list.map(([x, y, r]) => {
    const back = [[-1, 0], [0, -1], [1, 0], [0, 1]][r];
    let shape = 's';
    if (at.get((x + back[0]) + ',' + (y + back[1])) === undefined) {
      const left = [[0, -1], [1, 0], [0, 1], [-1, 0]][r], right = [[0, 1], [-1, 0], [0, -1], [1, 0]][r];
      if (at.get((x + left[0]) + ',' + (y + left[1])) === (r + 1) % 4) shape = 'l';
      else if (at.get((x + right[0]) + ',' + (y + right[1])) === (r + 3) % 4) shape = 'r';
    }
    return [x, y, r, shape];
  });
}
function rectLoop(x0, y0, x1, y1, cw) {
  const L = [];
  if (cw) {
    for (let x = x0; x < x1; x++) L.push([x, y0, 0]);
    for (let y = y0; y < y1; y++) L.push([x1, y, 1]);
    for (let x = x1; x > x0; x--) L.push([x, y1, 2]);
    for (let y = y1; y > y0; y--) L.push([x0, y, 3]);
  } else {
    for (let y = y0; y < y1; y++) L.push([x0, y, 1]);
    for (let x = x0; x < x1; x++) L.push([x, y1, 0]);
    for (let y = y1; y > y0; y--) L.push([x1, y, 3]);
    for (let x = x1; x > x0; x--) L.push([x, y0, 2]);
  }
  return L;
}
function drawBelts(g, key, list, fr, ox = 0, oy = 0) {
  for (const [x, y, r, sh] of beltShapes(list)) S.draw(g, `s:${key}:${r}:${sh}:${fr % 8}`, ox + x * 16, oy + y * 16);
}

export default {
  // Logs every missing s:key:rot:frame / i:key for logistics, production, power (except research_terminal).
  mcoverage() {
    canvas(16, 16);
    const miss = [];
    let n = 0;
    for (const st of STRUCTURES) {
      if (!['logistics', 'production', 'power'].includes(st.cat) || st.key === 'research_terminal') continue;
      for (let r = 0; r < (st.rotates ? 4 : 1); r++) for (let f = 0; f < (st.art.frames || 1); f++) { n++; if (!S.has(`s:${st.key}:${r}:${f}`)) miss.push(`s:${st.key}:${r}:${f}`); }
      if (!S.has('i:' + st.key)) miss.push('i:' + st.key);
    }
    console.log('[coverage] checked', n, 'sprite keys; missing:', miss.length ? miss.join(' ') : 'none');
  },
  // Belt test bench: CW + CCW loops for both belt tiers, S-bends, all straight directions.
  beltlab() {
    const W = 26, H = 16;
    const g = canvas(W * 16, H * 16);
    ground(g, W, H);
    const fr = O.frame || 0;
    drawBelts(g, 'conveyor', rectLoop(1, 1, 6, 5, true), fr);
    drawBelts(g, 'conveyor', rectLoop(8, 1, 12, 5, false), fr);
    drawBelts(g, 'conveyor_fast', rectLoop(14, 1, 19, 5, true), fr);
    drawBelts(g, 'conveyor_fast', rectLoop(21, 1, 24, 5, false), fr);
    // S-bend / zigzag lines
    const zig = [[1, 8, 0], [2, 8, 0], [3, 8, 1], [3, 9, 1], [3, 10, 0], [4, 10, 0], [5, 10, 3], [5, 9, 3], [5, 8, 0], [6, 8, 0], [7, 8, 1], [7, 9, 1], [7, 10, 1], [7, 11, 2], [6, 11, 2], [5, 11, 2]];
    drawBelts(g, 'conveyor', zig, fr);
    drawBelts(g, 'conveyor_fast', zig.map(([x, y, r]) => [x + 9, y, r]), fr);
    // parallel straights, all 4 directions
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
      const r = i, x = 19 + k, y = 8 + i;
      S.draw(g, `s:conveyor:${r}:s:${fr % 8}`, x * 16, y * 16);
    }
    for (let k = 0; k < 6; k++) S.draw(g, `s:conveyor:1:s:${fr % 8}`, 24 * 16, (8 + k) * 16), S.draw(g, `s:conveyor_fast:3:s:${fr % 8}`, 25 * 16, (8 + k) * 16);
    for (let k = 0; k < 8; k++) S.draw(g, `s:conveyor_fast:2:s:${fr % 8}`, (1 + k) * 16, 13 * 16), S.draw(g, `s:conveyor:0:s:${fr % 8}`, (10 + k) * 16, 13 * 16);
  },
  // Individual belt tiles: rows = tier x shape (rot from --frame's high bits: use O.prefix as rot), cols = frames.
  belttiles() {
    const rot = Number(O.prefix || 0) || 0;
    const g = canvas(8 * 18 + 2, 6 * 18 + 2);
    g.fillStyle = '#4f8f3f'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    ['conveyor', 'conveyor_fast'].forEach((k, ki) => ['s', 'l', 'r'].forEach((sh, si) => {
      for (let f = 0; f < 8; f++) S.draw(g, `s:${k}:${rot}:${sh}:${f}`, 2 + f * 18, 2 + (ki * 3 + si) * 18);
    }));
  },
  // Logistics pieces: splitters/sorters (4 rots, frame from --frame), tunnels in/out, junction, arms (rot x frame).
  logi() {
    const W = 22, H = 13, fr = O.frame || 0;
    const g = canvas(W * 16, H * 16);
    ground(g, W, H);
    for (let r = 0; r < 4; r++) {
      S.draw(g, `s:splitter:${r}:${fr % 4}`, (1 + r * 2) * 16, 2 * 16);
      S.draw(g, `s:filter_splitter:${r}:${fr % 4}`, (1 + r * 2) * 16, 4 * 16);
      S.draw(g, `s:belt_tunnel:${r}:0`, (10 + r * 2) * 16, 2 * 16);
      S.draw(g, `s:belt_tunnel:${r}:1`, (10 + r * 2) * 16, 4 * 16);
      for (let f = 0; f < 4; f++) for (const [k, ki] of [['arm', 0], ['arm_fast', 1], ['filter_arm', 2]]) {
        S.draw(g, `s:${k}:${r}:${f}`, (1 + f * 2 + ki * 7) * 16 - (ki ? 0 : 0), (7 + r * 1.5) * 16 | 0);
      }
    }
    // junction with crossing belts
    for (let x = 17; x < 21; x++) if (x !== 19) S.draw(g, `s:conveyor:0:s:${fr % 8}`, x * 16, 3 * 16);
    for (let y = 1; y < 6; y++) if (y !== 3) S.draw(g, `s:conveyor:1:s:${fr % 8}`, 19 * 16, y * 16);
    S.draw(g, 's:junction:0:0', 19 * 16, 3 * 16);
  },
  // Production + power machines at --frame N (rotating ones in all 4 rotations).
  prod() {
    const W = 27, H = 17, fr = O.frame || 0;
    const g = canvas(W * 16, H * 16);
    ground(g, W, H);
    const fixed = ['smelter', 'electric_smelter', 'fabricator', 'fabricator_mk2', 'mixer', 'auto_kitchen', 'bio_reactor'];
    fixed.forEach((k, i) => S.draw(g, `s:${k}:0:${fr % 4}`, (1 + i * 3) * 16, 2 * 16));
    S.draw(g, `s:refinery:0:${fr % 4}`, 22 * 16, 2 * 16);
    for (let r = 0; r < 4; r++) {
      S.draw(g, `s:burner_drill:${r}:${fr % 4}`, (1 + r * 3) * 16, 7 * 16);
      S.draw(g, `s:electric_drill:${r}:${fr % 4}`, (14 + r * 3) * 16, 7 * 16);
      S.draw(g, `s:pumpjack:${r}:${fr % 6}`, (1 + r * 3) * 16, 12 * 16);
    }
    const pw = [['burner_generator', 4], ['solar_panel', 1], ['battery_bank', 1]];
    pw.forEach(([k, n], i) => S.has(`s:${k}:0:0`) && S.draw(g, `s:${k}:0:${fr % n}`, (14 + i * 3) * 16, 12 * 16));
    if (S.has('s:wind_turbine:0:0')) S.draw(g, `s:wind_turbine:0:${fr % 4}`, 23 * 16, 13 * 16);
    if (S.has('s:power_pole:0:0')) S.draw(g, 's:power_pole:0:0', 24 * 16, 13 * 16), S.draw(g, 's:power_tower:0:0', 25 * 16, 13 * 16);
  },
  // One small loop of each tier for all 8 frames side by side (check motion + seams).
  beltframes() {
    const W = 8 * 5 + 1, H = 9;
    const g = canvas(W * 16, H * 16);
    ground(g, W, H);
    for (let f = 0; f < 8; f++) {
      drawBelts(g, 'conveyor', rectLoop(1, 1, 3, 3, true), f, f * 80, 0);
      drawBelts(g, 'conveyor_fast', rectLoop(1, 5, 3, 7, false), f, f * 80, 0);
      label(g, 'f' + f, f * 80 + 18, 1);
    }
  },
};
