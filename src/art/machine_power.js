// Power machines (machines art agent): burner generator, solar panel, wind turbine, battery bank,
// power pole, power tower. Anchor (0, top) = footprint top-left.
import { Px } from './core.js';
import { C, M, put, fill, hl, vl, box, layer, cylV, ell, tline, lamp, stripes, shadowRect, shadowEll, withA } from './machine_kit.js';

// Wire attach points in sprite px (engine draws cables between these). main = primary point.
export const WIRE = {
  power_pole: { main: [8, 1], left: [2, 3], right: [13, 3] },
  power_tower: { main: [8, 1], left: [1, 10], right: [14, 10] },
};

// ------------------------------------------------------------------ burner generator 32x46 (top 14)
let genBase = null;
function buildGen() {
  const p = new Px(32, 46);
  shadowRect(p, 31, 18, 1, 28);
  // exhaust stack (back-right) with muffler
  layer(p, (l) => cylV(l, 24, 2, 5, 20, 2, M.iron), [24, 2, 5, 20]);
  box(p, 23, 0, 7, 2, 2, M.iron);
  layer(p, (l) => cylV(l, 23, 9, 7, 7, 2, M.dsteel), [23, 9, 7, 7]);
  // skid + engine block
  box(p, 1, 35, 30, 3, 11, M.iron);
  box(p, 7, 15, 20, 8, 15, M.red);
  for (let x = 9; x < 25; x += 3) vl(p, x, 24, 27, C.red1);
  // firebox door
  fill(p, 15, 28, 10, 8, C.ink1); fill(p, 16, 29, 8, 6, C.stn0);
  // control box with lightning sign (front-right of the skid)
  fill(p, 24, 38, 6, 6, C.ink1); fill(p, 25, 39, 4, 4, C.ink2);
  put(p, 27, 39, C.amb3); put(p, 26, 40, C.amb3); put(p, 27, 40, C.amb3); put(p, 27, 41, C.amb3); put(p, 26, 42, C.amb3);
  stripes(p, 2, 43, 20, 2, C.amb3, C.ink1, 6);
  return p;
}
export function burnerGenerator(f) {
  if (!genBase) genBase = buildGen();
  const p = genBase.clone();
  // two cylinders with valve caps (alternate 1px when running)
  const off = [0, -1, 0, 1][f];
  for (const [x, o] of [[10, off], [18, -off]]) {
    layer(p, (l) => cylV(l, x, 6, 6, 13, 3, M.dsteel), [x, 6, 6, 13]);
    box(p, x, 3 + o, 6, 2, 2, M.steel);
  }
  // firebox glow
  if (f) { fill(p, 16, 29, 8, 6, C.amb1); for (let y = 30; y < 35; y += 2) hl(p, 16, 23, y, f === 2 ? C.amb3 : C.amb2); }
  else for (let y = 30; y < 35; y += 2) hl(p, 16, 23, y, C.ink1);
  // flywheel (front-left), 4 spokes, 22.5 deg per frame
  layer(p, (l) => {
    ell(l, 6.5, 30.5, 6, 6, C.stn1); ell(l, 6.5, 30.5, 4.6, 4.6, C.ink2);
    const a0 = (f * Math.PI) / 8;
    for (let k = 0; k < 4; k++) { const a = a0 + (k * Math.PI) / 2; tline(l, 6.5 + Math.cos(a) * 1.2, 30.5 + Math.sin(a) * 1.2, 6.5 + Math.cos(a) * 4.4, 30.5 + Math.sin(a) * 4.4, C.stn2); }
    ell(l, 6.5, 30.5, 1.4, 1.4, C.stn3);
    for (let y = 24; y < 37; y++) for (let x = 0; x < 13; x++) { const d = Math.hypot(x + 0.5 - 6.5, y + 0.5 - 30.5); if (d > 4.6 && d <= 6 && (x + 0.5 - 6.5) + (y + 0.5 - 30.5) < -2) put(l, x, y, C.stn3); }
  }, [0, 24, 13, 13]);
  lamp(p, 26, 37, f ? 2 : 1, f ? M.green : M.amber, 1, false);
  return p;
}

// ------------------------------------------------------------------ solar panel 32x38 (top 6)
export function solarPanel() {
  const p = new Px(32, 38);
  shadowRect(p, 3, 29, 28, 8, withA(C.ink1, 0.3));
  // legs
  for (const x of [5, 25]) { fill(p, x, 27, 2, 9, C.stn2); vl(p, x + 1, 27, 35, C.stn1); put(p, x - 1, 36, C.ink1); hl(p, x - 1, x + 2, 36, C.ink1); }
  // panel frame + cells
  fill(p, 1, 2, 30, 26, C.ink1);
  fill(p, 2, 3, 28, 23, C.stn2); hl(p, 2, 29, 3, C.stn4);
  fill(p, 2, 26, 28, 1, C.stn1);
  for (let y = 4; y < 25; y++) for (let x = 3; x < 29; x++) {
    const cx = (x - 3) % 13, cy = (y - 4) % 7;
    if (cx === 12 || cy === 6) continue;
    const s = (x - 3) * 0.55 + (y - 4);
    let c = C.blu1;
    if (cy === 0 || cx === 0) c = C.blu2;
    if ((x & 1) === 0 && cy > 0 && cx > 0) c = cy % 2 ? C.blu1 : C.blu0;
    if (s > 8 && s < 12.5) c = cy === 0 || cx === 0 ? C.blu3 : C.blu2;
    if (s > 9.5 && s < 11) c = C.blu3;
    if (cx === 6 && cy === 3) c = C.tech2;
    put(p, x, y, c);
  }
  put(p, 4, 5, C.blu4); put(p, 5, 5, C.blu3);
  // junction box + cable
  box(p, 21, 29, 6, 2, 4, M.dsteel);
  put(p, 24, 31, C.amb3);
  tline(p, 26, 34, 30, 36, C.ink1);
  return p;
}

// ------------------------------------------------------------------ wind turbine 16x56 (top 40)
let windBase = null;
function buildWind() {
  const p = new Px(16, 56);
  shadowEll(p, 9, 53.5, 7, 2);
  box(p, 3, 47, 10, 3, 6, M.stone);
  // tapered mast
  layer(p, (l) => {
    for (let y = 11; y < 49; y++) {
      const w = y < 24 ? 2 : y < 38 ? 3 : 4, x0 = 8 - (w >> 1);
      for (let i = 0; i < w; i++) put(l, x0 + i, y, i === 0 ? C.stn3 : i === w - 1 ? C.stn1 : C.stn2);
      if (y % 9 === 0) hl(l, x0, x0 + w - 1, y, C.stn1);
    }
  }, [5, 11, 6, 38]);
  // nacelle
  box(p, 5, 5, 7, 3, 5, M.dsteel);
  return p;
}
export function windTurbine(f) {
  if (!windBase) windBase = buildWind();
  const p = windBase.clone();
  layer(p, (l) => {
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (f * Math.PI) / 6 + (k * 2 * Math.PI) / 3, ux = Math.cos(a), uy = Math.sin(a);
      for (let t = 1.2; t <= 7; t += 0.35) {
        const x = 8 + ux * t, y = 8.5 + uy * t;
        put(l, Math.floor(x), Math.floor(y), t > 5.6 ? C.red2 : C.con4);
        if (t < 4.2) put(l, Math.floor(x - uy * 0.9), Math.floor(y + ux * 0.9), t > 5.6 ? C.red1 : C.con3);
      }
    }
    fill(l, 7, 7, 2, 3, C.stn2); put(l, 7, 7, C.stn4);
  }, [0, 0, 16, 17]);
  return p;
}

// ------------------------------------------------------------------ battery bank 32x28 (top 12)
// level = lit charge bars 0..5 (frame 0 sprite uses 3).
export function batteryBank(level = 3) {
  const p = new Px(32, 28);
  shadowRect(p, 31, 5, 1, 23);
  box(p, 1, 3, 30, 8, 17, M.dsteel);
  stripes(p, 2, 24, 28, 2, C.amb3, C.ink1, 6);
  for (const x0 of [3, 10, 17]) {
    fill(p, x0, 12, 6, 11, C.ink1); fill(p, x0 + 1, 13, 4, 9, C.grn2);
    vl(p, x0 + 1, 13, 21, C.grn3); vl(p, x0 + 4, 13, 21, C.grn1);
    hl(p, x0 + 2, x0 + 3, 16, C.grn4); put(p, x0 + 2, 15, C.grn4); put(p, x0 + 2, 17, C.grn4); // '+' mark
    // terminals on the top face
    put(p, x0 + 1, 6, C.amb2); put(p, x0 + 4, 6, C.stn3); put(p, x0 + 1, 7, C.amb1); put(p, x0 + 4, 7, C.stn1);
  }
  tline(p, 8, 6, 10, 6, C.ink1); tline(p, 15, 6, 17, 6, C.ink1); tline(p, 22, 6, 27, 8, C.ink1);
  // charge meter (5 bars, bottom-up)
  fill(p, 24, 12, 6, 11, C.ink1);
  for (let i = 0; i < 5; i++) {
    const y = 20 - i * 2, lit = i < level;
    hl(p, 25, 28, y, lit ? (level <= 1 ? C.amb3 : C.grn4) : C.ink2);
    if (lit) put(p, 25, y, level <= 1 ? C.amb4 : C.grn5);
  }
  return p;
}

// ------------------------------------------------------------------ power pole 16x44 (top 28)
export function powerPole() {
  const p = new Px(16, 44);
  shadowEll(p, 9.5, 42.5, 5, 1.6);
  layer(p, (l) => {
    fill(l, 7, 2, 3, 41, C.wood2); vl(l, 7, 2, 42, C.wood3); vl(l, 9, 2, 42, C.wood1);
    for (const y of [11, 19, 27, 35]) put(l, 8, y, C.wood1);
    hl(l, 1, 14, 6, C.wood3); hl(l, 1, 14, 7, C.wood1); put(l, 1, 6, C.wood2);
    tline(l, 7, 13, 4, 8, C.wood1); tline(l, 9, 13, 12, 8, C.wood1);
    // insulators (ceramic)
    for (const [x, y] of [[2, 3], [13, 3]]) { put(l, x, y, C.con4); put(l, x, y + 1, C.stn3); put(l, x, y + 2, C.con4); }
    put(l, 8, 0, C.con4); put(l, 8, 1, C.stn3);
  }, [0, 0, 16, 44]);
  fill(p, 5, 41, 7, 2, C.dirt2); hl(p, 6, 10, 41, C.dirt3); put(p, 8, 41, C.wood1);
  return p;
}

// ------------------------------------------------------------------ power tower 16x60 (top 44)
export function powerTower() {
  const p = new Px(16, 60);
  shadowEll(p, 8.5, 58, 7.5, 2);
  const lx = (y) => 1 + ((58 - y) / 51) * 4, rx = (y) => 14 - ((58 - y) / 51) * 4;
  // lattice: legs, struts, X braces
  for (let y = 7; y <= 58; y++) { put(p, Math.round(lx(y)), y, C.stn2); put(p, Math.round(lx(y)) - 1, y, C.ink1); put(p, Math.round(rx(y)), y, C.stn1); put(p, Math.round(rx(y)) + 1, y, C.ink1); }
  const struts = [55, 46, 37, 28, 19, 11];
  for (let i = 0; i < struts.length; i++) {
    const y = struts[i];
    hl(p, Math.round(lx(y)) + 1, Math.round(rx(y)) - 1, y, C.stn1);
    if (i + 1 < struts.length) {
      const y2 = struts[i + 1];
      tline(p, Math.round(lx(y)) + 1, y - 1, Math.round(rx(y2)) - 1, y2 + 1, C.stn0);
      tline(p, Math.round(rx(y)) - 1, y - 1, Math.round(lx(y2)) + 1, y2 + 1, C.stn0);
    }
  }
  // crossarm + peak
  fill(p, 0, 5, 16, 2, C.ink1); hl(p, 1, 14, 5, C.stn3); hl(p, 1, 14, 6, C.stn1);
  tline(p, 5, 4, 8, 0, C.stn2); tline(p, 10, 4, 8, 0, C.stn1); put(p, 8, 0, C.stn3);
  // insulator strings + aviation light
  for (const x of [1, 14]) { put(p, x, 7, C.con4); put(p, x, 8, C.stn3); put(p, x, 9, C.con4); put(p, x, 10, C.stn2); }
  put(p, 8, 2, C.red3);
  // concrete footings
  for (const x of [0, 12]) { fill(p, x, 56, 4, 3, C.con2); hl(p, x, x + 3, 56, C.con4); hl(p, x, x + 3, 59, C.ink1); }
  return p;
}
