// Human composer (player, settlers, trader, raiders). 16x24 frames, anchor (8,23) at the feet.
// Layers are drawn in material groups (see char_core.js) and recoloured per spec in one pass.
import { G, code, IB, tpl, OUT, ERASE, makeLUT, ramp5, ramp5c, FIXED } from './char_core.js';
import { SKINS, HAIR_COLORS, EYE_COLORS, PAINTS } from './palette.js';
import { col, mix } from './core.js';

export const HW = 16, HH = 24;
const C = code;
const INK2 = C(G.INK, 2);

// ---------------------------------------------------------------- poses
// view: 'down' | 'up' | 'side' (side = facing right; left is mirrored by the caller)
// Returns geometry for one frame.
export function getPose(view, anim, f) {
  const P = {
    by: 0,            // upper body (torso+head+arms) y offset
    hx: 0, hy: 0,     // extra head offset
    face: 'normal',
    legs: null,       // per-view leg description
    arms: null,       // [back/left arm, front/right arm] hand positions etc.
    sit: false,
    tool: 1,          // index of the tool arm in arms[]
  };
  if (view === 'side') {
    // legs: front (near) and back (far) foot x offsets + lift
    P.legs = { fx: 0, fl: 0, bx: 0, bl: 0 };
    P.arms = [{ hx: 7, hy: 16 }, { hx: 7, hy: 16 }]; // [far, near]
    if (anim === 'idle') { P.by = f === 1 ? 1 : 0; P.arms[1].hy += P.by; P.arms[0].hy += P.by; }
    else if (anim === 'walk') {
      const ph = f & 3;
      if (ph === 0) { P.legs = { fx: 2, fl: 0, bx: -2, bl: 0 }; P.by = 1; P.arms = [{ hx: 9, hy: 16 }, { hx: 5, hy: 16 }]; }
      if (ph === 1) { P.legs = { fx: 0, fl: 0, bx: 0, bl: 1 }; P.by = 0; P.arms = [{ hx: 7, hy: 16 }, { hx: 7, hy: 16 }]; }
      if (ph === 2) { P.legs = { fx: -2, fl: 0, bx: 2, bl: 0 }; P.by = 1; P.arms = [{ hx: 5, hy: 16 }, { hx: 9, hy: 16 }]; }
      if (ph === 3) { P.legs = { fx: 0, fl: 1, bx: 0, bl: 0 }; P.by = 0; P.arms = [{ hx: 7, hy: 16 }, { hx: 7, hy: 16 }]; }
    } else if (anim === 'use') {
      const k = Math.min(f, 2);
      P.by = [0, 1, 1][k];
      P.hx = [-1, 0, 1][k];
      P.arms = [{ hx: 7, hy: 16 }, [{ hx: 4, hy: 6 }, { hx: 12, hy: 11 }, { hx: 12, hy: 16 }][k]];
      P.legs = [{ fx: 1, fl: 0, bx: -1, bl: 0 }, { fx: 2, fl: 0, bx: -2, bl: 0 }, { fx: 2, fl: 0, bx: -2, bl: 0 }][k];
    } else if (anim === 'shoot') {
      P.by = f ? 1 : 0; P.hx = f ? -1 : 0;
      P.arms = [{ hx: 11, hy: 13 }, { hx: f ? 11 : 12, hy: 13 }];
      P.legs = { fx: 2, fl: 0, bx: -2, bl: 0 };
    } else if (anim === 'hurt') {
      P.hx = -1; P.hy = -1; P.face = 'hurt';
      P.arms = [{ hx: 10, hy: 12 }, { hx: 4, hy: 13 }];
      P.legs = { fx: 1, fl: 0, bx: -2, bl: 0 };
    } else if (anim === 'sit') {
      P.sit = true; P.by = 3;
      P.arms = [{ hx: 9, hy: 18 }, { hx: 10, hy: 18 }];
    } else if (anim === 'dead') {
      P.sit = true; P.by = 5; P.hx = 1; P.hy = 1; P.face = 'closed';
      P.arms = [{ hx: 9, hy: 21 }, { hx: 10, hy: 21 }];
    }
  } else {
    // down / up: left = screen-left arm/leg
    P.legs = { ll: 0, rl: 0 };
    P.arms = [{ hx: 3, hy: 16 }, { hx: 12, hy: 16 }];
    if (anim === 'idle') { P.by = f === 1 ? 1 : 0; P.arms[0].hy += P.by; P.arms[1].hy += P.by; }
    else if (anim === 'walk') {
      const ph = f & 3;
      if (ph === 0) { P.legs = { ll: 0, rl: 1 }; P.by = 1; P.arms = [{ hx: 3, hy: 18 }, { hx: 12, hy: 15 }]; }
      if (ph === 1) { P.legs = { ll: 0, rl: 0 }; P.by = 0; }
      if (ph === 2) { P.legs = { ll: 1, rl: 0 }; P.by = 1; P.arms = [{ hx: 3, hy: 15 }, { hx: 12, hy: 18 }]; }
      if (ph === 3) { P.legs = { ll: 0, rl: 0 }; P.by = 0; }
      if (view === 'up') P.arms = [P.arms[1], P.arms[0]].map((a, i) => ({ hx: i ? 12 : 3, hy: a.hy }));
    } else if (anim === 'use') {
      const k = Math.min(f, 2);
      P.by = [0, 1, 1][k];
      P.hy = [-1, 0, 0][k];
      if (view === 'down') P.arms = [{ hx: 3, hy: 16 }, [{ hx: 13, hy: 6 }, { hx: 13, hy: 12 }, { hx: 10, hy: 17 }][k]];
      else P.arms = [{ hx: 3, hy: 16 }, [{ hx: 13, hy: 6 }, { hx: 12, hy: 9 }, { hx: 11, hy: 11 }][k]];
    } else if (anim === 'shoot') {
      P.by = f ? 1 : 0; P.hy = 0;
      if (view === 'down') P.arms = [{ hx: 7, hy: 16 }, { hx: 9, hy: 16 }];
      else P.arms = [{ hx: 6, hy: 11 }, { hx: 9, hy: 11 }];
    } else if (anim === 'hurt') {
      P.hy = -1; P.face = 'hurt';
      P.arms = [{ hx: 1, hy: 13 }, { hx: 14, hy: 13 }];
      P.legs = { ll: 0, rl: 0, spread: 1 };
    } else if (anim === 'sit') {
      P.sit = true; P.by = 3;
      P.arms = [{ hx: 4, hy: 19 }, { hx: 11, hy: 19 }];
    } else if (anim === 'dead') {
      P.sit = true; P.by = 5; P.hy = 1; P.face = 'closed';
      P.arms = [{ hx: 3, hy: 21 }, { hx: 12, hy: 21 }];
    }
  }
  return P;
}

// ---------------------------------------------------------------- templates (lazy)
let T = null;
function T_() {
  if (T) return T;
  T = {};
  const S = G.SKIN, Hh = G.HAIR;
  // Head interiors (origin x=2, y=2). Row 8 = chin line.
  T.head = {
    down: tpl([
      '...333222...',
      '.3332222222.',
      '.3322222222.',
      '.3222222221.',
      '.3222222221.',
      '.2222222221.',
      '.2222222211.',
      '..22222211..',
      '..kkkkkkkk..',
    ], S),
    up: tpl([
      '...333222...',
      '.3332222222.',
      '.3322222222.',
      '.3222222221.',
      '.3222222221.',
      '.2222222221.',
      '.2222222211.',
      '..22222211..',
      '..kkkkkkkk..',
    ], S),
    side: tpl([
      '...333222...',
      '.3332222222.',
      '.3322222222.',
      '.3222222222.',
      '.32222222222',
      '.22222222222',
      '.2222222222.',
      '..22222222..',
      '..kkkkkkk...',
    ], S),
  };
  // Hair: [rows, dy] origin x=2, y=1+dy  (row 0 = y1 = above the head interior)
  const H = (rows, dy = 0) => ({ t: tpl(rows, Hh), dy });
  T.hair = {
    short: {
      down: H([
        '....3443....',
        '..33443332..',
        '.3334433322.',
        '.3333322221.',
        '.32.32.22.1.',
        '.2........1.',
        '.1........1.',
      ]),
      up: H([
        '....3443....',
        '..33443332..',
        '.3334433322.',
        '.3333332221.',
        '.3333222221.',
        '.2232222211.',
        '.2222222211.',
        '.1222222111.',
        '..11111111..',
      ]),
      side: H([
        '...3443.....',
        '..3344333...',
        '.333443332..',
        '.3333222221.',
        '.33322.2.2..',
        '.3222.......',
        '.222........',
        '.122........',
        '..11........',
      ]),
    },
  };
  return T;
}

// ---------------------------------------------------------------- helpers
function thickArm(ib, x0, y0, x1, y1, sleeveG, sleeveLen, skinG, side, handC) {
  // 2px wide arm from shoulder (x0,y0) to hand (x1,y1). side: -1 left arm (lit outer), +1 right arm.
  const pts = [];
  let x = x0, y = y0;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    pts.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  const vertical = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i];
    const isHand = i >= n - 1;
    const sleeve = i < sleeveLen && !isHand;
    const g = sleeve ? sleeveG : skinG;
    const outer = side < 0 ? 3 : 1, inner = side < 0 ? 2 : 2;
    if (vertical) {
      ib.set(px, py, isHand && handC ? handC : C(g, outer));
      ib.set(px + 1, py, isHand && handC ? handC : C(g, inner));
    } else {
      ib.set(px, py, isHand && handC ? handC : C(g, 3));
      ib.set(px, py + 1, isHand && handC ? handC : C(g, 1));
    }
  }
}

// ---------------------------------------------------------------- compose
// spec is normalised (see characters.js). Returns IB.
export function composeHuman(spec, view, anim, frame) {
  const t = T_();
  const P = getPose(view, anim, frame);
  const ib = new IB(HW, HH);
  const by = P.by, hx = P.hx, hy = P.hy;
  const headX = 2 + hx, headY = 2 + by + hy;
  const torsoY = 11 + by;
  const top = G.TOP, bot = G.BOT, skin = G.SKIN;

  if (view === 'side') {
    // far arm (behind)
    const fa = P.arms[0];
    thickArm(ib, 7, torsoY, fa.hx, fa.hy + (P.sit ? 0 : 0), top, 4, skin, 1);
    ib.shade(0, 0, HW, HH, -1);
    drawLegsSide(ib, P, spec);
    drawTorsoSide(ib, P, spec, torsoY);
    ib.blit(t.head.side, headX, headY);
    drawFaceSide(ib, P, headX, headY);
    const hs = t.hair[spec.hair] || t.hair.short;
    ib.blit(hs.side.t, headX, headY - 1 + hs.side.dy);
    const na = P.arms[1];
    thickArm(ib, 7, torsoY, na.hx, na.hy, top, 4, skin, -1);
  } else {
    drawLegsFront(ib, P, spec, view);
    drawTorsoFront(ib, P, spec, torsoY, view);
    const a0 = P.arms[0], a1 = P.arms[1];
    thickArm(ib, 3, torsoY, a0.hx, a0.hy, top, 4, skin, -1);
    thickArm(ib, 11, torsoY, a1.hx - 1, a1.hy, top, 4, skin, 1);
    ib.blit(view === 'down' ? t.head.down : t.head.up, headX, headY);
    if (view === 'down') drawFaceDown(ib, P, headX, headY);
    const hs = t.hair[spec.hair] || t.hair.short;
    const hv = view === 'down' ? hs.down : hs.up;
    ib.blit(hv.t, headX, headY - 1 + hv.dy);
  }
  return ib;
}

function drawFaceDown(ib, P, x0, y0) {
  // eyes at head-local (3,4)-(3,5) and (8,4)-(8,5)
  const ex0 = x0 + 3, ex1 = x0 + 8, ey = y0 + 4;
  if (P.face === 'hurt') {
    ib.set(ex0, ey + 1, C(G.EYE, 0)); ib.set(ex0 + 1, ey, C(G.EYE, 0));
    ib.set(ex1, ey + 1, C(G.EYE, 0)); ib.set(ex1 - 1, ey, C(G.EYE, 0));
    ib.set(x0 + 5, y0 + 7, C(G.EYE, 0)); ib.set(x0 + 6, y0 + 7, C(G.EYE, 0));
  } else if (P.face === 'closed') {
    ib.set(ex0, ey + 1, C(G.EYE, 0)); ib.set(ex1, ey + 1, C(G.EYE, 0));
  } else {
    ib.set(ex0, ey, C(G.EYE, 0)); ib.set(ex0, ey + 1, C(G.EYE, 1));
    ib.set(ex1, ey, C(G.EYE, 0)); ib.set(ex1, ey + 1, C(G.EYE, 1));
    ib.set(ex0 - 1, ey + 2, C(G.SKIN, 5)); ib.set(ex1 + 1, ey + 2, C(G.SKIN, 5));
  }
}
function drawFaceSide(ib, P, x0, y0) {
  const ex = x0 + 8, ey = y0 + 4;
  if (P.face === 'hurt') { ib.set(ex, ey + 1, C(G.EYE, 0)); ib.set(ex + 1, ey, C(G.EYE, 0)); }
  else if (P.face === 'closed') ib.set(ex, ey + 1, C(G.EYE, 0));
  else { ib.set(ex, ey, C(G.EYE, 0)); ib.set(ex, ey + 1, C(G.EYE, 1)); ib.set(ex + 1, ey + 2, C(G.SKIN, 5)); }
  // ear
  ib.set(x0 + 5, y0 + 4, C(G.SKIN, 2)); ib.set(x0 + 5, y0 + 5, C(G.SKIN, 1));
}

function drawTorsoFront(ib, P, spec, y, view) {
  const g = G.TOP;
  for (let j = 0; j < 6; j++) {
    const yy = y + j;
    for (let x = 5; x <= 10; x++) {
      let s = 2;
      if (x === 5) s = 3; if (x === 10) s = 1;
      if (j === 5) s = Math.max(1, s - 1);
      ib.set(x, yy, C(g, s));
    }
  }
  // belt
  for (let x = 5; x <= 10; x++) ib.set(x, y + 6, C(G.LEATHER, x === 5 ? 3 : 2));
  if (view === 'down') ib.set(7, y + 6, C(G.METAL, 3));
}
function drawTorsoSide(ib, P, spec, y) {
  const g = G.TOP;
  for (let j = 0; j < 6; j++) for (let x = 5; x <= 10; x++) {
    let s = 2; if (x === 5) s = 1; if (x === 10) s = 2; if (j === 0) s = 3;
    ib.set(x, y + j, C(g, s));
  }
  for (let x = 5; x <= 10; x++) ib.set(x, y + 6, C(G.LEATHER, 2));
}
function drawLegsFront(ib, P, spec, view) {
  const g = G.BOT;
  if (P.sit) {
    for (let x = 4; x <= 11; x++) for (let yy = 20; yy <= 21; yy++) ib.set(x, yy, C(g, yy === 20 ? 3 : 2));
    for (let x = 4; x <= 6; x++) ib.set(x, 22, C(G.LEATHER, 2));
    for (let x = 9; x <= 11; x++) ib.set(x, 22, C(G.LEATHER, 2));
    return;
  }
  const L = P.legs;
  const sp = L.spread || 0;
  // hips
  for (let x = 5; x <= 10; x++) ib.set(x, 18, C(g, x === 5 ? 3 : x === 10 ? 1 : 2));
  const leg = (x0, lift, lit) => {
    const yb = 22 - lift;
    for (let yy = 19; yy <= yb - 2; yy++) { ib.set(x0, yy, C(g, lit ? 3 : 2)); ib.set(x0 + 1, yy, C(g, lit ? 2 : 1)); ib.set(x0 + 2, yy, C(g, 1)); }
    // shoe
    for (let x = x0 - (lit ? 1 : 0); x <= x0 + 2 + (lit ? 0 : 1); x++) { ib.set(x, yb - 1, C(G.LEATHER, 3)); ib.set(x, yb, C(G.LEATHER, 1)); }
  };
  leg(5 - sp, L.ll, true);
  leg(8 + sp, L.rl, false);
}
function drawLegsSide(ib, P, spec) {
  const g = G.BOT;
  if (P.sit) {
    for (let x = 5; x <= 11; x++) for (let yy = 19; yy <= 20; yy++) ib.set(x, yy, C(g, yy === 19 ? 3 : 1));
    for (let yy = 21; yy <= 21; yy++) { ib.set(10, yy, C(g, 2)); ib.set(11, yy, C(g, 1)); }
    for (let x = 10; x <= 12; x++) ib.set(x, 22, C(G.LEATHER, 2));
    return;
  }
  const L = P.legs;
  for (let x = 6; x <= 9; x++) ib.set(x, 18, C(g, 2));
  const leg = (dx, lift, near) => {
    const yb = 22 - lift;
    const x0 = 6 + Math.round(dx / 2), x1 = 7 + dx;
    for (let yy = 19; yy <= yb - 2; yy++) {
      const t = (yy - 19) / Math.max(1, yb - 2 - 19);
      const xx = Math.round(x0 + (x1 - x0) * t);
      ib.set(xx, yy, C(g, near ? 3 : 1)); ib.set(xx + 1, yy, C(g, near ? 2 : 1));
    }
    for (let x = x1; x <= x1 + 2; x++) { ib.set(x, yb - 1, C(G.LEATHER, near ? 3 : 2)); ib.set(x, yb, C(G.LEATHER, near ? 1 : 0)); }
  };
  leg(L.bx, L.bl, false);
  leg(L.fx, L.fl, true);
}

// ---------------------------------------------------------------- colours
const NATURAL_CLOTH = ['#6e604e', '#9a8a70', '#c4b494'];
export function paintRamp(idx) { const p = PAINTS[idx | 0]; return ramp5(p && p.ramp ? p.ramp : NATURAL_CLOTH); }
export function humanLUT(spec) {
  const sk = SKINS[spec.skin] || SKINS[0];
  const skin = ramp5(sk, 0.35, 0.25);
  skin[5] = mix(sk[1], '#e0506a', 0.32);
  const hair = ramp5(HAIR_COLORS[spec.hairColor] || HAIR_COLORS[0]);
  const eye = [col('#241a22'), col(EYE_COLORS[spec.eyes] || EYE_COLORS[0]), col('#f4efe6'), col('#48d8c8'), col('#b6fff0')];
  return makeLUT({
    [G.SKIN]: skin, [G.HAIR]: hair, [G.EYE]: eye,
    [G.TOP]: paintRamp(spec.topColor), [G.BOT]: paintRamp(spec.bottomColor),
    [G.HAT]: paintRamp(spec.hatColor), [G.FACE]: paintRamp(spec.faceColor), [G.BACK]: paintRamp(spec.backColor),
  });
}
