// World map preview (pure Node, no browser): renders generated chunks to PNG using registry colours.
//   node tools/mapview.mjs [--seed 12345] [--mode all|terrain|biome|close] [--cx 0 --cy 0] [--size 1024]
//                          [--scale 1] [--out out/worldgen-x.png]
//   --mode all (default): overview + biome overlay (size x size tiles) and 192x192 close-ups at 4 px/tile
//   of the spawn, the start city's centre and suburbs, the nearest camp, raider camp and lake.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createWorldgen } from '../src/world/worldgen.js';
import { Chunk } from '../src/world/chunk.js';
import { GROUND_BY_ID } from '../src/data/ground.js';
import { BLOCK_BY_ID } from '../src/data/blocks.js';
import { OBJ_BY_ID } from '../src/data/objects.js';
import { FLOOR_BY_ID } from '../src/data/floors.js';
import { ORE_BY_ID } from '../src/data/ores.js';
import { BIOMES } from '../src/data/biomes.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return a; }, []));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const seed = Number(args.seed ?? 12345);
const wg = createWorldgen(seed);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const GC = [], BC = [], OC = [], FC = [], RC = [];
for (const g of GROUND_BY_ID) if (g) GC[g.id] = hex(g.color);
for (const b of BLOCK_BY_ID) if (b) BC[b.id] = hex(b.color);
for (const o of OBJ_BY_ID) if (o) OC[o.id] = hex(o.color);
for (const f of FLOOR_BY_ID) if (f) FC[f.id] = hex(f.color);
for (const o of ORE_BY_ID) if (o) RC[o.id] = hex(o.color);
const BIO = BIOMES.map((b) => hex(b.color));
const GRASS = [hex('#9c9a52'), hex('#8c9a4a'), hex('#4f8f3f'), hex('#2f7a35')];
const POI_C = { camp: [255, 230, 60], raider: [230, 40, 40], cache: [255, 150, 40], lore: [70, 230, 255], terminal: [200, 80, 255], ruin: [255, 255, 255], lake: [60, 140, 255] };

// chunk cache for the current render
const chunks = new Map(), pois = [];
function chunkAt(cx, cy) {
  const k = cx + ',' + cy;
  let c = chunks.get(k);
  if (!c) { c = new Chunk(cx, cy); const r = wg.generateChunk(c); c.res = r; pois.push(...r.pois); chunks.set(k, c); }
  return c;
}
function tileColor(x, y, mode, detail) {
  const c = chunkAt(x >> 5, y >> 5), i = (y & 31) * 32 + (x & 31);
  const g = c.ground[i];
  let col = g === 1 ? GRASS[c.life[i]] : GC[g] || [255, 0, 255];
  if (c.ore[i]) col = mix(col, RC[c.ore[i]], 0.7);
  if (c.floor[i]) col = FC[c.floor[i]];
  if (c.obj[i] && !detail) col = mix(col, OC[c.obj[i]], 0.85);
  if (c.block[i]) col = BC[c.block[i]];
  if (mode === 'biome') col = mix(col, BIO[c.biome[i]], 0.6);
  return col;
}
function render(x0, y0, w, h, scale, mode, file) {
  const W = w * scale, H = h * scale, img = Buffer.alloc(W * H * 3);
  const put = (px, py, col) => { if (px < 0 || py < 0 || px >= W || py >= H) return; const o = (py * W + px) * 3; img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; };
  const detail = scale >= 3;
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const x = x0 + tx, y = y0 + ty, col = tileColor(x, y, mode, detail);
    for (let j = 0; j < scale; j++) for (let k = 0; k < scale; k++) put(tx * scale + k, ty * scale + j, col);
    if (!detail) continue;
    const c = chunkAt(x >> 5, y >> 5), i = (y & 31) * 32 + (x & 31);
    if (c.block[i]) { const dk = mix(col, [20, 12, 24], 0.45); for (let k = 0; k < scale; k++) put(tx * scale + k, ty * scale + scale - 1, dk); }
    else if (c.obj[i]) {
      const od = OBJ_BY_ID[c.obj[i]], oc = OC[c.obj[i]], big = od.tall ? scale - 1 : scale - 2, off = (scale - big) >> 1;
      for (let j = 0; j < big; j++) for (let k = 0; k < big; k++) put(tx * scale + off + k, ty * scale + off + j, j === big - 1 ? mix(oc, [20, 12, 24], 0.4) : oc);
    }
  }
  for (const c of chunks.values()) for (const s of c.res.structures) {
    const px = (s.x - x0) * scale, py = (s.y - y0) * scale;
    for (let j = 0; j < scale; j++) for (let k = 0; k < scale; k++) put(px + k, py + j, [250, 120, 200]);
  }
  for (const p of pois) {
    const px = Math.round((p.x - x0 + 0.5) * scale), py = Math.round((p.y - y0 + 0.5) * scale), col = POI_C[p.kind] || [255, 0, 255];
    const R = Math.max(4, scale * 2);
    for (let t = -R; t <= R; t++) { put(px + t, py - R, col); put(px + t, py + R, col); put(px - R, py + t, col); put(px + R, py + t, col); }
  }
  const sp = wg.findSpawn(), sx = (sp[0] - x0) * scale, sy = (sp[1] - y0) * scale;
  for (let t = -6; t <= 6; t++) { put(sx + t, sy, [255, 255, 255]); put(sx, sy + t, [255, 255, 255]); }
  writePng(file, W, H, img);
}
function writePng(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cc = Buffer.alloc(4); cc.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
  console.log('wrote', path.relative(root, file), w + 'x' + h);
}
const out = (n) => path.resolve(root, args.out || `out/worldgen-${n}.png`);
const mode = args.mode || 'all', scale = Number(args.scale || (mode === 'close' ? 4 : 1));
const cx = Number(args.cx ?? 0), cy = Number(args.cy ?? 0);
const t0 = performance.now();
if (mode !== 'all') {
  const size = Number(args.size || (mode === 'close' ? 192 : 1024));
  render(cx - (size >> 1), cy - (size >> 1), size, size, scale, mode === 'biome' ? 'biome' : 'terrain', out(mode));
} else {
  const size = Number(args.size || 2048);
  render(-(size >> 1), -(size >> 1), size, size, 1, 'terrain', out('overview'));
  render(-(size >> 1), -(size >> 1), size, size, 1, 'biome', out('biomes'));
  const city = wg.debug.ctx.urban.spawnCity;
  const near = (kind) => pois.filter((p) => p.kind === kind).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
  const dir = Math.atan2(-city.y, -city.x), sub = (city.r1 + city.r2) / 2;
  const spots = { spawn: [0, 0], city: [city.x, city.y], suburb: [Math.round(city.x + Math.cos(dir) * sub), Math.round(city.y + Math.sin(dir) * sub)] };
  for (const k of ['camp', 'raider', 'lake']) { const p = near(k); if (p) spots[k] = [p.x, p.y]; }
  for (const [n, [x, y]] of Object.entries(spots)) render(x - 96, y - 96, 192, 192, 4, 'terrain', out('close-' + n));
}
console.log(`${chunks.size} chunks, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
