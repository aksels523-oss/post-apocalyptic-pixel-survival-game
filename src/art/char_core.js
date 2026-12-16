// Character/creature art core: an indexed pixel buffer ("IB") whose cells hold material codes
// (group << 3 | shade) instead of colours. Layers are drawn in material groups (the SKIN / HAIR /
// CLOTH1 / CLOTH2 / ACC / EYES masks of DESIGN 4.6, plus fixed materials), then the whole figure is
// recoloured in one pass through a per-spec lookup table. Any colour combination therefore works,
// and recolouring costs one table lookup per pixel.
import { Px, col, mix, PAL } from './core.js';

// ---------------------------------------------------------------- material groups
export const G = {
  SP: 0,        // special: code 0 = empty, code 1 = erase marker (templates)
  INK: 1,       // 0 ink0, 1 ink1 (outline), 2 ink2, 3 soft line
  SKIN: 2, HAIR: 3, TOP: 4, BOT: 5, HAT: 6, FACE: 7, BACK: 8,
  EYE: 9,       // 0 lash/dark, 1 iris, 2 white, 3 glow, 4 glow hi
  LEATHER: 10, METAL: 11, RUST: 12, TECH: 13, FUR: 14, STRAW: 15, RAG: 16, SHIRT: 17,
  WOOD: 18, AMBER: 19, BONE: 20, GHOUL: 21, TAN: 22, DARK: 23, OLIVE: 24, PELT: 25, PELT2: 26,
  CLAW: 27, NOSE: 28, X1: 29, X2: 30, X3: 31,
};
export const code = (g, s) => (g << 3) | s;
export const EMPTY = 0, ERASE = 1;
export const OUT = code(G.INK, 1);
export const grp = (c) => c >> 3;
export const shd = (c) => c & 7;

// ---------------------------------------------------------------- ramps
// 3-colour ramp [dark, mid, light] -> 5 shades [deep, dark, mid, light, hi] with hue shifting:
// shadows lean purple/blue, highlights lean warm yellow.
const SHADOW_HUE = '#2a1838', LIGHT_HUE = '#fff2c8';
export function ramp5(r3, deep = 0.42, hi = 0.38) {
  return [mix(r3[0], SHADOW_HUE, deep), col(r3[0]), col(r3[1]), col(r3[2]), mix(r3[2], LIGHT_HUE, hi)];
}
export function ramp5c(c0, c1, c2, c3, c4) { return [col(c0), col(c1), col(c2), col(c3), col(c4)]; }

// Fixed material ramps (5 shades each).
export const FIXED = {
  [G.INK]: [col(PAL.ink0), col(PAL.ink1), col(PAL.ink2), col('#4a3a44'), col('#5e4c54')],
  [G.LEATHER]: ramp5c('#2a1610', '#4a2a1a', '#6e4024', '#94603a', '#b8845a'),
  [G.METAL]: ramp5c('#262a36', '#4b5361', '#6d7787', '#96a0ae', '#c9d0d8'),
  [G.RUST]: ramp5c('#3a1a14', '#6a3020', '#94492a', '#bb6a3c', '#d99060'),
  [G.TECH]: ramp5c('#0e3a45', '#136a74', '#1fa4a3', '#48d8c8', '#b6fff0'),
  [G.FUR]: ramp5c('#6f6a78', '#a69c9c', '#cfc6bc', '#ebe4d8', '#fbf6ec'),
  [G.STRAW]: ramp5c('#6a4a1c', '#9a7430', '#c8a050', '#e4c674', '#f6e2a0'),
  [G.RAG]: ramp5c('#3d0f17', '#6e1a25', '#a82b32', '#d2483e', '#f07a5e'),
  [G.SHIRT]: ramp5c('#6a5a5a', '#9c8c84', '#c8b8a6', '#e4d6c2', '#f6ecdc'),
  [G.WOOD]: ramp5c('#2a1810', '#4a2c1a', '#704424', '#966034', '#bc8450'),
  [G.AMBER]: ramp5c('#6b3410', '#b5611b', '#ec9a2c', '#ffcd5a', '#fff1a8'),
  [G.BONE]: ramp5c('#5a4e46', '#8a7c6c', '#b4a690', '#d8ccb4', '#f2ead8'),
  [G.GHOUL]: ramp5c('#2c3330', '#4a5650', '#6f7f72', '#9cab92', '#c8d4b8'),
  [G.TAN]: ramp5c('#4a3424', '#7a5a3c', '#a88158', '#cca878', '#e8cc9c'),
  [G.DARK]: ramp5c('#16121a', '#24202a', '#36323e', '#4c4856', '#686474'),
  [G.OLIVE]: ramp5c('#262a18', '#3f4426', '#5a6034', '#7c8248', '#a2a666'),
  [G.CLAW]: ramp5c('#1c1418', '#3a2e30', '#5e5052', '#857676', '#b0a4a0'),
  [G.NOSE]: ramp5c('#120d12', '#241a22', '#3a2a33', '#5a4650', '#d88a9a'),
};

// Builds a 256-entry LUT. groups: { [groupId]: [5 packed colours] } (missing -> FIXED).
export function makeLUT(groups) {
  const lut = new Uint32Array(256);
  for (let g = 1; g < 32; g++) {
    const r = groups[g] || FIXED[g];
    if (!r) continue;
    for (let s = 0; s < 8; s++) lut[(g << 3) | s] = r[Math.min(s, r.length - 1)];
  }
  return lut;
}

// ---------------------------------------------------------------- indexed buffer
export class IB {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h); }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  set(x, y, c) {
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c === ERASE ? 0 : c;
    return this;
  }
  // set only where something is already drawn
  over(x, y, c) { if (this.get(x, y)) this.set(x, y, c); return this; }
  // set only where empty
  under(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h && !this.d[y * this.w + x]) this.d[y * this.w + x] = c; return this; }
  rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c); return this; }
  hline(x0, x1, y, c) { if (x1 < x0) [x0, x1] = [x1, x0]; for (let i = x0; i <= x1; i++) this.set(i, y, c); return this; }
  vline(x, y0, y1, c) { if (y1 < y0) [y0, y1] = [y1, y0]; for (let j = y0; j <= y1; j++) this.set(x, j, c); return this; }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }
  // filled ellipse; fn(x,y,nx,ny) may return a code (nx,ny = normalised offsets) or c is used
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, typeof c === 'function' ? c(x, y, nx, ny) : c);
      }
    }
    return this;
  }
  poly(pts, c) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const xs = [], yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, c);
    }
    return this;
  }
  // Blit a template/IB. remap: optional Uint8Array(32) group -> group. Codes 0 skipped, ERASE clears.
  blit(t, dx = 0, dy = 0, flip = false, remap = null) {
    const tw = t.w, th = t.h, td = t.d;
    for (let y = 0; y < th; y++) {
      const yy = dy + y;
      if (yy < 0 || yy >= this.h) continue;
      for (let x = 0; x < tw; x++) {
        let c = td[y * tw + (flip ? tw - 1 - x : x)];
        if (!c) continue;
        const xx = dx + x;
        if (xx < 0 || xx >= this.w) continue;
        if (c === ERASE) { this.d[yy * this.w + xx] = 0; continue; }
        if (remap) c = (remap[c >> 3] << 3) | (c & 7);
        this.d[yy * this.w + xx] = c;
      }
    }
    return this;
  }
  // Shift the shade of existing pixels of the given groups (or all non-ink) inside a rect.
  shade(x, y, w, h, delta, groups = null) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const c = this.get(i, j);
      if (!c || c >> 3 === G.INK) continue;
      if (groups && !groups.includes(c >> 3)) continue;
      this.set(i, j, (c & ~7) | Math.max(0, Math.min(4, (c & 7) + delta)));
    }
    return this;
  }
  mirrored() {
    const o = new IB(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x];
    return o;
  }
  clone() { const o = new IB(this.w, this.h); o.d.set(this.d); return o; }
  // Add an outline (code oc) around non-empty pixels (4-neighbourhood, or 8 with diag).
  outline(oc = OUT, diag = false, skip = null) {
    const w = this.w, h = this.h, s = this.d.slice();
    const on = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      const c = s[y * w + x];
      return c !== 0 && !(skip && skip(c));
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (s[y * w + x]) continue;
      let n = on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1);
      if (!n && diag) n = on(x - 1, y - 1) || on(x + 1, y - 1) || on(x - 1, y + 1) || on(x + 1, y + 1);
      if (n) this.d[y * w + x] = oc;
    }
    return this;
  }
  // Convert to an RGBA pixel buffer through a LUT.
  toPx(lut, extra = null) {
    const p = new Px(this.w, this.h);
    const d = this.d, o = p.d;
    for (let i = 0; i < d.length; i++) { const c = d[i]; if (c) o[i] = lut[c]; }
    if (extra) extra(p);
    return p;
  }
}

// ---------------------------------------------------------------- templates
// Rows of chars -> IB. legend chars: '.' empty, 'x' erase, 'o' outline (ink1), 'k' ink2, 'K' ink0,
// digits 0-4 -> group P shades, a-e -> group Q shades 0-4, f-j -> group R shades 0-4,
// plus any explicit extra mapping {char: code}.
export function tpl(rows, P = G.SKIN, Q = G.SKIN, R = G.SKIN, extra = null) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const t = new IB(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      let c = 0;
      if (extra && extra[ch] !== undefined) c = extra[ch];
      else if (ch === '.' || ch === ' ') c = 0;
      else if (ch === 'x') c = ERASE;
      else if (ch === 'o') c = OUT;
      else if (ch === 'k') c = code(G.INK, 2);
      else if (ch === 'K') c = code(G.INK, 0);
      else if (ch >= '0' && ch <= '4') c = code(P, ch.charCodeAt(0) - 48);
      else if (ch >= 'a' && ch <= 'e') c = code(Q, ch.charCodeAt(0) - 97);
      else if (ch >= 'f' && ch <= 'j') c = code(R, ch.charCodeAt(0) - 102);
      t.d[y * w + x] = c;
    }
  }
  return t;
}

// Lazily-built memo helper.
export function memo(fn) { const m = new Map(); return (k) => { let v = m.get(k); if (v === undefined) { v = fn(k); m.set(k, v); } return v; }; }

// Group remap table builder: remapOf({ [from]: to, ... })
export function remapOf(map) {
  const r = new Uint8Array(32);
  for (let i = 0; i < 32; i++) r[i] = i;
  for (const k of Object.keys(map)) r[+k] = map[k];
  return r;
}

// Directional "form" shading for procedural creature bodies: for each non-ink pixel of the given
// groups, darken where the pixel below/right is outside the shape, brighten where above/left is.
export function formShade(ib, groups, opts = {}) {
  const { top = 1, left = 0, bottom = -1, right = 0, lower = null } = opts;
  const w = ib.w, h = ib.h, s = ib.d.slice();
  const inG = (c) => c && groups.includes(c >> 3);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : s[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = s[y * w + x];
    if (!inG(c)) continue;
    let d = 0;
    if (!inG(at(x, y - 1))) d += top;
    if (!inG(at(x - 1, y))) d += left;
    if (!inG(at(x, y + 1))) d += bottom;
    if (!inG(at(x + 1, y))) d += right;
    if (lower && lower(x, y)) d -= 1;
    if (d) ib.d[y * w + x] = (c & ~7) | Math.max(0, Math.min(4, (c & 7) + d));
  }
  return ib;
}
