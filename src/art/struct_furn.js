// Structures: basics (stations, storage, beds, tent, flag, research terminal) + furniture.
// Sprite = (w*16) x (h*16 + top), anchor (0, top). Objects stand on their footprint; light from top-left.
import { Px } from './core.js';
import { K, PD, PMI, PL, A, rect, hl, vl, H } from './struct_util.js';

// ---------------------------------------------------------------- helpers
export function build(w, h, draw, shadow, ol = K.ink1) {
  const o = new Px(w, h);
  draw(o);
  if (ol) o.outline(ol);
  const out = new Px(w, h);
  if (shadow) shadow(out);
  out.blit(o);
  return out;
}
export const shR = (out, x, y, w, h, a = 0.26) => { rect(out, x + 1, y, w - 2, h, A(K.ink0, a)); rect(out, x, y + 1, 1, Math.max(0, h - 2), A(K.ink0, a * 0.6)); rect(out, x + w - 1, y + 1, 1, Math.max(0, h - 2), A(K.ink0, a * 0.6)); };
export const shE = (out, cx, cy, rx, ry, a = 0.28) => out.ellipse(cx, cy, rx, ry, A(K.ink0, a));
const W = [K.wood0, K.wood1, K.wood2, K.wood3, K.wood4];
const ST = [K.stn0, K.stn1, K.stn2, K.stn3, K.stn4];
const leg = (p, x, y0, y1, a = PMI, b = PD) => { vl(p, x, y0, y1, a); vl(p, x + 1, y0, y1, b); };
const legN = (p, x, y0, y1, a = W[2], b = W[1]) => { vl(p, x, y0, y1, a); vl(p, x + 1, y0, y1, b); };
// planked surface (paint), planks running horizontally, gaps every gap px
function planksH(p, x, y, w, h, gap = 3, cols = [PL, PMI, PD]) {
  for (let j = 0; j < h; j++) {
    const m = j % gap;
    hl(p, x, x + w - 1, y + j, m === 0 ? cols[0] : m === gap - 1 ? cols[2] : cols[1]);
  }
}
function planksV(p, x, y, w, h, gap = 3, cols = [PL, PMI, PD]) {
  for (let i = 0; i < w; i++) { const m = i % gap; vl(p, x + i, y, y + h - 1, m === 0 ? cols[0] : m === gap - 1 ? cols[2] : cols[1]); }
}
const BOOK = [K.red2, K.blu2, K.grn2, K.amb1, K.pur2, K.tech1, K.red1, K.sand1, K.blu1];

// ---------------------------------------------------------------- campfire (16x22, T6)
export function flame(p, cx, by, f, s = 1) {
  // layered flame tongues; f = frame 0..3
  const tongues = [
    [[0, 9, 3.2], [-2, 6, 2], [2, 7, 2]],
    [[0, 10, 3.2], [-2, 7, 2], [2, 5, 2]],
    [[0, 8, 3.4], [-2, 5, 2], [2, 7, 2.2]],
    [[1, 10, 3], [-2, 7, 2.2], [2, 6, 1.8]],
  ][f];
  const layers = [[K.red3, 0], [K.amb2, 1], [K.amb3, 2], [K.amb4, 3]];
  for (const [c, k] of layers) {
    for (const [dx, hgt, wid] of tongues) {
      const hh = (hgt - k * 1.8) * s, ww = Math.max(0.6, wid - k * 0.75) * s;
      if (hh <= 0) continue;
      for (let j = 0; j < hh; j++) {
        const t = j / hh, half = ww * Math.sqrt(1 - t) * (1 - t * 0.25);
        const sway = Math.round(Math.sin((t + f * 0.25) * 3.1) * 0.8 * t);
        for (let x = Math.round(cx + dx - half + sway); x <= Math.round(cx + dx + half + sway - 0.4); x++) p.set(x, Math.round(by - j), c);
      }
    }
  }
}
function campfire(f) {
  return build(16, 22, (p) => {
    // ash bed
    p.ellipse(8, 16.5, 5.5, 3, K.dead1); p.ellipse(8, 16, 4, 2, K.ink2);
    // logs (tepee)
    if (f >= 0) {
      for (let i = 0; i < 6; i++) { p.set(4 + i, 18 - i, W[2]); p.set(5 + i, 18 - i, W[1]); }
      for (let i = 0; i < 6; i++) { p.set(12 - i, 18 - i, W[1]); p.set(11 - i, 18 - i, W[3]); }
      hl(p, 4, 12, 17, W[1]); hl(p, 5, 11, 16, W[2]); p.set(4, 17, W[3]); p.set(12, 17, W[3]);
    }
    if (f >= 0) {
      flame(p, 8, 15, f, 1);
      p.set(6, 16, K.amb4); p.set(10, 16, K.amb3);
    } else { p.set(7, 16, K.red2); p.set(9, 15, K.amb1); p.set(8, 16, K.red1); }
    // stone ring (front stones drawn last so they overlap)
    const stones = [[2.5, 15, 1], [5, 13, 0], [8, 12.5, 0], [11, 13, 0], [13.5, 15, 1], [12.5, 18.5, 2], [8, 19.5, 2], [3.5, 18.5, 2]];
    for (const [sx, sy, k] of stones) {
      if (k === 0 && f >= 0 && sy < 14 && Math.abs(sx - 8) < 3) continue;
      p.ellipse(sx, sy, 1.9, 1.4, K.stn2); p.set(Math.floor(sx) - 1, Math.floor(sy) - 1, K.stn3); p.set(Math.floor(sx), Math.floor(sy) - 1, K.stn4);
      p.set(Math.floor(sx), Math.floor(sy) + 1, K.stn1);
    }
  }, (out) => shE(out, 8.5, 19, 7, 2.5, 0.25));
}

// ---------------------------------------------------------------- workbench (32x26, T10)
function workbench() {
  return build(32, 26, (p) => {
    // pegboard
    rect(p, 4, 1, 24, 8, W[1]); hl(p, 4, 27, 1, W[2]); vl(p, 4, 1, 8, W[2]);
    for (let x = 6; x < 27; x += 3) for (let y = 3; y < 8; y += 2) p.set(x, y, W[0]);
    // hanging hammer, wrench, saw
    vl(p, 9, 3, 7, W[3]); hl(p, 7, 11, 2, ST[3]); hl(p, 7, 11, 3, ST[2]); p.set(7, 2, ST[4]);
    vl(p, 14, 2, 7, ST[3]); p.set(13, 2, ST[3]); p.set(15, 2, ST[3]); p.set(14, 3, W[1]);
    rect(p, 18, 3, 7, 3, ST[3]); hl(p, 18, 24, 3, ST[4]); for (let x = 18; x < 25; x += 2) p.set(x, 6, ST[2]); rect(p, 25, 3, 2, 3, K.red2);
    // legs + stretcher shelf
    legN(p, 2, 16, 24); legN(p, 28, 16, 24);
    rect(p, 4, 20, 24, 2, W[1]); hl(p, 4, 27, 20, W[2]);
    rect(p, 8, 18, 5, 2, K.stn2); hl(p, 8, 12, 18, K.stn3); // toolbox on the shelf
    rect(p, 16, 19, 6, 1, W[3]);
    // tabletop
    planksH(p, 1, 8, 30, 6, 3, [W[4], W[3], W[2]]);
    vl(p, 10, 8, 13, W[2]); vl(p, 22, 8, 13, W[2]);
    // front apron
    rect(p, 1, 14, 30, 3, W[2]); hl(p, 1, 30, 14, W[3]); hl(p, 1, 30, 16, W[1]);
    p.set(6, 15, W[0]); p.set(25, 15, W[0]);
    // vise
    rect(p, 2, 5, 7, 5, ST[2]); hl(p, 2, 8, 5, ST[4]); vl(p, 5, 5, 9, ST[1]); hl(p, 2, 8, 9, ST[1]);
    hl(p, 0, 3, 10, ST[3]); p.set(0, 10, K.ink2);
    // saw + block of wood + shavings
    for (let i = 0; i < 8; i++) { p.set(13 + i, 11 - (i >> 2), ST[3]); p.set(13 + i, 12 - (i >> 2), ST[4]); }
    rect(p, 21, 9, 3, 2, K.red2);
    rect(p, 25, 9, 4, 3, W[3]); hl(p, 25, 28, 9, W[4]); vl(p, 28, 9, 11, W[2]);
    p.set(23, 12, W[4]); p.set(24, 13, W[4]); p.set(19, 13, W[4]);
  }, (out) => shR(out, 1, 22, 31, 3));
}

// ---------------------------------------------------------------- anvil (16x22, T6)
function anvil() {
  return build(16, 22, (p) => {
    // stump
    rect(p, 4, 14, 8, 7, W[2]); vl(p, 4, 14, 20, W[3]); vl(p, 11, 14, 20, W[1]);
    for (let y = 15; y < 21; y += 2) p.set(7, y, W[1]);
    p.ellipse(8, 14, 4, 1.6, W[3]); p.set(7, 14, W[1]); p.set(9, 13, W[1]);
    // anvil body
    rect(p, 6, 10, 4, 4, ST[1]); vl(p, 6, 10, 13, ST[2]);
    rect(p, 5, 13, 6, 2, ST[1]); hl(p, 5, 10, 13, ST[2]);
    // top: face + horn to the left
    rect(p, 4, 7, 10, 3, ST[2]); hl(p, 4, 13, 7, ST[4]); hl(p, 4, 13, 8, ST[3]); hl(p, 5, 13, 9, ST[1]);
    hl(p, 1, 3, 8, ST[3]); p.set(0, 8, ST[3]); hl(p, 2, 3, 9, ST[1]); p.set(2, 7, ST[4]); p.set(3, 7, ST[4]);
    rect(p, 13, 7, 2, 2, ST[2]); p.set(14, 7, ST[3]);
    p.set(11, 7, K.ink2); // hardy hole
    // hammer resting on top
    hl(p, 7, 11, 6, W[3]); p.set(6, 5, ST[3]); p.set(6, 6, ST[2]); p.set(5, 5, ST[3]); p.set(5, 6, ST[2]);
  }, (out) => shE(out, 8.5, 20, 6, 1.6, 0.3));
}

// ---------------------------------------------------------------- loom (32x30, T14)
function loom() {
  return build(32, 30, (p) => {
    // uprights
    legN(p, 2, 1, 28); legN(p, 28, 1, 28);
    // top beam
    rect(p, 1, 1, 30, 3, W[2]); hl(p, 1, 30, 1, W[3]); hl(p, 1, 30, 3, W[1]);
    p.set(2, 0, W[3]); p.set(3, 0, W[3]); p.set(28, 0, W[3]); p.set(29, 0, W[3]);
    // warp threads
    for (let x = 5; x < 27; x++) vl(p, x, 4, 12, (x & 1) ? K.con4 : K.con3);
    // heddle bar
    rect(p, 4, 8, 24, 2, W[1]); hl(p, 4, 27, 8, W[2]);
    // woven cloth (stripes)
    const cl = [K.red2, K.red2, K.amb2, K.con4, K.blu2, K.blu2, K.con4, K.amb2];
    for (let y = 13; y < 20; y++) for (let x = 5; x < 27; x++) {
      const c = cl[(y - 13) % cl.length];
      p.set(x, y, ((x + y) & 1) ? c : (c === K.con4 ? K.con3 : c === K.red2 ? K.red1 : c === K.blu2 ? K.blu1 : K.amb1));
    }
    // breast beam + front frame
    rect(p, 1, 20, 30, 3, W[2]); hl(p, 1, 30, 20, W[3]); hl(p, 1, 30, 22, W[1]);
    // shuttle
    rect(p, 12, 18, 7, 2, W[3]); hl(p, 12, 18, 18, W[4]); p.set(15, 19, K.con4);
    // treadles
    rect(p, 8, 25, 4, 2, W[1]); rect(p, 19, 25, 4, 2, W[1]); hl(p, 8, 11, 25, W[2]); hl(p, 19, 22, 25, W[2]);
    // yarn ball
    p.ellipse(25, 26, 2, 2, K.pur2); p.set(24, 25, K.pur3); p.set(25, 26, K.pur1);
  }, (out) => shR(out, 1, 26, 31, 4));
}

// ---------------------------------------------------------------- tinker bench (32x28, T12)
function tinker(f = 0) {
  return build(32, 28, (p) => {
    // legs (steel) + crate below
    vl(p, 2, 18, 26, ST[2]); vl(p, 3, 18, 26, ST[1]); vl(p, 28, 18, 26, ST[2]); vl(p, 29, 18, 26, ST[1]);
    rect(p, 17, 20, 9, 6, W[2]); hl(p, 17, 25, 20, W[3]); vl(p, 25, 20, 25, W[1]); hl(p, 17, 25, 23, W[1]);
    // gooseneck lamp
    vl(p, 26, 3, 10, ST[1]); for (let i = 0; i < 5; i++) p.set(25 - i, 3 - (i > 2 ? 1 : 0), ST[1]);
    rect(p, 18, 1, 5, 3, ST[2]); hl(p, 18, 22, 1, ST[3]); hl(p, 19, 21, 4, K.amb4);
    // small CRT scope
    rect(p, 3, 3, 10, 8, ST[1]); hl(p, 3, 12, 3, ST[3]); vl(p, 3, 3, 10, ST[2]);
    rect(p, 5, 5, 6, 4, K.tech0); for (let x = 5; x < 11; x++) p.set(x, 7 + Math.round(Math.sin(x * 1.3 + f) * 1.2) - 1, K.tech3);
    p.set(11, 9, K.red3); p.set(4, 9, K.tech2);
    // tabletop (steel plate on wood)
    rect(p, 1, 11, 30, 5, ST[2]); hl(p, 1, 30, 11, ST[4]); hl(p, 1, 30, 12, ST[3]);
    for (let x = 4; x < 30; x += 8) p.set(x, 13, ST[4]);
    rect(p, 1, 16, 30, 3, W[2]); hl(p, 1, 30, 16, W[3]); hl(p, 1, 30, 18, W[1]);
    // gadgets: gears, wires, magnifier
    p.ellipse(16, 12.5, 2.2, 1.6, K.amb2); p.set(16, 12, K.amb1); p.set(15, 11, K.amb3);
    p.set(19, 13, K.amb2); p.set(20, 13, K.amb3); p.set(19, 12, K.amb3);
    for (let x = 6; x < 13; x++) p.set(x, 13 + ((x >> 1) & 1), K.red2);
    for (let x = 22; x < 28; x++) p.set(x, 14 - ((x >> 1) & 1), K.tech1);
    p.ellipse(25, 12.5, 1.6, 1.2, K.tech4); p.set(26, 14, W[1]); p.set(27, 15, W[1]);
  }, (out) => shR(out, 1, 24, 31, 4));
}

// ---------------------------------------------------------------- kitchen stove (32x28, T12, 2 frames)
function kitchen(f) {
  return build(32, 28, (p) => {
    // stovepipe
    rect(p, 5, 0, 3, 8, ST[1]); vl(p, 5, 0, 7, ST[2]); hl(p, 4, 8, 3, ST[0]);
    // stove body (cast iron)
    rect(p, 1, 9, 15, 17, ST[1]); vl(p, 1, 9, 25, ST[2]);
    rect(p, 1, 9, 15, 4, ST[2]); hl(p, 1, 15, 9, ST[3]); // top
    p.ellipse(5, 10.5, 2.2, 1.2, ST[0]); p.ellipse(11, 10.5, 2.2, 1.2, ST[0]);
    // oven door with fire window
    rect(p, 3, 15, 11, 8, ST[0]); rect(p, 4, 16, 9, 6, ST[2]); hl(p, 4, 12, 16, ST[3]);
    rect(p, 5, 18, 7, 3, K.amb1);
    for (let x = 5; x < 12; x++) p.set(x, 19 + ((x + f) & 1), K.amb3);
    p.set(6 + f * 2, 18, K.amb4); p.set(9 - f, 19, K.amb4);
    hl(p, 5, 11, 21, K.red2);
    hl(p, 6, 10, 14, ST[3]); // handle
    vl(p, 2, 24, 26, ST[0]); vl(p, 14, 24, 26, ST[0]);
    // pot on the stove
    rect(p, 8, 6, 6, 4, K.stn2); hl(p, 8, 13, 6, K.stn4); hl(p, 7, 14, 7, K.stn3); vl(p, 13, 7, 9, K.stn1);
    p.set(7, 6, K.stn1); p.set(14, 6, K.stn1);
    // steam
    const sx = f ? 12 : 10;
    p.set(sx, 4, A(K.snow4, 0.7)); p.set(sx + 1, 3, A(K.snow4, 0.6)); p.set(sx, 2, A(K.snow4, 0.45)); p.set(sx + 1, 1, A(K.snow4, 0.3));
    // counter (right half)
    rect(p, 16, 11, 15, 3, W[3]); hl(p, 16, 30, 11, W[4]);
    rect(p, 16, 14, 15, 12, W[2]); hl(p, 16, 30, 14, W[1]); vl(p, 23, 15, 25, W[1]); vl(p, 30, 14, 25, W[1]);
    p.set(21, 19, K.amb2); p.set(25, 19, K.amb2);
    // cutting board + veg
    rect(p, 18, 10, 6, 2, W[4]); p.ellipse(26.5, 10, 1.8, 1.5, K.rust3); p.set(26, 9, K.rust4); p.set(27, 8, K.grn3);
    p.set(20, 9, K.grn4); p.set(21, 9, K.grn3); p.set(29, 10, K.yel2); p.set(29, 9, K.yel3);
    // hanging utensils on a rail at the back
    hl(p, 17, 30, 6, ST[2]); vl(p, 19, 6, 9, ST[3]); vl(p, 23, 6, 8, W[3]); p.set(23, 9, W[3]); p.set(22, 9, W[3]);
    vl(p, 27, 6, 9, ST[3]); p.set(26, 9, ST[3]); p.set(28, 9, ST[3]);
  }, (out) => shR(out, 1, 24, 31, 4));
}

// ---------------------------------------------------------------- crates (paint)
function crateBody(p, x, y, w, d, h) {
  // top face planks
  planksH(p, x, y, w, d, 3);
  // front face planks
  planksH(p, x, y + d, w, h, 4, [PL, PMI, PMI, PD]);
  // frame boards on the front
  rect(p, x, y + d, 2, h, PMI); vl(p, x, y + d, y + d + h - 1, PL);
  rect(p, x + w - 2, y + d, 2, h, PD);
  hl(p, x, x + w - 1, y + d, PL); hl(p, x, x + w - 1, y + d + h - 1, PD);
  // diagonal brace
  const n = h - 2;
  for (let i = 0; i < n; i++) { const xx = x + 2 + Math.round(i * (w - 5) / (n - 1)); p.set(xx, y + d + h - 2 - i, PL); p.set(xx + 1, y + d + h - 2 - i, PMI); }
  // top rim
  hl(p, x, x + w - 1, y, PL); hl(p, x, x + w - 1, y + d - 1, PD);
  // metal corner brackets
  for (const cx of [x, x + w - 2]) { p.set(cx, y + d, K.stn3); p.set(cx + 1, y + d, K.stn2); p.set(cx, y + d + h - 1, K.stn2); p.set(cx + 1, y + d + h - 1, K.stn1); }
}
function crateSmall() {
  return build(16, 22, (p) => {
    crateBody(p, 1, 3, 14, 6, 12);
    rect(p, 5, 12, 6, 4, K.sand4); hl(p, 5, 10, 12, H('#fff6dc')); hl(p, 6, 9, 13, K.ink2); hl(p, 6, 8, 14, K.con2);
  }, (out) => shR(out, 1, 19, 15, 3));
}
function crateLarge() {
  return build(32, 24, (p) => {
    crateBody(p, 1, 3, 30, 7, 13);
    // steel bands
    for (const bx of [9, 22]) { vl(p, bx, 3, 22, K.stn2); vl(p, bx + 1, 3, 22, K.stn1); p.set(bx, 3, K.stn3); p.set(bx, 11, K.stn4); p.set(bx, 19, K.stn4); }
    // stencil mark
    rect(p, 13, 13, 6, 5, K.ink2); rect(p, 14, 14, 4, 3, PMI); p.set(15, 15, K.ink2); p.set(16, 15, K.ink2);
  }, (out) => shR(out, 1, 21, 31, 3));
}

// ---------------------------------------------------------------- beds (1x2)
function bedStraw() {
  return build(16, 34, (p) => {
    // straw mat
    p.ellipse(8, 18, 7, 14, K.dry3);
    for (let y = 5; y < 32; y++) for (let x = 1; x < 15; x++) {
      if (!p.alpha(x, y)) continue;
      const t = (x * 5 + y * 3) % 7;
      if (t === 0) p.set(x, y, K.dry4); else if (t === 3) p.set(x, y, K.dry2); else if (t === 5) p.set(x, y, K.sand3);
    }
    // straw wisps sticking out
    for (const [x, y] of [[1, 14], [0, 20], [15, 11], [14, 25], [3, 31], [12, 31]]) p.set(x, y, K.dry4);
    // burlap pillow
    rect(p, 3, 5, 10, 5, K.sand2); hl(p, 3, 12, 5, K.sand3); hl(p, 3, 12, 9, K.sand1); p.set(4, 7, K.sand1); p.set(10, 6, K.sand1);
    // ragged blanket
    rect(p, 2, 16, 12, 13, K.rust1); hl(p, 2, 13, 16, K.rust2); vl(p, 2, 16, 28, K.rust2);
    for (let x = 2; x < 14; x += 2) p.set(x, 29, K.rust1);
    rect(p, 6, 20, 4, 3, K.dry1); hl(p, 6, 9, 20, K.dry2); // patch
    p.set(11, 25, K.rust0); p.set(4, 24, K.rust0);
  }, (out) => shE(out, 8.5, 19, 7.5, 14, 0.18));
}
function bed() {
  return build(16, 40, (p) => {
    // headboard
    rect(p, 1, 2, 14, 9, PMI); hl(p, 2, 13, 1, PL); hl(p, 1, 14, 2, PL); vl(p, 1, 2, 10, PL); vl(p, 14, 2, 10, PD);
    rect(p, 3, 4, 10, 5, PD); for (let x = 4; x < 13; x += 2) vl(p, x, 4, 8, PMI);
    // frame sides
    rect(p, 1, 11, 14, 24, PD);
    // mattress + sheets
    rect(p, 2, 11, 12, 23, K.con4); vl(p, 2, 11, 33, H('#f2ebe0')); vl(p, 13, 11, 33, K.con3);
    // pillow
    rect(p, 3, 12, 10, 5, H('#f6f1e8')); hl(p, 3, 12, 16, K.con3); vl(p, 12, 12, 16, K.con3); p.set(3, 12, K.con4); p.set(12, 12, K.con4);
    // blanket (paint) with folded sheet edge
    rect(p, 2, 19, 12, 15, PMI); hl(p, 2, 13, 18, H('#f6f1e8')); hl(p, 2, 13, 19, PL); vl(p, 2, 19, 33, PL); vl(p, 13, 19, 33, PD);
    for (let y = 23; y < 34; y += 4) hl(p, 3, 12, y, PD);
    for (let x = 5; x < 13; x += 4) vl(p, x, 20, 33, PD);
    // footboard (front face)
    rect(p, 1, 34, 14, 4, PMI); hl(p, 1, 14, 34, PL); hl(p, 1, 14, 37, PD); vl(p, 14, 34, 37, PD);
    vl(p, 1, 31, 38, PL); vl(p, 14, 31, 38, PD); p.set(1, 38, PD); p.set(14, 38, PD);
  }, (out) => shR(out, 1, 36, 15, 4, 0.24));
}
function bunkBed() {
  return build(16, 50, (p) => {
    const lift = 16;
    // lower bunk (visible part)
    rect(p, 2, 30, 12, 15, K.con4); rect(p, 2, 33, 12, 12, PMI); hl(p, 2, 13, 33, PL); hl(p, 2, 13, 32, H('#f6f1e8'));
    for (let x = 5; x < 13; x += 4) vl(p, x, 34, 44, PD);
    rect(p, 1, 44, 14, 3, W[2]); hl(p, 1, 14, 44, W[3]); hl(p, 1, 14, 46, W[1]);
    // posts
    for (const x of [1, 13]) { rect(p, x, 1, 2, 47, W[2]); vl(p, x, 1, 47, W[3]); }
    // upper bunk (shifted up)
    rect(p, 2, 4, 12, 22 - 4, K.con4);
    rect(p, 3, 5, 10, 4, H('#f6f1e8')); hl(p, 3, 12, 8, K.con3);
    rect(p, 2, 11, 12, 13, PMI); hl(p, 2, 13, 10, H('#f6f1e8')); hl(p, 2, 13, 11, PL); vl(p, 13, 11, 23, PD);
    for (let y = 15; y < 24; y += 4) hl(p, 3, 12, y, PD);
    rect(p, 1, 24, 14, 4, W[2]); hl(p, 1, 14, 24, W[3]); hl(p, 1, 14, 27, W[1]);
    rect(p, 1, 1, 14, 3, W[2]); hl(p, 1, 14, 1, W[3]); hl(p, 1, 14, 3, W[1]);
    // ladder on the right
    vl(p, 11, 26, 46, W[1]); for (let y = 30; y < 46; y += 4) hl(p, 11, 14, y, W[3]);
    void lift;
  }, (out) => shR(out, 1, 46, 15, 4, 0.24));
}

// ---------------------------------------------------------------- tent (32x42, T10, paint)
function tent() {
  return build(32, 42, (p) => {
    // back roof planes
    p.poly([[16, 2], [16, 27], [3, 38], [3, 13]], PMI);
    p.poly([[16, 2], [16, 27], [29, 38], [29, 13]], PD);
    // light on the left plane near the ridge
    for (let y = 3; y < 27; y++) { p.set(15, y, PL); if (y % 3) p.set(14, y + 1, PL); }
    // seams across the roof
    for (let k = 1; k < 3; k++) { const yy = 2 + k * 8; p.line(16, yy, 3, yy + 11, PD); p.line(16, yy, 29, yy + 11, K.ink2); }
    // patch
    rect(p, 20, 16, 4, 3, K.dry1); hl(p, 20, 23, 16, K.dry2);
    // front gable
    p.poly([[16, 26], [2, 39], [30, 39]], PMI);
    for (let y = 27; y < 39; y++) { const hw = (y - 26) * 14 / 13; p.set(Math.round(16 - hw) + 1, y, PL); }
    // open door: dark interior + tied flaps
    p.poly([[16, 29], [10, 39], [22, 39]], K.ink2);
    p.poly([[16, 31], [12, 39], [20, 39]], H('#1a1218'));
    p.line(16, 29, 10, 38, PL); p.line(16, 29, 22, 38, PD);
    p.set(11, 35, K.dry4); p.set(21, 35, K.dry4);
    // ridge pole tips
    vl(p, 16, 0, 2, W[3]); vl(p, 16, 25, 27, W[3]); p.set(16, 24, W[4]);
    // pegs + ropes
    p.line(2, 39, 0, 40, K.dry4); p.line(30, 39, 31, 40, K.dry4);
    p.line(3, 13, 1, 12, K.dry4); p.line(29, 13, 30, 12, K.dry4);
  }, (out) => { shR(out, 2, 37, 30, 4, 0.26); });
}

// ---------------------------------------------------------------- outpost flag (16x40, T24, 4 frames, paint)
function outpostFlag(f) {
  return build(16, 40, (p) => {
    // rubble/stone base
    p.ellipse(5, 36, 4, 2.2, K.stn2); p.ellipse(9, 36.5, 3, 2, K.stn1); p.set(3, 35, K.stn3); p.set(4, 34, K.stn3); p.set(9, 35, K.stn2);
    // pole
    vl(p, 4, 1, 36, ST[3]); vl(p, 5, 1, 36, ST[1]); p.set(4, 0, K.amb3); p.set(5, 0, K.amb2);
    // flag (paint), waving
    const wav = [[0, 1, 1, 0, -1, -1, 0, 1, 1, 0, 0], [1, 1, 0, -1, -1, 0, 1, 1, 0, -1, -1], [1, 0, -1, -1, 0, 1, 1, 0, -1, -1, 0], [0, -1, -1, 0, 1, 1, 0, -1, -1, 0, 1]][f];
    for (let i = 0; i < 10; i++) {
      const x = 6 + i, dy = wav[i] * 0.6 + (i > 6 ? (i - 6) * 0.25 : 0);
      const y0 = Math.round(2 + dy), y1 = Math.round(10 + dy - (i > 7 ? 1 : 0));
      for (let y = y0; y <= y1; y++) {
        const shade = wav[i + 1] > wav[i] ? PD : wav[i + 1] < wav[i] ? PL : PMI;
        p.set(x, y, y === y0 ? PL : shade);
      }
    }
    // emblem: small sprout
    const ey = Math.round(6 + wav[4] * 0.6);
    p.set(10, ey + 1, K.con4); p.set(10, ey, K.con4); p.set(9, ey - 1, K.con4); p.set(11, ey - 1, K.con4); p.set(11, ey - 2, K.con4);
  }, (out) => shE(out, 7, 37, 5, 1.6, 0.25));
}

// ---------------------------------------------------------------- research terminal (32x48, T16, 4 frames)
function terminal(f, off = false) {
  return build(32, 48, (p) => {
    // cabinet body
    rect(p, 2, 14, 28, 31, ST[1]); vl(p, 2, 14, 44, ST[2]); vl(p, 29, 14, 44, ST[0]);
    // side panels / vents
    for (let y = 30; y < 42; y += 2) { hl(p, 4, 9, y, ST[0]); hl(p, 22, 27, y, ST[0]); }
    // disk slots (4)
    for (let i = 0; i < 4; i++) { const x = 11 + i * 3; rect(p, x, 34, 2, 6, K.ink2); p.set(x, 34, off ? K.stn2 : (i === f ? K.tech4 : K.tech2)); }
    // monitor housing (tall, slightly tilted top)
    rect(p, 4, 2, 24, 18, ST[2]); hl(p, 4, 27, 2, ST[4]); hl(p, 5, 26, 3, ST[3]); vl(p, 4, 2, 19, ST[3]); vl(p, 27, 3, 19, ST[1]);
    rect(p, 6, 5, 20, 12, K.ink1);
    rect(p, 7, 6, 18, 10, off ? K.stn0 : K.tech0);
    if (!off) {
      // screen content: scrolling text lines + a small rotating disk icon
      for (let r = 0; r < 4; r++) {
        const len = [9, 6, 11, 7, 10, 5][(r + f) % 6];
        hl(p, 8, 8 + len, 7 + r * 2, r === 3 ? K.tech4 : K.tech2);
      }
      p.ellipse(21.5, 10.5, 2.5, 2.5, K.tech1); p.set(21 + [0, 1, 0, -1][f], 10 + [-1, 0, 1, 0][f], K.tech4); p.set(21, 10, K.tech3);
      p.set(8, 14, f & 1 ? K.tech4 : K.tech1);
      // scanline sheen
      hl(p, 7, 24, 6, A(K.tech4, 0.25));
    } else { p.set(9, 7, K.stn1); p.set(10, 8, K.stn1); }
    // antenna nubs
    vl(p, 8, 0, 1, ST[3]); vl(p, 23, 0, 1, ST[3]); p.set(23, 0, off ? K.red1 : (f & 1 ? K.red4 : K.red2));
    // keyboard deck (sloped)
    rect(p, 1, 20, 30, 9, ST[2]); hl(p, 1, 30, 20, ST[4]); hl(p, 1, 30, 28, ST[0]);
    for (let y = 22; y < 27; y += 2) for (let x = 4; x < 28; x += 2) p.set(x, y, (x + y) % 6 === 0 ? K.amb2 : ST[3]);
    rect(p, 20, 22, 7, 5, ST[1]); p.set(23, 24, off ? K.stn2 : K.tech3);
    // cables to the ground
    p.line(29, 30, 31, 44, K.ink2); p.line(28, 33, 30, 45, K.rust1);
    // relic glow strip
    hl(p, 4, 27, 43, off ? K.stn0 : K.tech1);
  }, (out) => shR(out, 1, 42, 31, 5));
}

// ---------------------------------------------------------------- table (32x22, T6, paint)
function table() {
  return build(32, 22, (p) => {
    legN(p, 3, 12, 20, PMI, PD); legN(p, 27, 12, 20, PMI, PD);
    legN(p, 5, 10, 16, PD, PD); legN(p, 25, 10, 16, PD, PD);
    planksH(p, 1, 2, 30, 9, 3);
    hl(p, 1, 30, 2, PL);
    rect(p, 1, 11, 30, 2, PMI); hl(p, 1, 30, 12, PD); vl(p, 30, 2, 12, PD);
    // knot + mug
    p.set(9, 6, PD); p.set(10, 6, PD);
    rect(p, 21, 3, 3, 3, K.con4); hl(p, 21, 23, 3, H('#f6f1e8')); p.set(24, 4, K.con3); p.set(22, 4, K.wood0);
  }, (out) => shR(out, 2, 18, 29, 3));
}

// ---------------------------------------------------------------- chair (16x26, T10, paint, rotates)
function chair(rot) {
  return build(16, 26, (p) => {
    if (rot === 1) { // facing south: backrest behind
      leg(p, 3, 4, 17); leg(p, 11, 4, 17);
      rect(p, 3, 3, 10, 2, PL); hl(p, 3, 12, 4, PMI);
      for (let x = 5; x < 11; x += 2) vl(p, x, 5, 12, PMI);
      rect(p, 3, 9, 10, 2, PMI); hl(p, 3, 12, 9, PL);
      leg(p, 3, 19, 24); leg(p, 11, 19, 24);
      rect(p, 3, 13, 10, 5, PL); hl(p, 3, 12, 17, PMI); rect(p, 3, 18, 10, 2, PMI); hl(p, 3, 12, 19, PD);
    } else if (rot === 3) { // facing north: back toward the viewer
      leg(p, 3, 18, 24); leg(p, 11, 18, 24);
      rect(p, 3, 13, 10, 5, PMI); hl(p, 3, 12, 13, PL);
      leg(p, 3, 3, 21); leg(p, 11, 3, 21);
      rect(p, 3, 3, 10, 2, PL);
      for (let x = 5; x < 11; x += 2) vl(p, x, 5, 14, PD);
      rect(p, 3, 9, 10, 2, PMI); hl(p, 3, 12, 9, PL);
      rect(p, 3, 15, 10, 2, PD);
    } else { // side view, facing east (rot 0) / west (rot 2 = mirrored)
      leg(p, 4, 3, 24); rect(p, 4, 3, 2, 2, PL);
      for (let y = 5; y < 13; y += 3) p.set(5, y, PL);
      leg(p, 11, 18, 24); leg(p, 5, 18, 24);
      rect(p, 4, 14, 9, 3, PL); hl(p, 4, 12, 16, PMI); rect(p, 4, 17, 9, 2, PMI); hl(p, 4, 12, 18, PD);
      if (rot === 2) { const m = p.mirrorX(); p.d.set(m.d); }
    }
  }, (out) => shR(out, 2, 23, 13, 3, 0.24));
}
// ---------------------------------------------------------------- stool (16x20, T4)
function stool() {
  return build(16, 20, (p) => {
    legN(p, 4, 8, 18); legN(p, 10, 8, 18); legN(p, 7, 9, 16, W[1], W[0]);
    hl(p, 5, 11, 13, W[1]);
    p.ellipse(8, 7, 5.5, 3, W[2]); p.ellipse(8, 6.4, 5, 2.4, W[3]); p.set(5, 5, W[4]); p.set(6, 5, W[4]);
    hl(p, 4, 12, 9, W[1]);
  }, (out) => shE(out, 8.5, 18, 5.5, 1.6, 0.25));
}

// ---------------------------------------------------------------- couch (paint upholstery); facing = (rot+1)&3
function couchFront() { // 32x26, facing south
  return build(32, 26, (p) => {
    rect(p, 3, 2, 26, 9, PMI); hl(p, 3, 28, 2, PL); hl(p, 3, 28, 10, PD); vl(p, 16, 3, 9, PD);
    p.set(9, 6, PD); p.set(23, 6, PD);
    // seat cushions
    rect(p, 4, 11, 24, 6, PL); vl(p, 16, 11, 16, PMI); hl(p, 4, 27, 16, PMI);
    rect(p, 4, 17, 24, 4, PMI); hl(p, 4, 27, 20, PD); vl(p, 16, 17, 20, PD);
    // armrests
    for (const x of [1, 27]) { rect(p, x, 6, 4, 15, PMI); rect(p, x, 6, 4, 4, PL); hl(p, x, x + 3, 9, PMI); vl(p, x + 3, 10, 20, PD); hl(p, x, x + 3, 20, PD); }
    // feet
    for (const x of [2, 28]) { rect(p, x, 21, 2, 2, W[1]); }
  }, (out) => shR(out, 1, 21, 31, 3));
}
function couchBack() { // facing north
  return build(32, 26, (p) => {
    rect(p, 4, 6, 24, 4, PMI);
    for (const x of [1, 27]) { rect(p, x, 4, 4, 17, PMI); rect(p, x, 4, 4, 3, PL); vl(p, x + 3, 7, 20, PD); }
    rect(p, 3, 8, 26, 13, PMI); hl(p, 3, 28, 8, PL); hl(p, 3, 28, 9, PL); hl(p, 3, 28, 20, PD);
    for (let x = 6; x < 27; x += 5) vl(p, x, 11, 18, PD);
    for (const x of [2, 28]) rect(p, x, 21, 2, 2, W[1]);
  }, (out) => shR(out, 1, 21, 31, 3));
}
function couchSide(faceWest) { // 16x42 (1x2 + 10), facing west (backrest on the east side)
  const pp = build(16, 42, (p) => {
    // seat (long axis N-S)
    rect(p, 2, 9, 10, 26, PL); hl(p, 2, 11, 22, PMI); vl(p, 2, 9, 34, PL);
    for (let y = 10; y < 35; y++) if (y === 22) hl(p, 2, 11, y, PMI);
    // backrest along the east side
    rect(p, 10, 4, 5, 33, PMI); vl(p, 10, 4, 36, PL); vl(p, 14, 4, 36, PD); hl(p, 10, 14, 4, PL);
    // armrests at north and south ends
    rect(p, 1, 4, 13, 5, PMI); hl(p, 1, 13, 4, PL); hl(p, 1, 13, 8, PD);
    rect(p, 1, 33, 13, 4, PL); rect(p, 1, 36, 14, 3, PMI); hl(p, 1, 14, 38, PD);
    rect(p, 2, 39, 2, 1, W[1]); rect(p, 12, 39, 2, 1, W[1]);
  }, (out) => shR(out, 1, 36, 15, 5));
  return faceWest ? pp : pp.mirrorX();
}
// ---------------------------------------------------------------- bench (paint slats, iron frame)
function benchFront(back) {
  return build(32, 24, (p) => {
    const ironL = (x, y0, y1) => { vl(p, x, y0, y1, K.stn1); vl(p, x + 1, y0, y1, K.stn0); };
    if (!back) {
      ironL(3, 2, 21); ironL(27, 2, 21);
      for (const y of [3, 6]) { rect(p, 2, y, 28, 2, PL); hl(p, 2, 29, y + 1, PMI); }
      for (const y of [11, 13]) { rect(p, 2, y, 28, 2, PL); hl(p, 2, 29, y + 1, PMI); }
      rect(p, 2, 15, 28, 2, PMI); hl(p, 2, 29, 16, PD);
      ironL(5, 16, 21); ironL(25, 16, 21);
    } else {
      ironL(3, 6, 21); ironL(27, 6, 21);
      for (const y of [9, 11]) { rect(p, 2, y, 28, 2, PL); hl(p, 2, 29, y + 1, PMI); }
      for (const y of [3, 6]) { rect(p, 2, y + 9, 28, 2, PMI); hl(p, 2, 29, y + 10, PD); }
      ironL(5, 18, 21); ironL(25, 18, 21);
    }
  }, (out) => shR(out, 2, 20, 29, 3));
}
function benchSide(faceWest) {
  const pp = build(16, 40, (p) => {
    for (const y of [4, 34]) { vl(p, 9, y, y + 4, K.stn1); vl(p, 4, y + 2, y + 5, K.stn1); }
    for (let x = 2; x < 10; x += 2) { rect(p, x, 6, 2, 28, PL); vl(p, x + 1, 6, 33, PMI); }
    rect(p, 2, 34, 8, 2, PMI); hl(p, 2, 9, 35, PD);
    rect(p, 11, 2, 2, 32, PL); vl(p, 12, 2, 33, PMI); rect(p, 13, 2, 2, 32, PL); vl(p, 14, 2, 33, PD);
    vl(p, 11, 34, 37, K.stn1); vl(p, 3, 36, 37, K.stn1); vl(p, 9, 36, 37, K.stn1);
  }, (out) => shR(out, 1, 35, 15, 4));
  return faceWest ? pp : pp.mirrorX();
}

// ---------------------------------------------------------------- tall furniture (paint)
function bookshelf() {
  return build(16, 34, (p) => {
    rect(p, 1, 1, 14, 31, PMI); hl(p, 1, 14, 1, PL); hl(p, 1, 14, 2, PL); vl(p, 1, 1, 31, PL); vl(p, 14, 1, 31, PD);
    hl(p, 1, 14, 3, PD);
    for (let s = 0; s < 3; s++) {
      const y0 = 5 + s * 8;
      rect(p, 3, y0, 10, 6, K.ink2);
      let x = 3, i = s * 3;
      while (x < 13) {
        const bw = 1 + ((i * 7) % 3 === 0 ? 1 : 0), bh = 4 + ((i * 5) % 3);
        const c = BOOK[(i * 4 + s) % BOOK.length];
        if ((i * 3 + s) % 7 === 5) { x += 1; i++; continue; }
        for (let k = 0; k < bw && x + k < 13; k++) { vl(p, x + k, y0 + 6 - bh, y0 + 5, c); p.set(x + k, y0 + 6 - bh, K.con4); }
        if (bw > 1 || bh > 4) p.set(x, y0 + 7 - bh + 1, K.amb3);
        x += bw; i++;
      }
      hl(p, 2, 13, y0 + 6, PL); hl(p, 2, 13, y0 + 7, PD);
    }
    rect(p, 1, 29, 14, 3, PD); hl(p, 2, 13, 29, PMI);
  }, (out) => shR(out, 1, 30, 15, 3));
}
function shelf() {
  return build(16, 32, (p) => {
    leg(p, 1, 1, 30); leg(p, 13, 1, 30);
    for (let s = 0; s < 3; s++) {
      const y = 9 + s * 8;
      rect(p, 1, y, 14, 2, PL); hl(p, 1, 14, y + 1, PD);
    }
    hl(p, 1, 14, 1, PL);
    // items: jars, can, box, bottle, basket
    rect(p, 3, 4, 3, 5, K.tech2); hl(p, 3, 5, 4, K.stn3); p.set(3, 6, K.tech4); // jar
    rect(p, 8, 5, 4, 4, K.sand2); hl(p, 8, 11, 5, K.sand3);                   // box
    rect(p, 3, 13, 2, 4, K.red2); p.set(3, 13, K.red4); rect(p, 6, 12, 2, 5, K.grn2); p.set(6, 11, K.grn3);
    rect(p, 9, 14, 4, 3, K.stn2); hl(p, 9, 12, 14, K.stn3);
    p.ellipse(5, 23, 2.5, 1.8, K.wood3); hl(p, 3, 7, 22, K.wood4); p.set(4, 21, K.rust3); p.set(6, 21, K.grn4);
    rect(p, 10, 21, 3, 4, K.amb2); hl(p, 10, 12, 21, K.amb3);
  }, (out) => shR(out, 1, 29, 15, 3));
}
function wardrobe() {
  return build(16, 34, (p) => {
    rect(p, 1, 2, 14, 30, PMI); vl(p, 1, 2, 31, PL); vl(p, 14, 2, 31, PD);
    rect(p, 0, 1, 16, 3, PL); hl(p, 0, 15, 3, PD); hl(p, 1, 14, 0, PL);
    // doors
    rect(p, 2, 5, 6, 23, PMI); rect(p, 8, 5, 6, 23, PMI);
    vl(p, 7, 5, 27, PD); vl(p, 8, 5, 27, PL);
    for (const [x0, x1] of [[3, 6], [9, 12]]) {
      hl(p, x0, x1, 7, PD); hl(p, x0, x1, 15, PL); vl(p, x0, 7, 15, PD); vl(p, x1, 7, 15, PL);
      hl(p, x0, x1, 18, PD); hl(p, x0, x1, 26, PL); vl(p, x0, 18, 26, PD); vl(p, x1, 18, 26, PL);
    }
    p.set(6, 17, K.amb3); p.set(9, 17, K.amb3);
    rect(p, 1, 28, 14, 3, PD); hl(p, 2, 13, 28, PMI);
    p.set(2, 31, PD); p.set(13, 31, PD);
  }, (out) => shR(out, 1, 30, 15, 3));
}
function clock(f) {
  return build(16, 36, (p) => {
    // hood
    rect(p, 3, 1, 10, 11, PMI); hl(p, 4, 11, 0, PL); hl(p, 3, 12, 1, PL); vl(p, 3, 1, 11, PL); vl(p, 12, 1, 11, PD);
    p.ellipse(8, 6, 3.5, 3.5, K.con4); p.ellipse(8, 6, 2.6, 2.6, H('#f6f1e8'));
    p.set(8, 3, K.ink2); p.set(8, 9, K.ink2); p.set(5, 6, K.ink2); p.set(11, 6, K.ink2);
    vl(p, 8, 4, 6, K.ink1); hl(p, 8, 10, 6, K.ink1); p.set(8, 6, K.amb2);
    // trunk with glass window + pendulum
    rect(p, 4, 12, 8, 17, PMI); vl(p, 4, 12, 28, PL); vl(p, 11, 12, 28, PD); hl(p, 3, 12, 12, PD);
    rect(p, 6, 14, 4, 12, K.ink2);
    const sw = f ? 1 : -1;
    p.line(8, 14, 8 + sw, 22, K.amb2); p.ellipse(8.5 + sw, 23.5, 1.5, 1.5, K.amb3); p.set(8 + sw, 23, K.amb4);
    hl(p, 6, 9, 14, A(K.snow4, 0.25)); vl(p, 6, 15, 25, A(K.snow4, 0.18));
    // base
    rect(p, 3, 29, 10, 4, PMI); hl(p, 3, 12, 29, PL); hl(p, 3, 12, 32, PD); vl(p, 12, 29, 32, PD);
  }, (out) => shR(out, 2, 31, 13, 3));
}

// ---------------------------------------------------------------- registration
export const FURN_PAINT = {
  crate_small: ['#7a4e2c', '#a8743e', '#d29f62'], crate_large: ['#7a4e2c', '#a8743e', '#d29f62'],
  bed: ['#22577f', '#3a7ea0', '#67aec2'], bunk_bed: ['#2f4a26', '#4f7a3a', '#7fa65a'],
  tent: ['#807444', '#a89a5c', '#cfc184'], outpost_flag: ['#6e1a25', '#a82b32', '#dd4b45'],
  table: ['#6b4026', '#9a6236', '#c48a50'], chair: ['#6b4026', '#9a6236', '#c48a50'],
  couch: ['#2f4a3a', '#4a6e4c', '#6f9466'], bench: ['#6b4026', '#9a6236', '#c48a50'],
  bookshelf: ['#4a2c1a', '#6e4428', '#9a6236'], shelf: ['#6b4026', '#9a6236', '#c48a50'],
  wardrobe: ['#4a2c1a', '#6e4428', '#9a6236'], clock: ['#4a2c1a', '#6e4428', '#9a6236'],
};
export function registerFurniture(S, add) {
  for (let f = 0; f < 4; f++) add('campfire', 0, f, campfire(f), 6);
  S.add('s:campfire:0:off', campfire(-1), 0, 6);
  add('workbench', 0, 0, workbench(), 10);
  add('anvil', 0, 0, anvil(), 6);
  add('loom', 0, 0, loom(), 14);
  add('tinker_bench', 0, 0, tinker(0), 12);
  for (let f = 0; f < 2; f++) add('kitchen', 0, f, kitchen(f), 12);
  add('crate_small', 0, 0, crateSmall(), 6);
  add('crate_large', 0, 0, crateLarge(), 8);
  add('bed_straw', 0, 0, bedStraw(), 2);
  add('bed', 0, 0, bed(), 8);
  add('bunk_bed', 0, 0, bunkBed(), 18);
  add('tent', 0, 0, tent(), 10);
  for (let f = 0; f < 4; f++) add('outpost_flag', 0, f, outpostFlag(f), 24);
  for (let f = 0; f < 4; f++) add('research_terminal', 0, f, terminal(f), 16);
  S.add('s:research_terminal:0:off', terminal(0, true), 0, 16);
  add('table', 0, 0, table(), 6);
  for (let r = 0; r < 4; r++) add('chair', r, 0, chair(r), 10);
  add('stool', 0, 0, stool(), 4);
  add('couch', 0, 0, couchFront(), 10); add('couch', 2, 0, couchBack(), 10);
  add('couch', 1, 0, couchSide(true), 10); add('couch', 3, 0, couchSide(false), 10);
  add('bench', 0, 0, benchFront(false), 8); add('bench', 2, 0, benchFront(true), 8);
  add('bench', 1, 0, benchSide(true), 8); add('bench', 3, 0, benchSide(false), 8);
  add('bookshelf', 0, 0, bookshelf(), 18);
  add('shelf', 0, 0, shelf(), 16);
  add('wardrobe', 0, 0, wardrobe(), 18);
  for (let f = 0; f < 2; f++) add('clock', 0, f, clock(f), 20);
}
