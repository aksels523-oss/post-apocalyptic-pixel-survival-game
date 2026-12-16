// Logistics machines (machines art agent): splitter, filter_splitter, junction, belt_tunnel, arms.
import { Px } from './core.js';
import { C, M, put, fill, hl, vl, box, layer, cylV, ell, tline, lamp, stripes, shadowRect, darken, withA } from './machine_kit.js';
import { beltTile } from './machine_belts.js';

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// local (a along the facing, b to its right) -> screen offset
const loc = (rot, a, b) => { const F = DIRS[rot]; return [a * F[0] - b * F[1], a * F[1] + b * F[0]]; };

// ------------------------------------------------------------------ splitters (16x20, anchor 0,4)
// Pixels of a small arrow tip at the edge of a 12x12 face centred at (8,8) for local side dir.
function edgeArrow(p, rot, side, col, colTip) {
  // side: 'f' front, 'l' left, 'r' right. Rows: tip (2px) at the edge, base (4px) one row in.
  for (const [a, b, tip] of [[5.5, -0.5, 1], [5.5, 0.5, 1], [4.5, -1.5, 0], [4.5, -0.5, 0], [4.5, 0.5, 0], [4.5, 1.5, 0]]) {
    let aa = a, bb = b;
    if (side === 'l') { aa = b; bb = -a; } else if (side === 'r') { aa = -b; bb = a; }
    const [dx, dy] = loc(rot, aa, bb);
    put(p, Math.floor(8 + dx), Math.floor(8 + dy), tip ? colTip : col);
  }
}
export function splitter(rot, f, filter) {
  const p = new Px(16, 20);
  const hm = filter ? M.dsteel : M.warm;
  shadowRect(p, 15, 3, 1, 16);
  box(p, 1, 1, 14, 13, 6, hm);
  // intake slot on the back edge (2 rows deep, 6 wide)
  for (let a = -5.5; a <= -4.5; a++) for (let b = -2.5; b <= 2.5; b++) {
    const [dx, dy] = loc(rot, a, b);
    put(p, Math.floor(8 + dx), Math.floor(8 + dy), a < -5 ? C.ink1 : C.ink2);
  }
  if (rot === 3) { fill(p, 5, 14, 6, 4, C.ink1); hl(p, 5, 10, 17, C.ink2); } // intake mouth faces camera
  if (rot === 1) { fill(p, 5, 15, 6, 3, C.ink1); hl(p, 6, 9, 15, C.ink2); } // output mouth faces camera
  if (filter) {
    // filter window (glass) - engine may draw the filter item mini centred at (8,8)
    fill(p, 4, 4, 8, 8, C.ink1);
    fill(p, 5, 5, 6, 6, f ? C.tech1 : C.tech0);
    hl(p, 5, 7, 5, f ? C.tech2 : C.tech1); put(p, 5, 6, f ? C.tech2 : C.tech1);
    if (f) hl(p, 5, 10, 5 + ((f * 2) % 6), withA(C.tech3, 0.55));
    put(p, 10, 10, C.stn2);
  } else {
    // recessed turnstile diverter, 3 blades, 30 deg per frame (seamless: 3-fold symmetry)
    const a0 = (f * Math.PI) / 6;
    for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) {
      const dx = x + 0.5 - 8, dy = y + 0.5 - 8, r = Math.hypot(dx, dy);
      if (r > 3.7) continue;
      let c = r > 2.9 ? C.ink1 : C.ink2;
      for (let k = 0; k < 3; k++) {
        const ang = a0 + (k * 2 * Math.PI) / 3, ux = Math.cos(ang), uy = Math.sin(ang);
        const along = dx * ux + dy * uy, perp = Math.abs(-dx * uy + dy * ux);
        if (along > 0 && along < 3.3 && perp < 0.75) c = along < 1.6 ? C.stn3 : C.stn2;
      }
      if (r < 1.2) c = C.amb2;
      put(p, x, y, c);
    }
  }
  // output arrows: lit in sequence left, front, right (frame 0 = all dim)
  const sides = ['l', 'f', 'r'];
  sides.forEach((s, i) => {
    const lit = f === i + 1;
    const green = filter && s === 'f';
    const cm = green ? (lit ? C.grn4 : C.grn2) : lit ? C.amb3 : C.amb1;
    const ct = green ? (lit ? C.grn5 : C.grn3) : lit ? C.amb4 : C.amb2;
    edgeArrow(p, rot, s, cm, ct);
  });
  // front face: tier band + status lamp
  hl(p, 2, 13, 16, filter ? C.pur2 : C.amb1);
  hl(p, 2, 13, 17, filter ? C.pur1 : C.rust1);
  if (rot !== 1 && rot !== 3) { put(p, 4, 15, hm.d); put(p, 11, 15, hm.d); }
  lamp(p, 12, 15, f ? 2 : 0, filter ? M.tech : M.amber, 1, false);
  return p;
}

// ------------------------------------------------------------------ junction (16x19, anchor 0,3)
export function junction() {
  const p = new Px(16, 19);
  p.blit(beltTile('conveyor', 0, 's', 0), 0, 3);
  darken(p, 13, 3, 1, 16);
  box(p, 3, 0, 10, 16, 3, M.warm, { rim: false });
  // north-south belt carried over the bridge
  for (let y = 1; y <= 15; y++) {
    put(p, 4, y, C.con4); put(p, 11, y, C.con1);
    for (let x = 5; x <= 10; x++) put(p, x, y, x === 5 ? C.ink1 : C.ink2);
    if (y % 5 === 2) { hl(p, 6, 10, y, C.con1); hl(p, 6, 10, y + 1, C.ink1); }
  }
  put(p, 4, 4, C.amb2); put(p, 4, 11, C.amb2); put(p, 11, 4, C.rust1); put(p, 11, 11, C.rust1);
  // bridge front: hazard stripes
  stripes(p, 4, 16, 8, 2, C.amb3, C.ink1, 4);
  return p;
}

// ------------------------------------------------------------------ belt tunnel (16x22, anchor 0,6)
// exit=false: entrance (belt goes in from behind, hood in front). exit=true: hood behind, belt out front.
export function tunnel(rot, exit) {
  const p = new Px(16, 22);
  const hoodDir = exit ? (rot + 2) % 4 : rot;
  const H = DIRS[hoodDir];
  const belt = beltTile('conveyor', rot, 's', 0);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const along = (x + 0.5 - 8) * H[0] + (y + 0.5 - 8) * H[1];
    if (along < 1) put(p, x, y + 6, belt.d[y * 16 + x]);
  }
  const hm = M.dsteel;
  const mouth = (x0, y0, w, h) => { // dark arched opening with the belt sinking into it
    fill(p, x0, y0 + 1, w, h - 1, C.ink1); hl(p, x0 + 1, x0 + w - 2, y0, C.ink1);
    for (let x = x0 + 1; x < x0 + w - 1; x++) put(p, x, y0 + h - 1, (x & 1) ? C.ink2 : C.ink0);
  };
  if (hoodDir === 0 || hoodDir === 2) {
    const x0 = hoodDir === 0 ? 7 : 0;
    if (hoodDir === 0) darken(p, 6, 7, 1, 14);
    box(p, x0, 0, 9, 16, 6, hm);
    // arched roof shading (ribs) on the top face
    for (let y = 2; y <= 14; y += 4) hl(p, x0 + 1, x0 + 7, y, hm.m);
    stripes(p, x0 + 1, 17, 7, 3, C.amb3, C.ink1, 4);
  } else if (hoodDir === 3) {
    box(p, 0, 0, 16, 8, 6, hm);
    for (let x = 3; x <= 12; x += 3) vl(p, x, 2, 6, hm.m);
    if (!exit) mouth(3, 9, 10, 4); else stripes(p, 1, 9, 14, 3, C.amb3, C.ink1, 4);
  } else {
    darken(p, 0, 13, 16, 1);
    box(p, 0, 8, 16, 8, 6, hm);
    for (let x = 3; x <= 12; x += 3) vl(p, x, 10, 14, hm.m);
    if (exit) mouth(3, 17, 10, 4); else stripes(p, 1, 17, 14, 3, C.amb3, C.ink1, 4);
  }
  // direction chevron on the hood roof (points along the flow)
  const [cx, cy] = hoodDir === 0 ? [11, 7] : hoodDir === 2 ? [4, 7] : hoodDir === 3 ? [8, 4] : [8, 12];
  for (const [a, b] of [[1, 0], [0, -1], [0, 1], [-1, -2], [-1, 2]]) { const [dx, dy] = loc(rot, a, b); put(p, cx + dx, cy + dy, C.amb3); }
  return p;
}

// ------------------------------------------------------------------ arms (16x26, anchor 0,10)
// Swing poses in the facing plane: (a along facing from tile centre, z height). frame 0 = back.
const WRIST = [[-5.5, 4], [-2.5, 10], [2.5, 10], [5.5, 4]];
const SHOULDER = [0, 7];
function ik(w, L1 = 6, L2 = 6.2) {
  const dx = w[0] - SHOULDER[0], dz = w[1] - SHOULDER[1];
  const d = Math.min(Math.hypot(dx, dz), L1 + L2 - 0.01), phi = Math.atan2(dz, dx);
  const al = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
  const e1 = [SHOULDER[0] + L1 * Math.cos(phi + al), SHOULDER[1] + L1 * Math.sin(phi + al)];
  const e2 = [SHOULDER[0] + L1 * Math.cos(phi - al), SHOULDER[1] + L1 * Math.sin(phi - al)];
  return e1[1] > e2[1] ? e1 : e2;
}
export const ARM_STYLE = {
  arm: { link: M.amber, base: M.warm, lamp: null },
  arm_fast: { link: M.blue, base: M.dsteel, lamp: M.tech },
  filter_arm: { link: M.purple, base: M.dsteel, lamp: M.green, lens: true },
};
// Returns { p, claw:[x,y] } (claw = held item position in sprite px).
export function arm(kind, rot, f) {
  const st = ARM_STYLE[kind];
  const p = new Px(16, 26);
  const F = DIRS[rot], side = rot & 1; // side view for E/W, end-on for N/S
  const proj = (a, z, b = 0) => [8 + a * F[0] - b * F[1], 18 + a * F[1] + b * F[0] - z];
  // base plate on the ground + facing mark
  fill(p, 2, 12, 12, 12, st.base.o);
  fill(p, 3, 13, 10, 10, st.base.d);
  hl(p, 3, 12, 13, st.base.m); vl(p, 3, 13, 22, st.base.m);
  fill(p, 3, 23, 10, 1, st.base.o); hl(p, 3, 12, 24, withA(C.ink1, 0.35));
  for (const [a, b] of [[4, 0], [4, -1], [4, 1], [3, -2], [3, 2]]) { const [dx, dy] = loc(rot, a, b); put(p, Math.floor(8 + dx), Math.floor(18 + dy), C.amb2); }
  for (const [a, b] of [[-4.5, -1.5], [-4.5, 1.5]]) { const [dx, dy] = loc(rot, a, b); put(p, Math.floor(8 + dx), Math.floor(18 + dy), C.ink1); }
  // turret pedestal
  layer(p, (l) => cylV(l, 4, 10, 8, 10, 4, st.base));
  hl(p, 5, 10, 17, st.base.d);
  if (st.lamp) lamp(p, 7, 16, f ? 2 : 1, st.lamp, 2, false);
  else { put(p, 6, 16, C.amb1); put(p, 7, 16, C.amb2); put(p, 8, 16, C.amb1); put(p, 9, 16, C.amb2); } // spring coil
  // arm
  const w = WRIST[f], e = ik(w);
  const eb = side ? 2 : 0;
  const S0 = proj(SHOULDER[0], SHOULDER[1]), E0 = proj(e[0], e[1], eb), W0 = proj(w[0], w[1]);
  const m = st.link;
  layer(p, (l) => {
    tline(l, S0[0], S0[1], E0[0], E0[1], m.m, 2);
    tline(l, E0[0], E0[1], W0[0], W0[1], m.m, 2);
    tline(l, S0[0], S0[1], E0[0], E0[1], m.l, 1);
    tline(l, E0[0], E0[1], W0[0], W0[1], m.h, 1);
    // claw: wrist block + two prongs hanging down
    const wx = Math.round(W0[0]), wy = Math.round(W0[1]);
    fill(l, wx - 1, wy, 3, 2, C.stn2); put(l, wx - 1, wy, C.stn3);
    put(l, wx - 1, wy + 2, C.stn1); put(l, wx + 1, wy + 2, C.stn1); put(l, wx - 1, wy + 3, C.stn2); put(l, wx + 1, wy + 3, C.stn2);
    if (st.lens) { put(l, wx, wy, C.grn5); put(l, wx, wy + 1, C.grn4); }
    // joints
    fill(l, Math.round(E0[0]) - 1, Math.round(E0[1]) - 1, 2, 2, C.stn1); put(l, Math.round(E0[0]) - 1, Math.round(E0[1]) - 1, C.stn3);
    fill(l, Math.round(S0[0]) - 1, Math.round(S0[1]) - 1, 3, 2, C.stn1); put(l, Math.round(S0[0]) - 1, Math.round(S0[1]) - 1, C.stn2);
  });
  return { p, claw: [Math.round(W0[0]), Math.round(W0[1]) + 3] };
}
