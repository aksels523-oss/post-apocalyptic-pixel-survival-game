// Shared drawing helpers for world objects + UI icons (objects art agent).
// Everything is deterministic (seeded) and works on Px buffers with pre-packed colours.
import { Px, px, col, mix, rand, PAL } from './core.js';

// ---------------------------------------------------------------- colours
export const C = {};
for (const k of Object.keys(PAL)) C[k] = col(PAL[k]);
export const INK = C.ink1;
// ramp('grn1','grn2',...) or hex / packed -> array of packed colours (dark -> light)
export const ramp = (...a) => a.map((c) => (typeof c === 'number' ? c >>> 0 : col(PAL[c] || c)));
export const mixc = (a, b, t) => mix(typeof a === 'number' ? a : PAL[a] || a, typeof b === 'number' ? b : PAL[b] || b, t);
export const TRANSPARENT = 0;

// ---------------------------------------------------------------- lighting
// Light comes from the top-left and slightly toward the viewer.
const LX = -0.52, LY = -0.62, LZ = 0.585;
export function lam(nx, ny) {
  const q = nx * nx + ny * ny;
  const nz = q < 1 ? Math.sqrt(1 - q) : 0;
  const v = nx * LX + ny * LY + nz * LZ;
  return v > 0 ? v : 0;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
// Quantize v (0..1) into an index 0..n-1 using thresholds array (ascending).
export function quant(v, th) { let i = 0; while (i < th.length && v >= th[i]) i++; return i; }

// ---------------------------------------------------------------- tiny utils
export function hsh(x, y, s = 0) {
  let h = (s | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function setc(p, x, y, c) { if (x >= 0 && y >= 0 && x < p.w && y < p.h) p.d[y * p.w + x] = c; }
export function getc(p, x, y) { return x >= 0 && y >= 0 && x < p.w && y < p.h ? p.d[y * p.w + x] : 0; }
export function isOp(p, x, y) { return (getc(p, x, y) >>> 24) > 0; }
// Set only where destination is transparent (draw "behind").
export function under(p, x, y, c) { if (x >= 0 && y >= 0 && x < p.w && y < p.h && !(p.d[y * p.w + x] >>> 24)) p.d[y * p.w + x] = c; }
// Replace colour only on already-opaque pixels.
export function over(p, x, y, c) { if (x >= 0 && y >= 0 && x < p.w && y < p.h && (p.d[y * p.w + x] >>> 24)) p.set(x, y, c); }

// Outline in ink (4-neighbour) but never over pixels already set.
export function outline(p, c = INK, diag = false) { p.outline(c, diag); return p; }

// Soft ground shadow (two stacked ellipses -> soft edge). Draw this FIRST, objects on top.
export function groundShadow(p, cx, cy, rx, ry, a = 0.35) {
  p.ellipse(cx, cy, rx + 1.2, ry + 0.8, `rgba(20,12,24,${(a * 0.5).toFixed(3)})`);
  p.ellipse(cx, cy, rx, ry, `rgba(20,12,24,${(a * 0.6).toFixed(3)})`);
  return p;
}

// Compose layers (Px) into a new buffer, in order.
export function stack(w, h, ...layers) {
  const out = px(w, h);
  for (const l of layers) if (l) out.blit(l, 0, 0);
  return out;
}

// ---------------------------------------------------------------- leaf texture
// A tileable "leaf scale" texture in [-1,1]: jittered cells, each bright at its top-left edge and
// dark at its bottom-right, so quantized shading breaks into leaf-cluster shapes, not noise.
const TEX = new Map();
export function leafTex(sx = 4, sy = 3, seed = 7) {
  const key = sx + ',' + sy + ',' + seed;
  let t = TEX.get(key);
  if (t) return t;
  const N = 48, pts = [], r = rand(seed);
  for (let j = 0; j < N / sy; j++) for (let i = 0; i < N / sx; i++) {
    pts.push([i * sx + (j & 1) * (sx / 2) + (r() - 0.5) * sx * 0.6, j * sy + (r() - 0.5) * sy * 0.5]);
  }
  const a = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let best = 1e9, bx = 0, by = 0;
    for (const [qx, qy] of pts) {
      let dx = x + 0.5 - qx, dy = y + 0.5 - qy;
      if (dx > N / 2) dx -= N; else if (dx < -N / 2) dx += N;
      if (dy > N / 2) dy -= N; else if (dy < -N / 2) dy += N;
      const d = dx * dx + dy * dy * 1.6 - (dy > 0 ? dy * 0.8 : 0); // cells hang downward a bit
      if (d < best) { best = d; bx = dx; by = dy; }
    }
    a[y * N + x] = clamp(-(bx * 0.55 + by * 0.85) / (sy * 0.9), -1, 1);
  }
  t = { N, a, at(x, y) { return a[(((y % N) + N) % N) * N + (((x % N) + N) % N)]; } };
  TEX.set(key, t);
  return t;
}

// ---------------------------------------------------------------- canopy
// clumps: [{x,y,r}] back -> front. pal: packed colours dark -> light (5).
// Clean light bands (global + per-clump lighting, contact shadows between clumps), then the band
// boundaries are broken up with deliberate leaf-cluster stamps (no per-pixel noise).
// Returns {own, lev} maps for further decoration. Paints into p (no outline).
const LEAF_SHAPES = [
  [[0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]],
  [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  [[0, 0], [-1, 1], [0, 1], [1, 1], [0, 2], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
];
export function canopy(p, clumps, pal, o = {}) {
  const w = p.w, h = p.h;
  const bump = o.bump == null ? 1.3 : o.bump;
  const r0 = rand(o.seed || 1);
  const ph = clumps.map(() => r0() * 6.283);
  const nb = clumps.map((c) => Math.max(5, Math.round((6.283 * c.r) / (o.bumpW || 3.6))));
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const c of clumps) { minX = Math.min(minX, c.x - c.r); maxX = Math.max(maxX, c.x + c.r); minY = Math.min(minY, c.y - c.r); maxY = Math.max(maxY, c.y + c.r); }
  const gcx = o.gcx != null ? o.gcx : (minX + maxX) / 2, gcy = o.gcy != null ? o.gcy : (minY + maxY) / 2;
  const grx = (maxX - minX) / 2 + 1, gry = (maxY - minY) / 2 + 1;
  const own = new Int16Array(w * h).fill(-1);
  const val = new Float32Array(w * h);
  const th = o.th || [0.22, 0.4, 0.6, 0.8];
  const gW = o.global == null ? 0.45 : o.global;
  const ao = o.ao == null ? 0.3 : o.ao;
  const flat = o.flat == null ? 0.85 : o.flat;
  const x0 = Math.max(0, Math.floor(minX - 2)), x1 = Math.min(w - 1, Math.ceil(maxX + 2));
  const y0 = Math.max(0, Math.floor(minY - 2)), y1 = Math.min(h - 1, Math.ceil(maxY + 2));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const fx = x + 0.5, fy = y + 0.5;
    let k = -1, nx = 0, ny = 0;
    for (let i = clumps.length - 1; i >= 0; i--) {
      const c = clumps[i];
      const dx = fx - c.x, dy = fy - c.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > c.r + bump) continue;
      const an = Math.atan2(dy, dx);
      const b = Math.pow(Math.abs(Math.cos(an * nb[i] * 0.5 + ph[i])), 0.6);
      const re = c.r + (c.bump != null ? c.bump : bump) * (b - 0.62);
      if (d <= re) { k = i; nx = dx / (c.r + 0.5); ny = dy / (c.r + 0.5); break; }
    }
    if (k < 0) continue;
    const i = y * w + x;
    own[i] = k;
    const gx = (fx - gcx) / grx, gy = (fy - gcy) / gry;
    let v = (1 - gW) * lam(nx * flat, ny * flat) + gW * lam(gx * 0.85, gy * 0.85);
    // contact shadow where a front clump overlaps this one
    for (let j = k + 1; j < clumps.length; j++) {
      const c = clumps[j];
      const dd = Math.sqrt((fx - c.x) ** 2 + (fy - c.y) ** 2) - c.r;
      if (dd < 2.2 && fy < c.y + c.r * 0.35) v -= ao * (1 - Math.max(0, dd) / 2.2);
    }
    if (gy > 0) v -= gy * gy * 0.2;           // underside darker
    if (clumps[k].dark) v -= clumps[k].dark;
    val[i] = v;
  }
  const lev = new Int8Array(w * h).fill(-1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * w + x;
    if (own[i] >= 0) lev[i] = quant(val[i], th);
  }
  // leaf-cluster stamps along band boundaries: lit leaves protrude into shadow
  const L = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? lev[y * w + x] : -1);
  const out = lev.slice();
  const rs = rand((o.seed || 1) * 7 + 3);
  const sp = o.stampSpacing || 3;
  for (let gy = y0, row = 0; gy <= y1; gy += sp, row++) for (let gx = x0 + (row & 1) * 2; gx <= x1; gx += sp + 1) {
    const x = gx + Math.floor(rs() * 3) - 1, y = gy + Math.floor(rs() * 2);
    const l = L(x, y);
    if (l < 1) continue;
    const ld = L(x + 2, y + 2);
    if (ld < 0 || ld >= l) continue;
    const sh = LEAF_SHAPES[Math.floor(rs() * LEAF_SHAPES.length)];
    let bx = 0, by = 0;
    for (const [dx, dy] of sh) {
      const xx = x + 1 + dx, yy = y + 1 + dy;
      if (L(xx, yy) < 0) continue;
      out[yy * w + xx] = l;
      if (dx >= bx) bx = dx; if (dy >= by) by = dy;
    }
    // shadowed underside of the leaf cluster
    const ux = x + 1 + bx, uy = y + 2 + by;
    if (L(ux, uy) >= 0 && L(ux, uy) < l) out[uy * w + ux] = Math.max(0, l - 1);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * w + x;
    if (own[i] < 0) continue;
    let l = out[i];
    const up = y > 0 ? own[i - w] : -1, dn = y < h - 1 ? own[i + w] : -1;
    if (up < 0 && l >= 2 && x < gcx + grx * 0.4) l = Math.min(pal.length - 1, l + 1);  // sunlit top edge
    if (dn < 0) l = Math.max(0, l - 1);                                                // underside rim
    out[i] = l;
    p.d[i] = pal[Math.min(pal.length - 1, l)];
  }
  return { own, lev: out, val, gcx, gcy, grx, gry };
}

// ---------------------------------------------------------------- tubes (trunks, branches, stems)
// segs: [[x0,y0,x1,y1,r0,r1], ...]. Shaded union of tapered capsules. pal dark->light.
export function tubes(p, segs, pal, o = {}) {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of segs) {
    const rr = Math.max(s[4], s[5]) + 1;
    minX = Math.min(minX, s[0] - rr, s[2] - rr); maxX = Math.max(maxX, s[0] + rr, s[2] + rr);
    minY = Math.min(minY, s[1] - rr, s[3] - rr); maxY = Math.max(maxY, s[1] + rr, s[3] + rr);
  }
  const th = o.th || [0.2, 0.42, 0.7];
  const amb = o.amb == null ? 0.12 : o.amb;
  const bark = o.bark || 0;
  const seed = o.seed || 3;
  const mask = new Uint8Array(p.w * p.h);
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(p.h - 1, Math.ceil(maxY)); y++) {
    for (let x = Math.max(0, Math.floor(minX)); x <= Math.min(p.w - 1, Math.ceil(maxX)); x++) {
      const fx = x + 0.5, fy = y + 0.5;
      let bq = 9, bnx = 0, bny = 0, bt = 0, bl = 0, bs = 0;
      for (let si = 0; si < segs.length; si++) {
        const s = segs[si];
        const vx = s[2] - s[0], vy = s[3] - s[1], L2 = vx * vx + vy * vy || 1;
        let t = ((fx - s[0]) * vx + (fy - s[1]) * vy) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = s[0] + t * vx, cy = s[1] + t * vy, rr = s[4] + (s[5] - s[4]) * t;
        const dx = fx - cx, dy = fy - cy, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= rr + 0.15) {
          const q = d / (rr + 0.3);
          if (q < bq) { bq = q; bnx = dx / (rr + 0.3); bny = dy / (rr + 0.3); bt = t * Math.sqrt(L2); bl = (dx * vy - dy * vx) / Math.sqrt(L2); bs = si; }
        }
      }
      if (bq > 1) continue;
      let v = amb + (1 - amb) * lam(bnx, bny);
      if (bark) {
        const g = hsh(Math.round(bl * 1.2), Math.floor((bt + hsh(Math.round(bl * 1.2), bs, seed) * 6) / 4.5), seed + bs);
        if (g < 0.22) v -= bark;
        else if (g > 0.9) v += bark * 0.6;
      }
      const i = y * p.w + x;
      p.d[i] = pal[quant(v, th)];
      mask[i] = 1;
    }
  }
  return mask;
}

// ---------------------------------------------------------------- generic shaded blob (rocks etc.)
// Fill a polygon/ellipse-ish region given by inside(x,y) with dome lighting; facets optional.
export function shadeRegion(p, inside, x0, y0, x1, y1, pal, o = {}) {
  const cx = o.cx != null ? o.cx : (x0 + x1) / 2, cy = o.cy != null ? o.cy : (y0 + y1) / 2;
  const rx = o.rx || (x1 - x0) / 2 + 0.5, ry = o.ry || (y1 - y0) / 2 + 0.5;
  const th = o.th || [0.22, 0.45, 0.7, 0.9];
  let facets = null;
  if (o.facets) {
    const r = rand(o.seed || 5); facets = [];
    for (let i = 0; i < o.facets; i++) facets.push([x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)]);
  }
  const res = new Int8Array(p.w * p.h).fill(-1);
  for (let y = Math.max(0, y0); y <= Math.min(p.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(p.w - 1, x1); x++) {
    if (!inside(x, y)) continue;
    let sx = x + 0.5, sy = y + 0.5;
    if (facets) { // snap to the facet seed -> flat facets
      let b = 1e9, fi = 0;
      for (let i = 0; i < facets.length; i++) { const d = (facets[i][0] - sx) ** 2 + (facets[i][1] - sy) ** 2; if (d < b) { b = d; fi = i; } }
      sx = sx * (1 - o.flat) + facets[fi][0] * o.flat; sy = sy * (1 - o.flat) + facets[fi][1] * o.flat;
    }
    const nx = (sx - cx) / rx, ny = (sy - cy) / ry;
    let v = (o.amb || 0.1) + (1 - (o.amb || 0.1)) * lam(nx * 0.95, ny * 0.95);
    if (o.f) v = o.f(x, y, v);
    const L = quant(v, th);
    res[y * p.w + x] = L;
    p.d[y * p.w + x] = pal[Math.min(L, pal.length - 1)];
  }
  return res;
}

// ---------------------------------------------------------------- 3/4 box (crates, machines)
// Draws a box whose top face (depth px tall) sits above its front face (h px tall).
// pal: {top, topL, front, frontD, side} packed. Returns nothing.
export function box(p, x, y, w, h, depth, cTop, cFront, cEdgeL, cEdgeD) {
  p.rect(x, y, w, depth, cTop);
  p.rect(x, y + depth, w, h, cFront);
  if (cEdgeL != null) { p.hline(x, x + w - 1, y, cEdgeL); }
  if (cEdgeD != null) { p.hline(x, x + w - 1, y + depth, cEdgeD); }
}

// ---------------------------------------------------------------- overgrowth helpers
// Small leaf cluster stamp (3..5px) shaded top-left -> bottom-right.
export function leafStamp(p, x, y, pal, size = 1, onlyOpaque = false) {
  // pal: [dark, mid, light]
  const pts = size === 0
    ? [[0, 0, 1], [1, 0, 2], [0, 1, 0]]
    : size === 1
      ? [[0, 0, 2], [1, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 0], [0, 2, 0]]
      : [[0, 0, 2], [1, 0, 2], [-1, 1, 2], [0, 1, 1], [1, 1, 1], [2, 1, 0], [-1, 2, 1], [0, 2, 1], [1, 2, 0], [0, 3, 0]];
  for (const [dx, dy, l] of pts) {
    if (onlyOpaque && !isOp(p, x + dx, y + dy)) continue;
    p.set(x + dx, y + dy, pal[l]);
  }
}
// Moss: covers the upper surfaces (pixels with transparent above within `reach`) in region.
export function moss(p, x0, y0, x1, y1, pal, seed = 1, density = 0.7, reach = 2) {
  const r = rand(seed);
  const src = p.d.slice();
  const op = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && (src[y * p.w + x] >>> 24) > 0 && src[y * p.w + x] !== INK;
  for (let x = x0; x <= x1; x++) {
    if (r() > density) continue;
    // find first opaque pixel from the top in this column within range
    let ty = -1;
    for (let y = y0; y <= y1; y++) if (op(x, y)) { ty = y; break; }
    if (ty < 0) continue;
    const depth = 1 + Math.floor(r() * reach);
    for (let k = 0; k < depth; k++) if (op(x, ty + k)) p.set(x, ty + k, k === 0 ? pal[2] : pal[k === depth - 1 ? 0 : 1]);
  }
}
// Hanging vine: wiggly line down from (x,y) for len px with tiny leaves.
export function vine(p, x, y, len, pal, seed = 1, dir = 1) {
  const r = rand(seed);
  let cx = x;
  for (let k = 0; k < len; k++) {
    const yy = y + k;
    if (r() < 0.3) cx += r() < 0.5 ? -1 : 1;
    p.set(cx, yy, pal[0]);
    if (k % 3 === 1) { p.set(cx + dir, yy, pal[1]); if (r() < 0.6) p.set(cx + dir, yy - 1, pal[2]); }
    else if (k % 3 === 2 && r() < 0.5) { p.set(cx - dir, yy, pal[1]); }
  }
}
// Grass tuft at base (blades), pal [dark, mid, light].
export function tuft(p, x, y, pal, n = 4, seed = 1, hmax = 4) {
  const r = rand(seed);
  for (let i = 0; i < n; i++) {
    const bx = x + Math.round((r() - 0.5) * n * 1.4), bh = 2 + Math.floor(r() * (hmax - 1));
    const lean = r() < 0.4 ? -1 : r() < 0.6 ? 1 : 0;
    for (let k = 0; k < bh; k++) {
      const xx = bx + (k >= bh - 1 ? lean : 0);
      p.set(xx, y - k, k === 0 ? pal[0] : k >= bh - 1 ? pal[2] : pal[1]);
    }
  }
}

export { Px, px, col, mix, rand };
