// Rocks, rubble, scrap and old-world props (objects art agent).
import { px, rand, C, ramp, mixc, tubes, groundShadow, outline, isOp, getc, lam, quant, INK, stack } from './object_lib.js';
import { SNOW, baseTuft } from './object_flora.js';

const STONE = ramp('stn0', 'stn1', 'stn2', 'stn3', 'stn4');
const REDR = ramp('rust0', 'rust1', 'rust2', 'rust3', 'rust4');
const CON = ramp('con0', 'con1', 'con2', 'con3', 'con4');
const RUST = ramp('rust0', 'rust1', 'rust2', 'rust3', 'rust4');
const MOSS = ramp('grn1', 'grn2', 'grn3', 'grn4');
const METAL = ramp('stn0', 'stn1', 'stn2', 'stn3', 'stn4');
const TECH = ramp('tech0', 'tech1', 'tech2', 'tech3', 'tech4');

// ---------------------------------------------------------------- generic helpers
// Faceted blob (rock / concrete chunk). Flat-shaded facets from seeded Voronoi points.
function blob(p, cx, cy, rx, ry, pal, seed, o = {}) {
  const r = rand(seed);
  const k = 5 + Math.floor(r() * 3), ph = r() * 6.28, amp = o.amp == null ? 0.12 : o.amp;
  const fac = [];
  const nf = o.facets || 6;
  for (let i = 0; i < nf; i++) fac.push([cx + (r() - 0.5) * rx * 1.6, cy + (r() - 0.5) * ry * 1.6]);
  const flatB = o.flatBottom == null ? cy + ry * 0.55 : o.flatBottom;
  const mask = [];
  for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    const a = Math.atan2(dy, dx), rr = 1 + amp * Math.sin(a * k + ph) + amp * 0.5 * Math.sin(a * (k + 3) + ph * 2);
    if (dx * dx + dy * dy > rr * rr || y + 0.5 > flatB + 1.5) continue;
    // facet normal: blend pixel position toward its facet seed
    let b = 1e9, fi = 0;
    for (let i = 0; i < fac.length; i++) { const d = (fac[i][0] - x - 0.5) ** 2 + (fac[i][1] - y - 0.5) ** 2; if (d < b) { b = d; fi = i; } }
    const sx = (x + 0.5) * 0.35 + fac[fi][0] * 0.65, sy = (y + 0.5) * 0.35 + fac[fi][1] * 0.65;
    let v = 0.1 + 0.9 * lam((sx - cx) / rx * 0.95, (sy - cy) / ry * 0.95 - 0.15);
    if (o.f) v = o.f(x, y, v);
    p.set(x, y, pal[quant(v, o.th || [0.2, 0.42, 0.66, 0.88])]);
    mask.push([x, y]);
  }
  return mask;
}
// top-surface cover (moss / snow / sand): pixels whose upper neighbour is empty, depth px deep
function cover(p, x0, x1, pal, seed, density = 0.75, depth = 2, yMax = 99) {
  const r = rand(seed);
  const src = p.d.slice();
  const op = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && (src[y * p.w + x] >>> 24) === 255 && src[y * p.w + x] !== INK;
  for (let x = x0; x <= x1; x++) {
    let ty = -1;
    for (let y = 0; y < Math.min(p.h, yMax); y++) if (op(x, y)) { ty = y; break; }
    if (ty < 0 || r() > density) continue;
    const d = 1 + Math.floor(r() * depth);
    for (let k = 0; k < d; k++) if (op(x, ty + k)) p.set(x, ty + k, k === 0 ? pal[2] : k === d - 1 ? pal[0] : pal[1]);
  }
}
function vineDown(p, x, y, len, seed) {
  const r = rand(seed);
  let cx = x;
  for (let k = 0; k < len; k++) {
    if (k > 0 && r() < 0.25) cx += r() < 0.5 ? -1 : 1;
    p.set(cx, y + k, MOSS[0]);
    if (k % 3 === 1) { p.set(cx + 1, y + k, MOSS[2]); p.set(cx + 1, y + k - 1, MOSS[3]); }
    if (k % 4 === 3) p.set(cx - 1, y + k, MOSS[1]);
  }
}
// rust blotches: blend existing (non-ink) pixels toward rust, darker core, short drip streaks
function rustify(p, x0, y0, x1, y1, seed, n = 5, pal = RUST) {
  const r = rand(seed);
  const tint = (x, y, c, t) => { const v = getc(p, x, y); if (!(v >>> 24) || v === INK) return; p.d[y * p.w + x] = mixc(v, c, t); };
  for (let i = 0; i < n; i++) {
    const cx = x0 + Math.floor(r() * (x1 - x0 + 1)), cy = y0 + Math.floor(r() * (y1 - y0 + 1)), rad = 0.7 + r() * 1.1;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.2);
      if (d <= rad) tint(x, y, d < rad * 0.5 ? pal[1] : pal[2], d < rad * 0.5 ? 0.7 : 0.45);
    }
    if (r() < 0.6) for (let k = 1; k < 3 + Math.floor(r() * 2); k++) tint(cx, Math.floor(cy + rad + k), pal[1], 0.35);
  }
}
// 3/4 box: top face (depth px) above front face (h px). cols: [frontDark, front, topDark?, top, edgeLight]
function box3(p, x, y, w, depth, h, top, front, light, dark) {
  p.rect(x, y, w, depth, top);
  p.rect(x, y + depth, w, h, front);
  if (light != null) { p.hline(x, x + w - 1, y, light); p.vline(x, y + depth, y + depth + h - 1, light); }
  if (dark != null) { p.hline(x, x + w - 1, y + depth, dark); p.vline(x + w - 1, y + depth, y + depth + h - 1, dark); }
}
function finish(W, H, body, shadow) {
  outline(body);
  const p = px(W, H);
  if (shadow) groundShadow(p, ...shadow);
  p.blit(body);
  return p;
}

// ---------------------------------------------------------------- boulders
export function boulder(v, kind = 'grey') {
  const W = 20, H = 16;
  const b = px(W, H);
  const pal = kind === 'red' ? REDR : STONE;
  const shapes = [[10, 9, 7, 5.5], [9.5, 9.5, 6.5, 5], [10.5, 8.5, 7.5, 6]];
  const [cx, cy, rx, ry] = shapes[v % 3];
  blob(b, cx, cy, rx, ry, pal, 17 + v * 7, {
    flatBottom: 13.5, f: kind === 'red' ? (x, y, val) => val + ((y % 3 === 0) ? -0.12 : 0) : null,
  });
  if (v === 1 && kind === 'grey') { blob(b, 15.5, 11.5, 3, 2.5, pal, 99, { flatBottom: 13.5, facets: 3 }); }
  // crack
  const r = rand(40 + v);
  let x = Math.round(cx - 1 + r() * 3), y = Math.round(cy - ry * 0.5);
  for (let k = 0; k < 3; k++) { if (isOp(b, x, y)) b.set(x, y, pal[0]); x += r() < 0.5 ? 1 : 0; y++; }
  if (kind === 'snow') cover(b, 0, W - 1, [SNOW[1], SNOW[3], SNOW[4]], 5 + v, 1, 3);
  else if (kind === 'grey' && v !== 1) cover(b, Math.round(cx - rx * 0.8), Math.round(cx + rx * 0.2), MOSS, 9 + v, 0.85, 2);
  else if (kind === 'red') cover(b, 0, W - 1, [REDR[2], REDR[3], C.sand3], 3, 0.5, 1);
  const p = finish(W, H, b, [10.5, 13.5, 7.5, 2, 0.3]);
  if (kind === 'grey' && v === 2) baseTuft(p, 15, 14, 4, 2);
  if (kind === 'snow') { p.ellipse(10, 14.3, 7, 1.3, SNOW[2]); p.hline(5, 14, 14, SNOW[3]); }
  return { p, ax: 10, ay: 15 };
}

// ---------------------------------------------------------------- rubble (broken concrete + rebar)
export function rubble(v) {
  const W = 20, H = 18;
  const b = px(W, H);
  const r = rand(200 + v * 11);
  const chunks = [[[7, 11, 5, 4], [13, 12, 4.5, 3.5], [10, 7.5, 4, 3], [4, 14, 3, 2]], [[9, 10, 6, 4.5], [15, 13, 3.5, 2.5], [5, 13.5, 3.5, 2.5]], [[6, 12, 4.5, 3.5], [13, 10, 5, 4], [9, 14, 4, 2.5], [15.5, 14.5, 2.5, 2]]][v % 3];
  // rebar behind
  const bars = [[[11, 8, 14, 2], [8, 9, 5, 4]], [[12, 7, 16, 3]], [[13, 7, 11, 1], [14, 8, 18, 5]]][v % 3];
  for (const [x0, y0, x1, y1] of bars) { b.line(x0, y0, x1, y1, RUST[1]); b.line(x0 + 1, y0, x1 + 1, y1, RUST[2]); }
  for (const [cx, cy, rx, ry] of chunks) blob(b, cx, cy, rx, ry, CON, Math.floor(r() * 1000), { flatBottom: 15.5, amp: 0.05, facets: 4 });
  // edges: straight crack/edge lines for a man-made look
  for (const [cx, cy, rx] of chunks) { const y = Math.round(cy - 1); for (let x = Math.round(cx - rx * 0.6); x < cx + rx * 0.5; x++) if (isOp(b, x, y) && isOp(b, x, y - 1)) b.set(x, y, CON[3]); }
  // brick bits
  b.rect(3, 15, 3, 2, RUST[2]); b.hline(3, 5, 15, RUST[3]);
  if (v !== 1) cover(b, 3, 10, MOSS, 21 + v, 0.6, 2);
  const p = finish(W, H, b, [10, 15.5, 8.5, 2, 0.3]);
  baseTuft(p, 16, 16, 8 + v, 2);
  return { p, ax: 10, ay: 17 };
}

// ---------------------------------------------------------------- scrap heap
export function scrapHeap(v) {
  const W = 22, H = 20;
  const b = px(W, H);
  const r = rand(300 + v * 5);
  // dark mound of junk
  blob(b, 11, 14, 9.5, 5, ramp('ink2', 'rust0', 'rust1', 'rust2', 'rust3'), 31 + v, { flatBottom: 17.5, amp: 0.18, facets: 8 });
  // bent sheets
  const sheets = [[[3, 12], [10, 6], [14, 8], [8, 14]], [[10, 9], [17, 5], [20, 11], [14, 14]], [[6, 8], [12, 5], [13, 11], [5, 13]]];
  for (let i = 0; i < 2; i++) {
    const s = sheets[(v + i) % 3];
    b.poly(s, i ? RUST[3] : mixc('stn2', 'rust2', 0.4));
    b.line(s[0][0], s[0][1], s[1][0], s[1][1], i ? RUST[4] : C.stn3);
    for (let k = 0; k < 3; k++) { const t = (k + 1) / 4; b.set(Math.round(s[0][0] + (s[2][0] - s[0][0]) * t), Math.round(s[0][1] + (s[2][1] - s[0][1]) * t), C.ink2); }
  }
  // pipe
  tubes(b, [[[4, 15, 12, 11], [9, 16, 18, 13], [2, 10, 9, 9]][v % 3].concat([1.3, 1.3])], METAL, { th: [0.2, 0.45, 0.75] });
  // wheel / gear
  const [gx, gy] = [[16, 13], [6, 12], [15, 10]][v % 3];
  b.disc(gx, gy, 3, C.stn0); b.disc(gx, gy, 1.8, C.stn2); b.set(gx - 1, gy - 1, C.stn3); b.disc(gx + 0.5, gy + 0.5, 0.8, C.ink1);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; b.set(Math.round(gx + Math.cos(a) * 3.4 - 0.5), Math.round(gy + Math.sin(a) * 3.4 - 0.5), C.stn1); }
  rustify(b, 2, 9, 19, 16, 7 + v, 3);
  if (r() < 2) b.set(11 + v, 9, C.tech3); // faint relic glint
  const p = finish(W, H, b, [11, 17, 10, 2.2, 0.32]);
  baseTuft(p, 4 + v * 5, 18, 30 + v, 2, [C.dry1, C.dry2, C.dry3]);
  return { p, ax: 11, ay: 19 };
}

// ---------------------------------------------------------------- car wreck (spans 2 tiles)
const CAR_PAINT = [
  ramp(mixc('tech0', 'con1', 0.4), mixc('tech1', 'con2', 0.45), mixc('tech2', 'con3', 0.5), mixc('tech3', 'con4', 0.55)),
  ramp(mixc('red0', 'con0', 0.3), mixc('red1', 'con1', 0.35), mixc('red2', 'con2', 0.35), mixc('red3', 'con3', 0.4)),
  ramp('con0', 'con2', 'con3', mixc('con4', 'sand4', 0.3)),
];
export function carWreck(v) {
  const W = 34, H = 26;
  const pal = CAR_PAINT[v % 3];
  const b = px(W, H);
  const r = rand(400 + v * 9);
  // wheels (flat, rusted)
  for (const wx of [8, 26]) {
    b.ellipse(wx, 20, 3.6, 3, C.stn0); b.ellipse(wx, 20, 3.6, 3, C.ink2);
    b.disc(wx, 19.5, 1.6, RUST[1]); b.set(wx - 1, 19, RUST[3]); b.set(wx, 19, RUST[2]);
  }
  // lower body side panel
  b.rect(2, 12, 30, 7, pal[1]);
  b.hline(2, 31, 12, pal[2]); b.hline(3, 31, 14, pal[2]); b.hline(2, 31, 18, pal[0]); b.hline(2, 31, 17, pal[0]);
  // wheel arches
  for (const wx of [8, 26]) for (let y = 15; y <= 18; y++) for (let x = wx - 4; x <= wx + 4; x++) if (Math.hypot(x + 0.5 - wx, (y + 0.5 - 19.5) * 1.1) < 4.1) b.set(x, y, y < 16 ? C.ink2 : C.stn0);
  // hood (right) + trunk (left) top faces
  b.rect(24, 10, 8, 2, pal[3]); b.rect(2, 10, 7, 2, pal[3]); b.hline(24, 31, 10, pal[3]);
  b.set(31, 11, pal[2]); b.set(2, 11, pal[2]);
  // cabin: pillars + broken windows
  b.poly([[8.5, 12], [12, 4.5], [24, 4.5], [26, 12]], pal[1]);
  b.poly([[10.5, 11.5], [13, 6], [17, 6], [17, 11.5]], C.stn0);
  b.poly([[18.5, 11.5], [18.5, 6], [23.3, 6], [24.5, 11.5]], C.stn0);
  b.hline(13, 16, 6, C.ink2); b.hline(19, 23, 6, C.ink2);
  // glass shards
  for (const [x, y] of [[12, 9], [13, 8], [16, 7], [23, 10], [22, 11], [19, 7]]) b.set(x, y, C.tech4);
  b.set(15, 10, C.stn2); b.set(20, 9, C.stn1);
  // roof (top face)
  b.rect(12, 2, 12, 3, pal[3]); b.hline(12, 23, 4, pal[2]); b.hline(13, 22, 2, mixc('snow3', 'con4', 0.5));
  // lights, handle, door seam
  b.set(31, 13, C.amb1); b.set(31, 14, C.amb0); b.set(2, 13, C.red2); b.set(2, 14, C.red1);
  b.vline(17, 12, 16, pal[0]); b.hline(14, 15, 13, pal[0]); b.hline(20, 21, 13, pal[0]);
  rustify(b, 2, 12, 31, 18, 50 + v, 6);
  rustify(b, 12, 2, 23, 4, 60 + v, 2);
  outline(b);
  // overgrowth: moss on roof + hood, vines over the side
  cover(b, 12, 23, MOSS, 70 + v, 0.75, 2, 6);
  cover(b, 24, 31, MOSS, 80 + v, v === 1 ? 0.9 : 0.5, 2, 12);
  if (v !== 2) cover(b, 2, 8, MOSS, 85 + v, 0.6, 1, 12);
  vineDown(b, 14 + v, 4, 9, 90 + v); vineDown(b, 22 - v, 5, 7 + v, 91 + v);
  if (v === 1) { // a small shrub bursting through the windscreen
    for (const [x, y, c] of [[22, 3, MOSS[3]], [23, 2, MOSS[2]], [21, 2, MOSS[3]], [24, 3, MOSS[1]], [22, 1, MOSS[3]], [23, 1, MOSS[2]], [20, 3, MOSS[2]], [21, 1, C.ink1], [22, 0, C.ink1], [23, 0, C.ink1], [24, 1, C.ink1], [25, 2, C.ink1], [20, 2, C.ink1], [19, 3, C.ink1]]) b.set(x, y, c);
  }
  const p = px(W, H);
  groundShadow(p, 18, 21.5, 16, 2.6, 0.35);
  p.blit(b);
  baseTuft(p, 8, 23, 100 + v, 3); baseTuft(p, 26, 23, 101 + v, 3); baseTuft(p, 17, 22, 102 + v, 2);
  return { p, ax: 9, ay: 24 };
}

// ---------------------------------------------------------------- loot containers
export function crate(opened = false) {
  const W = 16, H = 18;
  const b = px(W, H);
  const WOODP = ramp('wood0', 'wood1', 'wood2', 'wood3', 'wood4');
  // front face planks
  b.rect(2, 8, 12, 8, WOODP[2]);
  for (const y of [10, 13]) b.hline(2, 13, y, WOODP[1]);
  b.rect(2, 8, 2, 8, WOODP[3]); b.rect(12, 8, 2, 8, WOODP[1]);   // corner posts
  b.line(4, 15, 11, 9, WOODP[1]); b.line(4, 14, 11, 8, WOODP[3]);   // diagonal brace
  b.hline(2, 13, 15, WOODP[0]);
  // stencil mark (faded)
  b.set(7, 12, C.sand3); b.set(8, 12, C.sand3); b.set(9, 11, C.sand3);
  if (!opened) {
    b.rect(2, 3, 12, 5, WOODP[3]); b.hline(2, 13, 3, WOODP[4]);
    for (const x of [5, 8, 11]) b.vline(x, 3, 7, WOODP[2]);
    b.hline(2, 13, 7, WOODP[1]);
    b.set(3, 4, C.stn3); b.set(12, 4, C.stn3);
  } else {
    // open top: dark empty interior with straw, lid leaning on the right side
    b.rect(2, 3, 12, 5, WOODP[3]);
    b.rect(4, 4, 8, 3, C.ink2); b.hline(4, 11, 6, WOODP[0]); b.set(6, 5, C.dry3); b.set(9, 6, C.dry2); b.set(10, 5, C.dry3);
    b.poly([[13, 2], [15.5, 3], [15.5, 15], [13, 14]], WOODP[2]); b.vline(15, 3, 14, WOODP[1]);
  }
  rustify(b, 2, 8, 13, 15, 3, 1, [C.wood0, C.wood1, C.wood1]);
  const p = finish(W, H, b, [8.5, 15.5, 7, 2, 0.32]);
  return { p, ax: 8, ay: 17 };
}
export function cabinet(opened = false) {
  const W = 16, H = 24;
  const b = px(W, H);
  const M = ramp(mixc('stn0', 'grn0', 0.2), mixc('stn1', 'grn1', 0.2), mixc('stn2', 'grn2', 0.15), mixc('stn3', 'grn3', 0.1), 'stn4');
  box3(b, 3, 2, 10, 3, 17, M[3], M[2], M[4], M[1]);
  for (const y of [5, 11, 16]) b.hline(3, 12, y, M[1]);
  for (const [y, open] of [[7, opened], [13, false], [18, false]]) {
    b.hline(7, 8, y, M[0]); b.hline(7, 8, y - 1, M[4]);   // handles
    b.rect(5, y - 2, 2, 1, C.con4);                     // label slot
    void open;
  }
  if (opened) { // top drawer pulled out
    b.rect(2, 6, 12, 6, M[2]); b.rect(3, 6, 10, 2, C.ink2); b.hline(2, 13, 6, M[4]); b.hline(2, 13, 11, M[0]);
    b.hline(7, 8, 9, M[0]); b.set(5, 7, C.con3);
  }
  rustify(b, 3, 3, 12, 21, 11, 5);
  const p0 = finish(W, H, b, [8.5, 21.5, 6.5, 1.8, 0.34]);
  cover(p0, 3, 9, MOSS, 4, 0.6, 1);
  vineDown(p0, 11, 2, 8, 6);
  return { p: p0, ax: 8, ay: 23 };
}
export function fridge(opened = false) {
  const W = 16, H = 28;
  const b = px(W, H);
  const F = ramp('con1', 'con2', 'con3', mixc('con4', 'snow3', 0.4), 'snow3');
  // rounded top + body
  b.rect(3, 3, 10, 3, F[3]); b.hline(4, 11, 2, F[3]); b.hline(4, 11, 2, F[4]);
  b.rect(3, 6, 10, 19, F[2]); b.vline(3, 6, 24, F[3]); b.vline(12, 6, 24, F[1]);
  b.hline(3, 12, 11, F[0]);       // freezer seam
  b.vline(11, 7, 9, C.stn2); b.vline(11, 13, 18, C.stn2);   // handles
  b.hline(3, 12, 24, F[0]); b.rect(4, 25, 2, 1, C.stn0); b.rect(10, 25, 2, 1, C.stn0);
  if (opened) {
    b.rect(4, 12, 8, 12, C.ink2); b.hline(4, 11, 16, F[1]); b.hline(4, 11, 20, F[1]); b.set(6, 15, C.con2);
    b.poly([[13, 11], [15.5, 12.5], [15.5, 24], [13, 24.5]], F[2]); b.vline(15, 13, 23, F[1]); b.set(14, 17, C.stn2);
  }
  rustify(b, 3, 4, 12, 24, 21, 6);
  const p = finish(W, H, b, [8.5, 25, 7, 2, 0.34]);
  cover(p, 3, 12, MOSS, 8, 0.5, 1);
  return { p, ax: 8, ay: 27 };
}
export function vending(opened = false) {
  const W = 18, H = 30;
  const b = px(W, H);
  const R = ramp(mixc('red0', 'con0', 0.2), mixc('red1', 'con1', 0.25), mixc('red2', 'con2', 0.3), mixc('red3', 'con3', 0.35), mixc('red4', 'con4', 0.4));
  box3(b, 2, 2, 14, 3, 23, R[3], R[2], R[4], R[1]);
  // glass panel with shelves + faded products
  b.rect(3, 6, 8, 15, C.ink2);
  const goods = [C.blu2, C.yel2, C.grn3, C.red3, C.pnk2, C.amb2];
  for (let s = 0; s < 4; s++) {
    const y = 8 + s * 4;
    b.hline(3, 10, y + 2, C.stn1);
    if (!opened) for (let i = 0; i < 4; i++) if ((s * 3 + i * 5 + 2) % 4) { b.set(4 + i * 2, y + 1, goods[(s + i) % goods.length]); b.set(4 + i * 2, y, mixc(goods[(s + i) % goods.length], 'snow4', 0.3)); }
  }
  if (!opened) { // cracked glass
    b.line(4, 7, 7, 12, C.stn2); b.line(7, 12, 6, 16, C.stn2); b.line(7, 12, 10, 13, C.stn2); b.set(4, 7, C.tech4); b.set(9, 7, C.stn3);
  } else { // door hanging open to the left (empty shelves)
    b.poly([[0, 6], [3, 5], [3, 22], [0, 23]], R[2]); b.vline(0, 7, 22, R[1]); b.set(1, 12, C.stn3); b.set(1, 15, C.stn3);
  }
  // control column
  b.rect(12, 7, 3, 2, C.stn0); b.set(12, 7, C.amb1);
  for (let k = 0; k < 3; k++) { b.set(12, 10 + k * 2, C.stn3); b.set(13, 10 + k * 2, C.stn3); }
  b.vline(14, 11, 13, C.ink2);
  // dispenser
  b.rect(4, 22, 8, 3, C.ink2); b.hline(4, 11, 22, R[1]);
  b.hline(3, 14, 5, R[4]);
  rustify(b, 2, 4, 15, 25, 31, 6);
  const p = finish(W, H, b, [9.5, 26.5, 8, 2.2, 0.35]);
  cover(p, 2, 15, MOSS, 12, 0.7, 2);
  vineDown(p, 3, 3, 10, 13); vineDown(p, 15, 3, 13, 14);
  baseTuft(p, 4, 27, 15, 2); baseTuft(p, 14, 27, 16, 2);
  return { p, ax: 9, ay: 28 };
}

// ---------------------------------------------------------------- old-world tech
export function terminal(lit = true) {
  const W = 16, H = 24;
  const b = px(W, H);
  const M = ramp('stn0', 'stn1', 'stn2', 'stn3', 'stn4');
  // pedestal
  b.rect(5, 15, 6, 6, M[1]); b.vline(5, 15, 20, M[2]); b.hline(4, 11, 21, M[0]); b.rect(4, 20, 8, 2, M[1]);
  // keyboard ledge
  b.poly([[2, 13], [14, 13], [15, 16], [1, 16]], M[2]); b.hline(2, 13, 13, M[3]);
  for (let x = 3; x < 13; x += 2) b.set(x, 14, M[1]);
  // screen housing
  box3(b, 2, 2, 12, 2, 9, M[3], M[2], M[4], M[1]);
  b.rect(3, 5, 10, 7, lit ? C.tech1 : C.stn0);
  if (lit) {
    b.rect(4, 6, 8, 5, C.tech2);
    for (const [y, len] of [[6, 6], [8, 4], [10, 7]]) b.hline(4, 3 + len, y, C.tech3);
    b.set(11, 6, C.tech4); b.set(4, 6, C.tech4); b.hline(4, 6, 8, C.tech4);
  } else { b.rect(4, 6, 8, 5, C.ink2); b.set(4, 6, C.stn2); b.set(5, 6, C.stn1); }
  b.set(12, 12, lit ? C.amb3 : C.amb0);  // status LED
  rustify(b, 2, 3, 13, 20, 41, 5);
  const p = finish(W, H, b, [8.5, 21.5, 6.5, 1.8, 0.34]);
  cover(p, 2, 13, MOSS, 42, 0.6, 2);
  vineDown(p, 13, 3, 12, 43);
  baseTuft(p, 6, 22, 44, 3);
  return { p, ax: 8, ay: 23 };
}
export function datapad(lit = true) {
  const W = 16, H = 12;
  const b = px(W, H);
  // tilted slab lying in the grass
  b.poly([[3, 6], [11, 3], [14, 7], [6, 10]], C.stn1);
  b.poly([[5, 6.2], [10.5, 4.2], [12.5, 6.8], [7, 8.8]], lit ? C.tech2 : C.ink2);
  if (lit) { b.line(6, 7, 10, 5, C.tech3); b.set(9, 6, C.tech4); b.set(10, 5, C.tech4); b.line(8, 8, 11, 7, C.tech3); }
  else b.set(7, 7, C.stn2);
  b.line(6, 10, 14, 7, C.stn0); b.line(3, 6, 6, 10, C.stn2);
  outline(b);
  const p = px(W, H);
  groundShadow(p, 8.5, 8.5, 6, 2, 0.3);
  p.blit(b);
  baseTuft(p, 4, 10, 3, 3); baseTuft(p, 13, 9, 7, 2);
  return { p, ax: 8, ay: 11 };
}
export function streetlight(lit = true, v = 0) {
  const W = 24, H = 48;
  const b = px(W, H);
  // bent pole
  tubes(b, [[8, 45, 8, 22, 1.3, 1.1], [8, 22, 10, 12, 1.1, 1], [10, 12, 15, 7, 1, 0.9], [15, 7, 18, 7.5, 0.9, 0.8]], METAL, { th: [0.2, 0.45, 0.78], amb: 0.12 });
  // base plate
  b.rect(5, 43, 7, 3, M2(2)); b.hline(5, 11, 43, C.stn3); b.hline(5, 11, 45, C.stn1);
  // lamp head
  b.poly([[15, 6], [21, 6], [22, 9], [14, 9]], C.stn2); b.hline(15, 20, 6, C.stn3);
  b.rect(16, 9, 5, 1, lit ? C.tech4 : C.stn0); b.set(15, 9, lit ? C.tech3 : C.ink2); b.set(21, 9, lit ? C.tech3 : C.ink2);
  rustify(b, 6, 14, 10, 42, 51, 4);
  outline(b);
  if (lit) { b.set(17, 10, C.tech3); b.set(19, 10, C.tech3); b.set(18, 10, C.tech4); }
  // vines climbing
  const r = rand(55 + v);
  for (let y = 44; y > 28; y--) { const x = 8 + Math.round(Math.sin(y * 0.7) * 1.5); b.set(x, y, MOSS[1]); if (y % 3 === 0) { b.set(x + 1, y, MOSS[3]); b.set(x - 1, y - 1, MOSS[2]); } if (r() < 0.2) b.set(x, y, MOSS[0]); }
  const p = px(W, H);
  groundShadow(p, 9, 44.5, 5, 1.6, 0.34);
  p.blit(b);
  baseTuft(p, 8, 46, 57, 3);
  return { p, ax: 8, ay: 47 };
}
function M2(i) { return METAL[i]; }

export function sign(v) {
  const W = 20, H = 24;
  const b = px(W, H);
  if (v % 3 === 0) { // road sign on two posts
    for (const x of [5, 14]) { b.rect(x, 9, 2, 13, C.stn2); b.vline(x, 9, 21, C.stn3); }
    b.rect(2, 3, 16, 8, mixc('grn1', 'con1', 0.35)); b.hline(2, 17, 3, mixc('grn2', 'con2', 0.3)); b.hline(3, 16, 4, mixc('snow2', 'con3', 0.4));
    b.hline(3, 16, 10, mixc('snow2', 'con3', 0.4)); b.vline(2, 4, 10, mixc('snow2', 'con3', 0.4)); b.vline(17, 4, 10, mixc('snow2', 'con3', 0.4));
    for (const [x, w] of [[4, 3], [8, 2], [11, 4]]) b.hline(x, x + w - 1, 6, C.con4);
    for (const [x, w] of [[4, 5], [10, 3]]) b.hline(x, x + w - 1, 8, C.con3);
    b.set(14, 5, C.ink2); b.set(6, 9, C.ink2);   // bullet holes
    rustify(b, 2, 3, 17, 10, 61, 3);
  } else if (v % 3 === 1) { // octagonal warning sign on a pole
    b.rect(9, 10, 2, 12, C.stn2); b.vline(9, 10, 21, C.stn3);
    const pts = [[7, 1], [13, 1], [16, 4], [16, 9], [13, 12], [7, 12], [4, 9], [4, 4]];
    b.poly(pts, mixc('red2', 'con2', 0.2));
    b.poly([[7.5, 2], [12.5, 2], [15, 4.5], [15, 8.5], [12.5, 11], [7.5, 11], [5, 8.5], [5, 4.5]], mixc('red3', 'con3', 0.25));
    b.rect(6, 6, 8, 2, C.con4); b.hline(6, 13, 6, C.snow3);
    b.line(13, 2, 16, 5, mixc('red1', 'con1', 0.2));
    rustify(b, 4, 1, 16, 12, 63, 3);
    b.set(11, 9, C.ink2);
  } else { // hand-painted plank on a post
    b.rect(9, 8, 2, 14, C.wood1); b.vline(9, 8, 21, C.wood2);
    b.poly([[2, 4], [15, 3], [18, 6], [15, 9], [2, 10]], C.wood2);
    b.hline(3, 15, 4, C.wood3); b.hline(3, 15, 7, C.wood1);
    // painted arrow + glyphs
    b.hline(4, 12, 6, C.rust3); b.set(13, 6, C.rust3); b.set(12, 5, C.rust3); b.set(12, 7, C.rust3); b.set(11, 4, C.rust4);
    b.set(5, 8, C.con4); b.set(7, 8, C.con4); b.set(8, 8, C.con4);
    b.set(4, 5, C.stn3); b.set(14, 4, C.stn3);   // nails
  }
  const p = finish(W, H, b, [10, 21.5, 6, 1.6, 0.32]);
  cover(p, 2, 17, MOSS, 70 + v, v === 1 ? 0.3 : 0.5, 1, 6);
  baseTuft(p, 10, 22, 71 + v, 3);
  return { p, ax: 10, ay: 23 };
}

export function barrel(v) {
  const W = 14, H = 18;
  const b = px(W, H);
  const pals = [RUST, ramp(mixc('blu0', 'stn0', 0.3), mixc('blu1', 'stn1', 0.4), mixc('blu2', 'stn2', 0.45), mixc('blu3', 'stn3', 0.5), 'stn4'), ramp('amb0', 'amb1', mixc('amb2', 'sand2', 0.3), 'amb3', 'amb4')];
  const pal = pals[v % 3];
  // cylinder body
  for (let y = 4; y <= 14; y++) for (let x = 2; x <= 11; x++) {
    const nx = (x + 0.5 - 7) / 5;
    let l = 0.1 + 0.9 * lam(nx * 0.95, 0);
    if (y === 7 || y === 11) l += 0.18;          // ribs catch light
    if (y === 8 || y === 12) l -= 0.18;
    b.set(x, y, pal[quant(l, [0.18, 0.4, 0.66, 0.9])]);
  }
  // rounded bottom
  b.hline(3, 10, 15, pal[1]); b.hline(3, 10, 15, pal[0]);
  // top ellipse
  b.ellipse(7, 4, 5, 2, pal[2]); b.ellipse(7, 4, 3.8, 1.2, pal[3]); b.set(5, 3, C.ink2); b.set(6, 3, pal[1]); b.hline(4, 9, 2, pal[4]);
  if (v === 2) { for (let x = 3; x <= 10; x += 3) { b.line(x, 13, x + 2, 9, C.ink2); } }   // faded hazard stripes
  rustify(b, 2, 4, 11, 14, 81 + v, v === 0 ? 5 : 3);
  const p = finish(W, H, b, [7.5, 15, 6, 1.8, 0.34]);
  if (v !== 2) cover(p, 2, 6, MOSS, 83 + v, 0.6, 1);
  return { p, ax: 7, ay: 17 };
}
export function tires(v) {
  const W = 18, H = 16;
  const b = px(W, H);
  const T = ramp('ink1', 'stn0', mixc('stn0', 'stn1', 0.5), 'stn1', 'stn2');
  const tire = (cx, cy, rx, ry, th) => {
    b.ellipse(cx, cy + th, rx, ry, T[1]); b.rect(cx - rx, cy, rx * 2, th, T[1]);
    b.ellipse(cx, cy, rx, ry, T[2]); b.ellipse(cx, cy - 0.3, rx - 0.8, ry - 0.5, T[3]);
    b.ellipse(cx, cy, rx * 0.48, ry * 0.45, T[0]);
    for (let x = Math.ceil(cx - rx + 1); x < cx + rx - 1; x += 2) b.set(x, Math.round(cy + ry + th - 0.5), T[2]);
  };
  if (v % 2 === 0) { tire(9, 11, 6.5, 2.6, 2); tire(9, 8, 6.5, 2.6, 2); tire(9.5, 5, 6, 2.4, 2); }
  else { tire(6.5, 10.5, 5, 2.2, 2); tire(12.5, 11.5, 4.5, 2, 2); b.disc(12, 11, 1.3, MOSS[2]); }
  const p = finish(W, H, b, [9, 13.8, 7.5, 1.8, 0.32]);
  baseTuft(p, 9, 11 - (v % 2 ? 0 : 6), 91 + v, 3);
  return { p, ax: 9, ay: 15 };
}
export function bones(v) {
  const W = 18, H = 12;
  const b = px(W, H);
  const B = ramp('con2', 'con3', 'con4', mixc('con4', 'snow4', 0.5));
  const bone = (x0, y0, x1, y1) => { b.line(x0, y0, x1, y1, B[2]); b.set(x0, y0 - 1, B[3]); b.set(x0 - 1, y0, B[2]); b.set(x1, y1 + 1, B[1]); b.set(x1 + 1, y1, B[1]); };
  if (v % 3 === 0) { // horned skull + bone
    b.rect(7, 4, 5, 4, B[2]); b.rect(8, 8, 3, 2, B[1]); b.hline(7, 11, 4, B[3]);
    b.set(8, 6, C.ink2); b.set(10, 6, C.ink2); b.set(9, 9, C.ink2);
    b.line(6, 4, 3, 2, B[2]); b.set(2, 1, B[3]); b.line(12, 4, 15, 2, B[1]); b.set(16, 1, B[2]);
    bone(3, 10, 6, 9);
  } else if (v % 3 === 1) { // ribcage
    for (let k = 0; k < 4; k++) { const x = 5 + k * 3; b.line(x, 9, x - 1, 5, B[2]); b.set(x - 1, 4, B[3]); b.line(x + 1, 9, x + 2, 6, B[1]); }
    b.hline(3, 15, 9, B[1]); b.hline(3, 15, 10, B[0]);
  } else { bone(3, 8, 9, 5); bone(9, 9, 15, 8); bone(6, 10, 8, 10); b.disc(13, 5, 1.6, B[2]); b.set(13, 5, C.ink2); }
  const p = finish(W, H, b, null);
  return { p, ax: 9, ay: 11 };
}

// ---------------------------------------------------------------- robot husk (32x32 on one tile)
export function robot(v) {
  const W = 32, H = 32;
  const b = px(W, H);
  const P = ramp(mixc('tech0', 'stn0', 0.5), mixc('tech1', 'stn1', 0.55), mixc('tech1', 'stn2', 0.5), mixc('tech2', 'stn3', 0.6), mixc('tech3', 'stn4', 0.7));
  if (v % 2 === 0) { // slumped sitting worker
    tubes(b, [[11, 22, 7, 27, 2.2, 2], [21, 22, 25, 27, 2.2, 2]], P, { th: [0.2, 0.42, 0.7, 0.9], amb: 0.1 });   // legs
    b.rect(4, 26, 5, 3, P[1]); b.hline(4, 8, 26, P[2]); b.rect(23, 26, 5, 3, P[1]); b.hline(23, 27, 26, P[2]);   // feet
    tubes(b, [[8, 12, 5, 19, 2, 1.8], [5, 19, 5, 25, 1.8, 1.6], [24, 12, 27, 18, 2, 1.8], [27, 18, 25, 22, 1.8, 1.6]], P, { th: [0.2, 0.42, 0.7, 0.9] });   // arms
    box3(b, 9, 10, 15, 3, 11, P[3], P[2], P[4], P[1]);   // torso
    b.rect(11, 14, 11, 6, P[1]); b.rect(12, 15, 9, 4, P[0]);
    for (let x = 13; x < 20; x += 2) b.vline(x, 15, 18, P[1]);   // vents
    b.disc(16.5, 17, 1.6, C.tech1); b.set(16, 16, C.tech3);       // dim core
    // drooping head
    b.ellipse(14, 7, 5.5, 4.5, P[2]); b.ellipse(13, 6, 4, 3, P[3]); b.hline(11, 15, 3, P[4]);
    b.rect(9, 7, 9, 3, C.ink2); b.rect(10, 8, 2, 1, C.tech3); b.set(10, 8, C.tech4); b.set(12, 7, C.tech2);   // visor + lens
    b.line(16, 2, 19, 0, C.stn2);
  } else { // half-buried drone sphere
    for (let y = 4; y <= 27; y++) for (let x = 4; x <= 28; x++) {
      const nx = (x + 0.5 - 16) / 11.5, ny = (y + 0.5 - 16) / 11.5;
      if (nx * nx + ny * ny > 1) continue;
      let l = 0.1 + 0.9 * lam(nx, ny);
      if (Math.abs(ny + 0.15) < 0.05 || Math.abs(nx - 0.35) < 0.04) l -= 0.25;   // panel seams
      b.set(x, y, P[quant(l, [0.2, 0.42, 0.7, 0.9])]);
    }
    b.disc(12.5, 14.5, 4.2, C.ink2); b.disc(12.5, 14.5, 3, C.tech1); b.disc(12, 14, 1.6, C.tech2); b.set(11, 13, C.tech4);
    b.line(20, 6, 24, 0, C.stn2); b.line(21, 6, 25, 1, C.stn1); b.set(24, 0, C.amb2);
    // buried: dirt mound over the bottom
    for (let y = 22; y <= 28; y++) for (let x = 2; x <= 30; x++) { const dx = (x + 0.5 - 16) / 14, dy = (y + 0.5 - 28) / 6; if (dx * dx + dy * dy <= 1) b.set(x, y, y < 24 ? C.dirt2 : y < 26 ? C.dirt1 : C.dirt0); }
  }
  rustify(b, 4, 2, 28, 28, 120 + v, 9);
  outline(b);
  cover(b, 3, 28, MOSS, 130 + v, 0.85, 3);
  vineDown(b, 6, 12, 10, 131 + v); vineDown(b, 24 - v * 2, 11, 9, 132 + v);
  if (v % 2 === 0) { b.set(15, 1, C.pnk3); b.set(14, 1, C.pnk2); b.set(15, 0, C.pnk3); b.set(16, 1, C.pnk3); b.set(15, 2, C.yel3); }
  const p = px(W, H);
  groundShadow(p, 16.5, 28, 14, 3, 0.35);
  p.blit(b);
  baseTuft(p, 9, 30, 140 + v, 3); baseTuft(p, 23, 30, 141 + v, 3);
  return { p, ax: 16, ay: 30 };
}

export function pillar(v) {
  const W = 16, H = 36;
  const b = px(W, H);
  // plinth
  box3(b, 1, 29, 14, 2, 4, CON[3], CON[2], CON[4], CON[1]);
  // fluted shaft
  const top = v % 2 === 0 ? 8 : 12;
  for (let y = top; y < 29; y++) for (let x = 3; x <= 12; x++) {
    const nx = (x + 0.5 - 8) / 5;
    let l = 0.1 + 0.9 * lam(nx * 0.95, 0);
    if (v % 2 === 0 && (x === 5 || x === 8 || x === 11)) l -= 0.2;
    b.set(x, y, CON[quant(l, [0.2, 0.42, 0.66, 0.9])]);
  }
  // broken jagged top
  const jag = v % 2 === 0 ? [0, 2, 1, -1, 0, 3, 2, 4, 3, 5] : [2, 1, 3, 0, -1, 1, 2, 0, 1, 2];
  for (let i = 0; i < 10; i++) { const x = 3 + i, yy = top + jag[i]; for (let y = top - 1; y < yy; y++) b.erase(x, y); b.set(x, Math.max(top, yy), CON[3]); }
  if (v % 2 === 1) { // exposed rebar
    b.line(6, top + 1, 5, top - 5, RUST[1]); b.line(9, top + 1, 10, top - 6, RUST[2]); b.line(11, top + 1, 13, top - 3, RUST[1]);
  }
  // cracks
  b.line(6, top + 6, 8, top + 11, CON[0]); b.line(8, top + 11, 7, top + 14, CON[0]);
  const p = finish(W, H, b, [8.5, 32.5, 7.5, 2, 0.34]);
  cover(p, 3, 12, MOSS, 150 + v, 0.8, 2);
  // vines climbing the shaft
  const r = rand(160 + v);
  for (let y = 31; y > top + 4; y--) { const x = 4 + Math.round(Math.sin(y * 0.45) * 1.8 + 2); p.set(x, y, MOSS[1]); if (y % 3 === 0) { p.set(x + 1, y, MOSS[3]); p.set(x - 1, y - 1, MOSS[2]); } if (r() < 0.15) p.set(x + 2, y, MOSS[2]); }
  baseTuft(p, 3, 33, 161 + v, 2); baseTuft(p, 13, 33, 162 + v, 2);
  return { p, ax: 8, ay: 34 };
}

export function cache(opened = false) {
  const W = 16, H = 16;
  const b = px(W, H);
  if (!opened) {
    // dirt mound + marker stick with rag
    for (let y = 8; y <= 14; y++) for (let x = 1; x <= 15; x++) {
      const nx = (x + 0.5 - 8) / 6.5, ny = (y + 0.5 - 13) / 4.5;
      if (nx * nx + ny * ny > 1 || y > 14) continue;
      b.set(x, y, [C.dirt1, C.dirt2, C.dirt3, C.dirt4][quant(0.1 + 0.9 * lam(nx, ny), [0.25, 0.5, 0.8])]);
    }
    b.set(5, 11, C.stn2); b.set(10, 12, C.stn3); b.set(11, 12, C.stn1);
    b.vline(9, 2, 11, C.wood2); b.vline(10, 3, 11, C.wood1);
    b.rect(10, 2, 4, 3, C.red2); b.hline(10, 13, 2, C.red3); b.set(13, 4, C.red1); b.set(12, 5, C.red1);
  } else {
    b.ellipse(8, 11.5, 6, 3, C.dirt2); b.ellipse(8, 11.5, 4.5, 2.2, C.dirt0); b.hline(5, 11, 10, C.ink2);
    b.rect(6, 10, 5, 3, C.stn1); b.rect(7, 11, 3, 1, C.ink2); b.hline(6, 10, 10, C.stn2);   // open empty box
    b.poly([[5, 9], [6, 6], [11, 6], [10, 9]], C.stn2); b.hline(6, 10, 6, C.stn3);           // lid
    b.ellipse(13.5, 13, 2.5, 1.6, C.dirt2); b.hline(12, 14, 12, C.dirt3);                   // spoil heap
  }
  const p = finish(W, H, b, [8, 13.5, 6.5, 1.6, 0.25]);
  if (!opened) baseTuft(p, 3, 14, 170, 2);
  return { p, ax: 8, ay: 15 };
}

// ---------------------------------------------------------------- register
export function registerRuins(S) {
  const add = (k, t) => S.add(k, t.p, t.ax, t.ay);
  for (let v = 0; v < 3; v++) add('o:rock_small:' + v, boulder(v));
  add('o:rock_small:snow', boulder(0, 'snow'));
  add('o:rock_small:red', boulder(2, 'red'));
  for (let v = 0; v < 3; v++) add('o:rubble:' + v, rubble(v));
  for (let v = 0; v < 3; v++) add('o:scrap_heap:' + v, scrapHeap(v));
  for (let v = 0; v < 3; v++) add('o:wreck_car_l:' + v, carWreck(v));
  S.add('o:wreck_car_r:0', px(1, 1), 0, 0);
  add('o:crate_loot:0', crate()); add('o:crate_loot:opened', crate(true));
  add('o:cabinet_loot:0', cabinet()); add('o:cabinet_loot:opened', cabinet(true));
  add('o:terminal_old:0', terminal()); add('o:terminal_old:off', terminal(false));
  add('o:lore_cache:0', datapad()); add('o:lore_cache:off', datapad(false));
  add('o:streetlight:0', streetlight()); add('o:streetlight:off', streetlight(false));
  for (let v = 0; v < 3; v++) add('o:sign_old:' + v, sign(v));
  for (let v = 0; v < 3; v++) add('o:barrel:' + v, barrel(v));
  for (let v = 0; v < 2; v++) add('o:tires:' + v, tires(v));
  for (let v = 0; v < 3; v++) add('o:bones:' + v, bones(v));
  for (let v = 0; v < 2; v++) add('o:robot_wreck:' + v, robot(v));
  for (let v = 0; v < 2; v++) add('o:pillar:' + v, pillar(v));
  add('o:vending:0', vending()); add('o:vending:opened', vending(true));
  add('o:fridge_loot:0', fridge()); add('o:fridge_loot:opened', fridge(true));
  add('o:cache_buried:0', cache()); add('o:cache_buried:opened', cache(true));
}
export { stack };
