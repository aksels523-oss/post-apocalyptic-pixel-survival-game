// Item icon toolkit (items art agent). Icons are authored as character rows (interior only);
// the 1px ink outline is added automatically, the result is centred in 16x16 (icon) / 8x8 (mini).
import { PAL, Px, col, makeCanvas } from './core.js';

// ---------------------------------------------------------------- ramps (dark -> light), PAL names
export const RP = {
  ink: ['ink0', 'ink1', 'ink2'],
  wood: ['wood0', 'wood1', 'wood2', 'wood3', 'wood4'],
  lwood: ['wood1', 'wood2', 'wood3', 'wood4', 'sand3', 'sand4'],
  stone: ['stn0', 'stn1', 'stn2', 'con3', 'con4'],
  iron: ['stn0', 'stn1', 'stn2', 'stn3', 'stn4'],
  steel: ['stn1', 'snow0', 'snow1', 'snow2', 'snow3', 'snow4'],
  copper: ['rust0', 'rust1', 'rust2', 'rust3', 'rust4', 'amb4'],
  rust: ['rust0', 'rust1', 'rust2', 'rust3', 'rust4'],
  brass: ['amb0', 'amb1', 'amb2', 'amb3', 'amb4'],
  tech: ['tech0', 'tech1', 'tech2', 'tech3', 'tech4'],
  grn: ['grn0', 'grn1', 'grn2', 'grn3', 'grn4', 'grn5'],
  red: ['red0', 'red1', 'red2', 'red3', 'red4'],
  dirt: ['dirt0', 'dirt1', 'dirt2', 'dirt3', 'dirt4'],
  sand: ['sand0', 'sand1', 'sand2', 'sand3', 'sand4'],
  dry: ['dry0', 'dry1', 'dry2', 'dry3', 'dry4'],
  dead: ['dead0', 'dead1', 'dead2', 'dead3', 'dead4'],
  con: ['con0', 'con1', 'con2', 'con3', 'con4'],
  wat: ['wat0', 'wat1', 'wat2', 'wat3', 'wat4', 'wat5'],
  snow: ['snow0', 'snow1', 'snow2', 'snow3', 'snow4'],
  amb: ['amb0', 'amb1', 'amb2', 'amb3', 'amb4'],
  pur: ['pur0', 'pur1', 'pur2', 'pur3', 'pur4'],
  blu: ['blu0', 'blu1', 'blu2', 'blu3', 'blu4'],
  gho: ['gho0', 'gho1', 'gho2', 'gho3', 'gho4'],
  bone: ['con1', 'con2', 'con3', 'con4', 'snow3'],
  leather: ['dirt0', 'dirt1', 'dirt2', 'dirt3', 'dirt4'],
  glass: ['wat2', 'wat3', 'wat4', 'wat5', 'snow3', 'snow4'],
  paper: ['sand1', 'sand2', 'sand3', 'sand4', '#fff6dc'],
  pink: ['red1', '#a8406a', 'pnk2', 'pnk3', '#ffd0e0'],
  yel: ['amb1', 'amb2', 'yel2', 'yel3', 'amb4'],
};

const INK = col(PAL.ink1);

// Legend builder. L({ '1234': RP.wood, k: 'ink1', w: '#ffffff' }) -> { char: packed colour }.
// A multi-char key assigns its chars to consecutive ramp entries.
export function L(...specs) {
  const out = Object.create(null);
  out.k = INK;
  for (const spec of specs) {
    for (const key of Object.keys(spec)) {
      const v = spec[key];
      if (Array.isArray(v)) for (let i = 0; i < key.length; i++) out[key[i]] = col(v[Math.min(i, v.length - 1)]);
      else out[key] = col(v);
    }
  }
  return out;
}

function put(p, x, y, c) {
  if ((c >>> 24) === 255) { if (p.inb(x, y)) p.d[y * p.w + x] = c; } else p.set(x, y, c);
}

// Material shading: mat = { char: [packedRamp, base] }. A material pixel gets ramp[base], +1 when its
// top or left neighbour is outside the region (lit), -1 when its bottom or right neighbour is outside.
// same = 'Mw' groups chars that count as one region for that test.
export function M(spec, same = '') {
  const mat = Object.create(null);
  for (const k of Object.keys(spec)) {
    const v = spec[k], ramp = Array.isArray(v[0]) ? v[0] : v, base = Array.isArray(v[0]) ? v[1] : Math.floor((ramp.length - 1) / 2);
    mat[k] = { r: ramp.map((c) => col(c)), b: base };
  }
  mat._same = same;
  return mat;
}
function shadeOf(rows, x, y, ch, m, same) {
  const grp = (c) => (same && same.includes(c) ? '#' : c);
  const g = grp(ch);
  const at = (i, j) => (j >= 0 && j < rows.length && i >= 0 && i < rows[j].length ? rows[j][i] : '.');
  const inn = (i, j) => grp(at(i, j)) === g;
  let i = m.b + ((!inn(x, y - 1) || !inn(x - 1, y)) ? 1 : 0) - ((!inn(x, y + 1) || !inn(x + 1, y)) ? 1 : 0);
  if (i < 0) i = 0; if (i >= m.r.length) i = m.r.length - 1;
  return m.r[i];
}

// rows -> Px with `pad` transparent pixels around.
export function rowsPx(rows, leg, pad = 1, id = '?', mat = null) {
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  const p = new Px(w + pad * 2, rows.length + pad * 2);
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    for (let x = 0; x < r.length; x++) {
      const ch = r[x];
      if (ch === '.' || ch === ' ') continue;
      let c = mat && mat[ch] ? shadeOf(rows, x, y, ch, mat[ch], mat._same) : leg[ch];
      if (c === undefined) { console.warn(`[items] ${id}: legend has no '${ch}'`); continue; }
      put(p, x + pad, y + pad, c);
    }
  }
  return p;
}

// Overlay rows (same coordinate system as the base rows) without outlining.
function overlay(p, rows, leg, pad, id) {
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    for (let x = 0; x < r.length; x++) {
      const ch = r[x];
      if (ch === '.' || ch === ' ') continue;
      if (ch === '_') { p.erase(x + pad, y + pad); continue; }
      const c = leg[ch];
      if (c === undefined) { console.warn(`[items] ${id}: legend has no '${ch}'`); continue; }
      put(p, x + pad, y + pad, c);
    }
  }
}

export function bbox(p) {
  let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if ((p.d[y * p.w + x] >>> 24) === 0) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Centre the opaque content of p into a size x size buffer (vertical bias: lower when odd).
export function centre(p, size, id, dx = 0, dy = 0) {
  const out = new Px(size, size);
  const b = bbox(p);
  if (!b) return out;
  if (b.w > size || b.h > size) console.warn(`[items] ${id}: ${b.w}x${b.h} does not fit ${size}x${size}`);
  const ox = Math.floor((size - b.w) / 2) - b.x0 + dx, oy = Math.ceil((size - b.h) / 2) - b.y0 + dy;
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
    const v = p.d[y * p.w + x];
    if ((v >>> 24) && out.inb(x + ox, y + oy)) out.d[(y + oy) * size + x + ox] = v;
  }
  return out;
}

const lum = (v) => 0.299 * (v & 255) + 0.587 * ((v >>> 8) & 255) + 0.114 * ((v >>> 16) & 255);

// Careful-ish n:1 reduction of an (un-outlined) interior: nxn blocks at least half opaque survive;
// colour = most frequent; ties resolved by light direction (top-left lighter, bottom-right darker).
export function reduce(src, n = 2) {
  const b = bbox(src);
  if (!b) return new Px(1, 1);
  const ax = b.x0, ay = b.y0;
  const bw = Math.ceil(b.w / n), bh = Math.ceil(b.h / n);
  const out = new Px(bw + 2, bh + 2);
  const cx = (b.x0 + b.x1 + 1) / 2, cy = (b.y0 + b.y1 + 1) / 2;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const cs = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = src.get(ax + bx * n + i, ay + by * n + j);
      if (v >>> 24) cs.push(v);
    }
    if (cs.length * 2 < n * n) continue;
    const cnt = new Map();
    for (const v of cs) cnt.set(v, (cnt.get(v) || 0) + 1);
    let best = 0;
    for (const k of cnt.values()) if (k > best) best = k;
    const tied = [...cnt.keys()].filter((v) => cnt.get(v) === best);
    let pick = tied[0];
    if (tied.length > 1) {
      const d = (ax + bx * n + n / 2 - cx) + (ay + by * n + n / 2 - cy);
      tied.sort((p, q) => lum(p) - lum(q));
      pick = d < 0 ? tied[tied.length - 1] : tied[0];
    }
    out.d[(by + 1) * out.w + bx + 1] = pick;
  }
  return out;
}

// 8x8 mini from an already registered (outlined) icon entry {img,sx,sy,w,h}: strip the dark outer
// outline, reduce to fit a 6x6 interior, re-outline, centre.
export function miniFromEntry(e, id) {
  const c = makeCanvas(e.w, e.h);
  c.getContext('2d').drawImage(e.img, e.sx, e.sy, e.w, e.h, 0, 0, e.w, e.h);
  const p = Px.fromCanvas(c);
  const src = p.d.slice();
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const v = src[y * p.w + x];
    if (!(v >>> 24) || lum(v) > 60) continue;
    const t = (i, j) => i < 0 || j < 0 || i >= p.w || j >= p.h || !(src[j * p.w + i] >>> 24);
    if (t(x - 1, y) || t(x + 1, y) || t(x, y - 1) || t(x, y + 1)) p.d[y * p.w + x] = 0;
  }
  const b = bbox(p);
  if (!b) return new Px(8, 8);
  const m = reduce(p, Math.max(2, Math.ceil(Math.max(b.w, b.h) / 6)));
  m.outline(INK);
  return centre(m, 8, 'im:' + id);
}

// def: { rows, leg, mat?, fx?, mini?, miniFx?, miniLeg?, miniMat?, outline?, post?(p,pad), dx, dy, mdx, mdy }
export function makeItem(id, def) {
  const leg = def.leg;
  const mat = def.mat || null;
  const base = rowsPx(def.rows, leg, 1, id, mat);
  const interior = base.clone();
  if (def.outline !== false) base.outline(INK);
  if (def.fx) overlay(base, def.fx, leg, 1, id);
  if (def.post) def.post(base, 1);
  const icon = centre(base, 16, 'i:' + id, def.dx || 0, def.dy || 0);
  let m;
  if (def.mini) {
    const ml = def.miniLeg ? Object.assign(Object.create(null), leg, def.miniLeg) : leg;
    m = rowsPx(def.mini, ml, 1, id, def.miniMat || mat);
    if (def.miniOutline !== false) m.outline(INK);
    if (def.miniFx) overlay(m, def.miniFx, ml, 1, id);
  } else {
    m = reduce(interior);
    m.outline(INK);
    const b = bbox(m);
    if (b && (b.w > 8 || b.h > 8)) { m = reduce(interior, 3); m.outline(INK); }
  }
  const mini = centre(m, 8, 'im:' + id, def.mdx || 0, def.mdy || 0);
  return { icon, mini };
}
