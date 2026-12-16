// Creatures: ghoul_brute, boar, buck, hare, crow, wolf. Procedural shapes in indexed material codes
// (char_core.js), form-shaded with light from the top-left, outlined in ink1.
// draw(mob, dir, anim, frame, variant) -> { px, ax, ay }. Side views face right; left is mirrored.
import { G, code, IB, OUT, makeLUT, ramp5c, formShade, FIXED } from './char_core.js';

const C = code;
const isInk = (c) => c >> 3 === G.INK;
const P_ = (ib, x, y, g, s) => ib.set(x, y, C(g, s));

// ---------------------------------------------------------------- palettes
const LUTS = {};
function lutFor(mob, v) {
  const k = mob + v;
  if (LUTS[k]) return LUTS[k];
  const pal = {
    boar: { [G.PELT]: ramp5c('#22140f', '#3e271c', '#5e3d28', '#80573a', '#a37650'), [G.PELT2]: ramp5c('#150c0a', '#24160f', '#352218', '#4a3122', '#5e4030') },
    buck: { [G.PELT]: ramp5c('#3d2014', '#6a3c22', '#9a6036', '#c08650', '#dcaa72'), [G.PELT2]: ramp5c('#8a8078', '#b8ada0', '#ddd3c4', '#f2ebe0', '#fffaf0') },
    hare: { [G.PELT]: ramp5c('#3e3026', '#62503e', '#8a7258', '#ae9676', '#cdb898'), [G.PELT2]: ramp5c('#8a8078', '#b8ada0', '#ddd3c4', '#f2ebe0', '#fffaf0') },
    crow: { [G.PELT]: ramp5c('#0b0a10', '#16131e', '#241f30', '#3a3248', '#5e5276'), [G.PELT2]: ramp5c('#1c1820', '#34303a', '#4e4854', '#6e6672', '#9a929c') },
    wolf: { [G.PELT]: ramp5c('#5a6274', '#8a94a6', '#b8c0cc', '#dde2e8', '#f6f8fa'), [G.PELT2]: ramp5c('#343a48', '#4e5666', '#6e7886', '#909aa6', '#b4bcc6') },
    ghoul_brute: { [G.PELT]: FIXED[G.GHOUL], [G.PELT2]: ramp5c('#1e1a1c', '#2e2a2e', '#423c40', '#585054', '#70686a') },
  }[mob] || {};
  const eye = mob === 'wolf' ? ['#123', '#7ab8e8', '#f4efe6', '#9ad8ff', '#e8f8ff']
    : mob === 'ghoul_brute' ? ['#241a22', '#d8ff6a', '#f4efe6', v ? '#ffb347' : '#d8ff6a', v ? '#fff0c0' : '#f8ffd0']
      : ['#120d12', '#241a22', '#f4efe6', '#f4efe6', '#ffffff'];
  pal[G.EYE] = ramp5c(...eye);
  LUTS[k] = makeLUT(pal);
  return LUTS[k];
}

// ---------------------------------------------------------------- helpers
const walkPhase = (f) => [[2, 0], [0, 1], [-2, 0], [0, -1]][f & 3]; // [dx of pair A, lift flag]
// leg from (x,y0) to foot (x+dx, y1); w = 1|2 px; foot group/shade at the end.
function leg(ib, x, y0, y1, dx, g, s, w = 2, foot = null) {
  for (let y = y0; y <= y1; y++) {
    const t = y1 === y0 ? 1 : (y - y0) / (y1 - y0);
    const xx = Math.round(x + dx * t);
    const end = y === y1 && foot;
    P_(ib, xx, y, end ? foot[0] : g, end ? foot[1] : s);
    if (w > 1) P_(ib, xx + 1, y, end ? foot[0] : g, end ? Math.max(0, foot[1] - 1) : Math.max(0, s - 1));
  }
}
function finish(ib, mirror) {
  ib.outline(OUT, false, isInk);
  return mirror ? ib.mirrored() : ib;
}
// Quadruped leg cycle: returns per-leg {dx, lift} for legs [frontNear, frontFar, backNear, backFar].
function quadLegs(anim, f) {
  if (anim !== 'walk') return [[0, 0], [0, 0], [0, 0], [0, 0]];
  const a = [[2, 0], [0, 1], [-2, 0], [0, 0]][f & 3], b = [[-2, 0], [0, 0], [2, 0], [0, 1]][f & 3];
  return [a, b, b, a];
}

// ---------------------------------------------------------------- boar 20x16
function boar(view, anim, f) {
  const ib = new IB(20, 16);
  const pel = G.PELT, man = G.PELT2;
  if (view === 'side') {
    let bx = 0, by = 0, hdy = 0;
    if (anim === 'walk') by = (f & 1) ? -1 : 0;
    if (anim === 'idle') hdy = f & 1;
    if (anim === 'attack') { bx = [-1, 2, 1][f]; hdy = [1, 1, -1][f]; }
    if (anim === 'hurt') bx = -1;
    if (anim === 'dead') {
      ib.ellipse(9, 11.5, 7, 3.2, C(pel, 2)); ib.ellipse(15.5, 12, 3, 2.2, C(pel, 2));
      formShade(ib, [pel], { top: 1, bottom: -1 });
      for (const x of [5, 7, 12, 14]) { P_(ib, x, 8, pel, 1); P_(ib, x + 1, 7, G.CLAW, 1); }
      P_(ib, 15, 11, G.INK, 1); P_(ib, 16, 12, G.INK, 1); P_(ib, 17, 12, G.NOSE, 3); P_(ib, 18, 12, G.NOSE, 2); P_(ib, 17, 14, G.BONE, 4);
      for (let x = 4; x <= 13; x += 2) P_(ib, x, 8 + (x & 2 ? 1 : 0), man, 1);
      return ib;
    }
    const L = quadLegs(anim, f);
    // far legs
    leg(ib, 12 + bx, 11 + by, 15 - L[1][1], L[1][0], pel, 0, 2, [G.CLAW, 0]);
    leg(ib, 4 + bx, 11 + by, 15 - L[3][1], L[3][0], pel, 0, 2, [G.CLAW, 0]);
    // body + head
    ib.ellipse(9 + bx, 8.5 + by, 6.6, 3.9, C(pel, 2));
    ib.ellipse(15 + bx, 9 + by + hdy, 3.2, 2.8, C(pel, 2));
    ib.rect(16 + bx, 9 + by + hdy, 2, 2, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, lower: (x, y) => y > 10 + by });
    // mane ridge
    for (let x = 4; x <= 13; x++) { const y = 5 + by + (x < 6 || x > 11 ? 1 : 0); P_(ib, x + bx, y, man, (x & 1) ? 2 : 1); if (x & 1) P_(ib, x + bx, y - 1, man, 1); }
    // snout, tusk, ear, eye, tail
    const hx = bx, hy = by + hdy;
    P_(ib, 18 + hx, 9 + hy, G.NOSE, 3); P_(ib, 18 + hx, 10 + hy, G.NOSE, 2); P_(ib, 19 + hx, 9 + hy, G.NOSE, 2); P_(ib, 19 + hx, 10 + hy, G.NOSE, 1);
    P_(ib, 17 + hx, 11 + hy, G.BONE, 3); P_(ib, 18 + hx, 11 + hy, G.BONE, 4); P_(ib, 18 + hx, 12 + hy, G.BONE, 2);
    P_(ib, 13 + hx, 5 + hy, man, 1); P_(ib, 13 + hx, 6 + hy, pel, 1); P_(ib, 14 + hx, 6 + hy, man, 2);
    if (anim === 'hurt') { P_(ib, 15 + hx, 8 + hy, G.INK, 1); P_(ib, 16 + hx, 7 + hy, G.INK, 1); }
    else { P_(ib, 15 + hx, 8 + hy, G.EYE, 0); P_(ib, 16 + hx, 8 + hy, G.EYE, 1); }
    P_(ib, 2 + bx, 7 + by, pel, 1); P_(ib, 1 + bx, 6 + by, pel, 2);
    // near legs
    leg(ib, 13 + bx, 11 + by, 15 - L[0][1], L[0][0], pel, 2, 2, [G.CLAW, 1]);
    leg(ib, 5 + bx, 11 + by, 15 - L[2][1], L[2][0], pel, 2, 2, [G.CLAW, 1]);
    return ib;
  }
  // front / back views
  const lift = anim === 'walk' ? [(f === 0 ? 1 : 0), (f === 2 ? 1 : 0)] : [0, 0];
  const by = anim === 'walk' && (f & 1) ? -1 : 0;
  const down = view === 'down';
  ib.ellipse(10, 8 + by, 6.5, 4.5, C(pel, 2));
  for (let x = 6; x <= 14; x++) P_(ib, x, 4 + by - ((x & 1) ? 1 : 0), man, 1);
  if (down) {
    ib.ellipse(10, 10 + by, 4.2, 3.6, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    ib.ellipse(10, 12.5 + by, 2.2, 1.6, C(G.NOSE, 3));
    P_(ib, 9, 12 + by, G.NOSE, 0); P_(ib, 11, 12 + by, G.NOSE, 0);
    P_(ib, 7, 12 + by, G.BONE, 4); P_(ib, 7, 11 + by, G.BONE, 3); P_(ib, 13, 12 + by, G.BONE, 3); P_(ib, 13, 11 + by, G.BONE, 2);
    P_(ib, 6, 6 + by, man, 1); P_(ib, 5, 5 + by, man, 2); P_(ib, 14, 6 + by, man, 1); P_(ib, 15, 5 + by, man, 1);
    if (anim === 'hurt') { P_(ib, 8, 9 + by, G.INK, 1); P_(ib, 12, 9 + by, G.INK, 1); }
    else { P_(ib, 8, 9 + by, G.EYE, 0); P_(ib, 12, 9 + by, G.EYE, 0); P_(ib, 8, 8 + by, G.EYE, 2); P_(ib, 12, 8 + by, G.EYE, 2); }
  } else {
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    for (let y = 3; y <= 10; y++) P_(ib, 10, y + by, man, 1);
    P_(ib, 10, 12 + by, pel, 1); P_(ib, 9, 13 + by, pel, 2);
    P_(ib, 5, 3 + by, man, 2); P_(ib, 15, 3 + by, man, 1);
  }
  leg(ib, 6, 12 + by, 15 - lift[0], 0, pel, 1, 2, [G.CLAW, 1]);
  leg(ib, 12, 12 + by, 15 - lift[1], 0, pel, 1, 2, [G.CLAW, 0]);
  if (anim === 'dead') { ib.d.fill(0); return boar('side', 'dead', 0); }
  return ib;
}

// ---------------------------------------------------------------- buck 24x24
function buck(view, anim, f) {
  const ib = new IB(24, 24);
  const pel = G.PELT, wht = G.PELT2, ant = G.BONE;
  if (anim === 'dead') {
    ib.ellipse(11, 19, 7.5, 3, C(pel, 2)); ib.ellipse(18, 18.5, 2.6, 2.2, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1 });
    for (let x = 6; x <= 15; x++) P_(ib, x, 21, wht, 3);
    for (const [x, y] of [[19, 15], [20, 14], [21, 13], [20, 12], [18, 14], [17, 13]]) P_(ib, x, y, ant, 3);
    P_(ib, 19, 18, G.INK, 1); P_(ib, 20, 19, G.NOSE, 1);
    for (const x of [8, 10, 13, 15]) { P_(ib, x, 16, pel, 1); P_(ib, x + 1, 15, G.CLAW, 1); }
    return ib;
  }
  if (view === 'side') {
    let by = 0, hdx = 0, hdy = 0;
    if (anim === 'walk') by = (f & 1) ? -1 : 0;
    if (anim === 'idle' && f === 1) { hdx = 1; hdy = 6; } // grazing
    if (anim === 'attack') { hdy = [0, 3, 1][f]; hdx = [-1, 2, 1][f]; }
    if (anim === 'hurt') { hdx = -1; hdy = -1; }
    const L = quadLegs(anim, f);
    leg(ib, 15, 15 + by, 23 - L[1][1], L[1][0], pel, 0, 1, [G.CLAW, 0]);
    leg(ib, 7, 15 + by, 23 - L[3][1], L[3][0], pel, 0, 1, [G.CLAW, 0]);
    ib.ellipse(11, 12.5 + by, 6.8, 3.6, C(pel, 2));
    // neck + head
    const nx = 16 + hdx, ny = 6 + by + hdy;
    ib.poly([[14, 10 + by], [17, 9 + by], [nx + 3, ny + 2], [nx + 1, ny + 4], [15, 13 + by]], C(pel, 2));
    ib.ellipse(nx + 2.5, ny + 1.5, 2.2, 1.8, C(pel, 2));
    ib.rect(nx + 3, ny + 2, 3, 2, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, lower: (x, y) => y > 13 + by && x < 16 });
    for (let x = 7; x <= 15; x++) P_(ib, x, 15 + by, wht, x < 9 ? 2 : 3);
    P_(ib, 4, 10 + by, wht, 4); P_(ib, 4, 11 + by, wht, 3); P_(ib, 5, 10 + by, wht, 3);
    // ear, eye, nose, antlers
    P_(ib, nx + 1, ny - 1, pel, 1); P_(ib, nx, ny - 1, pel, 2);
    if (anim === 'hurt') P_(ib, nx + 3, ny + 1, G.INK, 1); else { P_(ib, nx + 3, ny + 1, G.EYE, 0); }
    P_(ib, nx + 5, ny + 3, G.NOSE, 1);
    for (const [x, y, s] of [[1, -1, 3], [1, -2, 3], [0, -3, 4], [2, -3, 3], [-1, -4, 3], [1, -4, 2], [3, -4, 4], [0, -5, 3], [3, -5, 3], [4, -6, 3], [-1, -6, 2]]) P_(ib, nx + 2 + x, ny + y + 1, ant, s);
    leg(ib, 16, 15 + by, 23 - L[0][1], L[0][0], pel, 2, 1, [G.CLAW, 1]);
    leg(ib, 8, 15 + by, 23 - L[2][1], L[2][0], pel, 2, 1, [G.CLAW, 1]);
    return ib;
  }
  const down = view === 'down';
  const by = anim === 'walk' && (f & 1) ? -1 : 0;
  const lift = anim === 'walk' ? [(f === 0 ? 1 : 0), (f === 2 ? 1 : 0)] : [0, 0];
  ib.ellipse(12, 13 + by, 5, 4.5, C(pel, 2));
  if (down) {
    ib.ellipse(12, 8 + by, 2.8, 3, C(pel, 2));
    ib.rect(11, 10 + by, 3, 3, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    for (let y = 13; y <= 16; y++) { P_(ib, 11, y + by, wht, 3); P_(ib, 12, y + by, wht, 3); }
    P_(ib, 10, 7 + by, G.EYE, 0); P_(ib, 14, 7 + by, G.EYE, 0); P_(ib, 12, 10 + by, G.NOSE, 1);
    P_(ib, 8, 6 + by, pel, 2); P_(ib, 7, 5 + by, pel, 1); P_(ib, 16, 6 + by, pel, 1); P_(ib, 17, 5 + by, pel, 1);
    for (const [x, y, s] of [[10, 4, 3], [9, 3, 3], [8, 2, 4], [8, 1, 3], [7, 0, 3], [10, 2, 3], [6, 2, 2], [14, 4, 3], [15, 3, 3], [16, 2, 3], [16, 1, 3], [17, 0, 2], [14, 2, 2], [18, 2, 2]]) P_(ib, x, y + by, ant, s);
  } else {
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    ib.ellipse(12, 15 + by, 2, 2, C(wht, 3)); P_(ib, 12, 13 + by, wht, 4);
    ib.ellipse(12, 7 + by, 2.5, 2.5, C(pel, 1));
    for (const [x, y, s] of [[10, 4, 3], [9, 3, 3], [8, 2, 3], [7, 1, 2], [14, 4, 3], [15, 3, 3], [16, 2, 3], [17, 1, 2]]) P_(ib, x, y + by, ant, s);
  }
  leg(ib, 9, 17 + by, 23 - lift[0], 0, pel, 1, 1, [G.CLAW, 1]);
  leg(ib, 15, 17 + by, 23 - lift[1], 0, pel, 1, 1, [G.CLAW, 0]);
  leg(ib, 11, 17 + by, 23 - lift[1], 0, pel, 2, 1, [G.CLAW, 1]);
  leg(ib, 13, 17 + by, 23 - lift[0], 0, pel, 1, 1, [G.CLAW, 1]);
  return ib;
}

// ---------------------------------------------------------------- hare 12x10
function hare(view, anim, f) {
  const ib = new IB(12, 10);
  const pel = G.PELT, wht = G.PELT2;
  if (anim === 'dead') {
    ib.ellipse(5.5, 7.5, 4, 1.8, C(pel, 2)); formShade(ib, [pel], { top: 1, bottom: -1 });
    P_(ib, 9, 7, pel, 2); P_(ib, 10, 6, pel, 1); P_(ib, 11, 6, pel, 1); P_(ib, 1, 7, wht, 4); P_(ib, 8, 7, G.INK, 1);
    return ib;
  }
  if (view === 'side') {
    let by = 0, bx = 0, stretch = 0;
    if (anim === 'walk') { by = [0, -2, -2, 0][f & 3]; stretch = [0, 1, 0, 0][f & 3]; bx = [0, 0, 1, 0][f & 3]; }
    if (anim === 'idle' && f === 1) by = 0;
    if (anim === 'attack') bx = [0, 1, 0][f];
    if (anim === 'hurt') bx = -1;
    ib.ellipse(5 + bx, 6 + by, 3.6 + stretch, 2.6, C(pel, 2));
    ib.ellipse(8.5 + bx + stretch, 4.5 + by, 2, 1.8, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1 });
    const ex = 8 + bx + stretch, ey = 4 + by;
    const earUp = !(anim === 'idle' && f === 1);
    P_(ib, ex - 1, ey - 2, pel, 3); P_(ib, ex - 1, ey - 3, pel, 3); P_(ib, ex - 2, ey - 4, pel, earUp ? 3 : 2);
    P_(ib, ex, ey - 2, pel, 2); P_(ib, ex, ey - 3, G.NOSE, 4); if (earUp) P_(ib, ex - 1, ey - 4, pel, 2);
    P_(ib, ex + 1, ey, G.EYE, 0); P_(ib, ex + 2, ey + 1, G.NOSE, 4);
    P_(ib, 1 + bx, 5 + by, wht, 4); P_(ib, 1 + bx, 6 + by, wht, 3);
    for (let x = 4; x <= 7; x++) P_(ib, x + bx, 8 + by, wht, 3);
    if (by === 0) { ib.hline(2 + bx, 5 + bx, 9, C(pel, 1)); P_(ib, 9 + bx, 9, pel, 2); P_(ib, 9 + bx, 8, pel, 2); }
    else { P_(ib, 2 + bx, 8 + by + 1, pel, 1); P_(ib, 1 + bx, 8 + by + 1, pel, 1); P_(ib, 10 + bx, 7 + by, pel, 2); }
    return ib;
  }
  const by = anim === 'walk' ? [0, -1, -1, 0][f & 3] : 0;
  ib.ellipse(6, 6.5 + by, 3.5, 2.8, C(pel, 2));
  if (view === 'down') {
    ib.ellipse(6, 5 + by, 2.4, 2, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    for (let y = 0; y <= 2; y++) { P_(ib, 4, y + by, pel, 3); P_(ib, 8, y + by, pel, 2); }
    P_(ib, 4, 1 + by, G.NOSE, 4); P_(ib, 8, 1 + by, G.NOSE, 4);
    P_(ib, 5, 5 + by, G.EYE, 0); P_(ib, 7, 5 + by, G.EYE, 0); P_(ib, 6, 6 + by, G.NOSE, 4);
    P_(ib, 6, 8 + by, wht, 3); P_(ib, 4, 9, pel, 1); P_(ib, 8, 9, pel, 1);
  } else {
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    for (let y = 0; y <= 3; y++) { P_(ib, 4, y + by, pel, 3); P_(ib, 7, y + by, pel, 2); }
    P_(ib, 6, 8 + by, wht, 4); P_(ib, 5, 8 + by, wht, 3);
  }
  return ib;
}

// ---------------------------------------------------------------- crow 12x12
function crow(view, anim, f) {
  const ib = new IB(12, 12);
  const pel = G.PELT, bk = G.PELT2;
  if (anim === 'dead') {
    ib.ellipse(6, 9.5, 3.5, 1.6, C(pel, 2)); formShade(ib, [pel], { top: 1, bottom: -1 });
    P_(ib, 10, 9, bk, 2); P_(ib, 11, 9, bk, 1); P_(ib, 8, 9, G.INK, 1); P_(ib, 5, 7, G.CLAW, 2); P_(ib, 6, 7, G.CLAW, 2);
    return ib;
  }
  const flying = anim === 'fly';
  let by = 0;
  if (anim === 'walk') by = [0, 0, -2, -1][f & 3];
  if (flying) by = -3;
  if (view === 'side') {
    ib.ellipse(5.5, 7 + by, 3.2, 2.2, C(pel, 2));
    const hy = anim === 'idle' && f === 1 ? 1 : anim === 'attack' && f === 1 ? 2 : 0;
    ib.ellipse(8.2, 4.8 + by + hy, 1.9, 1.7, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1 });
    P_(ib, 1, 6 + by, pel, 1); P_(ib, 0, 7 + by, pel, 1); P_(ib, 1, 7 + by, pel, 2);
    P_(ib, 10, 5 + by + hy, bk, 3); P_(ib, 11, 5 + by + hy, bk, 2); P_(ib, 10, 6 + by + hy, bk, 1);
    P_(ib, 9, 4 + by + hy, G.EYE, 4);
    if (flying) {
      const up = f === 0;
      if (up) { ib.poly([[3, 6 + by], [8, 6 + by], [5, 0], [3, 1]], C(pel, 3)); P_(ib, 4, 1, pel, 4); }
      else { ib.poly([[3, 7 + by], [8, 7 + by], [6, 12], [4, 11]], C(pel, 1)); }
    } else {
      for (let x = 3; x <= 6; x++) P_(ib, x, 6 + by, pel, 3);
      P_(ib, 5, 9 + by, bk, 1); P_(ib, 6, 9 + by, bk, 1);
      if (by === 0) { P_(ib, 5, 10, bk, 1); P_(ib, 6, 10, bk, 1); P_(ib, 4, 11, bk, 1); P_(ib, 6, 11, bk, 1); P_(ib, 7, 11, bk, 1); }
    }
    return ib;
  }
  ib.ellipse(6, 7 + by, 2.8, 2.6, C(pel, 2));
  ib.ellipse(6, 4 + by, 2, 1.8, C(pel, 2));
  if (flying) {
    const up = f === 0;
    if (up) { ib.poly([[4, 6 + by], [0, 1 + by + 3], [1, 0], [5, 5 + by]], C(pel, 2)); ib.poly([[8, 6 + by], [12, 4], [11, 0], [7, 5 + by]], C(pel, 2)); }
    else { ib.poly([[4, 6 + by], [0, 10 + by], [1, 11 + by], [5, 8 + by]], C(pel, 2)); ib.poly([[8, 6 + by], [12, 10 + by], [11, 11 + by], [7, 8 + by]], C(pel, 2)); }
  }
  formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
  if (view === 'down') { P_(ib, 6, 5 + by, bk, 3); P_(ib, 6, 6 + by, bk, 1); P_(ib, 5, 4 + by, G.EYE, 4); P_(ib, 7, 4 + by, G.EYE, 4); }
  else { P_(ib, 6, 10 + by, pel, 1); P_(ib, 5, 10 + by, pel, 1); P_(ib, 7, 10 + by, pel, 1); }
  if (!flying && by === 0) { P_(ib, 5, 10, bk, 1); P_(ib, 7, 10, bk, 1); P_(ib, 5, 11, bk, 1); P_(ib, 7, 11, bk, 1); }
  return ib;
}

// ---------------------------------------------------------------- wolf 22x16
function wolf(view, anim, f) {
  const ib = new IB(22, 16);
  const pel = G.PELT, sad = G.PELT2;
  if (anim === 'dead') {
    ib.ellipse(10, 12, 7.5, 2.8, C(pel, 2)); ib.ellipse(17.5, 12, 2.8, 2.2, C(pel, 2)); ib.ellipse(2.5, 12.5, 2.5, 1.5, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1 });
    for (let x = 5; x <= 14; x++) P_(ib, x, 10, sad, 2);
    P_(ib, 17, 11, G.INK, 1); P_(ib, 20, 12, G.NOSE, 1); P_(ib, 16, 9, pel, 3); P_(ib, 17, 9, pel, 2);
    for (const x of [7, 9, 12, 14]) { P_(ib, x, 9, pel, 1); }
    return ib;
  }
  if (view === 'side') {
    let by = 0, bx = 0, hdy = 0, jaw = 0;
    if (anim === 'walk') by = (f & 1) ? -1 : 0;
    if (anim === 'idle') by = 0;
    if (anim === 'attack') { bx = [-1, 2, 1][f]; hdy = [1, 0, 0][f]; jaw = f === 1 ? 1 : 0; }
    if (anim === 'hurt') { bx = -1; hdy = -1; }
    const L = quadLegs(anim, f);
    leg(ib, 15 + bx, 10 + by, 15 - L[1][1], L[1][0], pel, 1, 2, [pel, 1]);
    leg(ib, 5 + bx, 10 + by, 15 - L[3][1], L[3][0], pel, 1, 2, [pel, 1]);
    // tail (sways in idle)
    const tw = anim === 'idle' && f === 1 ? 1 : 0;
    ib.poly([[4 + bx, 6 + by], [1 + bx, 8 + by + tw], [0 + bx, 11 + by + tw], [2 + bx, 11 + by + tw], [5 + bx, 8 + by]], C(pel, 2));
    ib.ellipse(10 + bx, 8 + by, 6.6, 3.4, C(pel, 2));
    ib.ellipse(15.5 + bx, 7.5 + by, 2.6, 3.2, C(pel, 2)); // chest ruff
    const hx = 17 + bx, hy = 4 + by + hdy;
    ib.ellipse(hx, hy + 1.5, 2.6, 2.2, C(pel, 2));
    ib.rect(hx + 1, hy + 2, 4, 2, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, lower: (x, y) => y > 9 + by });
    for (let x = 6; x <= 13; x++) { P_(ib, x + bx, 5 + by, sad, 2); P_(ib, x + bx, 6 + by, sad, x & 1 ? 3 : 2); }
    P_(ib, 1 + bx, 10 + by + tw, sad, 2); P_(ib, 1 + bx, 9 + by + tw, sad, 2);
    // ears, eye, nose, jaw
    P_(ib, hx - 1, hy - 1, pel, 3); P_(ib, hx - 1, hy - 2, pel, 3); P_(ib, hx, hy - 1, sad, 2); P_(ib, hx + 1, hy - 1, pel, 2); P_(ib, hx + 1, hy - 2, pel, 2);
    if (anim === 'hurt') P_(ib, hx + 1, hy + 1, G.INK, 1); else { P_(ib, hx + 1, hy + 1, G.EYE, 1); P_(ib, hx + 2, hy + 1, G.EYE, 0); }
    P_(ib, hx + 5, hy + 2, G.NOSE, 1);
    if (jaw) { P_(ib, hx + 3, hy + 4, G.NOSE, 4); P_(ib, hx + 4, hy + 4, G.INK, 1); P_(ib, hx + 2, hy + 5, pel, 1); P_(ib, hx + 3, hy + 5, pel, 1); P_(ib, hx + 4, hy + 5, G.BONE, 4); }
    else { P_(ib, hx + 2, hy + 4, pel, 1); P_(ib, hx + 3, hy + 4, pel, 1); }
    leg(ib, 16 + bx, 10 + by, 15 - L[0][1], L[0][0], pel, 3, 2, [pel, 2]);
    leg(ib, 6 + bx, 10 + by, 15 - L[2][1], L[2][0], pel, 3, 2, [pel, 2]);
    return ib;
  }
  const down = view === 'down';
  const by = anim === 'walk' && (f & 1) ? -1 : 0;
  const lift = anim === 'walk' ? [(f === 0 ? 1 : 0), (f === 2 ? 1 : 0)] : [0, 0];
  ib.ellipse(11, 8 + by, 5.5, 4.5, C(pel, 2));
  if (down) {
    ib.ellipse(11, 7 + by, 3.4, 3, C(pel, 2));
    ib.rect(10, 9 + by, 3, 2, C(pel, 2));
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    for (const [x, y, s] of [[8, 3, 3], [8, 2, 3], [9, 3, 2], [14, 3, 2], [14, 2, 2], [13, 3, 1]]) P_(ib, x, y + by, pel, s);
    P_(ib, 9, 6 + by, G.EYE, 1); P_(ib, 13, 6 + by, G.EYE, 1); P_(ib, 11, 9 + by, G.NOSE, 1); P_(ib, 11, 10 + by, pel, 1);
    for (let y = 11; y <= 12; y++) for (let x = 9; x <= 13; x++) P_(ib, x, y + by, pel, 4);
  } else {
    formShade(ib, [pel], { top: 1, bottom: -1, left: 1, right: -1 });
    for (let y = 5; y <= 10; y++) { P_(ib, 10, y + by, sad, 2); P_(ib, 11, y + by, sad, 2); P_(ib, 12, y + by, sad, 1); }
    P_(ib, 8, 3 + by, pel, 3); P_(ib, 14, 3 + by, pel, 2);
    const tw = anim === 'idle' && f === 1 ? 1 : 0;
    ib.ellipse(11 + tw, 12 + by, 1.6, 2.2, C(pel, 3)); P_(ib, 11 + tw, 13 + by, sad, 2);
  }
  leg(ib, 7, 12 + by, 15 - lift[0], 0, pel, 2, 2, [pel, 1]);
  leg(ib, 14, 12 + by, 15 - lift[1], 0, pel, 1, 2, [pel, 1]);
  return ib;
}

// ---------------------------------------------------------------- brute ghoul 22x28
function brute(view, anim, f, v) {
  const ib = new IB(22, 28);
  const sk = G.PELT, rag = G.PELT2;
  if (anim === 'dead') {
    ib.ellipse(11, 23, 9, 3.6, C(sk, 2)); ib.ellipse(4, 21.5, 3, 2.6, C(sk, 2));
    formShade(ib, [sk], { top: 1, bottom: -1 });
    for (let x = 8; x <= 15; x++) P_(ib, x, 25, rag, 2);
    P_(ib, 3, 21, G.INK, 1); P_(ib, 5, 21, G.INK, 1); P_(ib, 14, 20, G.RUST, 3); P_(ib, 15, 20, G.RUST, 2);
    return ib;
  }
  const side = view === 'side', down = view === 'down';
  let by = 0, lA = [0, 0], lB = [0, 0];
  if (anim === 'idle') by = f & 1;
  if (anim === 'walk') { by = (f & 1) ? 0 : 1; lA = [[1, 0], [0, 1], [-1, 0], [0, 0]][f & 3]; lB = [[-1, 0], [0, 0], [1, 0], [0, 1]][f & 3]; }
  // arms: hand positions (big fists); attack = overhead double smash
  let hand0 = side ? [10, 22] : [3, 22], hand1 = side ? [14, 22] : [18, 22];
  if (anim === 'walk' && side) { hand1 = [14 + (f === 0 ? -2 : f === 2 ? 2 : 0), 22]; hand0 = [10 - (f === 0 ? -2 : f === 2 ? 2 : 0), 22]; }
  if (anim === 'attack') {
    if (side) hand1 = [[11, 4], [18, 10], [18, 22]][f], hand0 = [[9, 5], [16, 11], [16, 21]][f];
    else { hand0 = [[4, 4], [4, 12], [7, 21]][f]; hand1 = [[17, 4], [17, 12], [14, 21]][f]; }
  }
  if (anim === 'hurt') { by = -1; hand0 = side ? [7, 18] : [1, 17]; hand1 = side ? [12, 18] : [20, 17]; }
  const thickArm = (sx, sy, hx, hy, w, sh) => {
    const n = Math.max(Math.abs(hx - sx), Math.abs(hy - sy)) || 1;
    for (let i = 0; i <= n; i++) { const x = sx + (hx - sx) * i / n, y = sy + (hy - sy) * i / n; ib.ellipse(x, y, w / 2, w / 2, C(sk, sh)); }
    ib.ellipse(hx, hy, w / 2 + 0.8, w / 2 + 0.6, C(sk, sh));
  };
  if (side) {
    thickArm(10, 11 + by, hand0[0], hand0[1], 3, 1); // far arm
    leg(ib, 9, 21, 27 - lB[1], lB[0], sk, 1, 2, [sk, 0]); ib.set(9 + lB[0] + 2, 27 - lB[1], C(sk, 0));
    ib.ellipse(10, 14 + by, 7, 7, C(sk, 2));            // hunched torso
    ib.ellipse(14, 10 + by, 4.5, 4, C(sk, 2));           // shoulder hump
    ib.ellipse(17, 13 + by, 2.6, 2.4, C(sk, 2));         // head low and forward
    formShade(ib, [sk], { top: 1, bottom: -1, lower: (x, y) => y > 17 + by });
    for (let x = 4; x <= 15; x++) for (let y = 19; y <= 21; y++) P_(ib, x, y + by, rag, y === 19 ? 3 : 2);
    for (let x = 4; x <= 15; x += 2) P_(ib, x, 22 + by, rag, 1);
    // spine nubs, rust plate fused to the back
    for (const [x, y] of [[5, 9], [7, 7], [9, 6]]) P_(ib, x, y + by, G.BONE, 3);
    for (let y = 8; y <= 11; y++) for (let x = 9; x <= 12; x++) P_(ib, x, y + by, G.RUST, x === 9 || y === 8 ? 3 : 2);
    P_(ib, 10, 9 + by, G.METAL, 4);
    P_(ib, 18, 12 + by, G.EYE, 3); P_(ib, 19, 12 + by, G.EYE, 4); P_(ib, 18, 14 + by, G.INK, 1); P_(ib, 19, 14 + by, G.BONE, 4);
    leg(ib, 12, 21, 27 - lA[1], lA[0], sk, 2, 3, [sk, 1]);
    thickArm(15, 11 + by, hand1[0], hand1[1], 4, 2);   // near arm
    P_(ib, hand1[0] - 1, hand1[1], G.CLAW, 3); P_(ib, hand1[0] + 1, hand1[1] + 1, G.CLAW, 3);
  } else {
    if (!down) { thickArm(5, 11 + by, hand0[0], hand0[1], 4, 2); thickArm(16, 11 + by, hand1[0], hand1[1], 4, 1); }
    leg(ib, 7, 21, 27 - lA[1], lA[0], sk, 2, 3, [sk, 1]);
    leg(ib, 12, 21, 27 - lB[1], lB[0], sk, 1, 3, [sk, 0]);
    ib.ellipse(11, 14 + by, 7.6, 7, C(sk, 2));
    ib.ellipse(5, 10 + by, 3.6, 3, C(sk, 2)); ib.ellipse(17, 10 + by, 3.6, 3, C(sk, 2));
    if (down) ib.ellipse(11, 11 + by, 3, 2.8, C(sk, 2));
    formShade(ib, [sk], { top: 1, bottom: -1, left: 1, right: -1 });
    for (let x = 5; x <= 16; x++) for (let y = 19; y <= 21; y++) P_(ib, x, y + by, rag, y === 19 ? 3 : 2);
    for (let x = 5; x <= 16; x += 2) P_(ib, x, 22 + by, rag, 1);
    if (down) {
      P_(ib, 10, 10 + by, G.EYE, 4); P_(ib, 12, 10 + by, G.EYE, 4); P_(ib, 10, 11 + by, G.EYE, 3); P_(ib, 12, 11 + by, G.EYE, 3);
      ib.hline(10, 12, 13 + by, C(G.INK, 1)); P_(ib, 11, 13 + by, G.BONE, 4);
      for (let y = 14; y <= 17; y++) P_(ib, 11, y + by, sk, 1);
      P_(ib, 8, 15 + by, sk, 1); P_(ib, 14, 15 + by, sk, 1);
      for (let y = 7; y <= 10; y++) for (let x = 15; x <= 18; x++) P_(ib, x, y + by, G.RUST, x === 15 || y === 7 ? 3 : 2);
      P_(ib, 16, 8 + by, G.METAL, 4);
    } else {
      for (const y of [7, 10, 13, 16]) P_(ib, 11, y + by, G.BONE, 3);
      for (let y = 7; y <= 10; y++) for (let x = 3; x <= 6; x++) P_(ib, x, y + by, G.RUST, x === 3 || y === 7 ? 3 : 2);
    }
    if (down) { thickArm(5, 11 + by, hand0[0], hand0[1], 4, 3); thickArm(16, 11 + by, hand1[0], hand1[1], 4, 2); }
    if (v === 1) { ib.hline(7, 15, 18 + by, C(G.METAL, 2)); for (let x = 7; x <= 15; x += 2) P_(ib, x, 18 + by, G.METAL, 4); }
  }
  return ib;
}

const DRAW = { boar, buck, hare, crow, wolf, ghoul_brute: brute };
const ART = { boar: [20, 16, 10, 15], buck: [24, 24, 12, 23], hare: [12, 10, 6, 9], crow: [12, 12, 6, 11], wolf: [22, 16, 11, 15], ghoul_brute: [22, 28, 11, 27] };

export function draw(mob, dir, anim, frame, variant = 0) {
  const fn = DRAW[mob];
  const [w, , ax, ay] = ART[mob];
  const view = dir === 'left' || dir === 'right' ? 'side' : dir;
  let ib = fn(view, anim, frame | 0, variant | 0);
  ib = finish(ib, dir === 'left');
  return { px: ib.toPx(lutFor(mob, variant | 0)), ax: dir === 'left' ? w - 1 - ax : ax, ay };
}
