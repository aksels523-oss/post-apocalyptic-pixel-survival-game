// Structures: defense (spikes, barbed wire, turrets, floodlight) + special (trade post, radio, dog house, bloom emitter).
import { K, PD, PMI, PL, A, rect, hl, vl, H } from './struct_util.js';
import { build, shR, shE } from './struct_furn.js';

const W = [K.wood0, K.wood1, K.wood2, K.wood3, K.wood4];
const ST = [K.stn0, K.stn1, K.stn2, K.stn3, K.stn4];
const G = [K.grn0, K.grn1, K.grn2, K.grn3, K.grn4, K.grn5];
const TC = [K.tech0, K.tech1, K.tech2, K.tech3, K.tech4];

// ---------------------------------------------------------------- spike trap (16x16, T0, 2 frames)
function spikeTrap(f) {
  return build(16, 16, (p) => {
    rect(p, 1, 2, 14, 13, ST[1]); rect(p, 1, 2, 14, 11, ST[2]);
    hl(p, 1, 14, 2, ST[3]); vl(p, 1, 2, 12, ST[3]); vl(p, 14, 3, 12, ST[1]); hl(p, 1, 14, 13, ST[0]);
    p.set(3, 4, ST[4]); p.set(12, 4, ST[4]); p.set(3, 11, ST[3]); p.set(12, 11, ST[3]);
    p.set(9, 12, K.rust2); p.set(10, 12, K.rust1); p.set(5, 3, K.rust2);
    const holes = [[4, 5], [8, 5], [12, 5], [6, 8], [10, 8], [4, 11], [8, 11], [12, 11]];
    for (const [x, y] of holes) {
      if (!f) { p.set(x - 1, y, K.ink1); p.set(x, y, K.ink1); p.set(x - 1, y - 1, ST[3]); }
      else {
        // spike: 3 wide base, pointing up
        p.set(x - 1, y, ST[3]); p.set(x, y, ST[1]); p.set(x + 1, y, ST[0]);
        p.set(x - 1, y - 1, ST[4]); p.set(x, y - 1, ST[2]);
        p.set(x - 1, y - 2, ST[4]); p.set(x, y - 2, ST[2]);
        p.set(x - 1, y - 3, H('#eef3f8'));
      }
    }
  }, (out) => shR(out, 1, 13, 15, 3, 0.2));
}
// ---------------------------------------------------------------- barbed wire (16x20, T4)
function barbedWire() {
  return build(16, 20, (p) => {
    // X stakes
    for (const x of [2, 13]) { p.line(x - 2, 6, x + 1, 17, W[2]); p.line(x + 2, 6, x - 1, 17, W[1]); }
    // concertina coils
    for (let i = 0; i < 6; i++) {
      const cx = 1.5 + i * 2.6;
      p.ring(cx, 12, 3, 4.5, i & 1 ? ST[2] : ST[3]);
    }
    hl(p, 0, 15, 7, ST[2]); hl(p, 0, 15, 16, ST[1]);
    for (let x = 1; x < 16; x += 3) { p.set(x, 6, ST[4]); p.set(x, 8, ST[1]); p.set(x + 1, 15, ST[4]); p.set(x + 1, 17, ST[1]); }
    p.set(7, 9, K.rust2); p.set(11, 14, K.rust2);
  }, (out) => shR(out, 0, 16, 16, 3, 0.2));
}
// ---------------------------------------------------------------- gun turret (16x28, T12)
// rot 0..3 = aim E,S,W,N. frames 0-3 = idle (scanner blink), 4-7 = firing (recoil + muzzle flash).
const DIR4 = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
export const TURRET_TIPS = DIR4.map((a) => [Math.round(8 + Math.cos(a) * 8.5), Math.round(12 + Math.sin(a) * 6.5) - 12]);
function turretGun(rot, f) {
  return build(16, 28, (p) => {
    const a = DIR4[rot], ca = Math.cos(a), sa = Math.sin(a);
    const firing = f >= 4, rec = firing && (f & 1) ? 1 : 0;
    // base: sandbag ring + steel pedestal
    p.ellipse(8, 22.5, 7, 3.5, K.dry2); p.ellipse(8, 22, 6.5, 2.8, K.dry3);
    for (let x = 2; x < 15; x += 3) { p.set(x, 21, K.dry4); p.set(x + 1, 24, K.dry1); }
    rect(p, 5, 15, 6, 7, ST[1]); vl(p, 5, 15, 21, ST[2]); hl(p, 5, 10, 15, ST[3]);
    rect(p, 11, 19, 4, 3, K.grn1); hl(p, 11, 14, 19, K.grn2); p.set(12, 20, K.amb2);
    const L = 8 - rec;
    const barrel = () => {
      for (let t = 2; t <= L; t += 0.5) {
        const x = 8 + ca * t, y = 12 + sa * t * 0.76;
        p.set(Math.round(x), Math.round(y), ST[1]);
        p.set(Math.round(x - sa * 0.9), Math.round(y + ca * 0.9 * 0.76 - 0.5), ST[3]);
      }
    };
    const flash = () => {
      if (!firing || !(f & 1)) return;
      const tx = 8 + ca * (L + 1.5), ty = 12 + sa * (L + 1.5) * 0.76;
      p.ellipse(tx, ty, 1.6, 1.6, K.amb3); p.set(Math.round(tx), Math.round(ty), K.amb4);
      p.set(Math.round(tx + ca * 2), Math.round(ty + sa * 1.5), K.amb2);
      p.set(Math.round(tx - sa * 2), Math.round(ty + ca * 1.5), K.amb2); p.set(Math.round(tx + sa * 2), Math.round(ty - ca * 1.5), K.amb2);
    };
    const back = sa < -0.1;
    if (back) { barrel(); flash(); }
    p.ellipse(8, 12, 4.6, 3.6, ST[2]); p.ellipse(7.5, 11, 3.5, 2.4, ST[3]); p.set(6, 10, ST[4]); p.set(7, 10, ST[4]);
    hl(p, 4, 12, 14, ST[1]); hl(p, 5, 11, 15, ST[0]);
    // scanner eye (blinks while idle)
    const ex = Math.round(8 + ca * 3), ey = Math.round(12 + sa * 2.2);
    const lit = firing || f === 0 || f === 2;
    if (sa > -0.6) { p.set(ex, ey, lit ? K.red3 : K.red1); p.set(ex, ey - 1, lit ? K.red4 : K.red2); }
    else { p.set(8, 13, lit ? K.red3 : K.red1); }
    if (!back) { barrel(); flash(); }
    // spent casing
    if (firing && (f & 1) === 0) p.set(rot === 2 ? 12 : 3, 16 - (f >> 1), K.amb3);
  }, (out) => shE(out, 8.5, 23.5, 7, 2.5, 0.25));
}
// ---------------------------------------------------------------- arc turret / tesla coil (32x56, T24, 4 frames)
function bolt(p, x0, y0, x1, y1, seed, c1, c2) {
  let x = x0, y = y0; const n = 6;
  for (let i = 1; i <= n; i++) {
    const t = i / n, jx = i < n ? (((seed * 7 + i * 13) % 5) - 2) : 0, jy = i < n ? (((seed * 3 + i * 11) % 3) - 1) : 0;
    const nx = x0 + (x1 - x0) * t + jx, ny = y0 + (y1 - y0) * t + jy;
    p.line(x, y, nx, ny, c1); p.set(Math.round(nx), Math.round(ny), c2);
    x = nx; y = ny;
  }
}
function turretArc(f, off = false) {
  return build(32, 56, (p) => {
    // base: hazard-striped steel box
    rect(p, 4, 42, 24, 12, ST[1]); hl(p, 4, 27, 42, ST[3]); vl(p, 4, 42, 53, ST[2]); vl(p, 27, 43, 53, ST[0]);
    rect(p, 4, 46, 24, 3, K.amb2); for (let x = 4; x < 28; x += 4) { p.set(x, 46, K.ink1); p.set(x + 1, 47, K.ink1); p.set(x + 2, 48, K.ink1); }
    for (const x of [6, 25]) { p.set(x, 44, ST[4]); p.set(x, 51, ST[4]); }
    rect(p, 2, 50, 4, 4, ST[2]); rect(p, 26, 50, 4, 4, ST[2]);
    // column with insulator discs + copper coil
    rect(p, 13, 14, 6, 29, K.rust2); vl(p, 13, 14, 42, K.rust3); vl(p, 18, 14, 42, K.rust1);
    for (let y = 16; y < 42; y += 2) hl(p, 13, 18, y, (y >> 1) & 1 ? K.amb2 : K.rust3);
    for (const y of [20, 30, 39]) { p.ellipse(16, y, 5, 1.6, H('#e8eef4')); hl(p, 12, 19, y + 1, K.snow1); p.set(12, y, K.snow4); }
    // toroid
    p.ellipse(16, 10, 10, 4.5, ST[2]); p.ellipse(15.5, 9, 8.5, 3, ST[3]); p.ellipse(16, 10.5, 4.5, 1.6, ST[0]);
    hl(p, 9, 14, 7, ST[4]);
    const glow = off ? ST[1] : [TC[2], TC[3], TC[3], TC[4]][f];
    hl(p, 8, 23, 13, glow); p.set(7, 12, glow); p.set(24, 12, glow);
    p.ellipse(16, 5, 2, 2, off ? ST[2] : TC[3]); p.set(16, 4, off ? ST[3] : TC[4]);
    if (!off) {
      // arcs, growing with charge
      const n = f + 1;
      for (let i = 0; i < n; i++) {
        const side = i & 1 ? 1 : -1, len = 5 + f * 2 + i;
        bolt(p, 16 + side * 9, 10, 16 + side * (9 + len * 0.6), 10 - len * 0.5 + (i >> 1) * 4, f * 5 + i, A(TC[3], 0.9), TC[4]);
      }
      if (f === 3) { bolt(p, 16, 3, 13, 0, 9, A(TC[3], 0.9), TC[4]); bolt(p, 16, 3, 20, 0, 4, A(TC[3], 0.9), TC[4]); }
    }
  }, (out) => shR(out, 2, 51, 28, 4));
}
// ---------------------------------------------------------------- floodlight (16x40, T24)
function floodlight(off) {
  return build(16, 40, (p) => {
    // tripod
    p.line(8, 20, 2, 37, ST[1]); p.line(8, 20, 14, 37, ST[1]); vl(p, 7, 14, 35, ST[2]); vl(p, 8, 14, 35, ST[1]);
    hl(p, 5, 10, 31, ST[2]);
    rect(p, 6, 33, 4, 3, K.amb2); hl(p, 6, 9, 33, K.amb3); // generator box / ballast
    // yoke
    vl(p, 2, 8, 14, ST[2]); vl(p, 13, 8, 14, ST[1]); hl(p, 2, 13, 14, ST[2]);
    // lamp head
    rect(p, 1, 2, 14, 10, ST[1]); hl(p, 1, 14, 2, ST[3]); vl(p, 1, 2, 11, ST[2]);
    rect(p, 2, 4, 12, 7, off ? K.con2 : H('#fffbe6'));
    if (!off) { rect(p, 4, 5, 8, 5, H('#ffffff')); }
    for (let x = 4; x < 13; x += 3) vl(p, x, 4, 10, off ? K.con1 : K.snow2);
    hl(p, 2, 13, 7, off ? K.con1 : K.snow2);
    hl(p, 1, 14, 11, ST[0]);
    p.set(14, 3, K.red3);
  }, (out) => shE(out, 8.5, 37, 6.5, 1.8, 0.28));
}

// ---------------------------------------------------------------- trade post (32x50, T18, paint awning)
function tradePost() {
  return build(32, 50, (p) => {
    // back shelf with goods
    rect(p, 4, 14, 24, 16, W[1]); hl(p, 4, 27, 21, W[2]); hl(p, 4, 27, 22, W[0]);
    for (let x = 5; x < 27; x += 3) { const c = [K.tech2, K.amb2, K.red2, K.grn3, K.pur3, K.sand3, K.blu2, K.rust3][(x >> 1) % 8]; rect(p, x, 17, 2, 4, c); p.set(x, 17, K.con4); }
    for (let x = 6; x < 27; x += 5) { rect(p, x, 24, 3, 5, K.sand2); hl(p, x, x + 2, 24, K.sand3); }
    // posts
    for (const x of [2, 28]) { rect(p, x, 6, 2, 41, W[2]); vl(p, x, 6, 46, W[3]); }
    // awning (striped: paint + cream)
    for (let y = 1; y < 14; y++) for (let x = 0; x < 32; x++) {
      const inset = Math.max(0, 3 - (y >> 2));
      if (x < inset || x > 31 - inset) continue;
      const stripe = ((x >> 2) & 1) === 0;
      let c = stripe ? (y < 4 ? PL : PMI) : (y < 4 ? H('#fff6e0') : K.con4);
      if (y === 13) c = stripe ? PD : K.con3;
      p.set(x, y, c);
    }
    hl(p, 3, 28, 1, PL);
    // scalloped valance
    for (let x = 0; x < 32; x++) { const s = ((x >> 2) & 1) === 0; p.set(x, 14, s ? PMI : K.con3); if ((x & 3) === 1 || (x & 3) === 2) p.set(x, 15, s ? PD : K.con2); }
    // hanging lantern
    vl(p, 24, 15, 17, K.ink2); rect(p, 23, 18, 3, 3, K.amb3); p.set(24, 19, K.amb4);
    // counter
    rect(p, 1, 30, 30, 4, W[3]); hl(p, 1, 30, 30, W[4]); hl(p, 1, 30, 33, W[2]);
    rect(p, 1, 34, 30, 13, W[2]);
    for (let x = 1; x < 31; x += 4) vl(p, x, 34, 46, W[3]);
    for (let x = 4; x < 31; x += 4) vl(p, x, 34, 46, W[1]);
    hl(p, 1, 30, 34, W[1]); hl(p, 1, 30, 46, W[1]);
    // goods on the counter: apples, jar, fabric roll, scale
    p.ellipse(6, 30, 3, 1.6, W[1]); p.set(5, 29, K.red3); p.set(7, 29, K.red2); p.set(6, 28, K.red3); p.set(4, 30, K.grn4);
    rect(p, 11, 27, 3, 4, K.tech2); hl(p, 11, 13, 27, K.stn3); p.set(11, 28, K.tech4);
    rect(p, 16, 28, 6, 3, K.pur2); hl(p, 16, 21, 28, K.pur3); vl(p, 21, 28, 30, K.pur1); p.set(16, 29, K.pur4);
    vl(p, 26, 25, 30, ST[2]); hl(p, 23, 29, 25, ST[3]); p.set(23, 26, ST[2]); p.set(29, 26, ST[2]); hl(p, 22, 24, 27, K.amb2); hl(p, 28, 30, 27, K.amb2);
    // price sign
    rect(p, 12, 38, 8, 5, K.sand4); hl(p, 13, 18, 40, K.ink2); p.set(14, 41, K.ink2); p.set(17, 41, K.ink2);
  }, (out) => shR(out, 1, 45, 31, 4));
}
// ---------------------------------------------------------------- radio station (32x42, T26, 4 frames blink)
export const RADIO_BEACON = [25, -25];
function radioStation(f, off = false) {
  return build(32, 42, (p) => {
    // lattice mast
    const mx0 = 22, mx1 = 28;
    for (let y = 2; y < 40; y++) {
      const t = (y - 2) / 38, a = Math.round(mx0 + (1 - t) * 2), b = Math.round(mx1 - (1 - t) * 2);
      p.set(a, y, ST[2]); p.set(b, y, ST[1]);
      const k = (y - 2) % 6;
      if (k === 0) hl(p, a, b, y, ST[2]);
      else { const x = a + Math.round((b - a) * (k / 6)); p.set(x, y, ST[1]); }
    }
    // beacon (blinks)
    const on = !off && (f === 0 || f === 1);
    rect(p, 24, 0, 3, 2, on ? K.red4 : K.red1); p.set(25, 0, on ? H('#ffe0d8') : K.red2);
    // dish
    p.ellipse(22, 12, 2.5, 3.5, ST[3]); p.ellipse(22.5, 12, 1.5, 2.6, ST[1]); p.set(21, 10, ST[4]);
    // guy wires
    p.line(23, 6, 31, 40, A(K.ink2, 0.6)); p.line(27, 6, 31, 22, A(K.ink2, 0.5));
    // desk
    rect(p, 1, 28, 20, 3, W[3]); hl(p, 1, 20, 28, W[4]); rect(p, 1, 31, 20, 9, W[2]); vl(p, 1, 31, 39, W[3]);
    rect(p, 3, 33, 6, 5, W[1]); hl(p, 3, 8, 33, W[0]); p.set(7, 35, K.amb2);
    vl(p, 19, 31, 39, W[1]);
    // radio set
    rect(p, 2, 16, 17, 12, W[1]); hl(p, 2, 18, 16, W[2]); vl(p, 2, 16, 27, W[2]);
    rect(p, 3, 18, 15, 9, K.dead1);
    // speaker grille
    p.ellipse(7, 22.5, 3, 3, K.ink2); for (let y = 20; y < 26; y += 2) hl(p, 5, 9, y, K.dead2);
    // dial window
    rect(p, 11, 19, 6, 3, off ? K.amb0 : K.amb2); p.set(12 + f, 20, K.red3); hl(p, 11, 16, 19, off ? K.amb1 : K.amb3);
    p.ellipse(12.5, 24.5, 1.4, 1.4, ST[3]); p.ellipse(16, 24.5, 1.4, 1.4, ST[3]); p.set(12, 24, ST[4]); p.set(16, 24, ST[4]);
    // tubes on top
    for (let i = 0; i < 3; i++) { const x = 5 + i * 4; rect(p, x, 12, 2, 4, off ? K.con2 : (i === f % 3 ? K.amb4 : K.amb3)); p.set(x, 12, off ? K.con3 : K.amb4); }
    // microphone
    vl(p, 17, 24, 27, ST[1]); p.ellipse(17, 23, 1.2, 1.5, ST[2]);
    // cable to mast
    p.line(18, 27, 22, 37, K.ink2);
  }, (out) => shR(out, 1, 38, 30, 3));
}
// ---------------------------------------------------------------- dog house (16x28, T12, paint walls)
function dogHouse() {
  return build(16, 28, (p) => {
    // roof planes (behind the front gable)
    p.poly([[8, 1], [8, 13], [0, 17], [0, 6]], W[2]);
    p.poly([[8, 1], [8, 13], [16, 17], [16, 6]], W[1]);
    for (let y = 3; y < 16; y += 3) { p.line(8, y, 0, y + 4, W[1]); p.line(8, y, 15, y + 4, W[0]); }
    vl(p, 8, 1, 12, W[3]);
    // front wall (paint)
    rect(p, 2, 16, 12, 9, PMI); vl(p, 2, 16, 24, PL); vl(p, 13, 16, 24, PD);
    p.poly([[8, 9], [1, 17], [15, 17]], PMI);
    for (let y = 18; y < 25; y += 3) hl(p, 2, 13, y, PD);
    // gable edge trim
    p.line(8, 9, 1, 16, W[3]); p.line(8, 9, 15, 16, W[1]);
    // arched door
    rect(p, 5, 18, 6, 7, K.ink1); hl(p, 6, 9, 17, K.ink1); rect(p, 6, 19, 4, 6, H('#1a1218'));
    // name plate
    rect(p, 6, 13, 4, 2, K.sand4); p.set(7, 14, K.ink2); p.set(8, 13, K.ink2);
    // bowl
    p.ellipse(13, 25.5, 2, 1, ST[2]); p.set(13, 25, K.rust2); p.set(12, 25, K.dirt3);
  }, (out) => shR(out, 1, 24, 15, 3));
}
// ---------------------------------------------------------------- bloom emitter (16x32, T16, 4 frames)
export const BLOOM_GLOW = [K.grn3, K.grn4, K.grn5, K.grn4];
function bloomEmitter(f, off = false) {
  return build(16, 32, (p) => {
    // base pedestal (old-tech)
    rect(p, 3, 22, 10, 8, ST[1]); hl(p, 3, 12, 22, ST[3]); vl(p, 3, 22, 29, ST[2]); vl(p, 12, 23, 29, ST[0]);
    hl(p, 4, 11, 26, off ? ST[0] : K.grn2); p.set(5 + f * 2, 26, off ? ST[1] : K.grn5);
    rect(p, 2, 29, 12, 1, ST[0]);
    // metal petals cradling the bulb
    p.poly([[3, 21], [1, 13], [6, 19]], ST[2]); p.poly([[13, 21], [15, 13], [10, 19]], ST[1]);
    p.line(1, 13, 3, 21, ST[3]);
    // glass bulb with a seed core
    const g = off ? [K.stn1, K.stn2, K.stn2] : [K.grn2, BLOOM_GLOW[f], f === 2 ? H('#eaffd0') : K.grn5];
    p.ellipse(8, 13, 5.5, 6.5, A(K.snow3, 0.35));
    p.ellipse(8, 14, 3.5 + (f === 2 ? 0.5 : 0), 4, g[0]); p.ellipse(8, 14, 2.4, 2.8, g[1]); p.ellipse(8, 13.5, 1.2, 1.4, g[2]);
    p.set(5, 9, H('#ffffff')); p.set(6, 8, A(K.snow4, 0.7)); vl(p, 4, 10, 15, A(K.snow4, 0.4));
    // cap + emitter tip
    rect(p, 6, 5, 4, 2, ST[2]); hl(p, 6, 9, 5, ST[4]); vl(p, 8, 2, 4, ST[3]); p.set(8, 1, off ? ST[2] : g[2]);
    // spores
    if (!off) { const sp = [[3, 4], [12, 6], [13, 1], [2, 1]]; for (let i = 0; i < 2; i++) { const [x, y] = sp[(f + i * 2) % 4]; p.set(x, y, K.grn5); } }
    // vines on the base
    p.set(3, 28, G[3]); p.set(4, 27, G[4]); p.set(4, 25, G[3]); p.set(12, 27, G[2]); p.set(11, 25, G[3]); p.set(11, 24, G[4]);
  }, (out) => shR(out, 2, 28, 13, 3));
}

export const DEF_PAINT = {
  trade_post: ['#8a3a14', '#d06a3a', '#ee9a5a'], dog_house: ['#6e1a25', '#a82b32', '#dd4b45'],
};
export function registerDefense(S, add) {
  for (let f = 0; f < 2; f++) add('spike_trap', 0, f, spikeTrap(f), 0);
  add('barbed_wire', 0, 0, barbedWire(), 4);
  for (let r = 0; r < 4; r++) for (let f = 0; f < 8; f++) add('turret_gun', r, f, turretGun(r, f), 12);
  for (let f = 0; f < 4; f++) { const t = turretArc(f); for (let r = 0; r < 4; r++) add('turret_arc', r, f, t, 24); }
  const ta = turretArc(0, true); for (let r = 0; r < 4; r++) S.add(`s:turret_arc:${r}:off`, ta, 0, 24);
  add('floodlight', 0, 0, floodlight(false), 24); S.add('s:floodlight:0:off', floodlight(true), 0, 24);
  add('trade_post', 0, 0, tradePost(), 18);
  for (let f = 0; f < 4; f++) add('radio_station', 0, f, radioStation(f), 26);
  S.add('s:radio_station:0:off', radioStation(0, true), 0, 26);
  add('dog_house', 0, 0, dogHouse(), 12);
  for (let f = 0; f < 4; f++) add('bloom_emitter', 0, f, bloomEmitter(f), 16);
  S.add('s:bloom_emitter:0:off', bloomEmitter(0, true), 0, 16);
}
