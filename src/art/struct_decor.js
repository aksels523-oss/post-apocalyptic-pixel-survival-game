// Structures: decor (rug, plants, banner, sign, statue, fountain, chimes, lamps) + farming.
import { K, PD, PMI, PL, A, rect, hl, vl, H } from './struct_util.js';
import { build, shR, shE, flame } from './struct_furn.js';

const W = [K.wood0, K.wood1, K.wood2, K.wood3, K.wood4];
const ST = [K.stn0, K.stn1, K.stn2, K.stn3, K.stn4];
const CO = [K.con0, K.con1, K.con2, K.con3, K.con4];
const G = [K.grn0, K.grn1, K.grn2, K.grn3, K.grn4, K.grn5];
const TERRA = [K.rust1, K.rust2, K.rust3, K.rust4];
const GLASS_A = A(K.snow4, 0.28);

// leaf: ellipse-ish blade from (x0,y0) toward angle a, length l
function leaf(p, x0, y0, a, l, w, c0, c1, c2) {
  const dx = Math.cos(a), dy = Math.sin(a);
  for (let t = 0; t <= l; t += 0.5) {
    const hw = w * Math.sin(Math.PI * Math.min(1, t / l)) ;
    for (let s = -hw; s <= hw; s += 0.5) {
      const x = Math.round(x0 + dx * t - dy * s), y = Math.round(y0 + dy * t + dx * s);
      p.set(x, y, s < -hw * 0.3 ? c2 : s > hw * 0.35 ? c0 : c1);
    }
  }
  for (let t = 1; t < l - 1; t++) p.set(Math.round(x0 + dx * t), Math.round(y0 + dy * t), c0);
}

// ---------------------------------------------------------------- rug (32x32, flat, paint)
function rug() {
  return build(32, 32, (p) => {
    rect(p, 1, 3, 30, 26, PMI);
    rect(p, 2, 4, 28, 24, PD); rect(p, 4, 6, 24, 20, PMI);
    hl(p, 3, 28, 5, K.con4); hl(p, 3, 28, 26, K.con4); vl(p, 3, 5, 26, K.con4); vl(p, 28, 5, 26, K.con4);
    for (let x = 5; x < 28; x += 3) { p.set(x, 4, PL); p.set(x, 27, PL); }
    for (let y = 7; y < 26; y += 3) { p.set(2, y, PL); p.set(29, y, PL); }
    // central medallion (diamond)
    for (let j = -7; j <= 7; j++) { const w = 7 - Math.abs(j); hl(p, 16 - w * 1.3, 15 + w * 1.3, 16 + j, PL); }
    for (let j = -4; j <= 4; j++) { const w = 4 - Math.abs(j); hl(p, 16 - w * 1.3, 15 + w * 1.3, 16 + j, PD); }
    p.set(15, 16, K.con4); p.set(16, 16, K.con4); p.set(15, 15, K.con4); p.set(16, 15, K.con4);
    for (const [x, y] of [[7, 9], [24, 9], [7, 22], [24, 22]]) { p.set(x, y, K.con4); p.set(x + 1, y, PL); p.set(x, y + 1, PL); p.set(x - 1, y, PL); p.set(x, y - 1, PL); }
    // fringes
    for (let x = 2; x < 30; x += 2) { p.set(x, 2, K.con3); p.set(x, 1, K.con4); p.set(x, 29, K.con3); p.set(x, 30, K.con4); }
  }, null, K.ink2);
}

// ---------------------------------------------------------------- plants
function pot(p, x, y, w, h, c) {
  rect(p, x, y, w, 2, c[2]); hl(p, x, x + w - 1, y, c[3]);
  for (let j = 2; j < h; j++) { const ins = j >> 2; hl(p, x + 1 + ins, x + w - 2 - ins, y + j, c[1]); p.set(x + 1 + ins, y + j, c[2]); }
  hl(p, x + 2, x + w - 3, y + h - 1, c[0]);
}
function pottedPlant() {
  return build(16, 28, (p) => {
    // leaves (back to front)
    leaf(p, 8, 16, -2.2, 10, 2.6, G[2], G[1], G[0]);
    leaf(p, 8, 16, -0.9, 10, 2.6, G[3], G[2], G[1]);
    leaf(p, 8, 17, -1.6, 13, 2.8, G[4], G[3], G[2]);
    leaf(p, 8, 17, -2.7, 7, 2.2, G[4], G[3], G[2]);
    leaf(p, 8, 17, -0.4, 7, 2.2, G[3], G[2], G[1]);
    p.set(8, 4, G[5]); p.set(7, 6, G[5]); p.set(4, 9, G[5]);
    pot(p, 4, 17, 8, 9, TERRA);
    hl(p, 5, 10, 18, K.dirt1);
  }, (out) => shE(out, 8.5, 26, 4.5, 1.4, 0.3));
}
function flowerPot() {
  return build(16, 22, (p) => {
    const st = [[5, 8], [8, 6], [11, 8], [7, 10], [10, 10]];
    for (const [x, y] of st) vl(p, x, y, 14, G[2]);
    p.set(4, 11, G[3]); p.set(12, 11, G[3]); p.set(6, 12, G[4]); p.set(10, 12, G[4]);
    const fl = [[5, 7, K.pnk3, K.pnk2], [8, 5, K.yel3, K.yel2], [11, 7, H('#f4f0ff'), K.pur4], [7, 9, K.red3, K.red2], [10, 9, K.pur4, K.pur3]];
    for (const [x, y, c, d] of fl) { p.set(x, y, K.amb3); p.set(x - 1, y, c); p.set(x + 1, y, d); p.set(x, y - 1, c); p.set(x, y + 1, d); }
    // painted pot
    rect(p, 4, 14, 8, 2, PL); hl(p, 4, 11, 15, PMI);
    for (let j = 0; j < 5; j++) { hl(p, 5 + (j >> 2), 10 - (j >> 2), 16 + j, PMI); p.set(5 + (j >> 2), 16 + j, PL); p.set(10 - (j >> 2), 16 + j, PD); }
    hl(p, 6, 9, 18, PL); p.set(7, 18, K.con4);
  }, (out) => shE(out, 8.5, 20.5, 4, 1.3, 0.3));
}
function planterBig() {
  return build(16, 40, (p) => {
    // trunk
    vl(p, 7, 14, 30, W[2]); vl(p, 8, 14, 30, W[1]); p.set(6, 20, W[2]); p.set(9, 17, W[1]); p.set(10, 16, W[1]);
    // canopy
    const blobs = [[8, 9, 6.5, 6, G[2]], [5, 11, 4, 3.5, G[2]], [11, 11, 4, 3.5, G[1]], [8, 7, 5, 4.5, G[3]], [6, 6, 3, 2.6, G[4]], [10, 5, 2.4, 2, G[3]]];
    for (const [x, y, rx, ry, c] of blobs) p.ellipse(x, y, rx, ry, c);
    for (const [x, y] of [[5, 4], [6, 3], [8, 3], [4, 7], [9, 6], [7, 5]]) p.set(x, y, G[5]);
    for (const [x, y] of [[12, 13], [10, 15], [4, 14], [13, 10]]) p.set(x, y, G[0]);
    // fruit
    p.set(11, 9, K.amb3); p.set(5, 12, K.amb3); p.set(9, 13, K.amb2);
    // wooden planter box
    rect(p, 3, 29, 10, 3, W[3]); hl(p, 3, 12, 29, W[4]); hl(p, 4, 11, 30, K.dirt1);
    rect(p, 3, 32, 10, 6, W[2]); vl(p, 3, 32, 37, W[3]); vl(p, 12, 32, 37, W[1]); hl(p, 3, 12, 35, W[1]);
    p.set(4, 33, ST[3]); p.set(11, 33, ST[3]);
  }, (out) => shE(out, 8.5, 38, 5.5, 1.5, 0.3));
}

// ---------------------------------------------------------------- banner (16x38, T22, 4 frames, paint)
function banner(f) {
  return build(16, 38, (p) => {
    vl(p, 7, 1, 35, W[2]); vl(p, 8, 1, 35, W[1]); p.set(7, 0, K.amb3); p.set(8, 0, K.amb2);
    hl(p, 4, 12, 36, W[1]); hl(p, 5, 11, 35, W[2]);
    rect(p, 2, 2, 12, 2, W[3]); hl(p, 2, 13, 3, W[1]); p.set(1, 2, K.amb2); p.set(14, 2, K.amb2);
    const sway = [0, 1, 0, -1][f];
    for (let y = 4; y < 26; y++) {
      const t = (y - 4) / 22, dx = Math.round(sway * t * 1.6);
      let x0 = 3 + dx, x1 = 12 + dx;
      if (y >= 22) { const k = y - 21; for (let x = x0; x <= x1; x++) if (Math.abs(x - (7.5 + dx)) < k * 0.9) continue; else p.set(x, y, x < x0 + 2 ? PL : x > x1 - 1 ? PD : PMI); continue; }
      for (let x = x0; x <= x1; x++) p.set(x, y, x === x0 ? PL : x === x1 ? PD : PMI);
    }
    // trim + emblem (sun over a leaf)
    const dx = Math.round(sway * 0.5);
    hl(p, 3, 12, 5, K.amb3); hl(p, 3, 12, 6, K.amb2);
    p.ellipse(7.5 + dx, 11.5, 2.5, 2.5, K.amb3); p.set(7 + dx, 10, K.amb4);
    for (let i = 0; i < 4; i++) { p.set(6 + dx + i, 17 - (i >> 1), K.con4); }
    p.set(7 + dx, 15, K.con4); p.set(8 + dx, 18, K.con4);
  }, (out) => shE(out, 8.5, 36, 4.5, 1.4, 0.3));
}
// ---------------------------------------------------------------- sign (16x26, T10, paint)
function sign() {
  return build(16, 26, (p) => {
    vl(p, 7, 8, 24, W[2]); vl(p, 8, 8, 24, W[1]);
    rect(p, 1, 2, 14, 9, PMI); hl(p, 1, 14, 2, PL); vl(p, 1, 2, 10, PL); hl(p, 1, 14, 10, PD); vl(p, 14, 2, 10, PD);
    hl(p, 2, 13, 6, PD);
    // scribbled lettering
    for (const [x0, x1, y] of [[3, 7, 4], [9, 12, 4], [3, 6, 8], [8, 11, 8]]) for (let x = x0; x <= x1; x++) if ((x * 3 + y) % 4) p.set(x, y, K.ink2);
    p.set(2, 3, K.stn3); p.set(13, 3, K.stn3); p.set(2, 9, K.stn3); p.set(13, 9, K.stn3);
    p.set(6, 23, G[3]); p.set(10, 23, G[4]); p.set(9, 22, G[3]);
  }, (out) => shE(out, 8.5, 24.5, 3, 1.1, 0.3));
}
// ---------------------------------------------------------------- statue (16x38, T22): verdigris bronze figure on a plinth
const PAT = [H('#1f3a36'), H('#2f5e52'), H('#4a8a72'), H('#74b494'), H('#a8dcbc')];
function statue() {
  return build(16, 38, (p) => {
    // plinth
    rect(p, 2, 26, 12, 3, CO[3]); hl(p, 2, 13, 26, CO[4]);
    rect(p, 3, 29, 10, 7, CO[2]); vl(p, 3, 29, 35, CO[3]); vl(p, 12, 29, 35, CO[1]); hl(p, 3, 12, 35, CO[1]);
    hl(p, 5, 10, 31, CO[1]); p.set(6, 33, CO[1]); p.set(9, 32, CO[1]);
    p.set(3, 34, G[3]); p.set(4, 35, G[2]); p.set(4, 34, G[4]); p.set(12, 28, G[3]); p.set(11, 27, G[4]); p.set(13, 27, G[2]);
    // robed figure
    p.poly([[5, 10], [11, 10], [12.5, 26], [3.5, 26]], PAT[2]);
    for (let y = 11; y < 26; y++) { const xl = Math.round(5 - (y - 10) * 0.1); p.set(xl, y, PAT[3]); p.set(xl + 1, y, PAT[3]); }
    for (let y = 12; y < 26; y += 3) p.set(9, y, PAT[1]);
    vl(p, 7, 14, 25, PAT[1]); vl(p, 11, 12, 25, PAT[1]);
    // head
    p.ellipse(8, 6.5, 2.4, 2.6, PAT[2]); p.set(7, 5, PAT[4]); p.set(6, 6, PAT[3]); p.set(9, 8, PAT[1]);
    // raised arm holding a sphere (the old world)
    p.line(10, 10, 12, 4, PAT[2]); p.line(11, 10, 13, 4, PAT[1]);
    p.ellipse(12.5, 2.5, 2, 2, PAT[3]); p.set(12, 1, PAT[4]); p.set(13, 3, PAT[1]);
    // other arm
    p.line(5, 11, 4, 17, PAT[3]);
    // weathering: dark streaks, moss and a crack
    p.set(6, 21, PAT[0]); p.set(6, 22, PAT[0]); p.set(10, 16, PAT[0]);
    p.set(5, 25, G[3]); p.set(6, 25, G[4]); p.set(11, 24, G[3]);
  }, (out) => shR(out, 2, 34, 13, 3));
}
// ---------------------------------------------------------------- fountain (32x44, T12, 4 frames)
function fountain(f) {
  return build(32, 44, (p) => {
    // basin outer wall (front face)
    p.ellipse(16, 31, 15, 9, CO[2]);
    rect(p, 1, 31, 30, 8, CO[2]);
    p.ellipse(16, 38.5, 15, 3.5, CO[1]);
    for (let x = 2; x < 30; x += 5) vl(p, x, 32, 40, CO[1]);
    // rim (top face)
    p.ellipse(16, 30, 15, 9, CO[3]);
    p.ring(16, 30, 15, 9, CO[4]);
    // water
    p.ellipse(16, 30, 12.5, 7, K.wat2);
    p.ellipse(16, 31, 11, 5.5, K.wat3);
    for (let k = 0; k < 2; k++) { const r = ((f + k * 2) % 4) * 2.2 + 3; p.ring(16, 30.5, r * 1.6, r * 0.9, k ? K.wat4 : A(K.wat5, 0.8)); }
    // central column + bowl
    rect(p, 14, 12, 4, 19, CO[3]); vl(p, 14, 12, 30, CO[4]); vl(p, 17, 12, 30, CO[1]);
    p.ellipse(16, 12, 6, 2.6, CO[2]); p.ellipse(16, 11.5, 5, 1.8, K.wat3); p.ring(16, 12, 6, 2.6, CO[4]);
    rect(p, 15, 5, 2, 6, CO[3]); p.set(15, 5, CO[4]);
    // water arcs (animated drops)
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const t = ((i + f * 0.5) % 6) / 6, x = 16 + s * (3 + t * 9), y = 6 + t * t * 22 - t * 4;
      p.set(Math.round(x), Math.round(y), i & 1 ? K.wat5 : K.wat4);
    }
    p.set(16, 3 + (f & 1), K.wat5); p.set(15, 4, K.wat4);
    // splash ripples at the landing points
    p.set(5 + (f & 1), 29, K.wat5); p.set(26 - (f & 1), 29, K.wat5);
    // moss
    p.set(3, 34, G[3]); p.set(4, 35, G[2]); p.set(27, 33, G[3]);
  }, (out) => shE(out, 16.5, 39, 15.5, 4.5, 0.25));
}
// ---------------------------------------------------------------- well (32x48, T16): stone ring, shingled roof, bucket
function well() {
  return build(32, 48, (p) => {
    // stone ring, front face: cobbles in staggered rows
    rect(p, 3, 31, 26, 10, CO[2]);
    p.ellipse(16, 41, 13, 3.5, CO[2]);
    for (const y of [34, 37, 40]) hl(p, 3, 28, y, CO[0]);
    for (let row = 0; row < 3; row++) for (let x = 5 + (row % 2) * 3; x < 28; x += 6) { vl(p, x, 31 + row * 3, 33 + row * 3, CO[0]); p.set(x + 1, 32 + row * 3, CO[3]); }
    vl(p, 3, 31, 40, CO[3]); vl(p, 28, 31, 40, CO[1]);
    p.set(6, 39, G[3]); p.set(7, 40, G[2]); p.set(25, 38, G[3]);
    // rim (top face)
    p.ellipse(16, 30, 13, 6.5, CO[3]);
    p.ring(16, 30, 13, 6.5, CO[4]);
    // the dark shaft, with a glint of water far down
    p.ellipse(16, 30, 9.5, 4, K.ink1);
    p.ellipse(16, 31, 7, 2.4, K.wat0);
    hl(p, 12, 15, 31, K.wat2); p.set(19, 30, K.wat3);
    // posts
    for (const x of [3, 27]) { rect(p, x, 7, 2, 27, W[2]); vl(p, x, 7, 33, W[3]); }
    // windlass: a log between the posts with rope wound on it, and a crank
    rect(p, 5, 13, 22, 3, W[1]); hl(p, 5, 26, 13, W[3]); hl(p, 5, 26, 15, W[0]);
    for (let x = 13; x <= 19; x++) vl(p, x, 13, 15, (x & 1) ? K.sand3 : K.sand2);
    vl(p, 30, 12, 15, ST[2]); p.set(31, 12, W[3]); p.set(31, 11, W[2]);
    // rope and bucket
    vl(p, 16, 16, 20, K.sand2);
    p.line(13, 21, 16, 18, ST[3]); p.line(19, 21, 16, 18, ST[3]);
    rect(p, 13, 21, 7, 6, W[2]); vl(p, 13, 21, 26, W[3]); vl(p, 19, 21, 26, W[1]);
    hl(p, 13, 19, 23, ST[2]); hl(p, 13, 19, 25, ST[2]);
    hl(p, 14, 18, 21, K.wat2); p.set(15, 21, K.wat4);
    // shingled roof
    for (let y = 1; y <= 8; y++) {
      const inset = Math.max(0, 4 - y);
      for (let x = inset; x < 32 - inset; x++) p.set(x, y, y === 8 ? W[0] : ((x + (y >> 1) * 2) % 4 === 0) ? W[1] : y < 3 ? W[3] : W[2]);
    }
    hl(p, 3, 28, 1, W[4]);
  }, (out) => shE(out, 16.5, 42, 14.5, 4.5, 0.28));
}
// ---------------------------------------------------------------- notice board (32x36, T20): a roofed board of pinned notes
function noticeBoard() {
  return build(32, 36, (p) => {
    for (const x of [3, 27]) { rect(p, x, 4, 2, 30, W[1]); vl(p, x, 4, 33, W[2]); }
    // the board, with a cork-brown backing
    rect(p, 1, 4, 30, 18, W[2]); rect(p, 2, 5, 28, 16, K.dirt3);
    hl(p, 1, 30, 4, W[3]); hl(p, 1, 30, 21, W[0]); vl(p, 1, 4, 21, W[3]); vl(p, 30, 4, 21, W[1]);
    for (let i = 0; i < 18; i++) p.set(3 + ((i * 7) % 26), 6 + ((i * 5) % 14), K.dirt2);
    // pinned notes, scribbled on
    const notes = [[3, 6, 7, 6, K.sand4], [11, 7, 6, 8, K.snow4], [18, 6, 5, 5, K.amb4], [24, 7, 5, 7, K.sand4], [4, 13, 7, 6, K.snow3], [13, 16, 7, 4, K.sand3], [21, 14, 7, 6, K.snow4]];
    for (const [x, y, w, h, c] of notes) {
      rect(p, x, y, w, h, c);
      for (let ly = y + 2; ly < y + h - 1; ly += 2) for (let lx = x + 1; lx < x + w - 1; lx++) if ((lx + ly) % 3) p.set(lx, ly, K.ink2);
      p.set(x + (w >> 1), y, K.red3);
    }
    // a little roof
    for (let y = 0; y <= 3; y++) { const inset = 3 - y; hl(p, inset, 31 - inset, y, y === 3 ? W[0] : y === 0 ? W[4] : W[2]); }
    // stone feet
    rect(p, 2, 32, 4, 2, CO[2]); rect(p, 26, 32, 4, 2, CO[2]); hl(p, 2, 5, 32, CO[3]); hl(p, 26, 29, 32, CO[3]);
  }, (out) => shR(out, 1, 31, 30, 4));
}
// ---------------------------------------------------------------- market stall (32x38, T22, paint awning)
function marketStall() {
  return build(32, 38, (p) => {
    // posts and a shelf of goods behind the counter
    for (const x of [2, 28]) { rect(p, x, 6, 2, 30, W[2]); vl(p, x, 6, 35, W[3]); }
    rect(p, 4, 14, 24, 10, W[1]); hl(p, 4, 27, 19, W[0]);
    for (let x = 5; x < 27; x += 3) { const c = [K.red3, K.amb3, K.grn4, K.pur3, K.sand4, K.tech3, K.rust3, K.blu3][(x * 5) % 8]; rect(p, x, 15, 2, 3, c); p.set(x, 15, K.con4); }
    for (let x = 6; x < 26; x += 4) { rect(p, x, 20, 3, 3, K.sand2); hl(p, x, x + 2, 20, K.sand3); }
    // striped awning (paint + cream)
    for (let y = 1; y <= 11; y++) for (let x = 0; x < 32; x++) {
      const inset = Math.max(0, 2 - (y >> 1));
      if (x < inset || x > 31 - inset) continue;
      const stripe = ((x >> 2) & 1) === 0;
      let c = stripe ? (y < 4 ? PL : PMI) : (y < 4 ? H('#fff6e0') : K.con4);
      if (y === 11) c = stripe ? PD : K.con3;
      p.set(x, y, c);
    }
    for (let x = 0; x < 32; x++) { const st = ((x >> 2) & 1) === 0; if ((x & 3) === 1 || (x & 3) === 2) p.set(x, 12, st ? PD : K.con2); }
    // counter
    rect(p, 1, 24, 30, 3, W[3]); hl(p, 1, 30, 24, W[4]); hl(p, 1, 30, 26, W[2]);
    rect(p, 1, 27, 30, 8, W[2]);
    for (let x = 1; x < 31; x += 4) vl(p, x, 27, 34, W[3]);
    for (let x = 4; x < 31; x += 4) vl(p, x, 27, 34, W[1]);
    hl(p, 1, 30, 34, W[1]);
    // goods: a basket of apples, a jar, a bundle of cloth
    p.ellipse(7, 24, 3.5, 1.8, W[1]); p.set(6, 23, K.red3); p.set(8, 23, K.red2); p.set(7, 22, K.red3); p.set(5, 23, K.grn4); p.set(9, 24, K.red3);
    rect(p, 14, 21, 3, 4, K.tech2); hl(p, 14, 16, 21, K.stn3); p.set(14, 22, K.tech4);
    rect(p, 20, 22, 6, 3, K.pur2); hl(p, 20, 25, 22, K.pur3); p.set(20, 23, K.pur4);
    // a chalk price board
    rect(p, 12, 29, 8, 4, K.ink2); hl(p, 13, 15, 30, K.con4); hl(p, 16, 18, 31, K.con4);
  }, (out) => shR(out, 1, 33, 31, 4));
}
// ---------------------------------------------------------------- wind chime (16x32, T16, 4 frames)
function windChime(f) {
  return build(16, 32, (p) => {
    vl(p, 3, 4, 30, ST[1]); vl(p, 4, 4, 30, ST[0]);
    p.set(4, 3, ST[1]); hl(p, 5, 8, 2, ST[1]); p.set(9, 3, ST[1]); p.set(10, 4, ST[1]); p.set(10, 5, ST[2]);
    hl(p, 2, 5, 30, ST[1]);
    const sw = [0, 1, 0, -1][f];
    p.ellipse(10 + sw * 0.3, 7, 2.5, 1, W[3]); p.set(9, 7, W[4]);
    const tubes = [[8, 7], [10, 10], [12, 8], [9, 12]];
    tubes.forEach(([x, len], i) => {
      const dx = Math.round(sw * (0.5 + (i & 1) * 0.5));
      p.set(x, 8, A(K.ink2, 0.8));
      for (let y = 9; y < 9 + len; y++) p.set(x + (y > 9 + (len >> 1) ? dx : 0), y, (y & 1) ? ST[4] : ST[3]);
    });
    p.ellipse(10 + sw, 22, 1.4, 1, K.tech2);
    p.set(10 + sw, 24, W[3]); p.set(10 + sw, 25, W[3]); p.set(11 + sw, 26, W[2]);
  }, (out) => shE(out, 5, 30.5, 3, 1, 0.3));
}

// ---------------------------------------------------------------- lights
function oilLamp(f) {
  return build(16, 26, (p) => {
    // wire handle
    p.ring(8, 10, 3, 4, ST[2]);
    // top cap
    rect(p, 5, 9, 6, 2, K.amb1); hl(p, 5, 10, 9, K.amb2);
    // glass chimney with flame
    rect(p, 5, 11, 6, 9, A(K.snow3, 0.35));
    const fh = f ? 5 : 4;
    for (let j = 0; j < fh; j++) { const w = j < 2 ? 1 : 0; hl(p, 8 - w - (f && j > 2 ? 0 : 0), 8 + (j < 3 ? 0 : 0), 18 - j, j < 2 ? K.amb3 : K.amb4); if (w) p.set(7, 18 - j, K.amb2); }
    p.set(8, 18 - fh, K.amb3);
    vl(p, 5, 11, 19, A(K.snow4, 0.5)); p.set(6, 12, K.snow4);
    vl(p, 10, 12, 19, A(K.ink0, 0.25));
    // brass base / fuel tank
    rect(p, 4, 20, 8, 4, K.amb1); hl(p, 4, 11, 20, K.amb2); vl(p, 4, 20, 23, K.amb2); p.set(5, 21, K.amb3); vl(p, 11, 21, 23, K.amb0);
    rect(p, 5, 24, 6, 1, K.amb0);
  }, (out) => shE(out, 8.5, 24.5, 4, 1.2, 0.3));
}
// ---------------------------------------------------------------- standing torch (16x26, T10, 4 frames)
function torchStand(f) {
  return build(16, 26, (p) => {
    // stake, pushed into the ground
    vl(p, 7, 12, 24, W[2]); vl(p, 8, 12, 24, W[1]); p.set(7, 15, W[3]); p.set(7, 20, W[3]); p.set(8, 24, W[0]);
    // oiled rag wrapped round the head
    rect(p, 6, 9, 4, 4, K.dry1); hl(p, 6, 9, 9, K.dry2); vl(p, 6, 10, 12, K.dry2); hl(p, 6, 9, 11, K.ink2); p.set(9, 12, K.dry0);
    flame(p, 8, 9, f, 0.62);
    p.set(7, 9, K.amb4); p.set(8, 9, K.amb3);
  }, (out) => shE(out, 8.5, 24.5, 2.6, 1, 0.3));
}
function gardenLantern(f) {
  return build(16, 26, (p) => {
    rect(p, 4, 22, 8, 3, CO[2]); hl(p, 4, 11, 22, CO[3]); vl(p, 11, 22, 24, CO[1]);
    rect(p, 6, 15, 4, 7, CO[3]); vl(p, 6, 15, 21, CO[4]); vl(p, 9, 15, 21, CO[1]);
    rect(p, 4, 13, 8, 2, CO[2]); hl(p, 4, 11, 13, CO[3]);
    // firebox
    rect(p, 4, 8, 8, 5, CO[2]); vl(p, 4, 8, 12, CO[3]);
    rect(p, 5, 9, 6, 3, f ? K.amb3 : K.amb2); hl(p, 6, 9, 10, K.amb4); p.set(7 + f, 9, K.amb4);
    vl(p, 8, 9, 11, CO[1]);
    // roof
    rect(p, 2, 6, 12, 2, CO[3]); hl(p, 2, 13, 6, CO[4]); hl(p, 2, 13, 7, CO[1]);
    rect(p, 4, 4, 8, 2, CO[3]); hl(p, 4, 11, 4, CO[4]); rect(p, 7, 2, 2, 2, CO[3]); p.set(7, 2, CO[4]);
    p.set(3, 6, G[3]); p.set(12, 7, G[4]); p.set(5, 24, G[3]);
  }, (out) => shE(out, 8.5, 24.5, 5, 1.3, 0.3));
}
function electricLamp(off) {
  return build(16, 32, (p) => {
    p.ellipse(8, 29, 4, 1.5, ST[1]); hl(p, 5, 11, 28, ST[2]);
    vl(p, 7, 10, 28, ST[3]); vl(p, 8, 10, 28, ST[1]);
    // glow under shade
    if (!off) { hl(p, 6, 9, 10, K.amb4); p.set(7, 11, K.amb4); p.set(8, 11, K.amb3); }
    else { hl(p, 6, 9, 10, K.con3); }
    // shade (paint)
    for (let j = 0; j < 8; j++) { const w = 3 + j * 0.45; hl(p, Math.round(8 - w), Math.round(7 + w), 2 + j, PMI); p.set(Math.round(8 - w), 2 + j, PL); p.set(Math.round(7 + w), 2 + j, PD); }
    hl(p, 5, 10, 2, PL); hl(p, 4, 11, 9, PD);
    if (!off) for (let x = 5; x < 11; x++) p.set(x, 8, A(K.amb4, 0.45));
  }, (out) => shE(out, 8.5, 29.5, 4.5, 1.3, 0.3));
}
function lampPost(off) {
  return build(16, 46, (p) => {
    rect(p, 5, 40, 6, 4, PD); hl(p, 5, 10, 40, PMI); hl(p, 4, 11, 43, PD); rect(p, 4, 43, 8, 1, PD);
    vl(p, 7, 9, 40, PL); vl(p, 8, 9, 40, PMI);
    hl(p, 6, 9, 24, PMI); hl(p, 6, 9, 25, PD);
    // lantern head
    rect(p, 4, 2, 8, 2, PMI); hl(p, 5, 10, 1, PL); p.set(7, 0, PMI); p.set(8, 0, PD);
    rect(p, 4, 4, 8, 5, off ? K.con2 : K.amb3);
    if (!off) { rect(p, 6, 5, 4, 3, K.amb4); p.set(7, 6, H('#ffffff')); }
    vl(p, 4, 4, 8, PMI); vl(p, 11, 4, 8, PD); vl(p, 7, 4, 8, off ? K.con1 : K.amb2);
    hl(p, 4, 11, 9, PD); rect(p, 6, 10, 4, 1, PMI);
  }, (out) => shE(out, 8.5, 43.5, 4.5, 1.3, 0.3));
}
const BULB = [K.amb3, K.red3, K.tech3, K.grn4, K.pnk3];
function stringLights(f, off = false) {
  return build(16, 34, (p) => {
    vl(p, 1, 3, 32, W[2]); vl(p, 2, 3, 32, W[1]); vl(p, 13, 6, 32, W[2]); vl(p, 14, 6, 32, W[1]);
    p.set(1, 2, W[3]); p.set(13, 5, W[3]);
    // sagging wire + bulbs
    let k = 0;
    for (let x = 2; x <= 13; x++) {
      const t = (x - 2) / 11, y = Math.round(4 + t * 3 + Math.sin(t * Math.PI) * 5);
      p.set(x, y, K.ink2);
      if (x % 3 === 1) {
        const c = BULB[k % BULB.length], on = !off && ((k + f) % 2 === 0);
        p.set(x, y + 1, off ? K.con2 : on ? H('#fff6d8') : c); p.set(x, y + 2, off ? K.con1 : c);
        k++;
      }
    }
    // second, lower strand
    k = 2;
    for (let x = 2; x <= 13; x++) {
      const t = (x - 2) / 11, y = Math.round(13 + t * 2 + Math.sin(t * Math.PI) * 4);
      p.set(x, y, K.ink2);
      if (x % 3 === 2) { const c = BULB[k % BULB.length], on = !off && ((k + f) % 2 === 1); p.set(x, y + 1, off ? K.con2 : on ? H('#fff6d8') : c); p.set(x, y + 2, off ? K.con1 : c); k++; }
    }
  }, (out) => { shE(out, 2.5, 32.5, 2, 1, 0.3); shE(out, 14, 32.5, 2, 1, 0.3); });
}

// ---------------------------------------------------------------- farming
function planterBox() {
  return build(16, 20, (p) => {
    rect(p, 1, 2, 14, 12, PMI);
    rect(p, 3, 4, 10, 8, K.dirt1);
    for (let y = 4; y < 12; y++) for (let x = 3; x < 13; x++) { const t = (x * 7 + y * 5) % 9; if (t === 0) p.set(x, y, K.dirt2); else if (t === 4) p.set(x, y, K.dirt0); }
    hl(p, 3, 12, 4, K.dirt0);
    hl(p, 1, 14, 2, PL); vl(p, 1, 2, 13, PL); hl(p, 2, 13, 3, PMI); vl(p, 14, 2, 13, PD); hl(p, 2, 13, 12, PL);
    rect(p, 1, 14, 14, 5, PMI); hl(p, 1, 14, 14, PL); hl(p, 1, 14, 16, PD); hl(p, 1, 14, 18, PD); vl(p, 14, 14, 18, PD);
    for (const x of [1, 13]) { p.set(x + 1, 15, K.stn3); p.set(x + 1, 17, K.stn3); }
  }, (out) => shR(out, 1, 17, 15, 3));
}
function sprinkler(f) {
  return build(16, 22, (p) => {
    p.ellipse(8, 19, 3, 1.3, ST[1]);
    vl(p, 7, 13, 19, ST[3]); vl(p, 8, 13, 19, ST[1]);
    rect(p, 6, 11, 4, 2, K.amb2); hl(p, 6, 9, 11, K.amb3);
    p.set(7, 10, ST[3]); p.set(8, 10, ST[2]);
    if (f > 0) {
      // rotating spray arms of droplets
      const a0 = f * 2.1;
      for (let arm = 0; arm < 2; arm++) {
        const a = a0 + arm * Math.PI;
        for (let i = 1; i < 7; i++) {
          const x = 8 + Math.cos(a) * i * 1.1, y = 10 + Math.sin(a) * i * 0.55 - (i < 4 ? i * 0.6 : (7 - i) * 0.6) - 1;
          p.set(Math.round(x), Math.round(y), i & 1 ? A(K.wat5, 0.9) : A(K.wat4, 0.85));
        }
      }
      p.set(8, 7, A(K.wat5, 0.8));
    }
  }, (out) => shE(out, 8.5, 19.5, 3.5, 1.2, 0.3));
}
function scarecrow() {
  return build(16, 36, (p) => {
    vl(p, 7, 10, 34, W[2]); vl(p, 8, 10, 34, W[1]);
    hl(p, 1, 14, 13, W[2]); hl(p, 1, 14, 14, W[1]);
    // shirt (paint) with patched sleeves
    rect(p, 2, 12, 12, 4, PMI); hl(p, 2, 13, 12, PL);
    rect(p, 4, 15, 8, 9, PMI); vl(p, 4, 15, 23, PL); vl(p, 11, 15, 23, PD); hl(p, 4, 11, 23, PD);
    vl(p, 7, 16, 22, PD); for (let y = 17; y < 23; y += 2) p.set(8, y, K.con4);
    rect(p, 9, 19, 2, 2, K.dry2); // patch
    hl(p, 2, 13, 15, PD);
    // straw tufts
    for (const [x, y] of [[0, 13], [1, 15], [0, 15], [15, 13], [14, 15], [15, 15], [5, 24], [6, 25], [9, 24], [10, 25], [7, 25]]) p.set(x, y, (x + y) & 1 ? K.dry4 : K.yel2);
    // sack head with stitched face
    p.ellipse(8, 8, 3.5, 3.5, K.sand2); hl(p, 6, 9, 5, K.sand3); p.set(5, 7, K.sand3);
    p.set(6, 7, K.ink2); p.set(10, 7, K.ink2); hl(p, 6, 10, 10, K.ink2); p.set(7, 10, K.sand1); p.set(9, 10, K.sand1);
    hl(p, 6, 10, 11, K.dry1);
    // straw hat
    hl(p, 3, 13, 5, K.dry3); hl(p, 2, 14, 6, K.dry2); rect(p, 5, 2, 6, 3, K.dry3); hl(p, 5, 10, 2, K.dry4); hl(p, 5, 10, 4, K.red2);
  }, (out) => shE(out, 8.5, 34.5, 3.5, 1.2, 0.3));
}
function compostBin(f) {
  return build(16, 24, (p) => {
    // compost heap on top
    p.ellipse(8, 8, 6, 3, K.dirt1); p.set(4, 7, K.dirt2); p.set(10, 6, K.dirt2);
    p.set(6, 7, G[3]); p.set(7, 6, G[4]); p.set(11, 8, G[2]); p.set(9, 7, K.rust3); p.set(5, 9, K.amb2);
    // slatted box
    for (let y = 9; y < 22; y++) {
      const m = (y - 9) % 3;
      hl(p, 2, 13, y, m === 2 ? K.dirt0 : m === 0 ? W[3] : W[2]);
    }
    vl(p, 2, 8, 21, W[3]); vl(p, 3, 8, 21, W[2]); vl(p, 12, 8, 21, W[1]); vl(p, 13, 8, 21, W[1]);
    hl(p, 2, 13, 21, W[1]);
    if (f) {
      p.set(6, 4, A(K.snow4, 0.5)); p.set(7, 3, A(K.snow4, 0.4)); p.set(6, 2, A(K.snow4, 0.3));
      p.set(11, 3, K.ink1); p.set(12, 2, A(K.ink2, 0.6));
    } else { p.set(9, 4, A(K.snow4, 0.35)); p.set(4, 3, K.ink1); }
  }, (out) => shR(out, 2, 20, 13, 3));
}
function rainCollector(f) {
  return build(16, 28, (p) => {
    // barrel
    rect(p, 3, 13, 10, 13, W[2]);
    for (let x = 3; x < 13; x++) if ((x & 1) === 0) vl(p, x, 13, 25, W[3]);
    vl(p, 3, 13, 25, W[3]); vl(p, 12, 13, 25, W[1]);
    for (const y of [15, 22]) { hl(p, 3, 12, y, ST[1]); p.set(4, y, ST[3]); }
    hl(p, 3, 12, 25, W[1]);
    // spigot
    rect(p, 12, 20, 2, 2, K.amb2); p.set(13, 22, K.wat4);
    // tarp funnel on four sticks
    vl(p, 1, 3, 12, W[1]); vl(p, 14, 3, 12, W[1]);
    p.poly([[1, 3], [15, 3], [11, 11], [5, 11]], K.blu2);
    p.poly([[2, 4], [14, 4], [10.5, 10], [5.5, 10]], K.blu1);
    hl(p, 1, 14, 3, K.blu3); p.line(1, 3, 5, 11, K.blu3);
    // water in the funnel neck
    rect(p, 6, 9, 4, 2, K.wat3); p.set(7, 9, K.wat5);
    rect(p, 5, 11, 6, 2, W[3]); hl(p, 5, 10, 11, W[4]);
    if (f) { p.set(8, 12 + 0, K.wat5); p.set(4, 1, K.wat4); p.set(11, 0, K.wat4); } else { p.set(6, 1, K.wat4); }
  }, (out) => shE(out, 8.5, 26, 5.5, 1.5, 0.3));
}
// water pump: rot = side of the intake pipe (toward the water)
function waterPump(rot, f) {
  return build(16, 28, (p) => {
    const pipe = (x0, y0, x1, y1) => { rect(p, Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1, ST[2]); };
    if (rot === 3) { pipe(7, 1, 9, 14); vl(p, 7, 1, 13, ST[3]); vl(p, 9, 1, 13, ST[1]); hl(p, 6, 10, 2, ST[1]); }
    // body
    rect(p, 3, 12, 10, 12, K.rust2); vl(p, 3, 12, 23, K.rust3); vl(p, 12, 12, 23, K.rust1); hl(p, 3, 12, 23, K.rust1);
    rect(p, 3, 9, 10, 3, K.rust3); hl(p, 3, 12, 9, K.rust4);
    // motor cylinder on top
    rect(p, 5, 5, 6, 5, ST[2]); hl(p, 5, 10, 5, ST[4]); vl(p, 10, 6, 9, ST[1]);
    for (let x = 6; x < 10; x += 2) vl(p, x, 6, 9, ST[1]);
    // piston rod (animated)
    const py = [0, 1, 2, 1][f];
    vl(p, 8, 1 + py, 5, ST[3]); hl(p, 7, 9, 1 + py, ST[4]);
    // gauge
    p.ellipse(6, 16, 2, 2, K.con4); p.set(6, 16, K.ink2); p.set(6 + [1, 1, 0, -1][f], 15, K.red2);
    // flywheel
    p.ring(11, 17, 2.5, 2.5, ST[1]); p.set(11 + [1, 0, -1, 0][f], 17 + [0, 1, 0, -1][f], ST[3]);
    p.set(11, 17, ST[3]);
    hl(p, 4, 11, 21, K.rust1);
    // intake/outlet pipes
    if (rot === 0) { pipe(12, 19, 15, 21); hl(p, 12, 15, 19, ST[3]); vl(p, 15, 19, 26, ST[2]); }
    if (rot === 2) { pipe(0, 19, 3, 21); hl(p, 0, 3, 19, ST[3]); vl(p, 0, 19, 26, ST[2]); }
    if (rot === 1) { pipe(7, 23, 9, 26); vl(p, 7, 23, 26, ST[3]); hl(p, 6, 10, 26, ST[1]); }
    // water droplet at the outlet
    if (f === 2) p.set(rot === 0 ? 14 : rot === 2 ? 1 : 8, rot === 1 ? 25 : 22, K.wat4);
  }, (out) => shR(out, 2, 23, 13, 3));
}
function purifier(f) {
  return build(16, 30, (p) => {
    // base
    rect(p, 2, 24, 12, 4, ST[1]); hl(p, 2, 13, 24, ST[2]); hl(p, 2, 13, 27, ST[0]);
    // glass tank
    rect(p, 4, 4, 8, 20, K.wat2);
    rect(p, 4, 6 + 0, 8, 18, K.wat3); hl(p, 4, 11, 6, K.wat4);
    vl(p, 5, 5, 22, A(K.snow4, 0.35)); vl(p, 11, 5, 23, K.wat1);
    // bubbles
    for (let i = 0; i < 4; i++) { const y = 22 - ((f * 4 + i * 5) % 16), x = 6 + ((i * 3) % 5); p.set(x, y, K.wat5); }
    // caps
    rect(p, 3, 2, 10, 3, ST[2]); hl(p, 3, 12, 2, ST[4]); hl(p, 3, 12, 4, ST[1]);
    rect(p, 3, 22, 10, 2, ST[2]); hl(p, 3, 12, 22, ST[3]);
    // filter cartridges at the side + pipe
    rect(p, 12, 8, 3, 12, K.con4); vl(p, 14, 8, 19, K.con2); hl(p, 12, 14, 8, H('#fbf6ee'));
    for (let y = 10; y < 19; y += 3) hl(p, 12, 14, y, K.con3);
    rect(p, 0, 12, 4, 2, ST[2]); hl(p, 0, 3, 12, ST[3]);
    p.set(7, 1, ST[3]); p.set(8, 0, f & 1 ? K.tech4 : K.tech2);
  }, (out) => shR(out, 1, 26, 15, 3));
}
function beehive(f) {
  return build(16, 28, (p) => {
    vl(p, 3, 23, 26, W[1]); vl(p, 12, 23, 26, W[1]);
    // supers
    for (let b = 0; b < 3; b++) {
      const y = 9 + b * 5;
      rect(p, 2, y, 12, 5, b === 1 ? K.amb3 : K.sand4); hl(p, 2, 13, y, H('#fff6dc')); vl(p, 13, y, y + 4, K.sand2); hl(p, 2, 13, y + 4, K.sand2);
      p.set(3, y + 2, K.sand2);
    }
    rect(p, 6, 21, 4, 1, K.ink2);
    // lid
    rect(p, 1, 5, 14, 4, K.wood2); hl(p, 1, 14, 5, K.wood3); hl(p, 1, 14, 8, K.wood1); hl(p, 2, 13, 4, K.wood3);
    // honey drip
    p.set(10, 19, K.amb2); p.set(10, 20, K.amb3);
    // bees
    const bees = f ? [[1, 3], [12, 1], [14, 13], [6, 2]] : [[3, 1], [13, 3], [15, 10], [8, 1]];
    for (const [x, y] of bees) { p.set(x, y, K.amb3); p.set(x + 1, y, K.ink1); p.set(x, y - 1, A(K.snow4, 0.7)); }
  }, (out) => shR(out, 2, 25, 13, 2));
}

export const DECOR_PAINT = {
  rug: ['#6e1a25', '#a82b32', '#dd4b45'], flower_pot: ['#7a2f1d', '#b05a36', '#de8a5a'],
  banner: ['#1a2a5e', '#3f5ea0', '#6a8fd0'], sign: ['#6b4026', '#9a6236', '#c48a50'],
  electric_lamp: ['#a8916a', '#d6c29a', '#f2e6c4'], lamp_post: ['#1f3a30', '#2f5a48', '#4a7a62'],
  planter_box: ['#6b4026', '#9a6236', '#c48a50'], scarecrow: ['#6e1a25', '#a82b32', '#dd4b45'],
  market_stall: ['#1f5e3a', '#2f8a52', '#5cb874'],
};
export function registerDecor(S, add) {
  add('rug', 0, 0, rug(), 0);
  add('potted_plant', 0, 0, pottedPlant(), 12);
  add('flower_pot', 0, 0, flowerPot(), 6);
  add('planter_big', 0, 0, planterBig(), 24);
  for (let f = 0; f < 4; f++) add('banner', 0, f, banner(f), 22);
  add('sign', 0, 0, sign(), 10);
  add('statue', 0, 0, statue(), 22);
  for (let f = 0; f < 4; f++) add('fountain', 0, f, fountain(f), 12);
  add('well', 0, 0, well(), 16);
  add('notice_board', 0, 0, noticeBoard(), 20);
  add('market_stall', 0, 0, marketStall(), 22);
  for (let f = 0; f < 4; f++) add('wind_chime', 0, f, windChime(f), 16);
  for (let f = 0; f < 2; f++) add('oil_lamp', 0, f, oilLamp(f), 10);
  for (let f = 0; f < 2; f++) add('garden_lantern', 0, f, gardenLantern(f), 10);
  for (let f = 0; f < 4; f++) add('torch_stand', 0, f, torchStand(f), 10);
  add('electric_lamp', 0, 0, electricLamp(false), 16); S.add('s:electric_lamp:0:off', electricLamp(true), 0, 16, { paint: DECOR_PAINT.electric_lamp });
  add('lamp_post', 0, 0, lampPost(false), 30); S.add('s:lamp_post:0:off', lampPost(true), 0, 30, { paint: DECOR_PAINT.lamp_post });
  for (let f = 0; f < 2; f++) add('string_lights', 0, f, stringLights(f), 18);
  S.add('s:string_lights:0:off', stringLights(0, true), 0, 18);
  add('planter_box', 0, 0, planterBox(), 4);
  for (let f = 0; f < 4; f++) add('sprinkler', 0, f, sprinkler(f), 6);
  add('scarecrow', 0, 0, scarecrow(), 20);
  for (let f = 0; f < 2; f++) add('compost_bin', 0, f, compostBin(f), 8);
  for (let f = 0; f < 2; f++) add('rain_collector', 0, f, rainCollector(f), 12);
  for (let r = 0; r < 4; r++) for (let f = 0; f < 4; f++) add('water_pump', r, f, waterPump(r, f), 12);
  for (let f = 0; f < 4; f++) add('purifier', 0, f, purifier(f), 14);
  for (let f = 0; f < 2; f++) add('beehive', 0, f, beehive(f), 12);
}
