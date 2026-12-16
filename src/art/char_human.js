// Human composer (player, settlers, trader, raiders, ghouls). 16x24 frames, anchor (8,23) at the feet.
// Every layer is drawn in material groups (char_core.js: SKIN/HAIR/TOP/BOT/HAT/FACE/BACK masks plus
// fixed materials) into an indexed buffer, then recoloured for the spec through one LUT.
// Grid (rest pose): head outline y2, head interior y3..9, chin line y10, torso y11..16, belt y17,
// legs y18..20, shoes y21..22, outline y23. Light from the top-left.
import { G, code, IB, tpl, OUT, makeLUT, ramp5 } from './char_core.js';
import { hairT, hatT, beardT } from './char_hair.js';
import { SKINS, HAIR_COLORS, EYE_COLORS, PAINTS } from './palette.js';
import { col, mix } from './core.js';

export const HW = 16, HH = 24;
const C = code;
const K2 = C(G.INK, 2);

// ---------------------------------------------------------------- poses
// view: 'down' | 'up' | 'side' (facing right; 'left' is mirrored by the caller).
// arms: [off arm, tool arm] as hand positions {x,y} (x = left pixel of the 2px arm).
// down/up: off = screen-left arm (shoulder x3), tool = screen-right arm (shoulder x11).
// side: off = far arm, tool = near arm (both shoulder x6).
export function getPose(view, anim, f, body = 'human') {
  const P = { by: 0, hx: 0, hy: 0, face: 'normal', sit: false, armFront: false, toolBehind: false, legs: null, arms: null, angle: 0, ghoul: body === 'ghoul' };
  f |= 0;
  let A0, A1;
  if (view === 'side') {
    P.legs = { fx: 0, fl: 0, bx: 0, bl: 0 };
    A0 = [6, 16]; A1 = [6, 16];
    switch (anim) {
      case 'walk': {
        const ph = f & 3;
        P.by = ph === 0 || ph === 2 ? 1 : 0;
        if (ph === 0) { P.legs = { fx: 2, fl: 0, bx: -2, bl: 0 }; A1 = [4, 16]; A0 = [8, 16]; }
        if (ph === 1) P.legs = { fx: 0, fl: 0, bx: 0, bl: 1 };
        if (ph === 2) { P.legs = { fx: -2, fl: 0, bx: 2, bl: 0 }; A1 = [8, 16]; A0 = [4, 16]; }
        if (ph === 3) P.legs = { fx: 0, fl: 1, bx: 0, bl: 0 };
        break;
      }
      case 'use': case 'attack': {
        const k = Math.min(f, 2);
        P.by = [0, 1, 1][k]; P.hx = [-1, 0, 1][k];
        A1 = [[3, 6], [11, 11], [11, 16]][k];
        A0 = [[5, 15], [7, 15], [8, 15]][k];
        P.angle = [-Math.PI / 2, Math.PI / 4, (3 * Math.PI) / 4][k];
        P.legs = [{ fx: 1, fl: 0, bx: -1, bl: 0 }, { fx: 2, fl: 0, bx: -2, bl: 0 }, { fx: 2, fl: 0, bx: -2, bl: 0 }][k];
        break;
      }
      case 'shoot': {
        const k = Math.min(f, 2);
        P.by = k === 1 ? 1 : 0; P.hx = k === 1 ? -1 : 0;
        A1 = [[11, 13], [10, 13], [11, 13]][k]; A0 = [[10, 13], [9, 13], [10, 13]][k];
        P.angle = Math.PI / 4;
        P.legs = { fx: 2, fl: 0, bx: -2, bl: 0 };
        break;
      }
      case 'hurt':
        P.hx = -1; P.hy = -1; P.face = 'hurt';
        A1 = [3, 13]; A0 = [9, 12];
        P.legs = { fx: 1, fl: 0, bx: -2, bl: 0 };
        break;
      case 'sit': P.sit = true; P.by = 3; A1 = [9, 15]; A0 = [8, 15]; break;
      case 'dead': P.sit = true; P.by = 3; P.hx = 1; P.hy = 1; P.face = 'closed'; A1 = [7, 17]; A0 = [6, 17]; break;
      default: P.by = f & 1; // idle
    }
  } else {
    P.legs = { ll: 0, rl: 0, spread: 0 };
    A0 = [3, 16]; A1 = [11, 16];
    switch (anim) {
      case 'walk': {
        const ph = f & 3;
        P.by = ph === 0 || ph === 2 ? 1 : 0;
        if (ph === 0) { P.legs = { ll: 0, rl: 1 }; A0 = [3, 17]; A1 = [11, 15]; }
        if (ph === 2) { P.legs = { ll: 1, rl: 0 }; A0 = [3, 15]; A1 = [11, 17]; }
        break;
      }
      case 'use': case 'attack': {
        const k = Math.min(f, 2);
        P.by = [0, 1, 1][k]; P.hy = [-1, 0, 0][k];
        if (view === 'down') {
          A1 = [[12, 6], [12, 12], [9, 16]][k];
          P.angle = [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4][k];
          P.armFront = true;
        } else {
          A1 = [[12, 6], [11, 9], [10, 10]][k];
          P.angle = -Math.PI / 4;
          if (k === 0) P.armFront = true; else P.toolBehind = true;
        }
        break;
      }
      case 'shoot': {
        const k = Math.min(f, 2);
        P.by = k === 1 ? 1 : 0;
        if (view === 'down') { A0 = [5, 15]; A1 = [9, 15]; P.angle = (3 * Math.PI) / 4; P.armFront = true; }
        else { A0 = [5, 12]; A1 = [9, 12]; P.angle = -Math.PI / 4; P.toolBehind = true; }
        break;
      }
      case 'hurt': P.hy = -1; P.face = 'hurt'; A0 = [2, 13]; A1 = [12, 13]; P.legs = { ll: 0, rl: 0, spread: 1 }; break;
      case 'sit': P.sit = true; P.by = 3; A0 = [4, 16]; A1 = [10, 16]; break;
      case 'dead': P.sit = true; P.by = 3; P.hy = 1; P.face = 'closed'; A0 = [3, 17]; A1 = [11, 17]; break;
      default: P.by = f & 1;
    }
  }
  if (P.ghoul) {
    // hunched: head sunk forward between raised shoulders, long dangling arms
    if (view === 'side') { P.hx += 2; P.hy += 2; } else P.hy += 2;
    if (anim !== 'use' && anim !== 'attack') { A0 = [A0[0], A0[1] + 3]; A1 = [A1[0], A1[1] + 3]; }
    if (anim === 'attack' || anim === 'use') {
      const k = Math.min(f, 2);
      if (view === 'side') { A1 = [[9, 5], [12, 11], [12, 17]][k]; A0 = [[7, 6], [11, 10], [10, 16]][k]; }
      else { A0 = [[2, 6], [3, 13], [6, 17]][k]; A1 = [[12, 6], [12, 13], [9, 17]][k]; P.armFront = true; P.toolBehind = false; }
    }
  }
  P.arms = [{ x: A0[0], y: A0[1] + P.by }, { x: A1[0], y: A1[1] + P.by }];
  return P;
}

// Hand position of the tool arm relative to the anchor (8,23) + item angle.
export function handInfo(view, anim, f) {
  const P = getPose(view, anim, f);
  const a = P.arms[1];
  return { x: a.x + 1 - 8, y: a.y - 23, behind: P.toolBehind || (view === 'up' && !P.armFront), angle: P.angle };
}

// ---------------------------------------------------------------- head templates
let HEAD = null;
function headT() {
  if (HEAD) return HEAD;
  const S = G.SKIN;
  const front = tpl(['...333222...', '.3332222222.', '.3322222222.', '.3222222221.', '.3222222221.', '.2222222211.', '..22222211..', '..kkkkkkkk..'], S);
  HEAD = {
    down: front, up: front,
    side: tpl(['...333222...', '.3332222222.', '.3322222222.', '.32222222222', '.32222222222', '.2222222222.', '..22222222..', '..kkkkkkk...'], S),
  };
  return HEAD;
}

// ---------------------------------------------------------------- tiny drawing helpers
const isInk = (c) => c >> 3 === G.INK;
// 2px-wide limb from (x0,y0) to (x1,y1). seg(i,n) -> group for point i of n (or null = skin).
function limb(ib, x0, y0, x1, y1, side, segG, thin = false, mark = null) {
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
    const g = segG(i, n);
    const hand = i === n - 1;
    const sA = vertical ? (side < 0 ? 3 : 2) : 3, sB = vertical ? (side < 0 ? 2 : 1) : 1;
    const cA = C(g, hand ? Math.min(sA + 0, 3) : sA), cB = C(g, sB);
    if (thin) { ib.set(vertical ? px + (side < 0 ? 0 : 1) : px, vertical ? py : py, C(g, 2)); if (mark) mark.push([vertical ? px + (side < 0 ? 0 : 1) : px, py]); continue; }
    ib.set(px, py, cA);
    if (vertical) ib.set(px + 1, py, cB); else ib.set(px, py + 1, cB);
    if (mark) { mark.push([px, py]); mark.push(vertical ? [px + 1, py] : [px, py + 1]); }
  }
}
// Darken body pixels right of / below a freshly drawn limb (cast shadow, light from top-left).
function castShade(ib, pts) {
  const own = new Set(pts.map(([x, y]) => y * 32 + x));
  for (const [x, y] of pts) {
    for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) {
      if (own.has(ny * 32 + nx)) continue;
      const c = ib.get(nx, ny);
      if (!c || isInk(c)) continue;
      ib.set(nx, ny, (c & ~7) | Math.max(0, (c & 7) - 1));
    }
  }
}
function fillShaded(ib, x0, x1, y0, y1, g, light = true) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let s = 2;
    if (x === x0 && light) s = 3;
    if (x === x1) s = 1;
    if (y === y0 && x < x1) s = 3;
    if (y === y1) s = Math.max(1, s - 1);
    ib.set(x, y, C(g, s));
  }
}
// Erase hair pixels above row y (hat clipping).
function clipHair(ib, yMax, x0 = 0, x1 = 15) {
  for (let y = 0; y < yMax; y++) for (let x = x0; x <= x1; x++) { const c = ib.get(x, y); if (c && (c >> 3 === G.HAIR)) ib.set(x, y, 0); }
}

// ---------------------------------------------------------------- style data
// Sleeve: len = sleeve segments from the shoulder (rest arm = 6 points), g = sleeve group,
// cuff = group of the last sleeve segment.
const SLEEVE = {
  tee: { len: 2 }, tank: { len: 0 }, jacket: { len: 5 }, hoodie: { len: 5 }, poncho: { len: 5, hide: true },
  vest: { len: 5, g: G.SHIRT }, coat: { len: 5 }, sweater: { len: 5 }, tunic: { len: 2 },
  furcoat: { len: 5, cuff: G.FUR }, scrap: { len: 3 }, steel: { len: 5 }, relic: { len: 5, g: G.DARK, cuff: G.TECH },
  rags: { len: 2 }, jumpsuit: { len: 3, g: G.DARK },
};
const LONG_TOP = { coat: 1, furcoat: 1 };
const COVERS_BELT = { jacket: 1, coat: 1, furcoat: 1, poncho: 1, tunic: 1, hoodie: 1, relic: 1, rags: 1, sweater: 1 };

// ---------------------------------------------------------------- compose
export function composeHuman(spec, view, anim, frame, extra = null) {
  const P = getPose(view, anim, frame, spec.body);
  const ib = new IB(HW, HH);
  const X = {
    ib, P, spec, view, extra: extra || {},
    headX: 2 + P.hx, headY: 3 + P.by + P.hy, T: 11 + P.by,
    thin: !!P.ghoul, flash: !!(extra && extra.flash),
  };
  if (view === 'side') composeSide(X); else composeFront(X);
  ib.outline(OUT, false, isInk);
  return ib;
}

function composeFront(X) {
  const { ib, P, view, spec } = X;
  const down = view === 'down';
  backPart(X, down ? 'behind' : null);
  if (down) hairBack(X);
  if (P.toolBehind) { arm(X, 1); weapon(X, true); }
  if (!P.sit) legsFront(X);
  topFront(X);
  if (P.sit) legsFront(X);
  lightPart(X, 'hip');
  if (down) backPart(X, 'straps');
  arm(X, 0);
  if (!P.toolBehind && !P.armFront) { arm(X, 1); }
  lightPart(X, 'hand');
  if (!P.toolBehind && !P.armFront) weapon(X, false);
  headPart(X);
  if (!down) backPart(X, 'full');
  if (P.armFront) { arm(X, 1); weapon(X, false); }
  extraPart(X);
}

function composeSide(X) {
  const { P } = X;
  arm(X, 0, true);
  lightPart(X, 'hand');
  backPart(X, 'full');
  if (!P.sit) legsSide(X);
  topSide(X);
  if (P.sit) legsSide(X);
  lightPart(X, 'hip');
  headPart(X);
  backPart(X, 'straps');
  arm(X, 1);
  weapon(X, false);
  extraPart(X);
}

// ---------------------------------------------------------------- arms
function arm(X, idx, far = false) {
  const { ib, P, spec, view, T } = X;
  const sl = SLEEVE[spec.top] || SLEEVE.tee;
  const a = P.arms[idx];
  let sx, side;
  if (view === 'side') { sx = 6; side = -1; } else { sx = idx === 0 ? 3 : 11; side = idx === 0 ? -1 : 1; }
  // poncho hides arms at rest: only the hands peek out under the hem
  const rest = view !== 'side' && Math.abs(a.x - sx) <= 1 && a.y >= T + 4;
  if (sl.hide && rest) { ib.set(a.x, T + 6, C(G.SKIN, 2)); ib.set(a.x + 1, T + 6, C(G.SKIN, 1)); return; }
  if (sl.hide && view === 'side' && a.y >= T + 4 && Math.abs(a.x - sx) <= 2) { ib.set(a.x + 1, T + 6, C(G.SKIN, 2)); return; }
  const sg = sl.g || G.TOP, len = sl.len;
  const ghoulArm = X.thin;
  const segG = (i, n) => {
    if (i === n - 1) return spec.gloves ? G.LEATHER : G.SKIN;
    if (i < len) return sl.cuff && i === len - 1 ? sl.cuff : sg;
    return G.SKIN;
  };
  const pts = [];
  const sub = new IB(HW, HH);
  limb(sub, sx, T, a.x, a.y, side, segG, ghoulArm, pts);
  if (X.extra.armband && idx === 0 && pts.length > 2) { const p = pts[2 * (ghoulArm ? 1 : 1)]; if (p) { sub.set(p[0], p[1], C(G.RAG, 3)); if (!ghoulArm) sub.set(p[0] + 1, p[1], C(G.RAG, 2)); } }
  if (far) sub.shade(0, 0, HW, HH, -1);
  ib.blit(sub);
  if (!far) castShade(ib, pts);
  // shoulder pads
  if (spec.top === 'scrap' || spec.top === 'steel' || X.extra.pad) {
    const g = spec.top === 'steel' ? G.METAL : G.RUST;
    if (view === 'side') { if (!far) { ib.hline(4, 8, T, C(g, 3)); ib.hline(4, 7, T + 1, C(g, 1)); ib.set(5, T, C(g, 4)); } }
    else if (idx === 0) { ib.hline(2, 4, T, C(g, 3)); ib.set(2, T, C(g, 4)); ib.hline(2, 4, T + 1, C(g, 2)); }
    else { ib.hline(11, 13, T, C(g, 2)); ib.hline(11, 13, T + 1, C(g, 1)); }
    if (X.extra.spikes && !far) { if (view === 'side') { ib.set(5, T - 1, C(G.METAL, 4)); ib.set(7, T - 1, C(G.METAL, 3)); } else if (idx === 0) ib.set(2, T - 1, C(G.METAL, 4)); else ib.set(13, T - 1, C(G.METAL, 3)); }
  }
}

// ---------------------------------------------------------------- legs & bottoms & feet
function shoeFront(X, x0, x1, yb, outer) {
  const { ib, spec } = X;
  const ft = spec.feet || 'shoes';
  const ext = outer < 0 ? x0 - 1 : x1 + 1;
  if (ft === 'barefoot') { ib.hline(x0, x1, yb - 1, C(G.SKIN, 2)); ib.hline(x0, x1, yb, C(G.SKIN, 1)); ib.set(ext, yb, C(G.SKIN, 1)); return; }
  if (ft === 'wraps') { ib.hline(x0, x1, yb - 1, C(G.TAN, 3)); ib.hline(x0, x1, yb, C(G.TAN, 1)); ib.set(ext, yb, C(G.TAN, 1)); ib.hline(x0, x1, yb - 2, C(G.TAN, 2)); return; }
  if (ft === 'snowboots') {
    ib.hline(x0, x1, yb - 2, C(G.FUR, 3)); ib.set(outer < 0 ? x0 : x1, yb - 2, C(G.FUR, 4));
    ib.hline(x0, x1, yb - 1, C(G.DARK, 3)); ib.hline(x0 - (outer < 0 ? 1 : 0), x1 + (outer > 0 ? 1 : 0), yb, C(G.DARK, 1));
    return;
  }
  ib.hline(x0, x1, yb - 1, C(G.LEATHER, 3)); ib.set(outer < 0 ? x0 : x1, yb - 1, C(G.LEATHER, outer < 0 ? 4 : 2));
  ib.hline(x0, x1, yb, C(G.LEATHER, 1)); ib.set(ext, yb, C(G.LEATHER, 1));
  if (ft === 'boots') { ib.hline(x0, x1, yb - 2, C(G.LEATHER, 2)); ib.set(outer < 0 ? x0 : x1, yb - 2, C(G.LEATHER, 3)); }
}
function legsFront(X) {
  const { ib, P, spec } = X;
  const g = G.BOT, b = spec.bottom || 'pants';
  if (P.sit) {
    // knees toward the camera, shoes below
    if (b === 'skirt' || b === 'longskirt') { ib.hline(3, 12, 19, C(g, 3)); ib.hline(3, 12, 20, C(g, 2)); ib.hline(4, 11, 21, C(g, 1)); }
    else {
      for (const [x0, x1] of [[4, 7], [8, 11]]) { ib.hline(x0, x1, 19, C(g, 3)); ib.hline(x0, x1, 20, C(g, 2)); ib.set(x1, 19, C(g, 2)); ib.set(x1, 20, C(g, 1)); }
      if (b === 'shorts' || b === 'ragpants') { ib.hline(4, 7, 20, C(G.SKIN, 2)); ib.hline(8, 11, 20, C(G.SKIN, 1)); }
    }
    shoeFront(X, 4, 6, 22, -1); shoeFront(X, 9, 11, 22, 1);
    return;
  }
  const L = P.legs, sp = L.spread || 0;
  const thin = X.thin;
  const legs = thin ? [[6, 6, L.ll, -1], [9, 9, L.rl, 1]] : [[5 - sp, 7 - sp, L.ll, -1], [8 + sp, 10 + sp, L.rl, 1]];
  // hips
  ib.hline(thin ? 6 : 5, thin ? 9 : 10, 18, C(g, 2)); ib.set(thin ? 6 : 5, 18, C(g, 3)); ib.set(thin ? 9 : 10, 18, C(g, 1));
  for (const [x0, x1, lift, side] of legs) {
    const yb = 22 - lift;
    for (let y = 19; y <= yb - 2; y++) for (let x = x0; x <= x1; x++) {
      let s = 2;
      if (side < 0) s = x === x0 ? 3 : x === x1 ? 1 : 2; else s = x === x0 ? 1 : x === x1 ? 1 : 2;
      let grp = g;
      if ((b === 'shorts') && y >= 20) grp = G.SKIN;
      if (b === 'ragpants' && (y >= 20 || (y === 19 && (x & 1)))) grp = G.SKIN;
      ib.set(x, y, C(grp, s));
    }
    if (b === 'cargo') { ib.set(side < 0 ? x0 : x1, 19, C(g, 1)); ib.set(side < 0 ? x0 - 1 : x1 + 1, yb - 2, C(g, side < 0 ? 2 : 1)); }
    shoeFront(X, x0, x1, yb, side);
  }
  if (b === 'skirt') { ib.hline(5, 10, 18, C(g, 3)); ib.hline(4, 11, 19, C(g, 2)); ib.set(4, 19, C(g, 3)); ib.hline(4, 11, 20, C(g, 1)); ib.set(6, 20, C(g, 2)); ib.set(9, 20, C(g, 2)); }
  if (b === 'longskirt') { ib.hline(5, 10, 18, C(g, 3)); ib.hline(4, 11, 19, C(g, 2)); ib.hline(4, 11, 20, C(g, 2)); ib.hline(3, 12, 21, C(g, 1)); ib.set(4, 19, C(g, 3)); ib.set(4, 20, C(g, 3)); ib.set(7, 20, C(g, 1)); ib.set(7, 21, C(g, 0)); }
}
function legsSide(X) {
  const { ib, P, spec } = X;
  const g = G.BOT, b = spec.bottom || 'pants';
  const ft = spec.feet || 'shoes';
  const footG = ft === 'snowboots' ? G.DARK : ft === 'wraps' ? G.TAN : ft === 'barefoot' ? G.SKIN : G.LEATHER;
  const shoe = (x, yb, near) => {
    const d = near ? 0 : 1;
    ib.hline(x, x + 2, yb - 1, C(footG, 3 - d)); ib.hline(x, x + 3, yb, C(footG, 1 - d * 0));
    if (ft === 'boots') ib.hline(x, x + 1, yb - 2, C(G.LEATHER, 2 - d));
    if (ft === 'snowboots') ib.hline(x, x + 1, yb - 2, C(G.FUR, 3 - d));
  };
  if (P.sit) {
    if (b === 'skirt' || b === 'longskirt') { ib.hline(4, 11, 18, C(g, 3)); ib.hline(4, 12, 19, C(g, 2)); ib.hline(9, 12, 20, C(g, 1)); }
    else { ib.hline(5, 11, 18, C(g, 3)); ib.hline(5, 11, 19, C(g, 2)); ib.set(11, 19, C(g, 1)); }
    const sk = b === 'shorts' || b === 'ragpants' || b === 'skirt' ? G.SKIN : g;
    ib.set(10, 20, C(sk, 2)); ib.set(11, 20, C(sk, 1)); ib.set(10, 21, C(sk, 2)); ib.set(11, 21, C(sk, 1));
    shoe(10, 22, true);
    return;
  }
  const L = P.legs;
  ib.hline(5, 9, 18, C(g, 2)); ib.set(5, 18, C(g, 1));
  const leg = (dx, lift, near) => {
    const yb = 22 - lift;
    const xt = 6, xb = 6 + dx;
    for (let y = 19; y <= yb - 2; y++) {
      const t = (y - 19) / Math.max(1, yb - 2 - 19 + 1);
      const xx = Math.round(xt + (xb - xt) * t);
      let grp = g;
      if ((b === 'shorts' || b === 'ragpants') && y >= 20) grp = G.SKIN;
      ib.set(xx, y, C(grp, near ? 3 : 1)); ib.set(xx + 1, y, C(grp, near ? 2 : 1));
    }
    shoe(xb, yb, near);
  };
  leg(L.bx, L.bl, false);
  leg(L.fx, L.fl, true);
  if (b === 'skirt') { ib.hline(5, 9, 18, C(g, 3)); ib.hline(4, 10, 19, C(g, 2)); ib.hline(4, 10, 20, C(g, 1)); }
  if (b === 'longskirt') { ib.hline(5, 9, 18, C(g, 3)); ib.hline(4, 10, 19, C(g, 2)); ib.hline(4, 11, 20, C(g, 2)); ib.hline(3, 11, 21, C(g, 1)); }
  if (b === 'cargo') ib.set(7, 19, C(g, 1));
}

// ---------------------------------------------------------------- tops
function belt(ib, x0, x1, y, buckle) {
  ib.hline(x0, x1, y, C(G.LEATHER, 2)); ib.set(x0, y, C(G.LEATHER, 3));
  if (buckle) ib.set(buckle, y, C(G.METAL, 4));
}
function topFront(X) {
  const { ib, spec, T, view, P } = X;
  const st = spec.top || 'tee';
  const down = view === 'down';
  const x0 = X.thin ? 6 : 5, x1 = X.thin ? 9 : 10;
  const tg = G.TOP;
  const base = st === 'vest' ? G.SHIRT : st === 'relic' || st === 'jumpsuit' ? G.DARK : tg;
  fillShaded(ib, x0, x1, T, T + 5, base);
  if (!COVERS_BELT[st]) belt(ib, x0, x1, T + 6, down ? 7 : 0);
  const P_ = (x, y, g, s) => ib.set(x, y, C(g, s));
  switch (st) {
    case 'tee': if (down) { P_(7, T, G.SKIN, 1); P_(8, T, G.SKIN, 1); } break;
    case 'tank':
      if (down) { for (let x = 6; x <= 9; x++) P_(x, T, G.SKIN, 2); P_(7, T + 1, G.SKIN, 1); P_(8, T + 1, G.SKIN, 1); P_(6, T, tg, 3); P_(9, T, tg, 2); }
      else { P_(5, T, G.SKIN, 3); P_(10, T, G.SKIN, 2); }
      break;
    case 'jacket': case 'coat': case 'furcoat': {
      const fur = st === 'furcoat';
      if (down) {
        for (let y = T; y <= T + 5; y++) { P_(7, y, G.SHIRT, y === T ? 1 : 3); P_(8, y, G.SHIRT, y === T ? 1 : 2); P_(6, y, tg, 1); }
        P_(6, T, fur ? G.FUR : tg, 4); P_(9, T, fur ? G.FUR : tg, 3);
        if (fur) { for (let y = T + 1; y <= T + 5; y++) { P_(6, y, G.FUR, 3); P_(9, y, G.FUR, 2); } P_(5, T, G.FUR, 4); P_(10, T, G.FUR, 3); P_(4, T - 1, G.FUR, 4); P_(11, T - 1, G.FUR, 3); }
        else { P_(5, T - 1, tg, 3); P_(10, T - 1, tg, 2); }
      } else { P_(7, T + 1, tg, 1); P_(7, T + 2, tg, 1); for (let x = 5; x <= 10; x++) P_(x, T, fur ? G.FUR : tg, fur ? 3 : 3); }
      // hem / tails
      const tails = LONG_TOP[st] ? 3 : 0;
      for (let j = 0; j <= tails; j++) {
        const y = T + 6 + j;
        for (let x = x0 - (j > 0 ? 1 : 0); x <= x1 + (j > 0 ? 1 : 0); x++) {
          if (down && (x === 7 || x === 8) && j >= 0) { if (j === 0) P_(x, y, G.SHIRT, 1); continue; }
          if (!down && j > 0 && (x === 7 || x === 8)) { if (x === 7) P_(x, y, tg, 0); else continue; }
          let s = x <= x0 ? 3 : x >= x1 ? 1 : 2;
          if (j === tails) s = Math.max(1, s - 1);
          P_(x, y, fur && j === tails ? G.FUR : tg, fur && j === tails ? 3 : s);
        }
      }
      if (down && !fur && st === 'coat') { P_(6, T + 2, G.METAL, 3); P_(6, T + 4, G.METAL, 3); }
      break;
    }
    case 'hoodie':
      if (down) {
        for (let x = 5; x <= 10; x++) P_(x, T, tg, 3);
        P_(4, T - 1, tg, 3); P_(11, T - 1, tg, 2);
        P_(7, T + 1, G.SHIRT, 4); P_(8, T + 1, G.SHIRT, 3); P_(7, T + 2, G.SHIRT, 3);
        for (let x = 6; x <= 9; x++) P_(x, T + 3, tg, 1); P_(6, T + 4, tg, 1); P_(9, T + 4, tg, 1);
      } else { for (let x = 6; x <= 9; x++) { P_(x, T, tg, 3); P_(x, T + 1, tg, 3); P_(x, T + 2, tg, 1); } P_(6, T + 1, tg, 4); }
      for (let x = x0; x <= x1; x++) P_(x, T + 6, tg, x === x0 ? 2 : 1);
      break;
    case 'poncho': {
      const w = [[4, 11], [3, 12], [2, 13], [2, 13], [2, 13], [2, 13]];
      for (let j = 0; j < 6; j++) for (let x = w[j][0]; x <= w[j][1]; x++) {
        let s = x <= w[j][0] ? 3 : x >= w[j][1] ? 1 : 2;
        if (j === 3) s = (x & 1) ? 4 : 1;
        if (j === 0 && x < w[j][1]) s = 3;
        P_(x, T + j, tg, s);
      }
      for (let x = 2; x <= 13; x++) P_(x, T + 6, tg, (x & 1) ? 1 : 0);
      if (down) { P_(7, T, G.SKIN, 1); P_(8, T, G.SKIN, 1); }
      break;
    }
    case 'vest':
      for (let y = T; y <= T + 5; y++) { P_(x0, y, tg, 3); P_(x0 + 1, y, tg, 2); P_(x1 - 1, y, tg, 2); P_(x1, y, tg, 1); if (!down) for (let x = x0 + 2; x <= x1 - 2; x++) P_(x, y, tg, y === T ? 3 : 2); }
      if (down) { P_(x0, T + 3, tg, 1); P_(x1, T + 3, tg, 0); P_(7, T, G.SHIRT, 1); P_(8, T, G.SHIRT, 1); }
      else for (let x = x0 + 1; x <= x1 - 1; x++) P_(x, T, G.SHIRT, 3);
      break;
    case 'sweater':
      for (let x = x0; x <= x1; x++) { P_(x, T, tg, (x & 1) ? 3 : 4); P_(x, T + 2, tg, x === x1 ? 1 : 3); P_(x, T + 5, tg, (x & 1) ? 1 : 2); P_(x, T + 6, tg, (x & 1) ? 1 : 2); }
      break;
    case 'tunic':
      for (let x = x0; x <= x1; x++) { P_(x, T + 6, tg, x === x0 ? 2 : 1); if (x & 1) P_(x, T + 7, tg, 1); }
      P_(6, T + 2, tg, 1); P_(9, T + 3, tg, 1); P_(8, T + 1, tg, 3);
      for (let x = x0; x <= x1; x++) P_(x, T + 4, G.STRAW, x === x0 ? 3 : 2);
      if (down) { P_(7, T, G.SKIN, 1); P_(8, T, G.SKIN, 1); P_(7, T + 5, G.STRAW, 1); }
      break;
    case 'scrap':
      if (down) { for (let y = T + 1; y <= T + 3; y++) for (let x = 6; x <= 9; x++) P_(x, y, G.RUST, x === 6 || y === T + 1 ? 3 : 2); P_(6, T + 1, G.METAL, 4); P_(9, T + 3, G.METAL, 3); P_(9, T + 1, G.RUST, 1); }
      else { for (let y = T + 1; y <= T + 4; y++) for (let x = 5; x <= 10; x++) P_(x, y, G.RUST, x === 5 ? 3 : x === 10 ? 1 : 2); P_(7, T + 2, G.METAL, 4); }
      for (let x = x0; x <= x1; x++) P_(x, T + 4, G.LEATHER, 1);
      break;
    case 'steel':
      for (let y = T; y <= T + 4; y++) for (let x = x0; x <= x1; x++) P_(x, y, G.METAL, x === x0 ? 3 : x === x1 ? 1 : (x === 7 && down) ? 4 : 2);
      for (let x = x0; x <= x1; x++) P_(x, T + 4, G.METAL, 1);
      if (down) { P_(6, T + 1, G.METAL, 4); P_(9, T + 1, G.METAL, 3); }
      break;
    case 'relic':
      for (let y = T + 1; y <= T + 5; y++) { P_(6, y, G.TECH, 2); P_(9, y, G.TECH, 1); }
      if (down) { P_(7, T + 2, G.TECH, 4); P_(8, T + 2, G.TECH, 3); }
      for (let x = x0; x <= x1; x++) { P_(x, T, G.TECH, x === x0 ? 3 : 2); P_(x, T + 6, G.DARK, 1); }
      break;
    case 'rags':
      for (let x = x0; x <= x1; x++) { if (x & 1) P_(x, T + 5, G.SKIN, 1); P_(x, T + 6, (x & 1) ? G.SKIN : tg, 1); }
      P_(x0 + 1, T + 2, G.SKIN, 2); if (down) P_(x1 - 1, T + 1, G.SKIN, 1);
      break;
    case 'jumpsuit':
      for (let y = T; y <= T + 5; y++) P_(7, y, G.TECH, 1);
      P_(x0, T + 1, G.TECH, 2); P_(x1, T + 3, G.SKIN, 1); P_(x0 + 1, T + 4, G.SKIN, 2);
      break;
  }
}
function topSide(X) {
  const { ib, spec, T } = X;
  const st = spec.top || 'tee';
  const tg = G.TOP;
  const base = st === 'vest' ? G.SHIRT : st === 'relic' || st === 'jumpsuit' ? G.DARK : tg;
  const x0 = X.thin ? 6 : 5, x1 = 9;
  for (let y = T; y <= T + 5; y++) for (let x = x0; x <= x1; x++) {
    let s = 2;
    if (x === x0) s = 1;
    if (y === T) s = 3;
    if (y === T + 5) s = Math.max(1, s - 1);
    ib.set(x, y, C(base, s));
  }
  if (X.thin) { ib.set(10, T, C(base, 3)); ib.set(10, T + 1, C(base, 2)); } // hunched chest
  if (!COVERS_BELT[st]) belt(ib, x0, x1, T + 6, 0);
  const P_ = (x, y, g, s) => ib.set(x, y, C(g, s));
  switch (st) {
    case 'tee': P_(9, T, G.SKIN, 1); break;
    case 'tank': P_(9, T, G.SKIN, 2); P_(8, T, G.SKIN, 2); break;
    case 'jacket': case 'coat': case 'furcoat': {
      const fur = st === 'furcoat';
      for (let y = T; y <= T + 5; y++) P_(9, y, fur ? G.FUR : G.SHIRT, fur ? 3 : 2);
      P_(8, T - 1, fur ? G.FUR : tg, 3); P_(5, T - 1, fur ? G.FUR : tg, 2);
      const tails = LONG_TOP[st] ? 3 : 0;
      for (let j = 0; j <= tails; j++) for (let x = 4 + (j ? 0 : 1); x <= 9 + (j ? 1 : 0); x++) P_(x, T + 6 + j, fur && j === tails ? G.FUR : tg, j === tails ? 1 : x <= 5 ? 1 : 2);
      break;
    }
    case 'hoodie': P_(5, T, tg, 3); P_(5, T + 1, tg, 3); P_(5, T + 2, tg, 1); P_(4, T, tg, 2); P_(4, T + 1, tg, 1); P_(9, T + 1, G.SHIRT, 4); for (let x = x0; x <= x1; x++) P_(x, T + 6, tg, 1); P_(8, T + 3, tg, 1); P_(9, T + 3, tg, 1); break;
    case 'poncho': for (let j = 0; j < 7; j++) for (let x = 4 - (j > 1 ? 1 : 0); x <= 10 + (j > 1 ? 1 : 0); x++) P_(x, T + j, tg, j === 6 ? ((x & 1) ? 1 : 0) : j === 3 ? ((x & 1) ? 4 : 1) : x <= 4 ? 1 : j === 0 ? 3 : 2); break;
    case 'vest': for (let y = T; y <= T + 5; y++) { P_(5, y, tg, 1); P_(6, y, tg, 2); P_(7, y, tg, 2); } P_(9, T + 3, tg, 2); break;
    case 'sweater': for (let x = x0; x <= x1; x++) { P_(x, T, tg, (x & 1) ? 3 : 4); P_(x, T + 2, tg, 3); P_(x, T + 5, tg, (x & 1) ? 1 : 2); P_(x, T + 6, tg, (x & 1) ? 1 : 2); } break;
    case 'tunic': for (let x = x0; x <= x1; x++) { P_(x, T + 6, tg, 1); if (x & 1) P_(x, T + 7, tg, 1); P_(x, T + 4, G.STRAW, 2); } break;
    case 'scrap': for (let y = T + 1; y <= T + 3; y++) for (let x = 8; x <= 10; x++) P_(x, y, G.RUST, x === 10 ? 1 : 3); P_(9, T + 1, G.METAL, 4); for (let x = x0; x <= x1; x++) P_(x, T + 4, G.LEATHER, 1); break;
    case 'steel': for (let y = T; y <= T + 4; y++) for (let x = x0; x <= 10; x++) P_(x, y, G.METAL, x === 10 ? 2 : x === x0 ? 1 : y === T ? 4 : 3); break;
    case 'relic': for (let y = T + 1; y <= T + 5; y++) P_(8, y, G.TECH, 2); P_(9, T + 2, G.TECH, 4); for (let x = x0; x <= x1; x++) P_(x, T, G.TECH, 2); break;
    case 'rags': P_(6, T + 5, G.SKIN, 1); P_(8, T + 5, G.SKIN, 1); P_(9, T + 2, G.SKIN, 2); P_(7, T + 6, G.SKIN, 1); break;
    case 'jumpsuit': for (let y = T; y <= T + 5; y++) P_(8, y, G.TECH, 1); P_(9, T + 4, G.SKIN, 1); break;
  }
}

// ---------------------------------------------------------------- head, hair, face gear, hats
function headPart(X) {
  const { ib, P, spec, view } = X;
  const t = headT();
  const hx = X.headX, hy = X.headY;
  ib.blit(view === 'side' ? t.side : t.down, hx, hy);
  const hair = hairT()[spec.hair] || hairT().short;
  const hat = spec.hat && spec.hat !== 'none' ? hatT()[spec.hat] : null;
  const ears = hair.ears && (!hat || hat.ears);
  // ears + face
  if (view === 'down') {
    if (ears) { ib.set(hx, hy + 3, C(G.SKIN, 3)); ib.set(hx, hy + 4, C(G.SKIN, 2)); ib.set(hx + 11, hy + 3, C(G.SKIN, 2)); ib.set(hx + 11, hy + 4, C(G.SKIN, 1)); }
    faceDown(X, hx, hy);
  } else if (view === 'side') {
    faceSide(X, hx, hy);
    if (ears) { ib.set(hx + 5, hy + 3, C(G.SKIN, 3)); ib.set(hx + 5, hy + 4, C(G.SKIN, 1)); }
  } else if (ears) { ib.set(hx, hy + 3, C(G.SKIN, 2)); ib.set(hx + 11, hy + 3, C(G.SKIN, 1)); }
  // beard
  const bd = spec.beard && spec.beard !== 'none' ? beardT()[spec.beard] : null;
  if (bd && view !== 'up') ib.blit(view === 'side' ? bd.side : bd.down, hx, hy);
  // hair
  const hv = hair[view];
  if (hv) {
    ib.blit(hv.t, hx + hv.dx, hy - 1 + hv.dy);
    // shadow under bangs (front view): skin directly under hair becomes dark
    if (view === 'down') for (let x = hx + 2; x <= hx + 9; x++) { const y = hy + 3; if ((ib.get(x, y) >> 3) === G.SKIN && (ib.get(x, y - 1) >> 3) === G.HAIR) ib.set(x, y, C(G.SKIN, 1)); }
  }
  faceGear(X, hx, hy);
  if (hat) {
    if (hat.clip > -9) clipHair(ib, hy - 1 + hat.clip + (hat[view] ? hat[view].dy : 0), 0, 15);
    const hv2 = hat[view];
    if (hv2) {
      ib.blit(hv2.t, hx + hv2.dx, hy - 1 + hv2.dy);
      if (hat.shade && view !== 'up') {
        const y = hy - 1 + hv2.dy + hat.shade + 1 - 1;
        for (let x = 0; x < 16; x++) { const c = ib.get(x, y); if (c && ((c >> 3) === G.SKIN || (c >> 3) === G.HAIR)) ib.set(x, y, (c & ~7) | Math.max(0, (c & 7) - 1)); }
      }
    }
  }
  if (spec.light === 'headlamp') {
    if (view === 'down') { ib.hline(hx + 1, hx + 10, hy + 1, C(G.DARK, 2)); ib.set(hx + 5, hy, C(G.METAL, 3)); ib.set(hx + 6, hy, C(G.METAL, 2)); ib.set(hx + 5, hy + 1, C(G.AMBER, 4)); ib.set(hx + 6, hy + 1, C(G.AMBER, 3)); }
    else if (view === 'side') { ib.hline(hx + 1, hx + 9, hy + 1, C(G.DARK, 2)); ib.set(hx + 10, hy, C(G.METAL, 3)); ib.set(hx + 10, hy + 1, C(G.METAL, 2)); ib.set(hx + 11, hy + 1, C(G.AMBER, 4)); }
    else ib.hline(hx + 1, hx + 10, hy + 1, C(G.DARK, 2));
  }
}
function faceDown(X, hx, hy) {
  const { ib, P, spec } = X;
  const e0 = hx + 3, e1 = hx + 8, ey = hy + 3;
  const glow = !!spec.eyeGlow;
  if (P.face === 'hurt') {
    ib.set(e0, ey + 1, C(G.EYE, 0)); ib.set(e0 + 1, ey, C(G.EYE, 0));
    ib.set(e1, ey + 1, C(G.EYE, 0)); ib.set(e1 - 1, ey, C(G.EYE, 0));
    ib.set(hx + 5, hy + 5, C(G.EYE, 0)); ib.set(hx + 6, hy + 5, C(G.EYE, 0));
  } else if (P.face === 'closed') {
    ib.set(e0, ey + 1, C(G.EYE, 0)); ib.set(e1, ey + 1, C(G.EYE, 0)); ib.set(e0 + 1, ey + 1, C(G.SKIN, 1)); ib.set(e1 - 1, ey + 1, C(G.SKIN, 1));
  } else if (glow) {
    ib.set(e0, ey, C(G.EYE, 4)); ib.set(e0, ey + 1, C(G.EYE, 3)); ib.set(e1, ey, C(G.EYE, 4)); ib.set(e1, ey + 1, C(G.EYE, 3));
    ib.set(e0 - 1, ey + 2, C(G.SKIN, 1)); ib.set(e1 + 1, ey + 2, C(G.SKIN, 1));
    ib.set(hx + 5, hy + 5, C(G.SKIN, 0)); ib.set(hx + 6, hy + 5, C(G.SKIN, 0));
  } else {
    ib.set(e0, ey, C(G.EYE, 0)); ib.set(e0, ey + 1, C(G.EYE, 1));
    ib.set(e1, ey, C(G.EYE, 0)); ib.set(e1, ey + 1, C(G.EYE, 1));
    ib.set(e0 - 1, ey + 2, C(G.SKIN, 5)); ib.set(e1 + 1, ey + 2, C(G.SKIN, 5));
  }
}
function faceSide(X, hx, hy) {
  const { ib, P, spec } = X;
  const ex = hx + 9, ey = hy + 3;
  if (P.face === 'hurt') { ib.set(ex, ey + 1, C(G.EYE, 0)); ib.set(ex - 1, ey, C(G.EYE, 0)); ib.set(hx + 10, hy + 5, C(G.EYE, 0)); }
  else if (P.face === 'closed') ib.set(ex, ey + 1, C(G.EYE, 0));
  else if (spec.eyeGlow) { ib.set(ex, ey, C(G.EYE, 4)); ib.set(ex, ey + 1, C(G.EYE, 3)); ib.set(hx + 10, hy + 5, C(G.SKIN, 0)); }
  else { ib.set(ex, ey, C(G.EYE, 0)); ib.set(ex, ey + 1, C(G.EYE, 1)); ib.set(ex, ey + 2, C(G.SKIN, 5)); }
}
function faceGear(X, hx, hy) {
  const { ib, spec, view } = X;
  const f = spec.face;
  if (!f || f === 'none') return;
  const g = G.FACE;
  const P_ = (x, y, gg, s) => ib.set(hx + x, hy + y, C(gg, s));
  const down = view === 'down', side = view === 'side';
  switch (f) {
    case 'scarf':
      if (down) { for (let x = 2; x <= 9; x++) { P_(x, 7, g, x < 5 ? 3 : 2); P_(x, 8, g, x === 2 ? 2 : 1); } P_(1, 8, g, 2); P_(10, 8, g, 1); P_(3, 9, g, 2); P_(3, 10, g, 1); P_(4, 9, g, 1); P_(2, 7, g, 4); }
      else if (side) { for (let x = 4; x <= 9; x++) { P_(x, 7, g, 3); P_(x, 8, g, 1); } P_(3, 8, g, 2); P_(2, 9, g, 2); P_(1, 10, g, 1); P_(2, 10, g, 2); }
      else { for (let x = 2; x <= 9; x++) { P_(x, 7, g, 3); P_(x, 8, g, 2); } P_(6, 9, g, 2); P_(7, 9, g, 1); P_(6, 10, g, 1); }
      break;
    case 'mask':
      if (down) { for (let x = 2; x <= 9; x++) { P_(x, 5, g, x < 4 ? 3 : 2); P_(x, 6, g, x < 4 ? 2 : 1); } P_(1, 4, g, 1); P_(10, 4, g, 1); P_(5, 7, g, 1); P_(6, 7, g, 1); }
      else if (side) { for (let x = 6; x <= 11; x++) { P_(x, 5, g, 3); P_(x, 6, g, 2); } P_(5, 4, g, 1); P_(11, 4, g, 2); P_(9, 7, g, 1); P_(10, 7, g, 1); }
      else { P_(5, 4, g, 2); P_(6, 4, g, 1); P_(5, 5, g, 1); P_(6, 6, g, 1); }
      break;
    case 'gasmask':
      if (down) {
        for (let x = 2; x <= 9; x++) { P_(x, 5, G.DARK, 2); P_(x, 6, G.DARK, 1); }
        P_(2, 3, G.DARK, 1); P_(3, 3, G.TECH, 3); P_(4, 3, G.DARK, 1); P_(2, 4, G.DARK, 1); P_(3, 4, G.TECH, 2); P_(4, 4, G.DARK, 1);
        P_(7, 3, G.DARK, 1); P_(8, 3, G.TECH, 3); P_(9, 3, G.DARK, 1); P_(7, 4, G.DARK, 1); P_(8, 4, G.TECH, 2); P_(9, 4, G.DARK, 1);
        P_(5, 6, G.METAL, 3); P_(6, 6, G.METAL, 2); P_(5, 7, G.METAL, 2); P_(6, 7, G.METAL, 1); P_(5, 8, g, 3); P_(6, 8, g, 2);
        P_(1, 3, g, 2); P_(10, 3, g, 1);
      } else if (side) {
        for (let x = 6; x <= 11; x++) { P_(x, 5, G.DARK, 2); P_(x, 6, G.DARK, 1); }
        P_(9, 3, G.TECH, 3); P_(9, 4, G.TECH, 2); P_(10, 3, G.DARK, 1); P_(10, 4, G.DARK, 1); P_(8, 3, G.DARK, 1);
        P_(12, 5, G.METAL, 3); P_(12, 6, G.METAL, 1); P_(11, 7, g, 2); P_(12, 7, g, 1);
        for (let x = 1; x <= 7; x++) P_(x, 3, g, 1);
      } else for (let x = 1; x <= 10; x++) P_(x, 3, g, x < 5 ? 2 : 1);
      break;
    case 'glasses':
      if (down) { for (const ex of [3, 8]) { P_(ex - 1, 3, G.DARK, 2); P_(ex, 3, G.DARK, 1); P_(ex + 1, 3, G.DARK, 2); P_(ex - 1, 4, G.DARK, 2); P_(ex + 1, 4, G.DARK, 2); } P_(5, 3, G.DARK, 1); P_(6, 3, G.DARK, 1); }
      else if (side) { P_(8, 3, G.DARK, 1); P_(9, 3, G.DARK, 1); P_(10, 3, G.DARK, 1); P_(10, 4, G.DARK, 2); P_(7, 3, G.DARK, 2); P_(6, 3, G.DARK, 2); }
      break;
    case 'shades':
      if (down) { for (const ex of [3, 8]) { P_(ex - 1, 3, G.DARK, 1); P_(ex, 3, G.DARK, 4); P_(ex + 1, 3, G.DARK, 1); P_(ex - 1, 4, G.DARK, 1); P_(ex, 4, G.DARK, 1); P_(ex + 1, 4, G.DARK, 0); } P_(5, 3, G.DARK, 1); P_(6, 3, G.DARK, 1); P_(1, 3, G.DARK, 1); P_(10, 3, G.DARK, 1); }
      else if (side) { P_(8, 3, G.DARK, 4); P_(9, 3, G.DARK, 1); P_(10, 3, G.DARK, 1); P_(9, 4, G.DARK, 1); P_(10, 4, G.DARK, 0); for (let x = 5; x <= 7; x++) P_(x, 3, G.DARK, 1); }
      else ib.hline(hx + 1, hx + 10, hy + 3, C(G.DARK, 1));
      break;
    case 'eyepatch':
      if (down) { P_(2, 3, G.DARK, 2); P_(3, 3, G.DARK, 1); P_(4, 3, G.DARK, 1); P_(2, 4, G.DARK, 1); P_(3, 4, G.DARK, 1); P_(4, 4, G.DARK, 0); for (let x = 5; x <= 10; x++) P_(x, x <= 7 ? 2 : 1, G.DARK, 1); P_(1, 2, G.DARK, 1); }
      else if (side) { P_(9, 3, G.DARK, 2); P_(9, 4, G.DARK, 1); P_(10, 3, G.DARK, 1); P_(10, 4, G.DARK, 0); for (let x = 3; x <= 8; x++) P_(x, 2, G.DARK, 1); }
      else ib.hline(hx + 1, hx + 10, hy + 2, C(G.DARK, 1));
      break;
    case 'skull': // raider bone mask
      if (down) {
        for (let y = 2; y <= 6; y++) for (let x = 2; x <= 9; x++) P_(x, y, G.BONE, y === 2 ? 4 : x < 4 ? 3 : x > 8 ? 1 : 2);
        P_(3, 3, G.INK, 0); P_(3, 4, G.RAG, 2); P_(8, 3, G.INK, 0); P_(8, 4, G.RAG, 2); P_(4, 3, G.INK, 1); P_(7, 3, G.INK, 1);
        P_(5, 5, G.INK, 1); P_(6, 5, G.INK, 1); for (let x = 3; x <= 8; x++) P_(x, 6, (x & 1) ? G.BONE : G.INK, (x & 1) ? 3 : 2);
      } else if (side) {
        for (let y = 2; y <= 6; y++) for (let x = 7; x <= 11; x++) P_(x, y, G.BONE, y === 2 ? 4 : x === 7 ? 1 : 3);
        P_(9, 3, G.INK, 0); P_(9, 4, G.RAG, 2); P_(11, 5, G.INK, 1); P_(10, 6, G.INK, 2); for (let x = 1; x <= 6; x++) P_(x, 3, G.LEATHER, 1);
      } else ib.hline(hx + 1, hx + 10, hy + 3, C(G.LEATHER, 1));
      break;
  }
}

// ---------------------------------------------------------------- back accessories
function backPart(X, layer) {
  const { ib, spec, view, T } = X;
  const b = spec.back;
  if (!b || b === 'none') return;
  const g = G.BACK;
  const P_ = (x, y, gg, s) => ib.set(x, y, C(gg, s));
  const R = (x0, y0, x1, y1, gg, sh = 2) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) P_(x, y, gg, x === x0 ? sh + 1 : x === x1 ? sh - 1 : y === y0 ? sh + 1 : sh); };
  const down = view === 'down', up = view === 'up', side = view === 'side';
  const strapsDown = () => { for (let y = T; y <= T + 3; y++) { P_(6, y, G.LEATHER, 1); P_(9, y, G.LEATHER, 1); } P_(6, T + 2, G.METAL, 3); P_(9, T + 2, G.METAL, 2); };
  const strapSide = () => { P_(7, T, G.LEATHER, 2); P_(7, T + 1, G.LEATHER, 1); P_(8, T + 2, G.LEATHER, 1); P_(8, T + 3, G.LEATHER, 1); };
  switch (b) {
    case 'backpack':
      if (down && layer === 'straps') strapsDown();
      if (up && layer === 'full') {
        R(4, T, 11, T + 6, g); P_(7, T - 1, g, 2); P_(8, T - 1, g, 1);
        for (let x = 4; x <= 11; x++) P_(x, T + 2, g, 1);
        for (let x = 6; x <= 9; x++) { P_(x, T + 4, g, 1); P_(x, T + 5, g, x === 6 ? 3 : 2); }
        P_(7, T + 4, G.METAL, 4); P_(8, T + 4, G.METAL, 3);
      }
      if (side && layer === 'full') { R(2, T, 4, T + 6, g); P_(2, T + 2, g, 1); P_(3, T + 2, g, 1); P_(4, T + 2, g, 1); P_(2, T + 4, G.METAL, 3); }
      if (side && layer === 'straps') strapSide();
      break;
    case 'bigpack': case 'traderpack': {
      const tr = b === 'traderpack';
      if (down && layer === 'behind') {
        for (let x = 3; x <= 12; x++) { P_(x, 0, tr ? G.RAG : G.TAN, (x & 1) ? 3 : 2); P_(x, 1, tr ? G.RAG : G.TAN, 1); }
        for (let y = 2; y <= T + 2; y++) { P_(1, y, g, 2); P_(14, y, g, 1); P_(2, y, g, 3); P_(13, y, g, 1); }
        if (tr) { P_(14, 6, G.METAL, 3); P_(15, 6, G.METAL, 2); P_(14, 7, G.METAL, 2); P_(15, 7, G.METAL, 1); P_(0, 9, G.AMBER, 3); P_(0, 10, G.AMBER, 2); P_(0, 8, G.METAL, 2); }
      }
      if (down && layer === 'straps') strapsDown();
      if (up && layer === 'full') {
        const y0 = tr ? 1 : 4, xa = tr ? 2 : 3, xb = tr ? 13 : 12;
        R(xa, y0 + 2, xb, T + 7, g);
        for (let x = xa; x <= xb; x++) { P_(x, y0, tr ? G.RAG : G.TAN, (x & 1) ? 4 : 3); P_(x, y0 + 1, tr ? G.RAG : G.TAN, (x & 1) ? 2 : 1); }
        for (let y = y0 + 2; y <= T + 7; y++) { P_(xa + 2, y, G.LEATHER, 1); P_(xb - 2, y, G.LEATHER, 1); }
        for (let x = xa + 3; x <= xb - 3; x++) { P_(x, T + 3, g, 1); P_(x, T + 4, g, 3); }
        P_(7, T + 4, G.METAL, 4);
        if (tr) { P_(14, 12, G.METAL, 3); P_(15, 12, G.METAL, 2); P_(14, 13, G.METAL, 2); P_(15, 13, G.METAL, 1); P_(1, 13, G.METAL, 2); P_(1, 14, G.AMBER, 4); P_(1, 15, G.AMBER, 2); P_(5, 7, G.WOOD, 3); P_(5, 6, G.WOOD, 3); }
        else { P_(12, 14, G.METAL, 3); P_(13, 14, G.METAL, 2); P_(13, 15, G.METAL, 1); }
      }
      if (side && layer === 'full') {
        const y0 = tr ? 1 : 3;
        R(0, y0 + 2, 4, T + 6, g);
        P_(0, y0, tr ? G.RAG : G.TAN, 3); P_(1, y0, tr ? G.RAG : G.TAN, 4); P_(2, y0, tr ? G.RAG : G.TAN, 3); P_(0, y0 + 1, tr ? G.RAG : G.TAN, 2); P_(1, y0 + 1, tr ? G.RAG : G.TAN, 1); P_(2, y0 + 1, tr ? G.RAG : G.TAN, 2); P_(3, y0 + 1, tr ? G.RAG : G.TAN, 1);
        for (let y = y0 + 2; y <= T + 6; y++) P_(3, y, G.LEATHER, 1);
        P_(1, T + 2, G.METAL, 3);
        if (tr) { P_(0, 13, G.METAL, 2); P_(0, 14, G.METAL, 1); }
      }
      if (side && layer === 'straps') strapSide();
      break;
    }
    case 'satchel':
      if (down && layer === 'straps') { for (let i = 0; i <= 5; i++) P_(10 - i, T + i, G.LEATHER, 1); R(2, T + 4, 5, T + 7, g); P_(2, T + 4, g, 4); P_(4, T + 5, G.METAL, 3); }
      if (up && layer === 'full') { for (let i = 0; i <= 5; i++) P_(5 + i, T + i, G.LEATHER, 1); R(10, T + 4, 13, T + 7, g); }
      if (side && layer === 'straps') { for (let i = 0; i <= 4; i++) P_(6 + (i >> 1), T + i, G.LEATHER, 1); R(8, T + 4, 11, T + 7, g); P_(10, T + 5, G.METAL, 3); }
      break;
    case 'quiver':
      if (down && layer === 'behind') { for (let y = 1; y <= 5; y++) { P_(13, y, G.WOOD, 2); P_(12, y + 1, G.WOOD, 3); } P_(13, 0, G.FUR, 4); P_(14, 1, G.FUR, 3); P_(12, 1, G.FUR, 4); P_(11, 2, G.FUR, 3); R(12, 5, 14, 9, g); }
      if (down && layer === 'straps') for (let i = 0; i <= 5; i++) P_(5 + i, T + i, G.LEATHER, 1);
      if (up && layer === 'full') {
        for (let i = 0; i <= 9; i++) { const x = 4 + Math.round(i * 0.7), y = T + 6 - i; P_(x, y, g, 3); P_(x + 1, y, g, 2); P_(x + 2, y, g, 1); }
        P_(11, T - 4, G.FUR, 4); P_(12, T - 5, G.FUR, 3); P_(10, T - 5, G.FUR, 4); P_(11, T - 6, G.FUR, 3); P_(12, T - 3, G.WOOD, 2);
      }
      if (side && layer === 'full') { for (let i = 0; i <= 8; i++) { P_(2 + (i > 4 ? 1 : 0), T + 5 - i, g, 3); P_(3 + (i > 4 ? 1 : 0), T + 5 - i, g, 1); } P_(3, T - 4, G.FUR, 4); P_(4, T - 5, G.FUR, 3); P_(2, T - 5, G.FUR, 3); }
      if (side && layer === 'straps') strapSide();
      break;
    case 'bedroll':
      if (down && layer === 'behind') { for (let x = 1; x <= 14; x++) { P_(x, T - 1, g, 3); P_(x, T, g, 2); P_(x, T + 1, g, 1); } P_(1, T, g, 4); P_(14, T, g, 1); }
      if (up && layer === 'full') { for (let x = 1; x <= 14; x++) { P_(x, T - 1, g, 3); P_(x, T, g, (x & 3) ? 2 : 3); P_(x, T + 1, g, 1); } P_(4, T - 1, G.LEATHER, 2); P_(4, T, G.LEATHER, 1); P_(4, T + 1, G.LEATHER, 1); P_(11, T - 1, G.LEATHER, 2); P_(11, T, G.LEATHER, 1); P_(11, T + 1, G.LEATHER, 1); }
      if (side && layer === 'full') { P_(3, T - 2, g, 3); P_(4, T - 2, g, 3); P_(2, T - 1, g, 3); P_(3, T - 1, g, 1); P_(4, T - 1, g, 2); P_(5, T - 1, g, 2); P_(2, T, g, 2); P_(3, T, g, 2); P_(4, T, g, 1); P_(5, T, g, 2); P_(3, T + 1, g, 1); P_(4, T + 1, g, 1); }
      break;
  }
}
function hairBack(X) {
  const { ib, spec } = X;
  const h = hairT()[spec.hair];
  if (h && h.downBack) ib.blit(h.downBack.t, X.headX + h.downBack.dx, X.headY - 1 + h.downBack.dy);
}

// ---------------------------------------------------------------- lights & weapons & extras
function lightPart(X, where) {
  const { ib, spec, view, T, P } = X;
  const l = spec.light;
  if (l === 'lantern' && where === 'hip') {
    const x = view === 'side' ? 9 : view === 'down' ? 3 : 11;
    const y = T + 6;
    ib.set(x + 1, y, C(G.METAL, 2)); ib.set(x, y + 1, C(G.METAL, 3)); ib.set(x + 1, y + 1, C(G.AMBER, 4)); ib.set(x + 2, y + 1, C(G.METAL, 1));
    ib.set(x, y + 2, C(G.METAL, 2)); ib.set(x + 1, y + 2, C(G.AMBER, 3)); ib.set(x + 2, y + 2, C(G.METAL, 1)); ib.set(x + 1, y + 3, C(G.METAL, 1));
  }
  if (l === 'torch' && where === 'hand') {
    const a = P.arms[0];
    const x = view === 'side' ? a.x + 1 : a.x, y = a.y;
    ib.vline(x, y - 3, y - 1, C(G.WOOD, 2));
    ib.set(x, y - 4, C(G.AMBER, 4)); ib.set(x - 1, y - 4, C(G.AMBER, 2)); ib.set(x + 1, y - 4, C(G.AMBER, 3));
    ib.set(x, y - 5, C(G.AMBER, 3)); ib.set(x, y - 6, C(G.AMBER, 2)); ib.set(x - 1, y - 5, C(G.AMBER, 1));
  }
}
// Weapon held by NPC humans (raiders): drawn into the sprite at the tool hand.
function weapon(X, behindPass) {
  const { ib, P, view, extra } = X;
  const w = extra.weapon;
  if (!w) return;
  const a = P.arms[1];
  const hx = a.x + (view === 'side' ? 1 : 0), hy = a.y;
  if (w === 'machete' || w === 'club') {
    // direction of the business end: angle 0 = up-right
    const ang = P.angle - Math.PI / 4;
    const dx = Math.round(Math.cos(ang)), dy = Math.round(Math.sin(ang));
    const n = w === 'club' ? 4 : 5;
    ib.set(hx - dx, hy - dy, C(G.LEATHER, 1));
    for (let i = 1; i <= n; i++) {
      const x = hx + dx * i, y = hy + dy * i;
      if (w === 'club') { ib.set(x, y, C(G.WOOD, i === n ? 3 : 2)); if (i >= n - 1) ib.set(x + (dy ? 1 : 0), y + (dx ? 1 : 0), C(G.METAL, 3)); }
      else ib.set(x, y, C(G.METAL, i === n ? 4 : 3));
    }
    return;
  }
  if (view === 'side') {
    const y = hy - 1;
    if (w === 'rifle') {
      ib.hline(hx - 3, hx - 1, y + 1, C(G.WOOD, 2)); ib.set(hx - 3, y + 2, C(G.WOOD, 1));
      ib.hline(hx, hx + 5, y, C(G.METAL, 2)); ib.hline(hx, hx + 3, y + 1, C(G.RUST, 2)); ib.set(hx + 5, y, C(G.METAL, 4));
      if (X.flash) { ib.set(hx + 6, y, C(G.AMBER, 4)); ib.set(hx + 7, y, C(G.AMBER, 3)); ib.set(hx + 6, y - 1, C(G.AMBER, 2)); ib.set(hx + 6, y + 1, C(G.AMBER, 2)); }
    } else if (w === 'crossbow') {
      ib.hline(hx - 2, hx + 3, y + 1, C(G.WOOD, 2)); ib.set(hx - 2, y + 2, C(G.WOOD, 1));
      ib.vline(hx + 3, y - 2, y + 4, C(G.WOOD, 3)); ib.set(hx + 3, y - 2, C(G.WOOD, 1)); ib.set(hx + 3, y + 4, C(G.WOOD, 1));
      if (!X.flash) ib.hline(hx + 1, hx + 5, y, C(G.METAL, 3));
      ib.set(hx + 2, y - 1, C(G.SHIRT, 3)); ib.set(hx + 2, y + 3, C(G.SHIRT, 3));
    }
  } else if (view === 'down') {
    const x = hx + (P.arms[0].x < 7 ? 0 : 0);
    if (w === 'rifle') { ib.vline(7, hy - 2, hy, C(G.WOOD, 2)); ib.vline(8, hy - 1, hy + 3, C(G.METAL, 2)); ib.set(8, hy + 3, C(G.METAL, 4)); if (X.flash) { ib.set(8, hy + 4, C(G.AMBER, 4)); ib.set(7, hy + 4, C(G.AMBER, 2)); ib.set(9, hy + 4, C(G.AMBER, 2)); } }
    else if (w === 'crossbow') { ib.hline(5, 10, hy + 1, C(G.WOOD, 3)); ib.set(5, hy + 1, C(G.WOOD, 1)); ib.set(10, hy + 1, C(G.WOOD, 1)); ib.vline(7, hy - 1, hy + 2, C(G.WOOD, 2)); if (!X.flash) ib.set(8, hy + 2, C(G.METAL, 4)); void x; }
  } else {
    if (behindPass) { if (w === 'rifle') ib.vline(8, hy - 5, hy, C(G.METAL, 2)); else ib.hline(5, 10, hy - 2, C(G.WOOD, 2)); }
  }
}
function extraPart(X) {
  const { ib, extra, view, T } = X;
  if (extra.ragTail && view !== 'up') { // red rag tied at the belt
    const x = view === 'side' ? 5 : 9;
    ib.set(x, T + 6, C(G.RAG, 3)); ib.set(x, T + 7, C(G.RAG, 2)); ib.set(x + (view === 'side' ? -1 : 1), T + 8, C(G.RAG, 1));
  }
}

// ---------------------------------------------------------------- colours
const NATURAL_CLOTH = ['#6e604e', '#9a8a70', '#c4b494'];
export function paintRamp(idx) { const p = PAINTS[idx | 0]; return ramp5(p && p.ramp ? p.ramp : NATURAL_CLOTH); }
export function humanLUT(spec) {
  let skin;
  if (spec.skinRamp) skin = spec.skinRamp.slice();
  else {
    const sk = SKINS[spec.skin | 0] || SKINS[0];
    skin = ramp5(sk, 0.35, 0.25);
    skin[5] = mix(sk[1], '#e0506a', 0.32);
  }
  if (skin.length < 6) skin[5] = skin[2];
  const hair = ramp5(HAIR_COLORS[spec.hairColor | 0] || HAIR_COLORS[0]);
  const glow = spec.eyeGlow || ['#d8ff6a', '#f6ffc8'];
  const eye = [col('#241a22'), col(EYE_COLORS[spec.eyes | 0] || EYE_COLORS[0]), col('#f4efe6'), col(glow[0]), col(glow[1])];
  return makeLUT({
    [G.SKIN]: skin, [G.HAIR]: hair, [G.EYE]: eye,
    [G.TOP]: paintRamp(spec.topColor), [G.BOT]: paintRamp(spec.bottomColor),
    [G.HAT]: paintRamp(spec.hatColor), [G.FACE]: paintRamp(spec.faceColor), [G.BACK]: paintRamp(spec.backColor),
  });
}
