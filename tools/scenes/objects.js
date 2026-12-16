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

export default {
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
