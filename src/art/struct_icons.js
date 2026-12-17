// Icons i:<key> (16x16, anchor 0,0) for the structures agent's structures. Built from each sprite's own
// pixels: strip the outer outline, crop to the readable part, shrink with colour-majority sampling
// (crisp, no blending) and re-outline in ink1. Paint masks survive, so icons stay paintable.
import { Px } from './core.js';
import { K, A, rect, hl, vl, H } from './struct_util.js';

const INK = K.ink1;
function stripOutline(src) {
  const p = src.clone(), w = p.w, h = p.h, d = src.d;
  const tr = (x, y) => x < 0 || y < 0 || x >= w || y >= h || (d[y * w + x] >>> 24) < 160;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = d[y * w + x];
    if ((v >>> 24) < 160) { p.d[y * w + x] = 0; continue; }
    if (v === INK && (tr(x - 1, y) || tr(x + 1, y) || tr(x, y - 1) || tr(x, y + 1))) p.d[y * w + x] = 0;
  }
  return p;
}
function bbox(p, c) {
  const [cx, cy, cw, ch] = c || [0, 0, p.w, p.h];
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) if (p.d[y * p.w + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
// src: Px sprite. crop: optional [x,y,w,h] region of interest. max: content size before outline.
export function iconOf(src, crop, max = 13) {
  const p = stripOutline(src);
  const [bx, by, bw, bh] = bbox(p, crop);
  const s = Math.min(1, max / Math.max(bw, bh));
  const tw = Math.max(1, Math.round(bw * s)), th = Math.max(1, Math.round(bh * s));
  const out = new Px(16, 16);
  const ox = (16 - tw) >> 1, oy = Math.min(15 - th, ((16 - th) >> 1) + 0);
  const cnt = new Map();
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const sx0 = bx + Math.floor(x / s), sx1 = Math.max(sx0 + 1, bx + Math.floor((x + 1) / s));
    const sy0 = by + Math.floor(y / s), sy1 = Math.max(sy0 + 1, by + Math.floor((y + 1) / s));
    cnt.clear(); let op = 0, tot = 0, best = 0, bc = 0;
    for (let yy = sy0; yy < sy1; yy++) for (let xx = sx0; xx < sx1; xx++) {
      tot++;
      const v = p.d[yy * p.w + xx];
      if (!(v >>> 24)) continue;
      op++;
      const n = (cnt.get(v) || 0) + 1; cnt.set(v, n);
      if (n > best) { best = n; bc = v; }
    }
    if (op * 2 >= tot && bc) out.d[(oy + y) * 16 + ox + x] = bc;
  }
  out.outline(INK);
  return out;
}

// Terraformer icon: hand-built miniature (core column + orb + pylons on a dais).
function terraIcon() {
  const p = new Px(16, 16);
  const GL = [H('#17705f'), H('#2fb58c'), H('#7fe0b0'), H('#c8ffe6')];
  p.ellipse(8, 13, 7.5, 2.6, H('#5f5960')); p.ellipse(8, 12.5, 6.5, 2, H('#837a7c')); p.ring(8, 12.5, 5, 1.6, GL[1]);
  for (const x of [1, 14]) { rect(p, x, 6, 2, 7, H('#5f5960')); vl(p, x, 6, 12, H('#a89d97')); p.set(x + (x > 8 ? 0 : 1), 5, H('#837a7c')); p.set(x + (x > 8 ? 0 : 1), 8, GL[2]); p.set(x, 6, K.grn3); }
  for (const x of [4, 11]) { rect(p, x, 7, 1, 5, H('#433f47')); p.set(x, 6, K.grn2); p.set(x, 9, GL[1]); }
  rect(p, 6, 5, 4, 8, H('#4a6468')); vl(p, 6, 5, 12, H('#a2c2b8')); vl(p, 7, 5, 12, GL[2]); vl(p, 8, 5, 12, GL[1]); vl(p, 9, 5, 12, H('#1d2a30'));
  hl(p, 5, 10, 8, H('#6f8e8c')); hl(p, 5, 10, 5, H('#6f8e8c'));
  p.ellipse(8, 2.5, 2.4, 2.4, GL[2]); p.ellipse(7.6, 2.2, 1.2, 1.2, GL[3]);
  p.set(4, 4, K.grn3); p.set(12, 4, K.grn3); p.set(5, 3, K.grn4); p.set(11, 3, K.grn4);
  p.set(3, 12, K.pnk3); p.set(12, 13, K.yel3);
  p.outline(INK);
  return p;
}

// Which sprite (rot/frame) and crop to use per key. Crops are in sprite pixels.
const PICK = {
  campfire: { f: 1 }, chair: { r: 1 }, couch: { r: 0 }, bench: { r: 0 }, water_pump: { r: 1 }, sprinkler: { f: 2 },
  turret_gun: { r: 1, f: 0 }, kitchen: { f: 1 },
  lamp_post: { crop: [0, 0, 16, 26] }, outpost_flag: { crop: [0, 0, 16, 40] }, string_lights: { crop: [0, 0, 16, 26] },
  floodlight: { crop: [0, 0, 16, 40] }, radio_station: { crop: [0, 0, 32, 42] },
};
export function registerIcons(S, src, keys) {
  for (const key of keys) {
    if (key === 'terraformer') { S.add('i:terraformer', terraIcon(), 0, 0); continue; }
    const pk = PICK[key] || {};
    const px = src.get(`${key}:${pk.r || 0}:${pk.f || 0}`);
    if (!px) continue;
    const e = S.get(`s:${key}:${pk.r || 0}:${pk.f || 0}`);
    S.add('i:' + key, iconOf(px, pk.crop), 0, 0, e && e.paintDef ? { paint: e.paintDef } : {});
  }
}
export { A as _A };
