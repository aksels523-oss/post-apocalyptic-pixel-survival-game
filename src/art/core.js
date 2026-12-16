// Sprite registry + fast pixel-buffer drawing helpers. All art is generated at runtime.
// Art modules: `export function register(S) { S.add('key', px, ax, ay) ... }`
import { PAL, PAINTS, MASKS } from './palette.js';
import { mulberry32, hash2 } from '../util/rng.js';
export { PAL, PAINTS, MASKS, hash2 };

// ---------------------------------------------------------------- colours
const colorCache = new Map();
// Packs a colour into a little-endian RGBA uint32 (matches ImageData byte order).
export function col(c) {
  if (typeof c === 'number') return c >>> 0;
  if (c == null) return 0;
  let v = colorCache.get(c);
  if (v !== undefined) return v;
  let r = 0, g = 0, b = 0, a = 255;
  if (c[0] === '#') {
    if (c.length === 4) { r = parseInt(c[1] + c[1], 16); g = parseInt(c[2] + c[2], 16); b = parseInt(c[3] + c[3], 16); }
    else { r = parseInt(c.slice(1, 3), 16); g = parseInt(c.slice(3, 5), 16); b = parseInt(c.slice(5, 7), 16); if (c.length === 9) a = parseInt(c.slice(7, 9), 16); }
  } else if (c.startsWith('rgb')) {
    const n = c.slice(c.indexOf('(') + 1, c.indexOf(')')).split(',').map((s) => parseFloat(s));
    r = n[0]; g = n[1]; b = n[2]; a = n.length > 3 ? Math.round(n[3] * 255) : 255;
  } else if (PAL[c]) return col(PAL[c]);
  v = (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
  colorCache.set(c, v);
  return v;
}
export const rgbaOf = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24];
export function mix(c1, c2, t) {
  const a = rgbaOf(col(c1)), b = rgbaOf(col(c2));
  const m = (i) => Math.round(a[i] + (b[i] - a[i]) * t);
  return ((m(3) << 24) | (m(2) << 16) | (m(1) << 8) | m(0)) >>> 0;
}
export const rand = (seed) => mulberry32(seed >>> 0);

// 4x4 Bayer matrix for ordered dithering (values 0..15).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16;

// ---------------------------------------------------------------- pixel buffer
export class Px {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  static fromCanvas(cnv) {
    const p = new Px(cnv.width, cnv.height);
    const id = cnv.getContext('2d').getImageData(0, 0, cnv.width, cnv.height);
    p.d.set(new Uint32Array(id.data.buffer));
    return p;
  }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { x |= 0; y |= 0; return this.inb(x, y) ? this.d[y * this.w + x] : 0; }
  alpha(x, y) { return this.get(x, y) >>> 24; }
  opaque(x, y) { return this.alpha(x, y) > 0; }
  set(x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const v = col(c), a = v >>> 24;
    if (a === 255) this.d[y * this.w + x] = v;
    else if (a > 0) this._blend(y * this.w + x, v);
    return this;
  }
  _blend(i, v) {
    const dst = this.d[i], da = dst >>> 24, sa = (v >>> 24) / 255;
    if (da === 0) { this.d[i] = v; return; }
    const s = rgbaOf(v), d = rgbaOf(dst);
    const oa = sa + (da / 255) * (1 - sa);
    const ch = (k) => Math.round((s[k] * sa + d[k] * (da / 255) * (1 - sa)) / oa);
    this.d[i] = ((Math.round(oa * 255) << 24) | (ch(2) << 16) | (ch(1) << 8) | ch(0)) >>> 0;
  }
  erase(x, y) { if (this.inb(x, y)) this.d[y * this.w + x] = 0; return this; }
  fill(c) { const v = col(c); this.d.fill(v); return this; }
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
  // Filled ellipse centred at (cx,cy) (can be .5 values), radii rx, ry.
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
    return this;
  }
  disc(cx, cy, r, c) { return this.ellipse(cx, cy, r, r, c); }
  // Ellipse outline ring.
  ring(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
      for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
        const dx2 = (x + 0.5 - cx) / (rx - 1), dy2 = (y + 0.5 - cy) / (ry - 1);
        if (d <= 1 && dx2 * dx2 + dy2 * dy2 > 1) this.set(x, y, c);
      }
    }
    return this;
  }
  // Polygon fill (points [[x,y],...]) using even-odd scanline.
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
  // Adds a 1px outline around opaque pixels (4-neighbourhood; diag=true for 8).
  outline(c, diag = false) {
    const v = col(c), src = this.d.slice(), w = this.w, h = this.h;
    const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (src[y * w + x] >>> 24) > 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (op(x, y)) continue;
      let n = op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1);
      if (!n && diag) n = op(x - 1, y - 1) || op(x + 1, y - 1) || op(x - 1, y + 1) || op(x + 1, y + 1);
      if (n) this.d[y * w + x] = v;
    }
    return this;
  }
  // Recolours exact matches. map: {fromColor: toColor}.
  recolor(map) {
    const m = new Map();
    for (const k of Object.keys(map)) m.set(col(k), col(map[k]));
    for (let i = 0; i < this.d.length; i++) { const r = m.get(this.d[i]); if (r !== undefined) this.d[i] = r; }
    return this;
  }
  // Fill region with per-pixel choice among colours (weights optional), deterministic by seed.
  speckle(x, y, w, h, colors, seed = 1, density = 1, mask = null) {
    const r = rand(seed);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      if (mask && !mask(i, j)) continue;
      if (r() < density) this.set(i, j, colors[Math.floor(r() * colors.length)]);
    }
    return this;
  }
  // Ordered dither between c1 (t=0) and c2 (t=1) for t in [0,1].
  dither(x, y, w, h, c1, c2, t, mask = null) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      if (mask && !mask(i, j)) continue;
      this.set(i, j, bayer(i, j) < t ? c2 : c1);
    }
    return this;
  }
  blit(src, dx = 0, dy = 0, flipX = false) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const v = src.d[y * src.w + (flipX ? src.w - 1 - x : x)];
      if (v >>> 24) this.set(dx + x, dy + y, v);
    }
    return this;
  }
  clone() { const p = new Px(this.w, this.h); p.d.set(this.d); return p; }
  mirrorX() { const p = new Px(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x]; return p; }
  // Shift contents (used for simple animation frames).
  shifted(dx, dy) { const p = new Px(this.w, this.h); p.blit(this, dx, dy); return p; }
  crop(x, y, w, h) { const p = new Px(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.d[j * w + i] = this.get(x + i, y + j); return p; }
  toCanvas() {
    const c = makeCanvas(this.w, this.h);
    if (this.w && this.h) {
      const id = new ImageData(new Uint8ClampedArray(this.d.buffer.slice(0)), this.w, this.h);
      c.getContext('2d').putImageData(id, 0, 0);
    }
    return c;
  }
}
export const px = (w, h) => new Px(w, h);

// Build from string rows. legend: { '.': null, 'a': '#hex' | 'palName' }.
export function fromRows(rows, legend) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const p = new Px(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < rows[y].length; x++) {
    const ch = rows[y][x], c = legend[ch];
    if (c) p.set(x, y, PAL[c] || c);
  }
  return p;
}
export function shadowEllipse(p, cx, cy, rx, ry, alpha = 0.32) {
  p.ellipse(cx, cy, rx, ry, `rgba(20,12,24,${alpha})`);
  return p;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w); c.height = Math.max(1, h);
  return c;
}

// ---------------------------------------------------------------- registry
const DEFAULT_PAINT = ['#613a22', '#8a5630', '#b57a45'];
const PAINT_V = MASKS.paint.map(col);

class SpriteRegistry {
  constructor() {
    this.m = new Map();
    this.warned = new Set();
    this.counts = new Map();
    this.icons = new Map();
    this._missing = null;
    this.packed = false;
  }
  // src: Px or canvas. ax, ay: anchor in sprite pixels. opts.paint: default [d,m,l] for paint masks.
  add(key, src, ax = 0, ay = 0, opts = {}) {
    let hasPaint = false;
    if (src instanceof Px) {
      for (let i = 0; i < src.d.length; i++) { const v = src.d[i]; if (v === PAINT_V[0] || v === PAINT_V[1] || v === PAINT_V[2]) { hasPaint = true; break; } }
      src = src.toCanvas();
    } else if (opts.hasPaint) hasPaint = true;
    this.m.set(key, { img: src, sx: 0, sy: 0, w: src.width, h: src.height, ax, ay, hasPaint, paintDef: opts.paint || null });
    this.counts.clear();
    return this;
  }
  has(key) { return this.m.has(key); }
  keys() { return [...this.m.keys()]; }
  missing() {
    if (!this._missing) {
      const p = new Px(16, 16);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#120d12');
      this._missing = { img: p.toCanvas(), sx: 0, sy: 0, w: 16, h: 16, ax: 0, ay: 0, hasPaint: false };
    }
    return this._missing;
  }
  get(key) {
    const e = this.m.get(key);
    if (e) return e;
    if (!this.warned.has(key)) { this.warned.add(key); if (this.warned.size < 60) console.warn('[sprites] missing', key); }
    return this.missing();
  }
  // Number of consecutive variants registered as `${prefix}0`, `${prefix}1`, ...
  count(prefix) {
    let n = this.counts.get(prefix);
    if (n === undefined) { n = 0; while (this.m.has(prefix + n)) n++; this.counts.set(prefix, n); }
    return n;
  }
  _extract(e) {
    const c = makeCanvas(e.w, e.h);
    c.getContext('2d').drawImage(e.img, e.sx, e.sy, e.w, e.h, 0, 0, e.w, e.h);
    return Px.fromCanvas(c);
  }
  // Derived sprite with PAINT masks replaced by paint idx (0 = sprite default).
  painted(key, idx = 0) {
    const dk = key + '|p' + idx;
    if (this.m.has(dk)) return dk;
    const e = this.m.get(key);
    if (!e) return key;
    const ramp = (idx > 0 && PAINTS[idx] && PAINTS[idx].ramp) || e.paintDef || DEFAULT_PAINT;
    const p = this._extract(e);
    p.recolor({ [MASKS.paint[0]]: ramp[0], [MASKS.paint[1]]: ramp[1], [MASKS.paint[2]]: ramp[2] });
    this.m.set(dk, { img: p.toCanvas(), sx: 0, sy: 0, w: e.w, h: e.h, ax: e.ax, ay: e.ay, hasPaint: false });
    return dk;
  }
  // Derived sprite recoloured by an arbitrary map (cached under tag).
  recolored(key, map, tag) {
    const dk = key + '|r' + tag;
    if (this.m.has(dk)) return dk;
    const e = this.m.get(key);
    if (!e) return key;
    const p = this._extract(e).recolor(map);
    this.m.set(dk, { img: p.toCanvas(), sx: 0, sy: 0, w: e.w, h: e.h, ax: e.ax, ay: e.ay, hasPaint: false });
    return dk;
  }
  // Draw sprite with its anchor at (x,y). paint: paint index for paintable sprites.
  draw(ctx, key, x, y, flip = false, paint = 0) {
    let e = this.get(key);
    if (e.hasPaint) e = this.get(this.painted(key, paint));
    const dx = Math.round(x - (flip ? e.w - e.ax : e.ax)), dy = Math.round(y - e.ay);
    if (flip) {
      ctx.save(); ctx.translate(dx + e.w, dy); ctx.scale(-1, 1);
      ctx.drawImage(e.img, e.sx, e.sy, e.w, e.h, 0, 0, e.w, e.h);
      ctx.restore();
    } else ctx.drawImage(e.img, e.sx, e.sy, e.w, e.h, dx, dy, e.w, e.h);
  }
  // Data-URL icon for DOM use (cached). scale: integer upscale.
  icon(key, paint = 0, scale = 1) {
    const ck = key + '#' + paint + 'x' + scale;
    let u = this.icons.get(ck);
    if (u) return u;
    let e = this.get(key);
    if (e.hasPaint) e = this.get(this.painted(key, paint));
    const c = makeCanvas(e.w * scale, e.h * scale);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(e.img, e.sx, e.sy, e.w, e.h, 0, 0, e.w * scale, e.h * scale);
    u = c.toDataURL();
    this.icons.set(ck, u);
    return u;
  }
  // Pack all base sprites into atlas canvases (fewer texture switches when drawing).
  pack(size = 2048) {
    const entries = [...this.m.values()].filter((e) => e.w <= size && e.h <= size && e.img.width === e.w && e.img.height === e.h && e.sx === 0);
    entries.sort((a, b) => b.h - a.h || b.w - a.w);
    let atlas = null, ctx = null, x = 0, y = 0, rowH = 0;
    const newAtlas = () => { atlas = makeCanvas(size, size); ctx = atlas.getContext('2d'); x = 0; y = 0; rowH = 0; };
    newAtlas();
    for (const e of entries) {
      if (x + e.w > size) { x = 0; y += rowH + 1; rowH = 0; }
      if (y + e.h > size) newAtlas();
      ctx.drawImage(e.img, x, y);
      e.img = atlas; e.sx = x; e.sy = y;
      x += e.w + 1; rowH = Math.max(rowH, e.h);
    }
    this.packed = true;
  }
}
export const S = new SpriteRegistry();
