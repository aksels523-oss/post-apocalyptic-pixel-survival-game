// Small plants (grass, flowers, reeds, mushrooms, glowcaps, cacti, spineweed, scrub) + crops.
import { px, rand, C, ramp, mixc, canopy, tubes, groundShadow, outline, isOp, lam, quant } from './object_lib.js';
import { FOL, SNOW, CAN } from './object_flora.js';

// ---------------------------------------------------------------- blade primitive
// Curved blade from (x,y) heading `ang` (radians, -PI/2 = up), bending by `bend` per px.
// cols: [base, mid, tip]. w: base width (1 or 2).
function blade(p, x, y, len, ang, bend, cols, w = 1, set = true) {
  let fx = x + 0.5, fy = y + 0.5, a = ang;
  const pts = [];
  for (let i = 0; i <= len; i++) {
    const t = i / Math.max(1, len);
    const c = t < 0.3 ? cols[0] : t < 0.72 ? cols[1] : cols[2];
    const X = Math.floor(fx), Y = Math.floor(fy);
    if (set) p.set(X, Y, c);
    if (w > 1 && t < 0.55 && set) p.set(X + (Math.cos(a) > 0.3 ? 0 : 1), Y + (Math.cos(a) > 0.3 ? 1 : 0), cols[0]);
    pts.push([X, Y]);
    fx += Math.cos(a); fy += Math.sin(a); a += bend;
  }
  return pts;
}
const UP = -Math.PI / 2;

// ---------------------------------------------------------------- tall grass
const GRASS = { green: [C.grn1, C.grn2, C.grn3, C.grn4, C.grn5], dry: [C.dry0, C.dry1, C.dry2, C.dry3, C.dry4], snow: ramp(mixc('grn1', 'snow0', 0.45), mixc('grn2', 'snow1', 0.45), mixc('grn3', 'snow2', 0.5), 'snow2', 'snow4') };
const GRASS_OL = { green: C.grn0, dry: C.dry0, snow: mixc('grn0', 'snow0', 0.4) };
export function tallGrass(v, kind = 'green') {
  const W = 16, H = 20;
  const p = px(W, H);
  const pal = GRASS[kind];
  const r = rand(11 + v * 31 + (kind === 'dry' ? 5 : kind === 'snow' ? 9 : 0));
  const n = [11, 9, 13][v % 3], base = 17;
  const blades = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(2.5 + r() * 11), mid = 1 - Math.abs(x - 8) / 8;
    const len = Math.round((v === 1 ? 7 : 5) + mid * 6 + r() * 4);
    const lean = (x - 8) * 0.07 + (r() - 0.5) * 0.5;
    blades.push({ x, len, ang: UP + lean, bend: (lean > 0 ? 1 : -1) * (0.02 + r() * 0.05), back: r() < 0.45 });
  }
  blades.sort((a, b) => (b.back - a.back));
  const body = px(W, H);
  for (const b of blades) {
    const cols = b.back ? [pal[0], pal[1], pal[2]] : [pal[1], pal[2], pal[3]];
    const pts = blade(body, b.x, base, b.len, b.ang, b.bend, cols, 2);
    const tip = pts[pts.length - 1];
    if (!b.back) body.set(tip[0], tip[1], pal[4]);
    if ((kind === 'dry' || v === 1) && b.len > 9 && !b.back) { // seed heads
      body.set(tip[0], tip[1] - 1, kind === 'dry' ? C.sand3 : C.dry3); body.set(tip[0], tip[1], kind === 'dry' ? C.sand2 : C.dry2);
    }
  }
  outline(body, GRASS_OL[kind]);
  groundShadow(p, 8.5, 17, 5.5, 1.4, 0.22);
  p.blit(body);
  if (kind === 'snow') { p.ellipse(8.5, 17.5, 5.5, 1.5, SNOW[2]); p.hline(5, 11, 17, SNOW[3]); p.hline(6, 9, 16, SNOW[4]); }
  return { p, ax: 8, ay: 18 };
}

// ---------------------------------------------------------------- flowers (4 colour mixes)
const FLOWER_MIX = [
  [[C.pnk2, C.pnk3, C.yel3], [C.snow2, C.snow4, C.yel2]],
  [[C.yel2, C.yel3, C.amb2], [C.snow2, C.snow4, C.amb2]],
  [[C.pur3, C.pur4, C.yel3], [C.blu3, C.blu4, C.snow4]],
  [[C.red2, C.red3, C.amb3], [C.amb2, C.amb3, C.red1]],
];
function blossom(p, x, y, c, big) {
  // c: [petalDark, petalLight, centre]
  p.set(x, y - 1, c[1]); p.set(x - 1, y, c[1]); p.set(x + 1, y, c[0]); p.set(x, y + 1, c[0]);
  if (big) { p.set(x - 1, y - 1, c[1]); p.set(x + 1, y + 1, c[0]); }
  p.set(x, y, c[2]);
}
export function flowers(v) {
  const W = 16, H = 16;
  const p = px(W, H);
  const mix = FLOWER_MIX[v % 4];
  const r = rand(300 + v * 17);
  const body = px(W, H);
  // leafy base
  for (let i = 0; i < 7; i++) {
    const x = 3 + Math.round(r() * 10), len = 2 + Math.round(r() * 3);
    blade(body, x, 14, len, UP + (x - 8) * 0.12, (x < 8 ? -1 : 1) * 0.08, [C.grn1, C.grn2, C.grn3]);
  }
  const heads = [[4, 7], [8, 5], [12, 8], [6, 10], [11, 11], [9, 9]];
  for (let i = 0; i < heads.length; i++) {
    const [hx, hy] = heads[i];
    const x = hx + Math.round(r() - 0.5), y = hy + Math.round(r() - 0.5);
    body.line(x, y + 1, x + (x < 8 ? 1 : -1), 13, C.grn2);
  }
  outline(body, C.grn0);
  for (let i = 0; i < heads.length; i++) {
    const [hx, hy] = heads[i];
    blossom(body, hx, hy, mix[i % 2], i < 3);
  }
  // re-outline only around blossoms that touch transparency (crisp petals)
  outline(body, C.ink1);
  groundShadow(p, 8, 13.5, 5.5, 1.5, 0.2);
  p.blit(body);
  return { p, ax: 8, ay: 15 };
}

// ---------------------------------------------------------------- reeds / cattails
export function reeds(v) {
  const W = 16, H = 24;
  const p = px(W, H);
  const r = rand(400 + v * 13);
  const body = px(W, H);
  const leaf = [C.dry1, mixc('dry2', 'grn2', 0.5), mixc('dry3', 'grn3', 0.4)];
  for (let i = 0; i < 8; i++) {
    const x = 3 + Math.round(r() * 10), len = 8 + Math.round(r() * 8);
    const lean = (x - 8) * 0.05 + (r() - 0.5) * 0.4;
    blade(body, x, 21, len, UP + lean, (lean > 0 ? 1 : -1) * 0.04, leaf, 2);
  }
  const stalks = [[[6, 16], [9, 19], [12, 14]], [[5, 15], [10, 18]], [[7, 19], [11, 15], [4, 12]]][v % 3];
  for (const [x, h] of stalks) {
    body.vline(x, 21 - h, 21, C.dry2);
    // cattail head (2x4) lit left
    const y0 = 21 - h + 1;
    body.rect(x - 1, y0, 2, 4, C.wood1); body.vline(x - 1, y0, y0 + 3, C.wood2); body.set(x - 1, y0, C.wood3);
    body.set(x, y0 - 1, C.dry3); body.set(x, y0 - 2, C.dry3);
  }
  outline(body, C.dry0);
  groundShadow(p, 8, 21, 5.5, 1.4, 0.22);
  p.blit(body);
  return { p, ax: 8, ay: 22 };
}

// ---------------------------------------------------------------- mushrooms
const CAP = { lilac: ramp('pur1', 'pur2', 'pur3', 'pur4'), brown: ramp('wood1', 'wood2', 'wood3', 'wood4'), red: ramp('red1', 'red2', 'red3', 'red4') };
const STEM = ramp('con2', 'con3', 'con4');
function shroom(p, x, y, h, rw, cap, stem = STEM, spots = null) {
  // stem from (x, y) up h px, cap radius rw
  for (let k = 0; k < h; k++) { p.set(x, y - k, stem[2]); if (rw > 2) p.set(x + 1, y - k, stem[1]); }
  const cy = y - h, rh = Math.max(1.5, rw * 0.7);
  for (let yy = Math.floor(cy - rh); yy <= cy; yy++) for (let xx = Math.floor(x - rw); xx <= Math.ceil(x + rw + (rw > 2 ? 1 : 0)); xx++) {
    const dx = (xx + 0.5 - (x + (rw > 2 ? 1 : 0.5))) / (rw + 0.3), dy = (yy + 0.5 - (cy + 0.5)) / (rh + 0.3);
    if (dx * dx + dy * dy > 1) continue;
    const l = lam(dx * 0.9, dy * 0.9 - 0.2);
    p.set(xx, yy, cap[quant(l, [0.18, 0.45, 0.78])]);
  }
  // gill shadow under the cap
  for (let xx = Math.floor(x - rw + 1); xx <= Math.ceil(x + rw - 1 + (rw > 2 ? 1 : 0)); xx++) if (isOp(p, xx, cy)) p.set(xx, cy + 1, stem[0]);
  if (spots) for (const [sx, sy] of spots) p.set(x + sx, cy + sy, spots.c || C.con4);
}
export function mushroom(v) {
  const W = 16, H = 14;
  const p = px(W, H), b = px(W, H);
  if (v % 3 === 0) { shroom(b, 5, 12, 4, 3, CAP.lilac); shroom(b, 10, 12, 3, 2, CAP.lilac); shroom(b, 12, 12, 1, 1.5, CAP.lilac); }
  else if (v % 3 === 1) { shroom(b, 6, 12, 5, 3.5, CAP.brown, STEM, [[-1, -2], [2, -1]]); shroom(b, 11, 12, 2, 2, CAP.brown); }
  else { shroom(b, 4, 12, 2, 2, CAP.lilac); shroom(b, 8, 12, 4, 2.5, CAP.red, STEM, [[0, -2], [-1, -1], [2, -1]]); shroom(b, 12, 12, 2, 1.5, CAP.brown); }
  outline(b);
  groundShadow(p, 8, 12, 6, 1.5, 0.25);
  p.blit(b);
  return { p, ax: 8, ay: 13 };
}
// glowcaps: lit (bright cyan caps) or off (muted)
export function glowcap(v, lit = true) {
  const W = 16, H = 16;
  const p = px(W, H), b = px(W, H);
  const cap = lit ? ramp('tech2', 'tech3', 'tech4', '#e8fffa') : ramp('tech0', mixc('tech1', 'stn1', 0.4), mixc('tech1', 'stn2', 0.3), mixc('tech2', 'stn3', 0.5));
  const stem = lit ? ramp('tech1', mixc('tech3', 'snow2', 0.5), 'snow3') : ramp('stn1', 'stn2', 'stn3');
  const set = [[[5, 14, 6, 2.5], [10, 14, 4, 2], [12.5, 14, 2, 1.5]], [[4, 14, 3, 2], [8, 14, 7, 2.5], [12, 14, 4, 1.8]], [[6, 14, 5, 3], [11, 14, 3, 2], [3, 14, 2, 1.5]]][v % 3];
  for (const [x, y, h, rw] of set) shroom(b, x, y, h, rw, cap, stem);
  outline(b);
  if (lit) { // tiny floating spores
    const r = rand(70 + v);
    for (let i = 0; i < 4; i++) b.set(2 + Math.floor(r() * 12), 1 + Math.floor(r() * 5), i & 1 ? C.tech3 : C.tech4);
  }
  groundShadow(p, 8, 14, 6, 1.5, 0.25);
  p.blit(b);
  return { p, ax: 8, ay: 15 };
}

// ---------------------------------------------------------------- cactus
const CACT = ramp(mixc('grn0', 'blu0', 0.2), 'grn1', 'grn2', 'grn3', 'grn4');
function barrel(p, cx, cy, rx, ry, seed) {
  const r = rand(seed);
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy > 1) continue;
    let l = 0.08 + 0.92 * lam(dx * 0.95, dy * 0.85);
    // ribs follow lines of longitude, so they converge at the top like a real barrel cactus
    const u = Math.max(-1, Math.min(1, dx / Math.sqrt(Math.max(0.06, 1 - dy * dy))));
    const f = (Math.asin(u) / Math.PI) * 6 + 0.5, fr = f - Math.floor(f);
    const ridge = fr < 0.3;
    if (ridge) l += 0.2; else if (fr > 0.55 && fr < 0.85) l -= 0.2;
    p.set(x, y, CACT[quant(l, [0.16, 0.36, 0.6, 0.84])]);
    if (ridge && fr > 0.1 && fr < 0.22 && (y & 1) === 0 && dy > -0.75 && r() < 0.45) p.set(x, y, C.sand4);   // spines on ridges
  }
}
export function cactus(v) {
  const W = 16, H = 20;
  const p = px(W, H), b = px(W, H);
  if (v % 3 === 0) { barrel(b, 8, 12, 5, 6, 5); b.set(7, 5, C.pnk3); b.set(8, 5, C.pnk2); b.set(8, 4, C.pnk3); b.set(9, 5, C.pnk3); b.set(8, 5, C.yel3); }
  else if (v % 3 === 1) { barrel(b, 6.5, 12.5, 4.5, 5.5, 7); barrel(b, 11.5, 15, 3, 3.2, 9); b.set(6, 6, C.yel3); b.set(7, 6, C.yel2); b.set(6, 5, C.yel3); }
  else { barrel(b, 8.5, 11, 4.5, 7, 11); b.set(7, 3, C.red3); b.set(8, 3, C.red2); b.set(10, 4, C.red3); b.set(10, 5, C.red1); }
  outline(b);
  groundShadow(p, 8.5, 17.5, 6, 1.6, 0.3);
  p.blit(b);
  return { p, ax: 8, ay: 19 };
}

// ---------------------------------------------------------------- spineweed (spiky wasteland rosette)
export function spineweed(v) {
  const W = 18, H = 20;
  const p = px(W, H), b = px(W, H);
  const r = rand(500 + v * 7);
  const leaf = [mixc('dry0', 'grn0', 0.3), mixc('dry1', 'grn1', 0.35), mixc('dry2', 'grn2', 0.35), mixc('dry3', 'grn3', 0.3)];
  const n = [9, 11, 8][v % 3];
  const order = [];
  for (let i = 0; i < n; i++) order.push((i / (n - 1)) * 2 - 1);
  order.sort((a, b2) => Math.abs(b2) - Math.abs(a)); // outer leaves first (behind)
  for (const t of order) {
    const ang = UP + t * 1.25, len = Math.round(9 - Math.abs(t) * 3 + r() * 2);
    const outer = Math.abs(t) > 0.5;
    const pts = blade(b, 9, 17, len, ang, t * 0.03, outer ? [leaf[0], leaf[1], leaf[2]] : [leaf[1], leaf[2], leaf[3]], 2);
    const tip = pts[pts.length - 1];
    b.set(tip[0], tip[1], C.sand4);
    // side spines
    for (let k = 3; k < pts.length - 1; k += 3) { const [sx, sy] = pts[k]; b.set(sx + (t < 0 ? -1 : 1), sy - 1, C.sand3); }
  }
  if (v === 1) { // dry flower spike
    b.vline(9, 2, 12, C.dry2); b.vline(10, 4, 12, C.dry1);
    for (let y = 2; y < 9; y += 2) { b.set(8, y, C.rust3); b.set(11, y + 1, C.rust2); }
  }
  outline(b);
  groundShadow(p, 9, 17.5, 7, 1.7, 0.3);
  p.blit(b);
  return { p, ax: 9, ay: 19 };
}

// ---------------------------------------------------------------- dead bush / dry scrub
export function deadBush(v) {
  const W = 18, H = 16;
  const p = px(W, H);
  const r = rand(600 + v * 19);
  const cx = 9, cy = 14;
  const twigs = [];
  const n = [6, 7, 5][v % 3];
  for (let i = 0; i < n; i++) {
    const a = UP + (i / (n - 1) - 0.5) * 2.2 + (r() - 0.5) * 0.25;
    const len = 6 + r() * 4;
    const x1 = cx + Math.cos(a) * len, y1 = cy + Math.sin(a) * len * 0.9;
    twigs.push([cx, cy, x1, y1, i]);
    const fx = cx + Math.cos(a) * len * 0.55, fy = cy + Math.sin(a) * len * 0.55 * 0.9;
    const side = r() < 0.5 ? -0.75 : 0.75;
    twigs.push([fx, fy, fx + Math.cos(a + side) * 3, fy + Math.sin(a + side) * 3, i]);
    if (r() < 0.6) twigs.push([x1, y1, x1 + Math.cos(a - side) * 2, y1 + Math.sin(a - side) * 2, i]);
  }
  const b = px(W, H);
  for (const [x0, y0, x1, y1] of twigs) b.line(x0 + 1, y0 + 1, x1 + 1, y1 + 1, C.dead1);     // shadow twin (down-right)
  for (const [x0, y0, x1, y1, i] of twigs) b.line(x0, y0, x1, y1, x1 < cx ? C.dead4 : i & 1 ? C.dead3 : C.dead2);
  for (const [, , x1, y1] of twigs) if (r() < 0.4) { b.set(x1, y1, C.dry3); b.set(x1 + 1, y1, C.dry2); }
  b.rect(8, 13, 3, 2, C.dead1); b.set(8, 13, C.dead2);
  groundShadow(p, 9.5, 14, 6, 1.4, 0.25);
  p.blit(b);
  return { p, ax: 9, ay: 15 };
}

// ---------------------------------------------------------------- crops
// 16x22 (corn 16x32), anchor bottom-centre; plant base 2px above the tile edge.
const LEAF = [C.grn1, C.grn2, C.grn3, C.grn4];
function mound(b, y, w = 4) { b.ellipse(8, y + 0.5, w, 1.4, C.dirt1); b.hline(8 - w + 2, 8 + w - 2, y - 1, C.dirt2); b.set(7, y - 1, C.dirt3); }
function sprout(b, x, y) {
  b.vline(x, y - 2, y, C.grn2);
  b.set(x - 1, y - 3, C.grn3); b.set(x - 2, y - 3, C.grn4); b.set(x + 1, y - 3, C.grn3); b.set(x + 2, y - 4, C.grn4); b.set(x, y - 3, C.grn2);
}
function leafy(b, clumps, pal = FOL.bush, seed = 1) {
  const cn = px(b.w, b.h);
  canopy(cn, clumps.map(([x, y, r]) => ({ x, y, r })), pal, { seed, ...CAN, bump: 0.9, bumpW: 2.8, th: [0.18, 0.36, 0.56, 0.78] });
  b.blit(cn);
}
function finish(b, H, ay, shadowR = 5) {
  outline(b);
  const p = px(b.w, H);
  groundShadow(p, 8, ay - 3, shadowR, 1.4, 0.25);
  p.blit(b);
  return { p, ax: 8, ay };
}
function cropPotato(s) {
  const H = 22, b = px(16, H), base = 19;
  if (s === 0) { mound(b, base); sprout(b, 8, base - 1); return finish(b, H, H, 3); }
  const sz = [0, 2.2, 3.2, 4.2, 4.2][s];
  const pal = s === 4 ? ramp('dry0', mixc('grn1', 'dry1', 0.5), mixc('grn2', 'dry2', 0.5), mixc('grn3', 'dry3', 0.5), 'dry4') : FOL.bush;
  b.vline(8, base - sz * 1.5, base, C.grn1);
  leafy(b, [[8, base - sz * 1.9, sz], [8 - sz * 0.9, base - sz * 1.1, sz * 0.8], [8 + sz * 0.9, base - sz * 1.0, sz * 0.8]], pal, 30 + s);
  if (s === 3) for (const [x, y] of [[6, base - 9], [10, base - 8], [8, base - 11]]) { b.set(x, y, C.snow4); b.set(x + 1, y, C.pur4); b.set(x, y + 1, C.pur3); }
  if (s === 4) for (const [x, y] of [[4, base], [10, base + 1], [12, base - 1]]) { b.rect(x, y - 1, 3, 2, C.sand2); b.set(x, y - 1, C.sand3); b.set(x + 2, y, C.sand1); }
  return finish(b, H, H);
}
function cropCarrot(s) {
  const H = 22, b = px(16, H), base = 19;
  if (s === 0) { mound(b, base); sprout(b, 8, base - 1); return finish(b, H, H, 3); }
  const n = [0, 3, 5, 7, 8][s], len = [0, 4, 6, 8, 9][s];
  const r = rand(70 + s);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const pts = blade(b, 8, base, Math.round(len - Math.abs(t) * 2 + r() * 2), UP + t * 1.6, t * 0.05, [C.grn2, C.grn3, C.grn4]);
    for (let k = 2; k < pts.length; k += 2) { const [x, y] = pts[k]; b.set(x - 1, y, C.grn3); b.set(x + 1, y - 1, C.grn4); }
  }
  if (s === 4) { b.rect(6, base - 1, 4, 3, C.rust3); b.hline(6, 9, base - 1, C.rust4); b.set(9, base + 1, C.rust2); b.set(6, base + 1, C.rust2); }
  return finish(b, H, H);
}
function cropCorn(s) {
  const H = 32, b = px(16, H), base = 29;
  if (s === 0) { mound(b, base); sprout(b, 8, base - 1); return finish(b, H, H, 3); }
  const h = [0, 6, 13, 21, 24][s];
  const stalk = s === 4 ? [C.dry1, C.dry2, C.dry3] : [C.grn1, C.grn2, C.grn3];
  for (let y = base - h; y <= base; y++) { b.set(8, y, stalk[1]); if (s >= 2) b.set(9, y, stalk[0]); }
  const leafCols = s === 4 ? [mixc('grn1', 'dry1', 0.5), mixc('grn2', 'dry2', 0.6), 'dry3'].map((c) => ramp(c)[0]) : [C.grn1, C.grn2, C.grn3];
  const nl = [0, 2, 4, 5, 5][s];
  for (let i = 0; i < nl; i++) {
    const y = base - 2 - Math.round((i / Math.max(1, nl)) * h * 0.78);
    const side = i & 1 ? 1 : -1;
    const len = s === 1 ? 4 : Math.round(8.5 - i * 0.5);
    blade(b, side > 0 ? 9 : 8, y, len, UP + side * 0.4, side * 0.2, leafCols, 1);
  }
  if (s >= 3) { // tassel
    const ty = base - h;
    const tc = s === 4 ? C.amb3 : C.dry3;
    b.set(8, ty - 1, tc); b.set(7, ty - 2, tc); b.set(9, ty - 2, tc); b.set(6, ty - 3, tc); b.set(10, ty - 3, tc); b.set(8, ty - 3, tc);
  }
  if (s === 4) for (const [x, y] of [[10, base - 13], [5, base - 9]]) {
    b.rect(x, y, 2, 5, C.yel2); b.vline(x, y, y + 3, C.yel3); b.set(x + 1, y + 4, C.amb2);
    b.vline(x + (x > 8 ? 2 : -1), y + 1, y + 5, C.grn2); b.set(x, y - 1, C.dry3);
  }
  return finish(b, H, H, 4);
}
function cropWheat(s) {
  const H = 22, b = px(16, H), base = 19;
  if (s === 0) { mound(b, base); b.vline(7, base - 3, base - 1, C.grn3); b.vline(9, base - 2, base - 1, C.grn3); b.set(8, base - 4, C.grn4); b.vline(8, base - 3, base - 1, C.grn2); return finish(b, H, H, 3); }
  const n = [0, 5, 7, 9, 9][s], len = [0, 4, 8, 11, 11][s];
  const cols = s === 4 ? [C.dry2, C.dry3, C.dry4] : s === 3 ? [C.grn2, mixc('grn3', 'dry3', 0.3), 'dry4'].map((c) => ramp(c)[0]) : [C.grn1, C.grn2, C.grn3];
  const r = rand(90 + s);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5, l = Math.round(len - Math.abs(t) * 3 + r() * 2);
    const pts = blade(b, Math.round(8 + t * 5), base, l, UP + t * 0.38, t * 0.03 + (s === 4 ? 0.025 : 0), cols);
    if (s >= 3) { // ears of grain
      const [x, y] = pts[pts.length - 1];
      const ec = s === 4 ? [C.yel2, C.amb3, C.sand3] : [C.grn3, C.grn4, C.dry4];
      b.set(x, y, ec[1]); b.set(x, y + 1, ec[0]); b.set(x - 1, y + 1, ec[2]); b.set(x + 1, y + 2, ec[2]); b.set(x, y + 2, ec[0]); b.set(x, y - 1, ec[2]);
    }
  }
  return finish(b, H, H);
}
function cropTomato(s) {
  const H = 22, b = px(16, H), base = 19;
  if (s === 0) { mound(b, base); sprout(b, 8, base - 1); return finish(b, H, H, 3); }
  if (s >= 2) { b.vline(11, base - 15, base, C.wood2); b.vline(12, base - 15, base, C.wood1); b.set(11, base - 16, C.wood3); }
  const sz = [0, 2.4, 3, 3.6, 3.6][s];
  b.vline(8, base - 4 * sz, base, C.grn1);
  const cl = s === 1 ? [[8, base - 4, 2.6], [6, base - 2, 1.8], [10, base - 2.5, 1.8]]
    : [[8, base - 4 * sz + 2, sz * 0.8], [6, base - 2.6 * sz, sz * 0.85], [10, base - 2.2 * sz, sz * 0.85], [7, base - 1.2 * sz, sz * 0.75]];
  leafy(b, cl, FOL.bush, 50 + s);
  if (s === 3) for (const [x, y] of [[6, base - 8], [10, base - 5]]) { b.set(x, y, C.yel3); b.set(x + 1, y + 2, C.grn4); b.set(x + 2, y + 2, C.grn3); }
  if (s === 4) for (const [x, y] of [[5, base - 9], [9, base - 7], [6, base - 4], [10, base - 11]]) {
    b.set(x, y, C.red3); b.set(x + 1, y, C.red2); b.set(x, y + 1, C.red2); b.set(x + 1, y + 1, C.red1); b.set(x, y, C.red4);
  }
  return finish(b, H, H);
}
function cropCotton(s) {
  const H = 22, b = px(16, H), base = 19;
  if (s === 0) { mound(b, base); sprout(b, 8, base - 1); return finish(b, H, H, 3); }
  const sz = [0, 2.3, 3, 3.6, 3.6][s];
  const pal = s === 4 ? ramp('dry0', mixc('grn1', 'wood1', 0.4), mixc('grn2', 'dry2', 0.4), mixc('grn3', 'dry3', 0.4), 'dry4') : FOL.bush;
  b.vline(8, base - 3 * sz, base, s === 4 ? C.wood1 : C.grn1);
  leafy(b, [[8, base - 3.2 * sz, sz], [5.5, base - 2 * sz, sz * 0.8], [10.5, base - 1.9 * sz, sz * 0.8]], pal, 60 + s);
  if (s === 3) for (const [x, y] of [[6, base - 9], [10, base - 7], [8, base - 12]]) { b.set(x, y, C.pnk3); b.set(x + 1, y, C.snow3); }
  if (s === 4) for (const [x, y] of [[5, base - 9], [9, base - 11], [11, base - 6], [7, base - 5], [12, base - 10]]) {
    b.rect(x, y, 2, 2, C.snow3); b.set(x, y, C.snow4); b.set(x + 1, y + 1, C.snow1); b.set(x - 1, y + 1, C.snow2);
  }
  return finish(b, H, H);
}
function cropFlowers(s) {
  const H = 22, b = px(16, H), base = 19;
  if (s === 0) { mound(b, base); sprout(b, 6, base - 1); sprout(b, 10, base); return finish(b, H, H, 3); }
  const r = rand(110 + s);
  const n = [0, 4, 7, 8, 8][s], len = [0, 3, 5, 7, 7][s];
  for (let i = 0; i < n; i++) {
    const x = 3 + Math.round((i / Math.max(1, n - 1)) * 10), l = len + Math.round(r() * 2);
    blade(b, x, base, l, UP + (x - 8) * 0.08, 0, [C.grn1, C.grn2, C.grn3]);
  }
  if (s >= 3) {
    const cols = [[C.pnk2, C.pnk3, C.yel3], [C.yel2, C.yel3, C.amb2], [C.pur3, C.pur4, C.snow4], [C.red2, C.red3, C.amb3], [C.snow2, C.snow4, C.yel2]];
    const heads = [[4, base - 8], [8, base - 10], [12, base - 8], [6, base - 5], [10, base - 6]];
    heads.forEach(([x, y], i) => {
      if (s === 3) { b.set(x, y, cols[i % 5][1]); b.set(x, y + 1, C.grn3); }
      else blossom(b, x, y, cols[i % 5], i < 3);
    });
  }
  return finish(b, H, H);
}
export const CROPS = { crop_potato: cropPotato, crop_carrot: cropCarrot, crop_corn: cropCorn, crop_wheat: cropWheat, crop_tomato: cropTomato, crop_cotton: cropCotton, crop_flowers: cropFlowers };

// ---------------------------------------------------------------- register
export function registerPlants(S) {
  const add = (k, t) => S.add(k, t.p, t.ax, t.ay);
  for (let v = 0; v < 3; v++) add('o:tall_grass:' + v, tallGrass(v));
  add('o:tall_grass:dry', tallGrass(0, 'dry'));
  add('o:tall_grass:snow', tallGrass(2, 'snow'));
  for (let v = 0; v < 4; v++) add('o:flowers:' + v, flowers(v));
  for (let v = 0; v < 3; v++) add('o:reeds:' + v, reeds(v));
  for (let v = 0; v < 3; v++) add('o:mushroom:' + v, mushroom(v));
  for (let v = 0; v < 3; v++) add('o:glowcap:' + v, glowcap(v));
  add('o:glowcap:off', glowcap(0, false));
  for (let v = 0; v < 3; v++) add('o:cactus:' + v, cactus(v));
  for (let v = 0; v < 3; v++) add('o:spineweed:' + v, spineweed(v));
  for (let v = 0; v < 3; v++) add('o:dead_bush:' + v, deadBush(v));
  for (const [key, fn] of Object.entries(CROPS)) for (let s = 0; s < 5; s++) add(`o:${key}:${s}`, fn(s));
}
