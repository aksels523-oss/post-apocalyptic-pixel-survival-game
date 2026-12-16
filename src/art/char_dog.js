// Dogs (pet + strays). 18x16, anchor (9,15). Big round head, floppy ears, wagging tail.
// draw(fur, collarPaint, dir, anim, frame) -> { px, ax, ay }. fur = FURS idx, collarPaint = PAINTS idx (0 = no collar).
import { G, code, IB, OUT, makeLUT, ramp5, ramp5c, formShade } from './char_core.js';
import { FURS, PAINTS } from './palette.js';

const C = code;
const F = G.PELT, COL = G.PELT2;
const isInk = (c) => c >> 3 === G.INK;
const P_ = (ib, x, y, g, s) => ib.set(x, y, C(g, s));
const LUTS = new Map();
function lutFor(fur, collar) {
  const k = fur * 32 + collar;
  let l = LUTS.get(k);
  if (l) return l;
  const fr = ramp5(FURS[fur] || FURS[0], 0.4, 0.45);
  const p = PAINTS[collar];
  l = makeLUT({ [F]: fr, [COL]: ramp5(p && p.ramp ? p.ramp : ['#6e1a25', '#a82b32', '#dd4b45']), [G.EYE]: ramp5c('#120d12', '#241a22', '#f4efe6', '#ffffff', '#ffffff') });
  LUTS.set(k, l);
  return l;
}
function leg(ib, x, y0, y1, dx, s) {
  for (let y = y0; y <= y1; y++) { const t = y1 === y0 ? 1 : (y - y0) / (y1 - y0); const xx = Math.round(x + dx * t); P_(ib, xx, y, F, y === y1 ? 4 : s); P_(ib, xx + 1, y, F, y === y1 ? 3 : Math.max(0, s - 1)); }
}

function side(anim, f, collar) {
  const ib = new IB(18, 16);
  if (anim === 'sleep') {
    ib.ellipse(8.5, 12, 6, 3, C(F, 2)); ib.ellipse(13.5, 11.5, 3, 2.5, C(F, 2));
    formShade(ib, [F], { top: 1, bottom: -1 });
    P_(ib, 14, 11, G.INK, 1); P_(ib, 15, 11, G.INK, 1); P_(ib, 16, 12, F, 4); P_(ib, 17, 12, G.NOSE, 1);
    P_(ib, 12, 9, F, 1); P_(ib, 11, 10, F, 1); P_(ib, 3, 13, F, 4); P_(ib, 4, 14, F, 4); P_(ib, 2, 12, F, 3);
    if (collar) { P_(ib, 11, 12, COL, 3); P_(ib, 11, 13, COL, 2); }
    return ib;
  }
  let by = 0, bx = 0, hdy = 0, mouth = 0, tail = 0;
  let L = [[0, 0], [0, 0], [0, 0], [0, 0]];
  if (anim === 'idle') { tail = f & 1; by = 0; }
  if (anim === 'walk') { by = (f & 1) ? -1 : 0; tail = f & 1; const a = [[2, 0], [0, 1], [-2, 0], [0, 0]][f & 3], b = [[-2, 0], [0, 0], [2, 0], [0, 1]][f & 3]; L = [a, b, b, a]; }
  if (anim === 'attack') { bx = [-1, 2, 0][f]; hdy = [1, 0, 0][f]; mouth = f === 1 ? 1 : 0; by = f === 0 ? 1 : 0; }
  const sit = anim === 'sit';
  // far legs
  if (!sit) { leg(ib, 11 + bx, 11 + by, 15 - L[1][1], L[1][0], 1); leg(ib, 4 + bx, 11 + by, 15 - L[3][1], L[3][0], 1); }
  // tail
  const ty = sit ? 12 : 7 + by;
  if (tail) { P_(ib, 2 + bx, ty - 1, F, 3); P_(ib, 1 + bx, ty - 2, F, 3); P_(ib, 1 + bx, ty - 3, F, 4); }
  else { P_(ib, 2 + bx, ty, F, 3); P_(ib, 1 + bx, ty - 1, F, 3); P_(ib, 0 + bx, ty - 2, F, 4); }
  // body
  if (sit) { ib.ellipse(6.5, 11, 4, 3.8, C(F, 2)); ib.ellipse(10, 9, 2.5, 3, C(F, 2)); }
  else ib.ellipse(8 + bx, 9 + by, 5.2, 3, C(F, 2));
  const hx = (sit ? 11 : 13) + bx, hy = (sit ? 3 : 4) + by + hdy;
  ib.ellipse(hx + 0.5, hy + 1.5, 3, 2.8, C(F, 2));
  ib.rect(hx + 2, hy + 2, 3, 2, C(F, 2));
  formShade(ib, [F], { top: 1, bottom: -1 });
  // muzzle, chest, ear, eye, nose
  P_(ib, hx + 3, hy + 2, F, 4); P_(ib, hx + 2, hy + 3, F, 4); P_(ib, hx + 3, hy + 3, F, 4); P_(ib, hx + 4, hy + 3, F, 3);
  P_(ib, hx + 4, hy + 2, G.NOSE, 1); P_(ib, hx + 4, hy + 1, G.NOSE, 0);
  if (mouth) { P_(ib, hx + 3, hy + 4, G.INK, 1); P_(ib, hx + 4, hy + 4, G.NOSE, 4); P_(ib, hx + 2, hy + 4, F, 3); }
  P_(ib, hx + 1, hy + 1, G.EYE, 0); P_(ib, hx + 1, hy, G.EYE, 0); P_(ib, hx + 2, hy, G.EYE, 3);
  P_(ib, hx - 2, hy, F, 1); P_(ib, hx - 2, hy + 1, F, 1); P_(ib, hx - 1, hy - 1, F, 1); P_(ib, hx - 2, hy + 2, F, 0); P_(ib, hx - 1, hy, F, 1);
  if (!sit) for (let x = 7; x <= 11; x++) P_(ib, x + bx, 11 + by, F, 4);
  else for (let y = 9; y <= 12; y++) P_(ib, 11, y, F, 4);
  if (collar) { const cx = hx - 1, cy = hy + 4; P_(ib, cx, cy, COL, 3); P_(ib, cx + 1, cy, COL, 2); P_(ib, cx, cy + 1, COL, 2); P_(ib, cx + 1, cy + 1, G.AMBER, 4); }
  // near legs
  if (sit) { leg(ib, 10, 11, 15, 0, 3); leg(ib, 4, 13, 15, 0, 2); P_(ib, 3, 15, F, 3); }
  else { leg(ib, 12 + bx, 11 + by, 15 - L[0][1], L[0][0], 3); leg(ib, 5 + bx, 11 + by, 15 - L[2][1], L[2][0], 3); }
  return ib;
}

function front(view, anim, f, collar) {
  const ib = new IB(18, 16);
  const down = view === 'down';
  if (anim === 'sleep') {
    ib.ellipse(9, 11.5, 6.5, 3.6, C(F, 2)); formShade(ib, [F], { top: 1, bottom: -1, left: 1, right: -1 });
    if (down) { ib.ellipse(9, 11, 3, 2.2, C(F, 3)); P_(ib, 7, 11, G.INK, 1); P_(ib, 11, 11, G.INK, 1); P_(ib, 9, 12, G.NOSE, 1); P_(ib, 5, 10, F, 1); P_(ib, 13, 10, F, 1); }
    else { P_(ib, 13, 13, F, 4); P_(ib, 14, 12, F, 4); }
    return ib;
  }
  const sit = anim === 'sit';
  let by = 0, lift = [0, 0], tail = (anim === 'idle' || anim === 'walk') ? f & 1 : 0, mouth = 0;
  if (anim === 'walk') { by = (f & 1) ? -1 : 0; lift = [f === 0 ? 1 : 0, f === 2 ? 1 : 0]; }
  if (anim === 'attack') { by = [1, 0, 0][f]; mouth = f === 1 ? 1 : 0; }
  if (sit) by = 1;
  // tail behind
  if (down) { P_(ib, 14 + tail, 7 + by, F, 3); P_(ib, 15 + tail, 6 + by, F, 4); }
  ib.ellipse(9, 10.5 + by, 4.5, 3.4, C(F, 2));
  if (down) {
    ib.ellipse(9, 6 + by, 4.2, 3.6, C(F, 2));
    formShade(ib, [F], { top: 1, bottom: -1, left: 1, right: -1 });
    // ears (floppy), eyes, muzzle
    for (const [x, y, s] of [[4, 4, 1], [4, 5, 1], [4, 6, 0], [5, 3, 2], [14, 4, 1], [14, 5, 0], [14, 6, 0], [13, 3, 1]]) P_(ib, x, y + by, F, s);
    P_(ib, 7, 6 + by, G.EYE, 0); P_(ib, 7, 5 + by, G.EYE, 0); P_(ib, 11, 6 + by, G.EYE, 0); P_(ib, 11, 5 + by, G.EYE, 0);
    P_(ib, 7, 5 + by, G.EYE, 3);
    for (const [x, y] of [[8, 7], [9, 7], [10, 7], [8, 8], [9, 8], [10, 8]]) P_(ib, x, y + by, F, 4);
    P_(ib, 9, 7 + by, G.NOSE, 1); P_(ib, 8, 7 + by, G.NOSE, 0);
    if (mouth) { P_(ib, 9, 9 + by, G.NOSE, 4); P_(ib, 8, 9 + by, G.INK, 1); P_(ib, 10, 9 + by, G.INK, 1); }
    for (let y = 10; y <= 12; y++) for (let x = 8; x <= 10; x++) P_(ib, x, y + by, F, 4);
    if (collar) { for (let x = 6; x <= 12; x++) P_(ib, x, 9 + by, COL, x < 9 ? 3 : 2); P_(ib, 9, 10 + by, G.AMBER, 4); }
  } else {
    ib.ellipse(9, 5 + by, 3.6, 3.2, C(F, 2));
    formShade(ib, [F], { top: 1, bottom: -1, left: 1, right: -1 });
    for (const [x, y, s] of [[5, 3, 1], [5, 4, 1], [5, 5, 0], [13, 3, 1], [13, 4, 0], [13, 5, 0]]) P_(ib, x, y + by, F, s);
    if (collar) for (let x = 6; x <= 12; x++) P_(ib, x, 8 + by, COL, x < 9 ? 3 : 2);
    const tx = 9 + (tail ? 1 : -1);
    P_(ib, tx, 12 + by, F, 3); P_(ib, tx, 11 + by, F, 3); P_(ib, tx + (tail ? 1 : -1), 10 + by, F, 4);
  }
  if (sit) { leg(ib, 6, 12, 15, 0, 3); leg(ib, 11, 12, 15, 0, 2); P_(ib, 4, 15, F, 3); P_(ib, 14, 15, F, 2); }
  else { leg(ib, 6, 12 + by, 15 - lift[0], 0, 3); leg(ib, 11, 12 + by, 15 - lift[1], 0, 2); }
  return ib;
}

export function draw(fur, collar, dir, anim, frame) {
  const view = dir === 'left' || dir === 'right' ? 'side' : dir;
  let ib = view === 'side' ? side(anim, frame | 0, collar) : front(view, anim, frame | 0, collar);
  ib.outline(OUT, false, isInk);
  if (dir === 'left') ib = ib.mirrored();
  return { px: ib.toPx(lutFor(fur | 0, collar | 0)), ax: dir === 'left' ? 8 : 9, ay: 15 };
}
