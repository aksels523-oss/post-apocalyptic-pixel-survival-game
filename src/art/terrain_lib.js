// Shared helpers for the terrain art modules (terrain_*.js): packed colours, periodic noise,
// dual-grid corner fields, wrap-around stamping. Everything works on raw Uint32Array buffers
// (little-endian RGBA, same as Px.d) for speed.
import { col, PAL, Px, hash2 } from './core.js';
import { mulberry32 } from '../util/rng.js';

export { hash2 };
export const rng = (seed) => mulberry32(seed >>> 0);

// ------------------------------------------------------------------ colours
// Packed colour from a PAL name or any css colour accepted by col().
export const P = (c) => (typeof c === 'number' ? c >>> 0 : col(PAL[c] || c));
// Same colour with alpha a (0..1).
export const PA = (c, a) => (((P(c) & 0xffffff) | (Math.round(a * 255) << 24)) >>> 0);
const R = (v) => v & 255, G = (v) => (v >>> 8) & 255, B = (v) => (v >>> 16) & 255, AL = (v) => v >>> 24;
const pack = (r, g, b, a) => (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
// Opaque mix of two packed colours.
export function lerpC(c1, c2, t) {
  c1 = P(c1); c2 = P(c2);
  return pack(R(c1) + (R(c2) - R(c1)) * t + 0.5, G(c1) + (G(c2) - G(c1)) * t + 0.5, B(c1) + (B(c2) - B(c1)) * t + 0.5, AL(c1) + (AL(c2) - AL(c1)) * t + 0.5);
}
// Source-over blend of packed src onto packed dst.
export function over(dst, src) {
  const sa = AL(src);
  if (sa === 255) return src;
  if (sa === 0) return dst;
  const da = AL(dst);
  if (da === 0) return src;
  const s = sa / 255, d = (da / 255) * (1 - s), o = s + d;
  return pack((R(src) * s + R(dst) * d) / o + 0.5, (G(src) * s + G(dst) * d) / o + 0.5, (B(src) * s + B(dst) * d) / o + 0.5, o * 255 + 0.5);
}
export const alphaOf = AL;
// Multiply alpha of a packed colour by k.
export const fade = (c, k) => (((c & 0xffffff) | (Math.round(AL(c) * k) << 24)) >>> 0);

// ------------------------------------------------------------------ buffers
export const buf = (w = 16, h = 16, c = 0) => { const a = new Uint32Array(w * h); if (c) a.fill(c); return a; };
export function toPx(a, w = 16, h = 16) { const p = new Px(w, h); p.d.set(a); return p; }
// Wrap-around set / blend on a 16x16 periodic texture.
export const wset = (t, x, y, c) => { t[((y & 15) << 4) | (x & 15)] = c; };
export const wget = (t, x, y) => t[((y & 15) << 4) | (x & 15)];
export const wblend = (t, x, y, c) => { const i = ((y & 15) << 4) | (x & 15); t[i] = over(t[i], c); };
// Clipped set / blend on any w-wide buffer.
export function cset(a, w, h, x, y, c) { if (x >= 0 && y >= 0 && x < w && y < h) a[y * w + x] = c; }
export function cblend(a, w, h, x, y, c) { if (x >= 0 && y >= 0 && x < w && y < h) { const i = y * w + x; a[i] = over(a[i], c); } }

// Stamps: pixel art from rows + legend (legend values: packed colours, PAL names, or null).
// Returns [[dx,dy,packed], ...].
export function stamp(rows, legend) {
  const out = [];
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const k = rows[y][x];
    const c = legend[k];
    if (c != null) out.push([x, y, P(c)]);
  }
  return out;
}
export function stampW(t, s, x, y, flip = false) {
  let w = 0; if (flip) for (const p of s) w = Math.max(w, p[0]);
  for (const p of s) { const c = p[2]; const xx = x + (flip ? w - p[0] : p[0]), yy = y + p[1]; if (AL(c) === 255) wset(t, xx, yy, c); else wblend(t, xx, yy, c); }
}
export function stampC(a, w, h, s, x, y, flip = false) {
  let sw = 0; if (flip) for (const p of s) sw = Math.max(sw, p[0]);
  for (const p of s) { const c = p[2]; const xx = x + (flip ? sw - p[0] : p[0]), yy = y + p[1]; if (AL(c) === 255) cset(a, w, h, xx, yy, c); else cblend(a, w, h, xx, yy, c); }
}
export const stampSize = (s) => { let w = 0, h = 0; for (const p of s) { w = Math.max(w, p[0] + 1); h = Math.max(h, p[1] + 1); } return [w, h]; };

// ------------------------------------------------------------------ noise
const smooth = (t) => t * t * (3 - 2 * t);
// Periodic (tileable) smooth value noise on a size x size grid, L lattice cells per period.
// Returns Float32Array(size*size) in about [-1,1]. Sampled at pixel centres.
export function pnoise(seed, L, size = 16, offX = 0, offY = 0) {
  const r = rng(seed), g = new Float32Array(L * L);
  for (let i = 0; i < L * L; i++) g[i] = r() * 2 - 1;
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (((x + 0.5 + offX) / size) * L) % L, v = (((y + 0.5 + offY) / size) * L) % L;
    const i0 = Math.floor(u), j0 = Math.floor(v), fu = smooth(u - i0), fv = smooth(v - j0);
    const i1 = (i0 + 1) % L, j1 = (j0 + 1) % L;
    const a = g[j0 * L + i0], b = g[j0 * L + i1], c = g[j1 * L + i0], d = g[j1 * L + i1];
    out[y * size + x] = a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
  }
  return out;
}
// Weighted sum of periodic noises: layers [[L, weight], ...].
export function pfbm(seed, layers, size = 16) {
  const out = new Float32Array(size * size);
  let k = 0;
  for (const [L, wgt] of layers) { const n = pnoise(seed + 7919 * ++k, L, size); for (let i = 0; i < out.length; i++) out[i] += n[i] * wgt; }
  return out;
}

// ------------------------------------------------------------------ dual-grid corner fields
// A display cell's corners TL=1 TR=2 BL=4 BR=8 sit at (0,0) (16,0) (0,16) (16,16). For each mask we
// precompute a signed distance-like field (px, >0 inside, clamped to +-8) on an extended grid
// with margin FM, so neighbours just outside the cell can be queried. Along every cell edge the
// field only depends on that edge's two corners, so any combination of masks tiles seamlessly.
// metric p: 2 = round corners, larger = squarer corners (man-made surfaces).
export const FM = 4, FE = 16 + 2 * FM;
const CORNER = [[0, 0], [16, 0], [0, 16], [16, 16]];
const popc = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
function dist(x, y, c, p) {
  const dx = Math.abs(x - c[0]), dy = Math.abs(y - c[1]);
  if (p === 2) return Math.sqrt(dx * dx + dy * dy);
  return Math.pow(Math.pow(dx, p) + Math.pow(dy, p), 1 / p);
}
function maskField(m, X, Y, p) {
  if (m === 15) return 8;
  const pc = popc(m);
  if (pc === 1) return 8 - dist(X, Y, CORNER[Math.log2(m)], p);
  if (pc === 3) return dist(X, Y, CORNER[Math.log2(15 ^ m)], p) - 8;
  if (m === 3) return 8 - Y;
  if (m === 12) return Y - 8;
  if (m === 5) return 8 - X;
  if (m === 10) return X - 8;
  if (m === 9) return Math.max(8 - dist(X, Y, CORNER[0], p), 8 - dist(X, Y, CORNER[3], p));
  return Math.max(8 - dist(X, Y, CORNER[1], p), 8 - dist(X, Y, CORNER[2], p)); // 6
}
const fieldCache = new Map();
export function fields(p = 2) {
  let F = fieldCache.get(p);
  if (F) return F;
  F = [null];
  for (let m = 1; m < 16; m++) {
    const f = new Float32Array(FE * FE);
    for (let j = 0; j < FE; j++) for (let i = 0; i < FE; i++) {
      const v = maskField(m, i - FM + 0.5, j - FM + 0.5, p);
      f[j * FE + i] = v > 8 ? 8 : v < -8 ? -8 : v;
    }
    F.push(f);
  }
  fieldCache.set(p, F);
  return F;
}
// Interior weight: 0 on the cell border band, 1 inside (variant-specific shapes live there).
export const WINT = new Float32Array(FE * FE);
for (let j = 0; j < FE; j++) for (let i = 0; i < FE; i++) {
  const X = i - FM + 0.5, Y = j - FM + 0.5;
  const d = Math.min(X, 16 - X, Y, 16 - Y);
  WINT[j * FE + i] = d <= 0.5 ? 0 : d >= 3.5 ? 1 : smooth((d - 0.5) / 3);
}
// Displaced field for one tile: base field + amp * noise, where the noise is the shared periodic
// noise on the border band and blends to the variant noise inside. Returns Float32Array(FE*FE).
export function tileField(m, p, shared, variant, amp) {
  const base = fields(p)[m], out = new Float32Array(FE * FE);
  for (let j = 0; j < FE; j++) {
    const yy = (j - FM) & 15;
    for (let i = 0; i < FE; i++) {
      const k = j * FE + i, n = (yy << 4) | ((i - FM) & 15), w = WINT[k];
      out[k] = base[k] + amp * (w ? shared[n] + (variant[n] - shared[n]) * w : shared[n]);
    }
  }
  return out;
}
export const fidx = (x, y) => (y + FM) * FE + x + FM;

// Periodic heightmap shaded from the top-left, quantised to a ramp [dark, mid, light, hi]
// (+ optional crack colour drawn along one height contour). Natural rock / stone surfaces.
export function shadedRock(seed, ramp, opts = {}) {
  const h = pfbm(seed, opts.layers || [[2, 0.55], [4, 0.3], [8, 0.15]]);
  const t = new Uint32Array(256), [dk, md, lt, hi] = ramp.map(P), cr = opts.crack != null ? P(opts.crack) : 0;
  const g = (x, y) => h[((y & 15) << 4) | (x & 15)];
  const k = opts.k || 1, t1 = opts.t1 || 0.07, t2 = opts.t2 || 0.2, lvl = opts.level ?? 0.12;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const s = (g(x + 1, y + 1) - g(x - 1, y - 1)) * k;
    let c = s > t2 ? hi : s > t1 ? lt : s > -t1 ? md : dk;
    if (cr && ((g(x, y) - lvl) * (g(x + 1, y) - lvl) < 0 || (g(x, y) - lvl) * (g(x, y + 1) - lvl) < 0) && s < t2) c = cr;
    t[(y << 4) | x] = c;
  }
  return t;
}
