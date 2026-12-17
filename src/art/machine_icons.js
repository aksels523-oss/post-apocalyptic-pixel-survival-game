// 16x16 icons for machines, derived crisply from a sprite: opaque bbox -> fit into 14x14 by
// per-block colour majority (no blending), then a fresh 1px ink outline. crop = [x,y,w,h] region.
import { Px } from './core.js';
import { C } from './machine_kit.js';

export function iconFrom(src, crop) {
  const [cx, cy, cw, ch] = crop || [0, 0, src.w, src.h];
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) {
    if ((src.get(x, y) >>> 24) < 255) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const out = new Px(16, 16);
  if (x1 < 0) return out;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.max(1, Math.max(bw, bh) / 14);
  const iw = Math.min(14, Math.round(bw / s)), ih = Math.min(14, Math.round(bh / s));
  const ox = 1 + ((14 - iw) >> 1), oy = 1 + ((14 - ih) >> 1);
  const cnt = new Map();
  for (let j = 0; j < ih; j++) for (let i = 0; i < iw; i++) {
    const sx0 = x0 + Math.floor(i * s), sx1 = x0 + Math.max(Math.floor((i + 1) * s), Math.floor(i * s) + 1);
    const sy0 = y0 + Math.floor(j * s), sy1 = y0 + Math.max(Math.floor((j + 1) * s), Math.floor(j * s) + 1);
    cnt.clear(); let op = 0, tot = 0;
    for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) {
      tot++; const v = src.get(x, y);
      if ((v >>> 24) < 255) continue;
      op++; cnt.set(v, (cnt.get(v) || 0) + (v === C.ink1 || v === C.ink0 ? 0.55 : 1));
    }
    if (op < tot * 0.4) continue;
    let best = 0, bc = 0;
    for (const [c, n] of cnt) if (n > best) { best = n; bc = c; }
    out.d[(oy + j) * 16 + ox + i] = bc;
  }
  // fresh outline
  const d = out.d, ol = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (d[y * 16 + x] >>> 24) continue;
    if ((x > 0 && d[y * 16 + x - 1] >>> 24) || (x < 15 && d[y * 16 + x + 1] >>> 24) || (y > 0 && d[y * 16 + x - 16] >>> 24) || (y < 15 && d[y * 16 + x + 16] >>> 24)) ol.push(y * 16 + x);
  }
  for (const i of ol) d[i] = C.ink1;
  return out;
}
