// Production machines (machines art agent). Each export: (rot, frame) -> Px (or (frame) for fixed ones).
// Sprite = w*16 x (h*16 + top), anchor (0, top). frame 0 = idle; frames 0..n-1 loop when working.
import { Px, rand } from './core.js';
import { C, M, put, fill, hl, vl, frame, box, layer, cylV, cylH, ell, tline, lamp, stripes, vents, shadowRect, darken, withA, gear } from './machine_kit.js';

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// ------------------------------------------------------------------ shared bits
function stoneWall(p, x0, y0, w, h, seed, pal) {
  const r = rand(seed);
  for (let cy = 0; cy < h; cy += 5) {
    let x = x0 - ((cy / 5) % 2 ? 3 : 0);
    while (x < x0 + w) {
      const bw = 5 + Math.floor(r() * 4), dark = r() < 0.25;
      for (let j = 0; j < 5; j++) for (let i = 0; i < bw; i++) {
        const X = x + i, Y = y0 + cy + j;
        if (X < x0 || X >= x0 + w || Y >= y0 + h) continue;
        let c = dark ? pal.d : pal.m;
        if (j === 4 || i === bw - 1) c = pal.mo;
        else if (j === 0 && i < bw - 2) c = pal.h;
        put(p, X, Y, c);
      }
      x += bw;
    }
  }
}
// Calm flames bottom-aligned at row yb in columns x0..x0+w-1 (phase f 1..3).
function fire(p, x0, yb, w, hmax, f) {
  for (let i = 0; i < w; i++) {
    const t = w > 1 ? i / (w - 1) : 0.5;
    const env = 0.35 + 0.65 * Math.sin(t * Math.PI);
    const wob = 0.7 + 0.3 * Math.sin(i * 1.9 + f * 2.1);
    const h = Math.max(1, Math.round(hmax * env * wob));
    for (let j = 0; j < h; j++) {
      const k = j / h;
      put(p, x0 + i, yb - j, k < 0.3 ? C.amb4 : k < 0.6 ? C.amb3 : k < 0.85 ? C.amb2 : C.rust3);
    }
  }
}
// Soft warm/cold light spill: alpha tint over existing opaque pixels inside an ellipse.
function spill(p, cx, cy, rx, ry, c, a) {
  const v = withA(c, a);
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1 && p.opaque(x, y) && p.get(x, y) !== C.ink1) p.set(x, y, v);
  }
}
const rivets = (p, pts, c = C.stn3) => { for (const [x, y] of pts) put(p, x, y, c); };
// Output chute for 2x2 rotating machines. body: {x0,x1,top,front,bottom} rows/cols of the body box.
function chute(p, rot, b, m, H) {
  const inside = (x, y, w, h) => { fill(p, x, y, w, h, C.ink2); hl(p, x, x + w - 1, y, C.ink1); };
  if (rot === 0) { box(p, 27, b.cy - 4, 5, 4, 6, m); inside(28, b.cy - 3, 3, 2); }
  else if (rot === 2) { box(p, 0, b.cy - 4, 5, 4, 6, m); inside(1, b.cy - 3, 3, 2); }
  else if (rot === 1) { box(p, 10, H - 8, 12, 3, 5, m); inside(11, H - 7, 10, 2); }
  else { box(p, b.backX, b.backY, 11, 4, 4, m); inside(b.backX + 1, b.backY + 1, 9, 2); }
}

// ------------------------------------------------------------------ stone smelter 32x44 (top 12)
const SMELT_PAL = { m: C.con2, h: C.con3, d: C.dead2, mo: C.dirt1 };
let smelterBase = null;
function buildSmelter() {
  const p = new Px(32, 44);
  shadowRect(p, 31, 14, 1, 30);
  // chimney (brick) behind the slab
  box(p, 21, 0, 8, 3, 18, M.brick);
  fill(p, 22, 1, 6, 2, C.ink1); hl(p, 22, 27, 1, C.ink2);
  for (let y = 3; y < 20; y++) for (let x = 22; x < 28; x++) {
    const course = Math.floor((y - 3) / 3), off = course % 2 ? 2 : 0;
    let c = (y - 3) % 3 === 2 ? C.rust1 : (x + off) % 4 === 3 ? C.rust1 : (x + off) % 4 === 0 ? C.rust3 : C.rust2;
    if (x === 27) c = (y - 3) % 3 === 2 ? C.rust0 : C.rust1;
    put(p, x, y, c);
  }
  // body
  box(p, 1, 12, 30, 11, 21, M.stone, { topC: C.con3 });
  fill(p, 21, 13, 8, 8, C.con3); // re-cover chimney base area of the slab
  box(p, 20, 11, 10, 1, 1, M.stone);
  hl(p, 2, 29, 13, C.con4); vl(p, 2, 13, 21, C.con4); hl(p, 2, 29, 22, C.con4);
  hl(p, 3, 28, 17, C.con2); vl(p, 11, 13, 16, C.con2); vl(p, 19, 18, 21, C.con2);
  stoneWall(p, 2, 23, 28, 20, 7, SMELT_PAL);
  vl(p, 29, 23, 41, C.con1); hl(p, 2, 29, 42, C.con1);
  // chimney redrawn over the slab (stands on its back-right)
  box(p, 21, 0, 8, 3, 18, M.brick, { noHi: false });
  fill(p, 22, 1, 6, 2, C.ink1); hl(p, 22, 27, 1, C.ink2);
  for (let y = 3; y < 17; y++) for (let x = 22; x < 28; x++) {
    const course = Math.floor((y - 3) / 3), off = course % 2 ? 2 : 0;
    let c = (y - 3) % 3 === 2 ? C.rust1 : (x + off) % 4 === 3 ? C.rust1 : (x + off) % 4 === 0 ? C.rust3 : C.rust2;
    if (x === 27) c = C.rust1;
    put(p, x, y, c);
  }
  hl(p, 21, 28, 17, C.ink1);
  // iron charging hopper (back-left) with ore inside
  box(p, 4, 8, 12, 5, 6, M.rust);
  fill(p, 5, 9, 10, 3, C.ink2);
  rivets(p, [[6, 10], [8, 11], [10, 10], [12, 11], [9, 9]], C.rust3);
  rivets(p, [[7, 11], [11, 9], [13, 10]], C.stn2);
  rivets(p, [[5, 14], [14, 14]], C.rust4);
  // firebox arch
  for (let y = 27; y < 43; y++) for (let x = 8; x < 24; x++) {
    const dx = x + 0.5 - 16, dy = y + 0.5 - 33;
    const inR = (r) => (dy >= 0 ? Math.abs(dx) < r : Math.hypot(dx, dy) < r);
    if (inR(4.2)) put(p, x, y, C.ink1);
    else if (inR(6.4)) {
      const ang = Math.atan2(dy, dx), seg = Math.floor((ang + Math.PI) / 0.45);
      let c = dy >= 0 ? (Math.abs(dx) > 5.2 ? C.rust1 : C.rust2) : seg % 2 ? C.rust2 : C.rust3;
      if (dx + dy < -6) c = C.rust3;
      if (dy > 0 && Math.floor(y) % 3 === 0) c = C.rust1;
      put(p, x, y, c);
    }
  }
  hl(p, 12, 19, 41, C.stn0); for (let x = 12; x < 20; x += 2) put(p, x, 40, C.stn1); // grate
  // output shelf with an ingot
  box(p, 24, 35, 6, 2, 3, M.iron);
  fill(p, 25, 35, 3, 1, C.sand3); put(p, 25, 35, C.sand4);
  // moss + soot
  rivets(p, [[2, 41], [3, 41], [2, 40], [4, 42], [28, 42], [27, 42]], C.grn2);
  rivets(p, [[3, 42], [2, 39]], C.grn3);
  darken(p, 22, 0, 6, 3);
  return p;
}
export function smelter(f) {
  if (!smelterBase) smelterBase = buildSmelter();
  const p = smelterBase.clone();
  if (!f) { rivets(p, [[13, 39], [16, 39], [18, 39]], C.rust1); return p; }
  spill(p, 16, 34, 11, 9, C.amb3, f === 2 ? 0.22 : 0.15);
  fill(p, 12, 30, 8, 11, C.rust0);
  for (let y = 29; y < 41; y++) for (let x = 12; x < 20; x++) { const dx = x + 0.5 - 16, dy = y + 0.5 - 33; if (dy < 0 && Math.hypot(dx, dy) >= 4.2) continue; put(p, x, y, C.amb0); }
  fire(p, 12, 39, 8, [0, 6, 8, 7][f], f);
  hl(p, 12, 19, 40, C.amb2); for (let x = 12; x < 20; x += 2) put(p, x, 40, C.amb1);
  fill(p, 23, 1, 4, 1, f === 2 ? C.amb1 : C.amb0); // chimney glow
  return p;
}

// ------------------------------------------------------------------ arc smelter 32x46 (top 14)
let esBase = null;
function buildESmelter() {
  const p = new Px(32, 46);
  shadowRect(p, 31, 26, 1, 20);
  // gantry posts + beam
  box(p, 3, 2, 3, 1, 26, M.iron); box(p, 26, 2, 3, 1, 26, M.iron);
  box(p, 3, 1, 26, 3, 2, M.iron);
  // cabinet
  box(p, 1, 24, 30, 8, 22, M.steel);
  stripes(p, 2, 41, 28, 3, C.amb3, C.ink1, 6);
  // viewing slit + control panel
  fill(p, 5, 33, 16, 6, C.ink1); fill(p, 6, 34, 14, 4, C.stn0);
  fill(p, 22, 33, 7, 7, C.ink1); fill(p, 23, 34, 5, 5, C.stn0);
  rivets(p, [[3, 33], [3, 39], [29, 39]], C.stn4);
  vents(p, 6, 40 - 0, 0, 0, M.steel);
  // crucible
  layer(p, (l) => cylV(l, 7, 10, 18, 20, 8, M.iron, { capC: C.stn2 }), [7, 10, 18, 20]);
  hl(p, 8, 23, 20, C.rust2); hl(p, 8, 23, 21, C.rust1); hl(p, 8, 23, 25, C.rust2);
  ell(p, 16, 14, 7, 2.6, C.ink1);
  ell(p, 16, 14.4, 6, 1.8, C.stn0);
  // cables from clamps
  tline(p, 12, 3, 4, 6, C.ink2); tline(p, 20, 3, 27, 6, C.ink2);
  return p;
}
export function electricSmelter(f) {
  if (!esBase) esBase = buildESmelter();
  const p = esBase.clone();
  // melt
  if (f) { ell(p, 16, 14.4, 6, 1.8, C.amb2); ell(p, 15.5, 14.2, 4, 1.2, C.amb3); hl(p, 13, 16, 14, C.amb4); }
  else { put(p, 13, 14, C.rust1); put(p, 18, 15, C.rust1); }
  // electrodes (3 graphite rods with copper clamps)
  for (const x of [11, 15, 19]) {
    fill(p, x - 1, 3, 4, 2, C.ink1); hl(p, x, x + 1, 3, C.rust3); hl(p, x, x + 1, 4, C.rust2);
    vl(p, x - 1, 5, 13, C.ink1); vl(p, x + 2, 5, 13, C.ink1);
    vl(p, x, 5, 13, C.stn1); vl(p, x + 1, 5, 13, C.stn0);
  }
  // arcs + window glow
  if (f) {
    const lit = [[11, 15], [11, 15, 19], [15, 19]][f - 1];
    for (const x of lit) { put(p, x, 13, C.tech4); put(p, x + 1, 13, C.tech4); p.set(x - 1, 13, withA(C.tech3, 0.6)); p.set(x + 2, 13, withA(C.tech3, 0.6)); p.set(x, 12, withA(C.tech4, 0.5)); }
    fill(p, 6, 34, 14, 4, C.tech2); hl(p, 6, 19, 35, C.tech3); hl(p, 7 + f * 3, 10 + f * 3, 36, C.tech4);
    spill(p, 16, 13, 10, 5, C.tech3, 0.18);
  }
  lamp(p, 24, 35, f ? 2 : 1, M.tech, 1, false); lamp(p, 26, 35, 1, M.amber, 1, false); lamp(p, 24, 37, f ? 2 : 0, M.green, 1, false);
  return p;
}

// ------------------------------------------------------------------ drills (2x2, rotating)
// Burner drill 32x44 (top 12): rusty frame, chimney, big gear on top, auger window, chute.
export function burnerDrill(rot, f) {
  const p = new Px(32, 44);
  shadowRect(p, 29, 18, 2, 26);
  const B = { cy: 30, backX: 11, backY: 9 };
  if (rot === 3) chute(p, rot, B, M.rust, 44);
  // chimney stack (back-left) with rain cap
  layer(p, (l) => cylV(l, 5, 2, 5, 19, 2, M.iron), [5, 2, 5, 19]);
  box(p, 4, 0, 7, 2, 2, M.iron);
  // body
  box(p, 3, 16, 26, 11, 28, M.dsteel);
  // rust plates on the front
  for (const x0 of [5, 19]) {
    fill(p, x0, 29, 8, 11, C.rust1); hl(p, x0, x0 + 7, 29, C.rust2); vl(p, x0, 29, 39, C.rust2);
    rivets(p, [[x0 + 1, 30], [x0 + 6, 30], [x0 + 1, 38], [x0 + 6, 38]], C.rust3);
  }
  rivets(p, [[7, 33], [24, 35], [21, 32]], C.rust0);
  // firebox door on the left plate
  fill(p, 6, 32, 6, 5, C.ink1); fill(p, 7, 33, 4, 3, f ? C.amb2 : C.ink2);
  if (f) { hl(p, 7, 10, 34, f === 2 ? C.amb4 : C.amb3); put(p, 8, 33, C.amb3); }
  hl(p, 6, 11, 34, C.ink1);
  // auger window (spinning screw)
  const ay0 = rot === 1 ? 29 : 30, ay1 = rot === 1 ? 35 : 41;
  fill(p, 13, ay0, 6, ay1 - ay0 + 2, C.ink1);
  for (let y = ay0 + 1; y <= ay1; y++) for (let x = 14; x < 18; x++) {
    const ph = ((y + x * 0.5 + f) % 4 + 4) % 4;
    put(p, x, y, ph < 1 ? C.stn3 : ph < 2 ? C.stn2 : C.stn1);
  }
  // gear on top (rotates 9 deg per frame; 10 teeth)
  layer(p, (l) => gear(l, 18, 21.5, 8, 10, (f * Math.PI) / 20, M.steel, { sy: 0.5, hub: 1.8 }), [9, 16, 18, 11]);
  put(p, 18, 21, C.amb2); put(p, 17, 21, C.amb1);
  if (rot !== 3) chute(p, rot, B, M.rust, 44);
  return p;
}
// Electric drill 32x46 (top 14): blue body, motor with spinning fan (offset left), cable, cyan lights.
export function electricDrill(rot, f) {
  const p = new Px(32, 46);
  shadowRect(p, 29, 24, 2, 22);
  const B = { cy: 36, backX: 16, backY: 15 };
  if (rot === 3) chute(p, rot, B, M.dsteel, 46);
  box(p, 3, 22, 26, 9, 24, M.blue);
  stripes(p, 4, 42, 24, 2, C.amb3, C.ink1, 6);
  // front: auger window, light bar, vents
  const ay0 = rot === 1 ? 32 : 33, ay1 = rot === 1 ? 36 : 41;
  fill(p, 13, ay0, 6, ay1 - ay0 + 2, C.ink1);
  for (let y = ay0 + 1; y <= ay1; y++) for (let x = 14; x < 18; x++) {
    const ph = ((y + x * 0.5 + f) % 4 + 4) % 4;
    put(p, x, y, ph < 1 ? C.stn4 : ph < 2 ? C.stn3 : C.stn1);
  }
  fill(p, 5, 33, 6, 3, C.ink1); hl(p, 6, 9, 34, f ? C.tech3 : C.tech0); if (f) put(p, 5 + f * 1 + 1, 34, C.tech4);
  for (let y = 33; y < 40; y += 2) hl(p, 21, 26, y, C.blu1);
  rivets(p, [[4, 32], [27, 32], [4, 40]], C.blu3);
  // cable reel / junction box on the right of the top
  box(p, 19, 23, 8, 3, 4, M.dsteel);
  lamp(p, 24, 24, f ? 2 : 1, M.tech, 1, false);
  tline(p, 20, 28, 15, 27, C.ink1);
  // motor (cylinder with cooling fins) + fan
  layer(p, (l) => {
    cylV(l, 5, 4, 12, 25, 6, M.steel);
    for (let y = 12; y < 27; y += 2) for (let x = 5; x < 17; x++) if (l.opaque(x, y)) put(l, x, y, x < 8 ? C.stn2 : x < 13 ? C.stn1 : C.stn0);
  }, [5, 4, 12, 25]);
  ell(p, 11, 7, 4.6, 2.2, C.ink2);
  const a0 = (f * Math.PI) / 8;
  for (let k = 0; k < 4; k++) {
    const a = a0 + (k * Math.PI) / 2;
    for (let t = 0.6; t < 4.2; t += 0.5) put(p, Math.round(11 + Math.cos(a) * t - 0.5), Math.round(7 + Math.sin(a) * t * 0.48 - 0.5), C.stn3);
  }
  put(p, 10, 6, C.stn4); put(p, 10, 7, C.ink1);
  if (rot !== 3) chute(p, rot, B, M.dsteel, 46);
  return p;
}

// ------------------------------------------------------------------ pumpjack 32x54 (top 22), 6 frames
export function pumpjack(rot, f) {
  const p = new Px(32, 54);
  const flip = rot === 2 || rot === 3;
  const X = (x) => (flip ? 31 - x : x);
  const bx = (x, w) => (flip ? 32 - x - w : x);
  shadowRect(p, flip ? 0 : 31, 22, 1, 31);
  // concrete slab
  box(p, 1, 19, 30, 32, 3, M.warm, { topC: C.con2 });
  frame(p, 3, 22, 26, 27, C.con1);
  stripes(p, 2, 51, 28, 1, C.amb2, C.con0, 8);
  for (const [x, y] of [[6, 26], [7, 27], [8, 27], [20, 46], [21, 47], [25, 29]]) put(p, X(x), y, C.con1);
  fill(p, bx(22, 7), 45, 7, 3, withA(C.ink1, 0.3)); // oil stain
  // gearbox + crank (back, head-right coords)
  box(p, bx(3, 11), 26, 11, 7, 10, M.iron);
  const th = 0.2 * Math.sin((2 * Math.PI * f) / 6), ph = (2 * Math.PI * f) / 6;
  const cx = 8.5, cy = 34, pin = [cx + 3 * Math.cos(ph), cy + 3 * Math.sin(ph)];
  // counterweight on the crank arm
  layer(p, (l) => {
    const wx = cx + 5 * Math.cos(ph + Math.PI), wy = cy + 5 * Math.sin(ph + Math.PI);
    tline(l, X(Math.round(cx)), Math.round(cy), X(Math.round(wx)), Math.round(wy), C.red1, 2);
    ell(l, X(Math.round(wx)) + 0.5, Math.round(wy) + 0.5, 3.2, 3.2, C.red2);
    put(l, X(Math.round(wx)) - (flip ? -1 : 1), Math.round(wy) - 1, C.red3);
    ell(l, X(Math.round(cx)) + 0.5, Math.round(cy) + 0.5, 1.6, 1.6, C.stn2);
  }, [0, 24, 32, 20]);
  // samson post (A-frame)
  const P = [16, 13];
  layer(p, (l) => {
    tline(l, X(11), 44, X(P[0] - 1), P[1] + 1, C.stn1, 2);
    tline(l, X(20), 44, X(P[0] + 1), P[1] + 1, C.stn0, 2);
    hl(l, X(13), X(18), 32, C.stn1);
  }, [6, 10, 20, 36]);
  // walking beam (olive) + horse head
  const L = 12.5, ux = Math.cos(th), uy = -Math.sin(th);
  const hx = P[0] + L * ux, hy = P[1] + L * uy, tx = P[0] - L * ux, ty = P[1] - L * uy;
  layer(p, (l) => {
    // pitman arm crank pin -> tail of the beam
    tline(l, X(Math.round(pin[0])), Math.round(pin[1]), X(Math.round(tx)), Math.round(ty) + 1, C.stn2, 1);
    tline(l, X(Math.round(tx)), Math.round(ty), X(Math.round(hx)), Math.round(hy), C.sand2, 3);
    tline(l, X(Math.round(tx)), Math.round(ty), X(Math.round(hx)), Math.round(hy), C.sand3, 1);
    // horse head: arc plate centred on the pivot (keeps the rod vertical)
    for (let y = 0; y < 30; y++) for (let x = 14; x < 32; x++) {
      const dx = x + 0.5 - P[0], dy = y + 0.5 - P[1], r = Math.hypot(dx, dy), al = Math.atan2(dy, dx) + th;
      if (r < L - 0.6 || r > L + 2.6 || al < -0.1 || al > 0.62) continue;
      put(l, X(x), y, r > L + 1.6 ? C.sand1 : al < 0.02 ? C.sand4 : r < L + 0.4 ? C.sand3 : C.sand2);
    }
    ell(l, X(P[0]) + 0.5, P[1] + 0.5, 1.6, 1.6, C.stn3);
  }, [0, 0, 32, 30]);
  // polished rod + wellhead
  const rodX = Math.round(P[0] + (L + 1) * Math.cos(0.62 - th) - 0.5), rodTop = Math.round(P[1] + (L + 1) * Math.sin(0.62 - th));
  vl(p, X(rodX), rodTop, 41, C.stn3); vl(p, X(rodX) + (flip ? -1 : 1), rodTop, 41, C.ink1);
  box(p, bx(23, 8), 38, 8, 3, 7, M.iron);
  put(p, X(26), 40, C.red3); put(p, X(27), 40, C.red2); put(p, X(25), 40, C.red2);
  // output pipe toward the facing edge
  const pc = M.rust;
  if (rot === 0 || rot === 2) { box(p, bx(29, 3), 42, 3, 2, 3, pc); }
  else if (rot === 1) { box(p, bx(25, 3), 45, 3, 1, 9, pc); }
  else { box(p, bx(25, 3), 20, 3, 18, 2, pc); }
  return p;
}

// ------------------------------------------------------------------ fabricators
// Recipe screen: engine may draw the recipe item mini (8x8) at sprite (6,31) [fab] / (6,34) [mk2].
let fabBase = null;
function buildFab() {
  const p = new Px(32, 46);
  shadowRect(p, 31, 20, 1, 26);
  // gantry posts + rail
  box(p, 2, 3, 3, 1, 19, M.iron); box(p, 27, 3, 3, 1, 19, M.iron);
  box(p, 2, 2, 28, 3, 2, M.olive);
  hl(p, 3, 28, 3, C.dry4);
  // body
  box(p, 1, 18, 30, 10, 28, M.warm);
  fill(p, 5, 20, 22, 6, C.ink1); fill(p, 6, 21, 20, 4, C.ink2); // work bed
  for (let x = 7; x < 26; x += 3) put(p, x, 22, C.stn0);
  // front panels: olive salvage plates + screen + vents + lamps
  fill(p, 2, 29, 15, 13, C.dry1); hl(p, 2, 16, 29, C.dry2); vl(p, 2, 29, 41, C.dry2);
  fill(p, 4, 29, 12, 12, C.ink1); fill(p, 5, 30, 10, 10, C.tech0); // screen
  for (let y = 30; y < 36; y += 2) hl(p, 19, 28, y, C.con1);
  rivets(p, [[18, 29], [29, 29], [18, 40], [29, 40], [3, 30], [16, 41]], C.con4);
  stripes(p, 2, 42, 28, 2, C.amb3, C.ink1, 6);
  return p;
}
export function fabricator(f) {
  if (!fabBase) fabBase = buildFab();
  const p = fabBase.clone();
  // workpiece
  fill(p, 15, 22, 3, 2, C.stn3); put(p, 15, 22, C.stn4);
  // tool head on the rail
  const hx = [11, 14, 18, 14][f];
  box(p, hx - 3, 4, 7, 3, 6, M.dsteel);
  put(p, hx - 2, 6, C.stn4); lamp(p, hx + 1, 8, f ? 2 : 1, M.tech, 1, false);
  fill(p, hx - 1, 13, 2, 3, C.ink1); hl(p, hx - 1, hx, 13, C.stn2);
  if (f) {
    for (let y = 16; y < 22; y++) p.set(hx - 1, y, withA(C.tech3, 0.55)), p.set(hx, y, withA(C.tech4, 0.35));
    put(p, hx - 1, 22, C.tech4); p.set(hx - 2, 22, withA(C.tech3, 0.7)); p.set(hx + 1, 22, withA(C.tech3, 0.7));
    fill(p, 5, 30, 10, 10, C.tech1); hl(p, 5, 14, 30 + ((f * 3) % 10), C.tech2);
  }
  lamp(p, 20, 38, f ? 2 : 0, M.green, 1, false); lamp(p, 23, 38, 1, M.amber, 1, false); lamp(p, 26, 38, f === 2 ? 2 : 1, M.tech, 1, false);
  return p;
}
let fab2Base = null;
function buildFab2() {
  const p = new Px(32, 48);
  shadowRect(p, 31, 24, 1, 24);
  box(p, 1, 22, 30, 9, 26, M.steel);
  hl(p, 2, 29, 32, C.blu2); hl(p, 2, 29, 33, C.blu1);
  fill(p, 4, 34, 12, 11, C.ink1); fill(p, 5, 35, 10, 9, C.tech0);
  for (let y = 35; y < 42; y += 2) hl(p, 19, 28, y, C.stn1);
  rivets(p, [[18, 35], [29, 35], [18, 44], [29, 44]], C.stn4);
  stripes(p, 2, 45, 28, 1, C.blu3, C.blu1, 4);
  // dome base ring
  ell(p, 16, 24, 13, 3.5, C.ink1); ell(p, 16, 24, 12, 2.6, C.stn2); ell(p, 16, 23.6, 10.5, 1.8, C.ink2);
  return p;
}
export function fabricatorMk2(f) {
  if (!fab2Base) fab2Base = buildFab2();
  const p = fab2Base.clone();
  // two small robot arms working on a part under the dome
  fill(p, 14, 21, 4, 2, C.stn3); put(p, 14, 21, C.stn4);
  const sw = [0, 1, 2, 1][f];
  layer(p, (l) => {
    tline(l, 7, 23, 9, 16, C.blu3, 2); tline(l, 9, 16, 12 + sw, 19, C.blu3, 2); fill(l, 12 + sw, 19, 2, 2, C.stn3);
    tline(l, 25, 23, 23, 15, C.blu3, 2); tline(l, 23, 15, 19 - (2 - sw), 18, C.blu3, 2); fill(l, 18 - (2 - sw), 18, 2, 2, C.stn3);
  }, [5, 13, 22, 12]);
  if (f) { put(p, 15, 20, C.tech4); p.set(14, 20, withA(C.tech3, 0.6)); p.set(16, 19, withA(C.tech3, 0.6)); }
  // glass dome
  for (let y = 9; y < 25; y++) for (let x = 3; x < 29; x++) {
    const dx = (x + 0.5 - 16) / 12.5, dy = (y + 0.5 - 24) / 14.5;
    const d = dx * dx + dy * dy;
    if (y > 23 || d > 1) continue;
    if (d > 0.86) put(p, x, y, C.ink1);
    else { p.set(x, y, withA(C.tech3, 0.16)); if (d > 0.62 && dx < -0.2 && dy < -0.3) p.set(x, y, withA(C.tech4, 0.55)); }
  }
  // beacon
  fill(p, 15, 7, 2, 3, C.ink1); lamp(p, 15, 8, f ? 2 : 1, M.tech, 2, true);
  if (f) { fill(p, 5, 35, 10, 9, C.tech1); hl(p, 5, 14, 35 + ((f * 3) % 9), C.tech2); }
  lamp(p, 20, 43, f ? 2 : 0, M.green, 1, false); lamp(p, 23, 43, 1, M.blue, 1, false); lamp(p, 26, 43, f ? 2 : 1, M.tech, 1, false);
  return p;
}

// ------------------------------------------------------------------ refinery 48x74 (top 26)
let refBase = null;
function buildRefinery() {
  const p = new Px(48, 74);
  shadowRect(p, 47, 26, 1, 48);
  box(p, 1, 23, 46, 48, 3, M.stone, { topC: C.con3 });
  stripes(p, 2, 71, 44, 1, C.amb2, C.con1, 8);
  // vertical tank (back-middle)
  layer(p, (l) => cylV(l, 22, 22, 12, 26, 5, M.cream), [22, 22, 12, 26]);
  hl(p, 23, 32, 30, C.con2); hl(p, 23, 32, 38, C.con2);
  // distillation column (back-left)
  layer(p, (l) => cylV(l, 5, 2, 12, 60, 4, M.steel), [5, 2, 12, 60]);
  for (const y of [14, 28, 42]) { hl(p, 4, 17, y, C.ink1); hl(p, 4, 17, y + 1, C.stn1); hl(p, 3, 18, y + 2, C.ink1); }
  for (let y = 5; y < 60; y++) { put(p, 14, y, C.ink2); if (y % 3 === 0) put(p, 15, y, C.stn1); }
  // flare stack (back-right)
  box(p, 39, 8, 4, 1, 34, M.dsteel);
  box(p, 38, 6, 6, 2, 2, M.iron);
  // pipes
  box(p, 16, 30, 7, 2, 3, M.rust); box(p, 16, 40, 24, 2, 3, M.rust);
  box(p, 33, 40, 7, 2, 3, M.rust);
  put(p, 27, 40, C.red3); put(p, 28, 40, C.red2);
  // horizontal tank (front-right)
  layer(p, (l) => cylH(l, 22, 46, 24, 15, 7, M.cream, { capC: C.con3 }), [22, 46, 24, 15]);
  vl(p, 30, 47, 59, C.con2); vl(p, 38, 47, 59, C.con2);
  for (let y = 50; y < 58; y++) if (y % 2) put(p, 41, y, C.rust2);
  // heater (front-left)
  box(p, 3, 52, 18, 6, 16, M.iron);
  fill(p, 6, 61, 12, 5, C.ink1);
  for (let x = 4; x < 20; x += 3) put(p, x, 54, C.stn2);
  // output ports on the front
  box(p, 24, 63, 4, 2, 5, M.rust); box(p, 38, 63, 4, 2, 5, M.rust);
  return p;
}
export function refinery(f) {
  if (!refBase) refBase = buildRefinery();
  const p = refBase.clone();
  if (f) {
    fill(p, 7, 62, 10, 3, [0, C.amb2, C.amb3, C.amb2][f]); hl(p, 7, 16, 62, C.amb4);
    spill(p, 12, 63, 9, 5, C.amb3, 0.16);
    // flare flame
    const fh = [0, 3, 5, 4][f];
    for (let j = 0; j < fh; j++) { const w = j < fh - 2 ? 2 : 1; for (let i = 0; i < w; i++) put(p, 40 + i + (j % 2 && w === 1 ? 1 : 0), 5 - j, j < 2 ? C.amb3 : C.amb2); }
    put(p, 40, 5, C.amb4);
  } else { fill(p, 7, 62, 10, 3, C.stn0); }
  lamp(p, 10, 1, f >= 2 ? 2 : 1, M.red, 1, false);
  lamp(p, 26, 27, f ? 2 : 0, M.green, 1, false);
  return p;
}

// ------------------------------------------------------------------ concrete mixer 32x46 (top 14)
let mixBase = null;
function buildMixer() {
  const p = new Px(32, 46);
  shadowRect(p, 31, 30, 1, 16);
  box(p, 2, 33, 28, 5, 8, M.iron);
  // A-frame supports
  for (const x of [6, 23]) { tline(p, x, 34, x + 2, 22, C.ink1, 3); tline(p, x + 1, 34, x + 2, 23, C.stn1, 1); }
  // motor box (right)
  box(p, 24, 22, 7, 4, 12, M.olive);
  vents(p, 25, 27, 5, 4, M.olive);
  // hopper (top-left)
  layer(p, (l) => { for (let y = 2; y < 13; y++) { const w = 12 - Math.floor((y - 2) * 0.5); hl(l, 8 - w / 2 + 2, 8 + w / 2 + 2, y, y === 2 ? C.stn3 : C.stn2); put(l, 8 + w / 2 + 2, y, C.stn1); } }, [0, 2, 20, 11]);
  fill(p, 5, 3, 10, 2, C.ink2); put(p, 7, 3, C.con2); put(p, 10, 4, C.con3);
  return p;
}
export function mixer(f) {
  if (!mixBase) mixBase = buildMixer();
  const p = mixBase.clone();
  layer(p, (l) => {
    cylH(l, 3, 11, 24, 20, 8, M.rust, { capC: C.rust1 });
    for (let y = 11; y < 31; y++) for (let x = 7; x < 27; x++) {
      if (!l.opaque(x, y)) continue;
      const ph = ((x * 0.9 + y * 0.8 - f * 2) % 8 + 8) % 8;
      if (ph < 2) put(l, x, y, y < 16 ? C.rust2 : y < 24 ? C.rust1 : C.rust0);
    }
    ell(l, 7, 21, 2.6, 6.5, C.rust0); ell(l, 7, 21, 1.4, 4, C.ink2);
  }, [3, 11, 24, 20]);
  hl(p, 9, 24, 13, C.rust4);
  // spout
  box(p, 26, 26, 5, 2, 4, M.iron); put(p, 28, 27, C.con3);
  lamp(p, 27, 23, f ? 2 : 1, M.amber, 1, false);
  return p;
}

// ------------------------------------------------------------------ auto-kitchen 32x44 (top 12)
let kitBase = null;
function buildKitchen() {
  const p = new Px(32, 44);
  shadowRect(p, 31, 18, 1, 26);
  // exhaust pipe (back-right)
  layer(p, (l) => cylV(l, 25, 0, 5, 20, 2, M.steel), [25, 0, 5, 20]);
  box(p, 1, 17, 30, 11, 27, M.cream);
  // oven door + knobs + vents
  fill(p, 3, 30, 15, 11, C.ink1); fill(p, 4, 31, 13, 9, C.stn1); fill(p, 6, 33, 9, 5, C.ink2);
  hl(p, 5, 15, 31, C.stn3);
  for (const x of [21, 24, 27]) { put(p, x, 31, C.red2); put(p, x, 32, C.red1); }
  for (let y = 35; y < 41; y += 2) hl(p, 20, 28, y, C.con2);
  hl(p, 2, 29, 42, C.red1);
  // burners on the top
  for (const cx of [8.5, 20.5]) { ell(p, cx, 22.5, 4.5, 2.4, C.ink1); ell(p, cx, 22.5, 3.2, 1.5, C.stn0); }
  // stirring robot post (back-left)
  box(p, 2, 4, 3, 1, 15, M.dsteel);
  return p;
}
export function autoKitchen(f) {
  if (!kitBase) kitBase = buildKitchen();
  const p = kitBase.clone();
  if (f) { for (const cx of [8.5, 20.5]) { ell(p, cx, 22.5, 3.2, 1.5, C.amb1); ell(p, cx, 22.5, 2, 0.8, C.amb3); } fill(p, 6, 33, 9, 5, C.amb1); hl(p, 6, 14, 33, C.amb3); fill(p, 8, 35, 5, 2, C.dirt3); }
  // pot on the right burner
  layer(p, (l) => cylV(l, 15, 13, 11, 10, 4, M.steel), [15, 13, 11, 10]);
  ell(p, 20.5, 15, 4.4, 1.5, f ? C.rust3 : C.rust2); hl(p, 18, 20, 15, f ? C.amb3 : C.rust3);
  // stirring arm
  const sx = [12, 13, 15, 13][f];
  tline(p, 3, 5, sx, 8, C.ink1, 2); tline(p, 3, 4, sx, 7, C.stn3, 1);
  vl(p, sx + 4, 8, 14, C.wood2); vl(p, sx + 5, 8, 14, C.ink1); tline(p, sx, 7, sx + 4, 8, C.stn2);
  // steam wisps (rise and fade, seamless over 4 frames)
  if (f) for (const [x0, ph] of [[18, 0], [22, 2]]) for (let k = 0; k < 2; k++) {
    const y = 11 - ((f * 2 + ph + k * 4) % 8);
    p.set(x0 + ((y >> 1) & 1), y, withA(C.snow3, 0.5 - k * 0.15));
    p.set(x0 + ((y >> 1) & 1), y - 1, withA(C.snow3, 0.3));
  }
  lamp(p, 27, 38, f ? 2 : 0, M.amber, 1, false);
  return p;
}

// ------------------------------------------------------------------ bio-reactor 32x50 (top 18)
let bioBase = null;
function buildBio() {
  const p = new Px(32, 50);
  shadowRect(p, 31, 34, 1, 16);
  box(p, 1, 34, 30, 6, 16, M.dsteel);
  stripes(p, 2, 46, 28, 2, C.grn3, C.ink1, 6);
  fill(p, 21, 41, 8, 4, C.ink1); fill(p, 22, 42, 6, 2, C.stn0);
  // side pump + pipes
  box(p, 25, 20, 5, 3, 15, M.steel);
  box(p, 21, 12, 9, 2, 3, M.rust);
  rivets(p, [[3, 41], [3, 45], [19, 41]], C.stn3);
  return p;
}
export function bioReactor(f) {
  if (!bioBase) bioBase = buildBio();
  const p = bioBase.clone();
  // glass tank with green liquid
  layer(p, (l) => {
    for (let y = 7; y < 40; y++) for (let x = 6; x < 26; x++) {
      const dx = (x + 0.5 - 16) / 10, yb = 36 + Math.sqrt(Math.max(0, 1 - dx * dx)) * 3;
      if (Math.abs(dx) > 1 || y + 0.5 > yb) continue;
      const t = (x - 6) / 20;
      let c = t < 0.15 ? C.grn4 : t < 0.35 ? C.grn5 : t < 0.7 ? C.grn4 : t < 0.88 ? C.grn3 : C.grn2;
      if (y < 12) c = t < 0.3 ? C.tech1 : C.tech0;
      if (y === 12) c = C.grn5;
      put(l, x, y, c);
    }
  }, [6, 7, 20, 33]);
  // bubbles: 3 columns, every 12px, moving up 3px per frame (4 frames = seamless)
  for (const [x, off] of [[10, 0], [15, 5], [20, 9]]) for (let k = 0; k < 3; k++) {
    const y = 37 - (((f * 3 + off + k * 12) % 24));
    if (y > 13 && y < 37) { put(p, x, y, C.grn5); put(p, x + 1, y, C.tech4); put(p, x, y + 1, C.grn5); }
  }
  for (let y = 13; y < 36; y++) p.set(8, y, withA(C.snow4, 0.35));
  // caps
  layer(p, (l) => cylV(l, 5, 2, 22, 8, 5, M.steel), [5, 2, 22, 8]);
  layer(p, (l) => { fill(l, 6, 34, 20, 3, C.stn1); hl(l, 6, 25, 34, C.stn2); }, [6, 34, 20, 3]);
  box(p, 14, 0, 4, 2, 3, M.iron);
  lamp(p, 23, 42, f ? 2 : 1, M.green, 1, false); lamp(p, 25, 42, 1, M.amber, 1, false);
  if (f) spill(p, 16, 24, 9, 14, C.grn5, 0.08);
  return p;
}
