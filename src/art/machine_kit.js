// Shared drawing kit for machine sprites (machines art agent). Pure helpers, no registration.
// Colours are pre-packed uint32 (see core.col). Light comes from the TOP-LEFT.
import { PAL, col, Px } from './core.js';

export const C = {};
for (const k of Object.keys(PAL)) C[k] = col(PAL[k]);
export const INK = C.ink1;

// packed colour with a new alpha (0..1)
export const withA = (c, a) => (((c & 0x00ffffff) | (Math.round(a * 255) << 24)) >>> 0);
export const SHADOW = col('rgba(20,12,24,0.30)');
export const SHADOW2 = col('rgba(20,12,24,0.18)');

// Material ramp: o outline, d dark, m mid, l light, h highlight, s specular (optional).
export function mat(d, m, l, h, s, o = 'ink1') {
  const g = (n) => (typeof n === 'number' ? n : n ? col(PAL[n] || n) : 0);
  return { o: g(o), d: g(d), m: g(m), l: g(l), h: g(h), s: g(s || h) };
}
export const M = {
  steel: mat('stn1', 'stn2', 'stn3', 'stn4', '#e4e9ee'),
  dsteel: mat('stn0', 'stn1', 'stn2', 'stn3', 'stn4'),
  iron: mat('ink2', 'stn0', 'stn1', 'stn2', 'stn3'),
  warm: mat('con0', 'con1', 'con2', 'con3', 'con4'),
  stone: mat('con1', 'con2', 'con3', 'con4', '#ece4da'),
  rust: mat('rust0', 'rust1', 'rust2', 'rust3', 'rust4'),
  brick: mat('rust0', 'rust1', 'rust2', 'rust3', 'rust4'),
  wood: mat('wood0', 'wood1', 'wood2', 'wood3', 'wood4'),
  blue: mat('blu0', 'blu1', 'blu2', 'blu3', 'blu4'),
  olive: mat('dry0', 'dry1', 'dry2', 'dry3', 'dry4'),
  amber: mat('amb0', 'amb1', 'amb2', 'amb3', 'amb4'),
  tech: mat('tech0', 'tech1', 'tech2', 'tech3', 'tech4'),
  red: mat('red0', 'red1', 'red2', 'red3', 'red4'),
  green: mat('grn0', 'grn1', 'grn2', 'grn3', 'grn4'),
  purple: mat('pur0', 'pur1', 'pur2', 'pur3', 'pur4'),
  sand: mat('sand0', 'sand1', 'sand2', 'sand3', 'sand4'),
  dark: mat('ink1', 'ink2', 'stn0', 'stn1', 'stn2', 'ink0'),
  cream: mat('con2', 'con3', 'con4', '#ece4da', '#f8f2ea'),
};

// Palette-consistent darken / lighten maps (each ramp colour -> next shade).
const DARKER = new Map(), LIGHTER = new Map();
{
  const ramps = {};
  for (const k of Object.keys(PAL)) {
    const mm = /^([a-z]+)(\d)$/.exec(k);
    if (!mm || PAL[k].startsWith('rgba')) continue;
    (ramps[mm[1]] = ramps[mm[1]] || [])[+mm[2]] = col(PAL[k]);
  }
  for (const r of Object.values(ramps)) {
    for (let i = 0; i < r.length; i++) {
      if (r[i] === undefined) continue;
      if (!DARKER.has(r[i])) DARKER.set(r[i], i > 0 && r[i - 1] !== undefined ? r[i - 1] : C.ink1);
      if (!LIGHTER.has(r[i]) && i + 1 < r.length && r[i + 1] !== undefined) LIGHTER.set(r[i], r[i + 1]);
    }
  }
  DARKER.set(C.ink2, C.ink1); DARKER.set(C.ink1, C.ink0); LIGHTER.set(C.ink1, C.ink2);
}
export function darken(p, x, y, w, h, maskFn) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    if (!p.inb(i, j) || (maskFn && !maskFn(i, j))) continue;
    const k = j * p.w + i, v = p.d[k];
    if (v >>> 24 !== 255 || v === C.ink1 || v === C.ink0) continue;
    const d = DARKER.get(v);
    if (d !== undefined) p.d[k] = d;
  }
}
export function lighten(p, x, y, w, h, maskFn) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    if (!p.inb(i, j) || (maskFn && !maskFn(i, j))) continue;
    const k = j * p.w + i, v = p.d[k];
    const d = LIGHTER.get(v);
    if (d !== undefined) p.d[k] = d;
  }
}
export const darker = (c) => DARKER.get(c) ?? c;
export const lighter = (c) => LIGHTER.get(c) ?? c;

// ---------------------------------------------------------------- primitives
// Opaque/alpha pixel write with packed colour.
export function put(p, x, y, c) {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h || !c) return;
  if (c >>> 24 === 255) p.d[y * p.w + x] = c; else p.set(x, y, c);
}
export function fill(p, x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(p, i, j, c); }
export function hl(p, x0, x1, y, c) { if (x1 < x0) [x0, x1] = [x1, x0]; for (let i = x0; i <= x1; i++) put(p, i, y, c); }
export function vl(p, x, y0, y1, c) { if (y1 < y0) [y0, y1] = [y1, y0]; for (let j = y0; j <= y1; j++) put(p, x, j, c); }
export function frame(p, x, y, w, h, c) { hl(p, x, x + w - 1, y, c); hl(p, x, x + w - 1, y + h - 1, c); vl(p, x, y, y + h - 1, c); vl(p, x + w - 1, y, y + h - 1, c); }
// rect outline with the 4 corner pixels left out (soft corners)
export function rframe(p, x, y, w, h, c) { hl(p, x + 1, x + w - 2, y, c); hl(p, x + 1, x + w - 2, y + h - 1, c); vl(p, x, y + 1, y + h - 2, c); vl(p, x + w - 1, y + 1, y + h - 2, c); }

// Recolour every opaque pixel that is not outline: used for silhouettes.
export function silhouette(p, c) { for (let i = 0; i < p.d.length; i++) if (p.d[i] >>> 24) p.d[i] = c; return p; }

// Layer helper: draw into a scratch layer, outline it in ink (4-neighbour), composite onto dst.
// bb = [x, y, w, h] limits the outline/composite work (shape must lie inside it).
export function layer(dst, drawFn, bb, oc = INK) {
  const l = new Px(dst.w, dst.h);
  drawFn(l);
  const W = dst.w, H = dst.h, s = l.d;
  const x0 = bb ? Math.max(0, bb[0] - 1) : 0, y0 = bb ? Math.max(0, bb[1] - 1) : 0;
  const x1 = bb ? Math.min(W - 1, bb[0] + bb[2]) : W - 1, y1 = bb ? Math.min(H - 1, bb[1] + bb[3]) : H - 1;
  const ol = [];
  if (oc) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (s[i] >>> 24) continue;
    if ((x > 0 && s[i - 1] >>> 24) || (x < W - 1 && s[i + 1] >>> 24) || (y > 0 && s[i - W] >>> 24) || (y < H - 1 && s[i + W] >>> 24)) ol.push(i);
  }
  for (const i of ol) s[i] = oc;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = s[y * W + x];
    if (!(v >>> 24)) continue;
    if (v >>> 24 === 255) dst.d[y * W + x] = v; else dst.set(x, y, v);
  }
  return dst;
}

// 3/4 box: (x,y) top-left of the outline, w total width, top = top-face rows (incl. top outline),
// front = front-face rows (incl. bottom outline). Top face light, front face mid, lit top-left edges.
export function box(p, x, y, w, top, front, m, o = {}) {
  const x1 = x + w - 1, yF = y + top, y1 = y + top + front - 1;
  fill(p, x, y, w, top + front, m.o);
  if (top > 1) {
    fill(p, x + 1, y + 1, w - 2, top - 1, o.topC || m.l);
    if (!o.noHi) { hl(p, x + 1, x1 - 1, y + 1, m.h); vl(p, x + 1, y + 1, yF - 1, m.h); }
    if (o.rim !== false && top > 2) hl(p, x + 1, x1 - 1, yF - 1, o.rimC || m.h);
  }
  if (front > 1) {
    fill(p, x + 1, yF, w - 2, front - 1, o.frontC || m.m);
    if (o.leftC) vl(p, x + 1, yF, y1 - 1, o.leftC);
    vl(p, x1 - 1, yF, y1 - 1, m.d);
    if (front > 3) hl(p, x + 1, x1 - 1, y1 - 1, m.d);
  }
  return p;
}
// Plain bevelled plate (flat panel seen from above): light fill, top-left highlight, bottom-right shade.
export function plate(p, x, y, w, h, m, o = {}) {
  fill(p, x, y, w, h, o.fill || m.l);
  hl(p, x, x + w - 1, y, m.h); vl(p, x, y, y + h - 1, m.h);
  hl(p, x, x + w - 1, y + h - 1, m.m); vl(p, x + w - 1, y, y + h - 1, m.m);
  if (o.outline) frame(p, x - 1, y - 1, w + 2, h + 2, m.o);
}
export function rivet(p, x, y, m) { put(p, x, y, m.h); put(p, x + 1, y + 1, m.d); }
export function rivetDot(p, x, y, c) { put(p, x, y, c); }

// Vertical cylinder (tank/drum seen from 3/4). (x,y): top-left of bounding box incl. outline.
// w: width incl. outline, h: total height, cap: height of the top ellipse.
export function cylV(p, x, y, w, h, cap, m, o = {}) {
  const rx = w / 2, cx = x + rx, ry = cap / 2, top = y + ry, bot = y + h - ry;
  const band = (i) => { // column shade by position (light from the left)
    const t = (i + 0.5 - x) / w;
    if (t < 0.18) return m.l; if (t < 0.42) return m.h; if (t < 0.62) return m.l; if (t < 0.84) return m.m; return m.d;
  };
  for (let j = Math.floor(y); j < y + h; j++) for (let i = x; i < x + w; i++) {
    const dx = (i + 0.5 - cx) / rx;
    const yb = bot + Math.sqrt(Math.max(0, 1 - dx * dx)) * ry; // bottom ellipse
    const yt = top - Math.sqrt(Math.max(0, 1 - dx * dx)) * ry; // top ellipse
    if (j + 0.5 > yb || j + 0.5 < yt) continue;
    put(p, i, j, band(i));
  }
  // top cap
  if (cap > 1 && !o.noCap) {
    for (let j = Math.floor(y); j < top + ry + 1; j++) for (let i = x; i < x + w; i++) {
      const dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - top) / ry;
      if (dx * dx + dy * dy <= 1) put(p, i, j, o.capC || ((dx + dy) < -0.6 ? m.s : m.h));
    }
    if (o.capRing !== false) for (let i = x; i < x + w; i++) {
      // rim line at the cap's lower edge
      const dx = (i + 0.5 - cx) / rx; if (Math.abs(dx) > 1) continue;
      const yy = Math.floor(top + Math.sqrt(1 - dx * dx) * ry - 0.01);
      put(p, i, yy, o.rimC || m.m);
    }
  }
  return p;
}
// Horizontal cylinder along x (drum lying down). (x,y): top-left; w,h incl. outline; end: ellipse width.
export function cylH(p, x, y, w, h, end, m, o = {}) {
  const ry = h / 2, cy = y + ry, rx = end / 2, left = x + rx, right = x + w - rx;
  const band = (j) => {
    const t = (j + 0.5 - y) / h;
    if (t < 0.16) return m.l; if (t < 0.38) return m.h; if (t < 0.58) return m.l; if (t < 0.8) return m.m; return m.d;
  };
  for (let j = y; j < y + h; j++) for (let i = Math.floor(x); i < x + w; i++) {
    const dy = (j + 0.5 - cy) / ry;
    const xr = right + Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
    const xl = left - Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
    if (i + 0.5 > xr || i + 0.5 < xl) continue;
    put(p, i, j, band(j));
  }
  if (!o.noCap) for (let j = y; j < y + h; j++) for (let i = Math.floor(x); i < left + rx + 1; i++) {
    const dx = (i + 0.5 - left) / rx, dy = (j + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) put(p, i, j, o.capC || m.m);
  }
  return p;
}

// Diagonal warning stripes inside a rect.
export function stripes(p, x, y, w, h, c1, c2, period = 4, mask) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    if (mask && !mask(i, j)) continue;
    put(p, i, j, ((i + j) % period + period) % period < period / 2 ? c1 : c2);
  }
}
// Horizontal vent slats.
export function vents(p, x, y, w, h, m, step = 2) {
  for (let j = 0; j < h; j++) hl(p, x, x + w - 1, y + j, j % step === 0 ? m.d : m.m);
}
// Small indicator lamp: 1-2 px with a soft halo when on.
export function lamp(p, x, y, on, r, size = 1, halo = true) {
  // r: ramp object (amber/tech/red/green); on: 0 off, 1 dim, 2 lit
  if (on >= 2 && halo) {
    for (let j = -1; j <= size; j++) for (let i = -1; i <= size; i++) {
      if ((i === -1 || i === size) && (j === -1 || j === size)) continue;
      if (i >= 0 && i < size && j >= 0 && j < size) continue;
      p.set(x + i, y + j, withA(r.l, 0.45));
    }
  }
  const c = on >= 2 ? r.h : on === 1 ? r.m : r.d;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) put(p, x + i, y + j, c);
  if (on >= 2 && size > 1) put(p, x, y, r.s);
}
// Soft cast shadow (semi-transparent) in a rect, used under/right of bodies.
export function shadowRect(p, x, y, w, h, c = SHADOW) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (p.inb(i, j) && !(p.d[j * p.w + i] >>> 24)) p.set(i, j, c);
}
export function shadowEll(p, cx, cy, rx, ry, c = SHADOW) {
  for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++) for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) {
    const dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1 && p.inb(i, j) && !(p.d[j * p.w + i] >>> 24)) p.set(i, j, c);
  }
}
// Filled ellipse / disc with packed colour (opaque fast path).
export function ell(p, cx, cy, rx, ry, c) {
  for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++) for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) {
    const dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) put(p, i, j, c);
  }
}
// Thick line (square brush of size s).
export function tline(p, x0, y0, x1, y1, c, s = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) put(p, x0 + i, y0 + j, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
// Gear seen from above/front: disc with n teeth, rotated by angle a (radians).
export function gear(p, cx, cy, r, n, a, m, o = {}) {
  const rIn = r - 1.6;
  for (let j = Math.floor(cy - r - 1); j <= Math.ceil(cy + r + 1); j++) for (let i = Math.floor(cx - r - 1); i <= Math.ceil(cx + r + 1); i++) {
    const dx = i + 0.5 - cx, dy = (j + 0.5 - cy) / (o.sy || 1), d = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx) - a;
    const tooth = Math.cos(ang * n) > 0.1;
    if (d <= rIn || (tooth && d <= r)) {
      let c = m.l;
      if (d > rIn - 1.2 && (dx + dy) > 0) c = m.m;
      if (d > rIn - 1.2 && (dx + dy) < -1) c = m.h;
      if (d <= (o.hub || 1.6)) c = m.d;
      put(p, i, j, c);
    }
  }
}
export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
