// Extra preview scenes owned by the objects art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
//   gallery  every o: key (filter with --prefix o:tree) on ground, 3x4 tiles per object
//   biomes   small dioramas per biome
//   crops    all crops at all stages in tilled rows
//   ui       every ui: icon on a dark panel with names
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import { OBJECTS } from '../../src/data/objects.js';
import { hash2 } from '../../src/util/rng.js';

// Fallback flat ground (used when the terrain module has no sprite for a type yet).
const FALLBACK = {
  grass: ['#4f8f3f', '#447f38', '#5a9a44'], grass_lush: ['#3f8a3c', '#2f6b3a', '#4f9a44'], grass_dry: ['#8a8a4a', '#7a7a40', '#9a9a58'],
  dirt: ['#7c5436', '#6c4830', '#8a603e'], sand: ['#e6bf7d', '#cf9a57', '#f0d090'], snow: ['#e9f0f7', '#c9d6e6', '#ffffff'],
  dead_soil: ['#64554e', '#574a44', '#706058'], asphalt: ['#4b5361', '#424956', '#565f6e'], pavement: ['#8e8a86', '#807c78', '#9c9894'],
  cracked_earth: ['#b88a58', '#a87a4a', '#c89a68'], tilled: ['#613a22', '#4e2e1b', '#71462a'], tilled_wet: ['#3d2418', '#33201a', '#4a2c1e'],
  moss: ['#2f6b3a', '#285e33', '#3a7a42'], gravel: ['#8e8282', '#7a6e6e', '#a29696'], tar: ['#241a22', '#1a1218', '#2e2430'],
  water_shallow: ['#3a7ea0', '#22577f', '#67aec2'], mud: ['#5a3a2a', '#4a3022', '#6a4632'], ice: ['#a8dde0', '#8ac8d0', '#c8f0f0'],
  rock_floor: ['#6d7787', '#5e6878', '#7c8696'],
};
function ground(g, m, W, H) {
  const has = S.has('g:grass:15:0') && S.has('g:dirt:15:0');
  if (has) { drawGround(g, S, (x, y) => m.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {}); return; }
  const names = {};
  for (const k of Object.keys(FALLBACK)) names[RI(k)] = k;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = FALLBACK[names[m.get(x, y)]] || FALLBACK.grass;
    g.fillStyle = f[0]; g.fillRect(x * 16, y * 16, 16, 16);
    for (let k = 0; k < 18; k++) {
      const h = hash2(x * 31 + k, y * 17 + k, 77);
      g.fillStyle = f[1 + (h & 1)];
      g.fillRect(x * 16 + (h >>> 3) % 16, y * 16 + (h >>> 9) % 16, (h >>> 15) % 3 === 0 ? 2 : 1, 1);
    }
  }
}
function drawObj(g, key, tx, ty) { S.draw(g, key, tx * 16 + 8, ty * 16 + 16); }

function objectList(prefix) {
  const keys = S.keys().filter((k) => k.startsWith('o:') && !k.includes('|') && (!prefix || prefix.split(',').some((p) => k.startsWith(p))));
  // keep data order
  const order = new Map(OBJECTS.map((o, i) => [o.key, i]));
  keys.sort((a, b) => {
    const ka = a.split(':')[1], kb = b.split(':')[1];
    const d = (order.get(ka) ?? 999) - (order.get(kb) ?? 999);
    if (d) return d;
    const va = a.split(':')[2], vb = b.split(':')[2];
    const na = /^\d+$/.test(va), nb = /^\d+$/.test(vb);
    if (na && nb) return Number(va) - Number(vb);
    if (na !== nb) return na ? -1 : 1;
    return va < vb ? -1 : 1;
  });
  return keys;
}

// Every key the engine needs (DESIGN.md 4.3 + data/objects.js); logged by the 'coverage' scene.
const NUMBERED = { tree_oak: 3, tree_pine: 3, tree_dead: 3, tree_birch: 3, tree_fruit: 3, bush: 3, berry_bush: 2, rock_small: 3, rubble: 3, scrap_heap: 3, tall_grass: 3, reeds: 3, mushroom: 3, dead_bush: 3, bones: 3, barrel: 3, tires: 2, spineweed: 3, sapling: 4, flowers: 4, sign_old: 3, wreck_car_l: 2, cactus: 2, glowcap: 2 };
const STATES = { tree_fruit: ['picked'], berry_bush: ['picked'], crate_loot: ['opened'], cabinet_loot: ['opened'], vending: ['opened'], fridge_loot: ['opened'], cache_buried: ['opened'], terminal_old: ['off'], streetlight: ['off'], glowcap: ['off'], lore_cache: ['off'] };
export function expectedObjectKeys() {
  const keys = [];
  for (const o of OBJECTS) {
    if (o.crop) { for (let s = 0; s < 5; s++) keys.push(`o:${o.key}:${s}`); continue; }
    const n = NUMBERED[o.key] || 1;
    for (let v = 0; v < n; v++) keys.push(`o:${o.key}:${v}`);
    for (const vv of o.variants || []) keys.push(`o:${o.key}:${vv}`);
    for (const st of STATES[o.key] || []) keys.push(`o:${o.key}:${st}`);
  }
  return keys;
}
export default {
  coverage() {
    canvas(8, 8);
    const want = expectedObjectKeys();
    const miss = want.filter((k) => !S.has(k));
    const anchors = want.filter((k) => S.has(k)).map((k) => { const e = S.get(k); return `${k} ${e.w}x${e.h}@${e.ax},${e.ay}`; });
    console.log(`[coverage] objects: ${want.length - miss.length}/${want.length} present; ui: ${S.keys().filter((k) => k.startsWith('ui:')).length}`);
    if (miss.length) console.log('[coverage] MISSING ' + miss.join(' '));
    if (O.prefix === 'sizes') console.log(anchors.join('\n'));
    if (O.prefix && O.prefix.startsWith('dump:')) { // ASCII dump of one sprite: # ink, letters by brightness
      const k = O.prefix.slice(5), e = S.get(k), c = document.createElement('canvas'); c.width = e.w; c.height = e.h;
      const x = c.getContext('2d'); x.drawImage(e.img, e.sx, e.sy, e.w, e.h, 0, 0, e.w, e.h);
      const d = x.getImageData(0, 0, e.w, e.h).data, rows = [];
      for (let j = 0; j < e.h; j++) { let r = ''; for (let i = 0; i < e.w; i++) { const o = (j * e.w + i) * 4; const a = d[o + 3], l = (d[o] + d[o + 1] + d[o + 2]) / 3; r += a < 100 ? '.' : l < 45 ? '#' : ' -=+*%@'[Math.min(6, Math.floor(l / 37))]; } rows.push(r); }
      console.log(k + '\n' + rows.join('\n'));
    }
  },
  crops() {
    const crops = OBJECTS.filter((o) => o.crop);
    const W = 12, H = crops.length * 2 + 2;
    const m = gridMap(W, H, RI('grass'));
    crops.forEach((o, i) => { for (let x = 1; x < 11; x++) m.set(x, i * 2 + 2, RI(i % 2 ? 'tilled_wet' : 'tilled')); });
    const g = canvas(W * 16, H * 16);
    ground(g, m, W, H);
    crops.forEach((o, i) => { for (let s = 0; s < 5; s++) drawObj(g, `o:${o.key}:${s}`, 1 + s * 2, i * 2 + 2); });
    crops.forEach((o, i) => label(g, o.key.slice(5), 1, (i * 2 + 2) * 16 + 17));
  },
  biomes() {
    // small dioramas: [ground, objects as [key, tx, ty]] laid out in a 3x2 grid of 10x8-tile panels
    const P = [
      ['grass', [['o:tree_oak:0', 2, 2], ['o:tree_oak:1', 7, 3], ['o:tree_fruit:1', 4, 5], ['o:berry_bush:0', 1, 6], ['o:flowers:0', 3, 3], ['o:flowers:2', 6, 6], ['o:tall_grass:0', 8, 6], ['o:tall_grass:1', 2, 7], ['o:bush:1', 8, 1], ['o:flowers:1', 5, 2], ['o:rock_small:0', 6, 4], ['o:mushroom:0', 3, 6], ['o:tree_birch:1', 5, 1]]],
      ['asphalt', [['o:wreck_car_l:0', 1, 3], ['o:wreck_car_r:0', 2, 3], ['o:streetlight:0', 5, 2], ['o:vending:0', 7, 2], ['o:rubble:0', 4, 5], ['o:wreck_car_l:1', 6, 6], ['o:sign_old:1', 1, 6], ['o:pillar:0', 8, 5], ['o:tall_grass:2', 3, 7], ['o:robot_wreck:0', 2, 1], ['o:terminal_old:0', 9, 7], ['o:barrel:1', 4, 3]]],
      ['grass', [['o:fridge_loot:0', 2, 2], ['o:crate_loot:0', 3, 2], ['o:tree_fruit:0', 6, 2], ['o:cabinet_loot:0', 1, 5], ['o:sign_old:2', 8, 5], ['o:flowers:3', 4, 5], ['o:bush:0', 5, 6], ['o:tires:1', 7, 7], ['o:crop_tomato:4', 2, 7], ['o:crop_corn:4', 3, 7], ['o:lore_cache:0', 6, 5], ['o:tall_grass:0', 8, 2]]],
      ['dead_soil', [['o:tree_dead:0', 2, 2], ['o:tree_dead:1', 6, 2], ['o:tree_dead:2', 4, 5], ['o:glowcap:0', 3, 3], ['o:glowcap:1', 7, 6], ['o:glowcap:2', 1, 6], ['o:mushroom:2', 5, 7], ['o:dead_bush:0', 8, 4], ['o:bones:0', 6, 4], ['o:rock_small:1', 1, 4], ['o:tree_dead:0', 8, 7]]],
      ['sand', [['o:cactus:0', 2, 2], ['o:cactus:1', 7, 3], ['o:spineweed:0', 4, 4], ['o:spineweed:1', 8, 6], ['o:scrap_heap:0', 1, 5], ['o:barrel:0', 5, 2], ['o:barrel:2', 6, 2], ['o:tires:0', 3, 7], ['o:dead_bush:1', 6, 6], ['o:bones:1', 2, 7], ['o:rock_small:red', 8, 1], ['o:cache_buried:0', 5, 6], ['o:robot_wreck:1', 7, 7]]],
      ['snow', [['o:tree_pine:snow', 2, 2], ['o:tree_pine:0', 6, 2], ['o:tree_pine:1', 4, 5], ['o:tree_dead:snow', 8, 4], ['o:bush:snow', 1, 6], ['o:rock_small:snow', 6, 6], ['o:tall_grass:snow', 3, 3], ['o:tree_pine:2', 8, 7], ['o:tall_grass:snow', 5, 7]]],
    ];
    const PW = 10, PH = 8, W = PW * 3, H = PH * 2;
    const m = gridMap(W, H, RI('grass'));
    P.forEach(([gk], i) => { const ox = (i % 3) * PW, oy = Math.floor(i / 3) * PH; for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) m.set(ox + x, oy + y, RI(gk)); });
    const g = canvas(W * 16, H * 16);
    ground(g, m, W, H);
    const all = [];
    P.forEach(([, objs], i) => { const ox = (i % 3) * PW, oy = Math.floor(i / 3) * PH; for (const [k, x, y] of objs) all.push([k, ox + x, oy + y]); });
    all.sort((a, b) => a[2] - b[2]);
    for (const [k, x, y] of all) drawObj(g, k, x, y);
  },
  ui() {
    const keys = S.keys().filter((k) => k.startsWith('ui:') && !k.includes('|'));
    const cols = O.cols || 10, cw = 64, ch = 46;
    const g = canvas(cols * cw + 8, Math.ceil(keys.length / cols) * ch + 8);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    keys.forEach((k, i) => {
      const x = 4 + (i % cols) * cw, y = 4 + Math.floor(i / cols) * ch;
      const e = S.get(k);
      g.drawImage(e.img, e.sx, e.sy, e.w, e.h, x + 16, y, 32, 32);
      g.drawImage(e.img, e.sx, e.sy, e.w, e.h, x, y + 8, 16, 16);
      g.font = '7px monospace'; g.fillStyle = '#c8bcc0'; g.textBaseline = 'top'; g.fillText(k.slice(3, 15), x, y + 35);
    });
  },
  gallery() {
    const list = objectList(O.prefix);
    const cols = O.cols || 12, cw = 3, ch = 4;
    const W = cols * cw, H = Math.ceil(list.length / cols) * ch + 1;
    const m = gridMap(W, H, RI(O.ground || 'grass'));
    const g = canvas(W * 16, H * 16);
    ground(g, m, W, H);
    list.forEach((k, i) => { const tx = (i % cols) * cw + 1, ty = Math.floor(i / cols) * ch + 2; drawObj(g, k, tx, ty); });
    list.forEach((k, i) => { const tx = (i % cols) * cw + 1, ty = Math.floor(i / cols) * ch + 2; label(g, k.slice(2), tx * 16 - 14, ty * 16 + 18); });
  },
};
