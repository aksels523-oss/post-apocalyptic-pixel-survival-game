// Conveyor belts (machines art agent). s:<conveyor|conveyor_fast>:<rot>:<s|l|r>:<frame0..7>
// Every belt tile is computed from a (u,v) field: u = distance along the flow (0..16, curves are
// parametrised by angle so they join straights seamlessly), v = lateral offset (+ = right side).
// The surface pattern moves exactly 2px of u per frame; its period is 8 so 8 frames loop.
import { Px, col } from './core.js';
import { C } from './machine_kit.js';

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const HALF_PI = Math.PI / 2;

export const BELT_STYLES = {
  conveyor: {
    o: C.ink1,
    railH: C.con4, railL: C.con3, railM: C.con2, railD: C.con1, railN: C.con2,
    rivet: C.amb2, rivetD: C.rust1,
    rub: C.ink2, rubS: C.ink1, rubE: col('#46343c'),
    clL: C.con1, clD: C.ink1, clHi: C.con2,
    chev: 0.5,
  },
  conveyor_fast: {
    o: C.ink1,
    railH: C.blu4, railL: C.blu3, railM: C.blu2, railD: C.blu1, railN: C.blu2,
    rivet: C.tech3, rivetD: C.blu0,
    rub: C.stn0, rubS: C.ink1, rubE: col('#38404e'),
    clL: C.tech2, clD: C.ink1, clHi: C.tech3,
    chev: 1.0, chevMax: 3.2, pxMode: true,
  },
};

// Field sample for pixel centre (px,py) of a tile. Returns false if outside the belt.
function field(rot, shape, px, py, out) {
  const F = DIRS[rot], R = [-F[1], F[0]];
  if (shape === 's') {
    const rx = px - 8, ry = py - 8;
    out.u = rx * F[0] + ry * F[1] + 8;
    out.v = rx * R[0] + ry * R[1];
    out.tx = F[0]; out.ty = F[1]; out.r = 0;
    return true;
  }
  const sg = shape === 'r' ? 1 : -1;
  const cx = 8 + 8 * F[0] + sg * 8 * R[0], cy = 8 + 8 * F[1] + sg * 8 * R[1];
  const dx = px - cx, dy = py - cy, r = Math.hypot(dx, dy);
  const a = -(dx * F[0] + dy * F[1]);
  const b = -sg * (dx * R[0] + dy * R[1]);
  const ang = Math.atan2(b, a);
  out.u = (ang / HALF_PI) * 16;
  out.v = sg * (8 - r); out.r = r;
  const c = Math.cos(ang), s = Math.sin(ang);
  const ex = -sg * R[0], ey = -sg * R[1]; // entry flow direction
  out.tx = c * ex + s * F[0]; out.ty = c * ey + s * F[1];
  return true;
}

const mod = (a, n) => ((a % n) + n) % n;

export function beltTile(styleKey, rot, shape, frame) {
  const st = BELT_STYLES[styleKey];
  const p = new Px(16, 16), d = p.d;
  const f = { u: 0, v: 0, tx: 0, ty: 0 };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    field(rot, shape, x + 0.5, y + 0.5, f);
    const av = Math.abs(f.v);
    if (av >= 8) continue;
    // right-hand normal of the flow; outward normal of this side
    const sgn = f.v >= 0 ? 1 : -1;
    const nx = -f.ty * sgn, ny = f.tx * sgn;
    const lit = -(nx + ny) * Math.SQRT1_2; // >0: faces the light (north/west)
    let c;
    if (av > 7) c = st.o;
    else if (av > 5) {
      const outer = av > 6;
      if (lit > 0.3) c = outer ? st.railH : st.railM;
      else if (lit < -0.3) c = outer ? st.railD : st.railL;
      else c = outer ? st.railL : st.railN;
      // static rivets on the rail tops
      const ru = mod(f.u, 8);
      if (((lit > 0.3 && outer) || (lit <= 0.3 && !outer)) && ru >= 3.5 && ru < 4.5) c = st.rivet;
      if (((lit > 0.3 && !outer) || (lit <= 0.3 && outer)) && ru >= 3.5 && ru < 4.5) c = st.rivetD;
    } else {
      // belt surface
      const shadowSide = lit > 0.3 && av > 4;
      c = shadowSide ? st.rubS : st.rub;
      const toLight = -(f.tx + f.ty) > 0; // flow heads toward the light
      let on = false, first = false;
      if (st.pxMode) {
        // chevrons only in the central band; offsets/widths measured in px along the arc
        if (av <= st.chevMax) {
          const k = f.r ? 8 / f.r : 1, scale = f.r ? (f.r * Math.PI) / 32 : 1;
          const q = mod(f.u + st.chev * av * k - 2 * frame, 8) * scale;
          on = q < 2; first = q < 1;
        }
      } else {
        const q = mod(f.u + st.chev * av - 2 * frame, 8);
        on = q < 2; first = q < 1;
      }
      if (on) {
        const isLight = toLight ? !first : first;
        c = isLight ? (shadowSide ? st.clD : st.clL) : st.clD;
      } else if (!shadowSide && av > 4 && lit < -0.3) c = st.rubE;
    }
    d[y * 16 + x] = c;
  }
  return p;
}
