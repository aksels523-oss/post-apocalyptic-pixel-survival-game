// Shared drawing helpers for the structures art (built blocks, furniture, decor, defense, special).
// Everything works on core.js Px buffers with pre-packed uint32 colours.
import { Px, col, PAL, MASKS, hash2 } from './core.js';

// ---------------------------------------------------------------- colours
export const K = {};
for (const k of Object.keys(PAL)) K[k] = col(PAL[k]);
// PAINT mask colours: dark, mid, light (replaced at runtime by the chosen paint ramp).
export const PM = MASKS.paint.map((c) => col(c));
export const PD = PM[0], PMI = PM[1], PL = PM[2];
// colour with alpha (0..1)
export const A = (c, a) => (((col(c) & 0x00ffffff) | ((Math.round(a * 255) & 255) << 24)) >>> 0);
export const SH = A(K.ink0, 0.3);           // standard contact shadow
// hex colour -> packed
export const H = (hex) => col(hex);

// Material ramps, darkest -> lightest (5 entries).
export const R = {
  wood: [K.wood0, K.wood1, K.wood2, K.wood3, K.wood4],
  steel: [K.stn0, K.stn1, K.stn2, K.stn3, K.stn4],
  rust: [K.rust0, K.rust1, K.rust2, K.rust3, K.rust4],
  con: [K.con0, K.con1, K.con2, K.con3, K.con4],
  sand: [K.sand0, K.sand1, K.sand2, K.sand3, K.sand4],
  dry: [K.dry0, K.dry1, K.dry2, K.dry3, K.dry4],
  grn: [K.grn0, K.grn1, K.grn2, K.grn3, K.grn4, K.grn5],
  tech: [K.tech0, K.tech1, K.tech2, K.tech3, K.tech4],
  amb: [K.amb0, K.amb1, K.amb2, K.amb3, K.amb4],
  red: [K.red0, K.red1, K.red2, K.red3, K.red4],
  blu: [K.blu0, K.blu1, K.blu2, K.blu3, K.blu4],
  pur: [K.pur0, K.pur1, K.pur2, K.pur3, K.pur4],
  dirt: [K.dirt0, K.dirt1, K.dirt2, K.dirt3, K.dirt4],
  dead: [K.dead0, K.dead1, K.dead2, K.dead3, K.dead4],
  wat: [K.wat0, K.wat1, K.wat2, K.wat3, K.wat4, K.wat5],
  snow: [K.snow0, K.snow1, K.snow2, K.snow3, K.snow4],
  paint: [K.ink2, PD, PMI, PL, PL],
};
// Paint ramp with an extra non-paint darkest shade (for gaps / deep shadow).
export const PR = [K.ink2, PD, PMI, PL];

// ---------------------------------------------------------------- primitives
// Rect fill. Opaque colours write directly (fast); translucent ones blend.
export function rect(p, x, y, w, h, c) {
  const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(p.w, (x | 0) + w), y1 = Math.min(p.h, (y | 0) + h);
  if (x1 <= x0 || y1 <= y0) return p;
  if ((c >>> 24) === 255) { for (let j = y0; j < y1; j++) p.d.fill(c, j * p.w + x0, j * p.w + x1); }
  else if (c >>> 24) { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) p.set(i, j, c); }
  return p;
}
export const hl = (p, x0, x1, y, c) => rect(p, Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, c);
export const vl = (p, x, y0, y1, c) => rect(p, x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, c);
export const dot = (p, x, y, c) => p.set(x, y, c);
// Put a pixel only if the target is opaque (detail on an existing surface).
export function on(p, x, y, c) { if (p.alpha(x, y) > 0) p.set(x, y, c); return p; }
// Put a pixel only where transparent.
export function under(p, x, y, c) { if (!p.alpha(x, y)) p.set(x, y, c); return p; }
// Clear a rect.
export function clear(p, x, y, w, h) { rect(p, x, y, w, h, 0); for (let j = Math.max(0, y); j < Math.min(p.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(p.w, x + w); i++) p.d[j * p.w + i] = 0; return p; }
// Replace colour a with b inside a rect (or whole sprite).
export function swap(p, a, b, x = 0, y = 0, w = p.w, h = p.h) {
  for (let j = Math.max(0, y); j < Math.min(p.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(p.w, x + w); i++) { const k = j * p.w + i; if (p.d[k] === a) p.d[k] = b; }
  return p;
}
// Pixel art from strings: rows of chars, legend maps char -> packed colour. Drawn at (x,y).
export function rows(p, x, y, lines, legend, flip = false) {
  for (let j = 0; j < lines.length; j++) {
    const L = lines[j], n = L.length;
    for (let i = 0; i < n; i++) {
      const c = legend[L[i]];
      if (c) p.set(x + (flip ? n - 1 - i : i), y + j, c);
    }
  }
  return p;
}
// Ellipse helpers with packed colours (thin wrappers for readability).
export const ell = (p, cx, cy, rx, ry, c) => p.ellipse(cx, cy, rx, ry, c);
// Outline only on transparent pixels touching opaque ones within a rect (selective outline helper).
export function outline(p, c = K.ink1, diag = false) { p.outline(c, diag); return p; }
// Darken the bottom-right-facing edge pixels of the shape (pixels whose right or lower neighbour is transparent).
export function rimShade(p, c, x0 = 0, y0 = 0, x1 = p.w - 1, y1 = p.h - 1) {
  const src = p.d.slice(), w = p.w;
  const op = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && (src[y * w + x] >>> 24) > 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (op(x, y) && (!op(x + 1, y) || !op(x, y + 1))) p.d[y * w + x] = c;
  return p;
}
// Lighten pixels whose upper or left neighbour is transparent.
export function rimLight(p, c, x0 = 0, y0 = 0, x1 = p.w - 1, y1 = p.h - 1) {
  const src = p.d.slice(), w = p.w;
  const op = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && (src[y * w + x] >>> 24) > 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (op(x, y) && (!op(x - 1, y) || !op(x, y - 1))) p.d[y * w + x] = c;
  return p;
}

// ---------------------------------------------------------------- composite shapes
// 3/4 box: top face at (x,y) w×d, front face below it h tall. m = 5-shade ramp (dark..light).
// opts: top/front override colours, noHi (no highlight), rim (right edge darker).
export function box(p, x, y, w, d, h, m, o = {}) {
  const top = o.top ?? m[3], hi = o.hi ?? m[4], fr = o.front ?? m[2], frd = o.frontDark ?? m[1];
  if (d > 0) {
    rect(p, x, y, w, d, top);
    if (!o.noHi) { hl(p, x, x + w - 1, y, hi); vl(p, x, y, y + d - 1, hi); }
    if (o.rim !== false) vl(p, x + w - 1, y + 1, y + d - 1, o.topRim ?? m[2]);
  }
  if (h > 0) {
    rect(p, x, y + d, w, h, fr);
    if (h > 2) hl(p, x, x + w - 1, y + d + h - 1, frd);
    if (o.rim !== false && w > 2) vl(p, x + w - 1, y + d, y + d + h - 1, frd);
    if (o.lip) hl(p, x, x + w - 1, y + d, o.lip);
  }
  return p;
}
// Rivet: 1px light + shadow below-right.
export function rivet(p, x, y, lt = K.stn4, dk = K.stn1) { p.set(x, y, lt); p.set(x + 1, y + 1, dk); return p; }
export function nail(p, x, y, c = K.ink2) { p.set(x, y, c); return p; }

// Assemble: draws `obj` (already outlined) over a soft ground shadow ellipse.
export function withShadow(obj, shadows) {
  const out = new Px(obj.w, obj.h);
  for (const s of shadows || []) {
    const [cx, cy, rx, ry, a = 0.28] = s;
    out.ellipse(cx, cy, rx, ry, A(K.ink0, a));
  }
  out.blit(obj);
  return out;
}
// Rect shadow (soft: core + feathered 1px edge).
export function shadowRect(out, x, y, w, h, a = 0.26) {
  rect(out, x + 1, y, w - 2, h, A(K.ink0, a));
  rect(out, x, y + 1, 1, h - 2, A(K.ink0, a * 0.6));
  rect(out, x + w - 1, y + 1, 1, h - 2, A(K.ink0, a * 0.6));
  return out;
}

// Standard structure canvas: returns {p, ox, oy, W, Hh} with origin = footprint top-left.
export function canvasFor(wT, hT, top) { const W = wT * 16, Hh = hT * 16 + top; return { p: new Px(W, Hh), W, Hh, oy: top }; }

// Final assembly: object layer -> outline -> over shadow layer.
export function finish(obj, shadowFn, ol = K.ink1) {
  if (ol) obj.outline(ol);
  const out = new Px(obj.w, obj.h);
  if (shadowFn) shadowFn(out);
  out.blit(obj);
  return out;
}

// Deterministic tiny hash -> [0,1)
export const hf = (a, b, s = 0) => hash2(a, b, s) / 4294967296;

// Mirror helper for rotations (Px.mirrorX exists, re-export for clarity)
export const mirror = (p) => p.mirrorX();
export { Px };
