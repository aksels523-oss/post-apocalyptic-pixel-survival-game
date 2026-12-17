// Built blocks: walls, window, fences, doors/gate, sandbags, hedge (DESIGN.md 4.2).
// Sprite 16x24, anchor (0,0): rows 0-15 = top face over the footprint, rows 16-23 = front face
// (only when the south neighbour is not connected). n = N1 E2 S4 W8 (dualgrid.blocksConnect).
import { Px } from './core.js';
import { K, PD, PMI, PL, A, rect, hl, vl, hf, H } from './struct_util.js';

const VARIANTS = 3;
// Kind of wall tile: straight horizontal run, straight vertical run, or a post (corner / junction / lone).
const kindOf = (n) => { const h = n & 10, v = n & 5; return (h && v) || n === 0 ? 'post' : h ? 'h' : 'v'; };

// Draw a cap pattern given in (u along the wall, w across) coordinates.
function capUW(p, kind, fn) {
  for (let w = 0; w < 16; w++) for (let u = 0; u < 16; u++) {
    const c = fn(u, w);
    if (c) { if (kind === 'v') p.d[u * 16 + w] = c; else p.d[w * 16 + u] = c; }
  }
}

// Unconnected-edge treatment of the cap: ink outline + lit (N/W) or shaded (E/S) bevel.
function capEdges(p, n, hi, sh, ink = K.ink1) {
  const N = n & 1, E = n & 2, S = n & 4, W = n & 8;
  const ya = N ? 0 : 1, yb = 15, xa = W ? 0 : 1, xb = E ? 15 : 14;
  if (!N) hl(p, xa, xb, 1, hi);
  if (!W) vl(p, 1, ya, yb, hi);
  if (!S) hl(p, xa, xb, 15, sh);
  if (!E) vl(p, 14, ya + (N ? 0 : 1), yb, sh);
  if (!N) hl(p, 0, 15, 0, ink);
  if (!W) vl(p, 0, 0, 15, ink);
  if (!E) vl(p, 15, 0, 15, ink);
}
// Face side outlines + bottom line.
function faceEdges(p, n, ink = K.ink1) {
  if (!(n & 8)) vl(p, 0, 16, 23, ink);
  if (!(n & 2)) vl(p, 15, 16, 23, ink);
  hl(p, 0, 15, 23, ink);
}

// ---------------------------------------------------------------- wood
const WOOD_PAINT = ['#6b4026', '#9a6236', '#c48a50'];
function woodCap(p, n, v, kind) {
  if (kind === 'post') return woodPost(p, n, v);
  const bands = [[1, 4], [6, 9], [11, kind === 'h' ? 15 : 14]];
  const joints = bands.map((b, i) => (hf(v, i, 11) * 16) | 0);
  capUW(p, kind, (u, w) => {
    for (let b = 0; b < 3; b++) {
      const [a, z] = bands[b];
      if (w < a || w > z) continue;
      const j = joints[b];
      if (u === j && v !== 0) return K.ink2;
      if (w === a) return (u === j + 1 && v !== 0) ? PMI : PL;
      if (w === z) return PD;
      // grain dashes
      if (((u + b * 5 + v * 3) % 9 === 0) && w === a + 1 + (b & 1)) return PD;
      return PMI;
    }
    return K.ink2; // gaps between boards
  });
  // nails at board ends near joints
  for (let b = 0; b < 3; b++) {
    const [a, z] = bands[b], j = joints[b], m = (a + z) >> 1;
    if (v === 0) continue;
    const put = (u, w) => { if (u >= 0 && u < 16) { if (kind === 'v') p.d[u * 16 + w] = K.wood0; else p.d[w * 16 + u] = K.wood0; } };
    put(j - 1, m); put(j + 2, m);
  }
}
function woodPost(p, n, v) {
  // square timber post top: end grain rings, bevelled rim
  rect(p, 0, 0, 16, 16, K.wood2);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 7.5, r = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.45;
    if (Math.abs(r - 4.6) < 0.5 || Math.abs(r - 2.2) < 0.45) p.d[y * 16 + x] = K.wood1;
  }
  p.d[7 * 16 + 7] = K.wood1; p.d[8 * 16 + 8] = K.wood1;
  // radial check (crack)
  const cx = v === 1 ? 11 : 4;
  for (let i = 0; i < 4; i++) p.d[(4 + i) * 16 + cx + (v === 1 ? -i >> 1 : i >> 1)] = K.wood0;
  hl(p, 1, 14, 1, K.wood3); vl(p, 1, 1, 14, K.wood3);
  hl(p, 1, 14, 14, K.wood1); vl(p, 14, 1, 14, K.wood1);
  p.d[1 * 16 + 1] = K.wood4;
  // where arms join, the post meets boards: dark seam
  if (n & 1) hl(p, 0, 15, 0, K.ink2);
  if (n & 4) hl(p, 0, 15, 15, K.ink2);
  if (n & 8) vl(p, 0, 0, 15, K.ink2);
  if (n & 2) vl(p, 15, 0, 15, K.ink2);
}
function woodFace(p, n, v, kind) {
  if (kind === 'post') {
    rect(p, 0, 16, 16, 7, K.wood2);
    for (let x = 0; x < 16; x++) if ((x * 7 + v) % 5 === 0) vl(p, x, 17, 21, K.wood1);
    vl(p, 1, 16, 22, K.wood3); vl(p, 14, 16, 22, K.wood1);
    hl(p, 0, 15, 16, K.wood1); hl(p, 0, 15, 22, K.wood1);
    // iron bracket
    hl(p, 0, 15, 18, K.stn1); hl(p, 0, 15, 19, K.stn2);
    for (let x = 3; x < 16; x += 5) p.d[19 * 16 + x] = K.stn4;
    return;
  }
  // top rail (natural timber) + vertical planks (paint)
  hl(p, 0, 15, 16, K.wood1); hl(p, 0, 15, 17, K.wood2);
  for (let x = 0; x < 16; x++) {
    const m = x & 3;
    const c = m === 0 ? PL : m === 3 ? PD : PMI;
    vl(p, x, 18, 22, c);
    if (m === 3) vl(p, x, 18, 22, K.ink2);
  }
  hl(p, 0, 15, 22, PD);
  for (let x = 3; x < 16; x += 4) p.d[22 * 16 + x] = K.ink2;
  // knots / nails
  const kx = 1 + ((v * 5 + 2) % 3) * 4 + 1;
  p.d[20 * 16 + kx] = PD;
  for (let x = 1; x < 16; x += 4) p.d[17 * 16 + x] = K.wood0;
}

// ---------------------------------------------------------------- brick
const BRICK_PAINT = ['#7a2f1d', '#a8472a', '#cc6a40'];
function brickCap(p, n, v, kind) {
  if (kind === 'post') return capStone(p, n, v);
  // rowlock coping: narrow bricks laid across the wall
  capUW(p, kind, (u, w) => {
    const row = w < 8 ? 0 : 1;
    const t = row ? w - 8 : w - 1; // 0..6
    if (w === 0 || w === 15) return K.con3;
    if (w === 7 || w === 8) return w === 7 ? K.con3 : K.con2; // mortar line between the rows
    const uu = (u + row * 2) & 3;
    if (uu === 3) return t === 0 ? K.con3 : K.con2;
    const id = ((u + row * 2) >> 2) + row * 7 + v * 3;
    const dark = (id % 5) === 2;
    const r = row ? w - 9 : w - 1;
    const len = row ? 6 : 6;
    if (r === 0 || uu === 0) return dark ? PMI : PL;
    if (r === len - 1 || uu === 2) return PD;
    return dark ? PD : PMI;
  });
}
function capStone(p, n, v) {
  rect(p, 0, 0, 16, 16, K.con3);
  hl(p, 1, 14, 1, K.con4); vl(p, 1, 1, 14, K.con4);
  hl(p, 2, 14, 14, K.con2); vl(p, 14, 2, 14, K.con2);
  // raised centre
  rect(p, 4, 4, 8, 8, K.con3);
  hl(p, 4, 11, 4, K.con2); vl(p, 4, 4, 11, K.con2);
  hl(p, 4, 11, 11, K.con4); vl(p, 11, 4, 11, K.con4);
  rect(p, 5, 5, 6, 6, K.con4);
  p.d[5 * 16 + 5] = H('#efe6da');
  // pits
  p.d[(9 + v) * 16 + 3] = K.con2; p.d[3 * 16 + 9 + v] = K.con2;
  if (n & 1) hl(p, 0, 15, 0, K.con2);
  if (n & 4) hl(p, 0, 15, 15, K.con1);
  if (n & 8) vl(p, 0, 0, 15, K.con2);
  if (n & 2) vl(p, 15, 0, 15, K.con1);
}
function brickFace(p, n, v, kind) {
  hl(p, 0, 15, 16, K.con1);
  const courses = [[17, 19, 0], [21, 22, 4]];
  for (const [y0, y1, off] of courses) {
    for (let x = 0; x < 16; x++) {
      const xx = (x + off + (kind === 'post' ? 2 : 0)) & 7;
      const id = ((x + off) >> 3) + y0 + v * 5;
      for (let y = y0; y <= y1; y++) {
        let c;
        if (xx === 7) c = K.con3;
        else if (y === y0) c = xx === 0 ? PL : (id % 4 === 1 ? PMI : PL);
        else if (y === y1) c = PD;
        else c = id % 4 === 1 ? PD : PMI;
        if (xx === 0 && y > y0) c = PMI;
        p.d[y * 16 + x] = c;
      }
    }
  }
  hl(p, 0, 15, 20, K.con3);
  if (kind === 'post') { hl(p, 0, 15, 16, K.con2); }
}

// ---------------------------------------------------------------- metal
const METAL_PAINT = ['#4b5361', '#6d7787', '#96a0ae'];
function metalCap(p, n, v, kind) {
  if (kind === 'post') return metalPost(p, n, v);
  const j = v === 0 ? -1 : 4 + v * 4;
  capUW(p, kind, (u, w) => {
    if (w === 7) return K.ink2;                 // centre seam groove
    if (w === 8) return PL;
    if (u === j) return K.ink2;                 // plate joint
    if (u === j + 1) return PL;
    if (w === 1 || (w === 9)) return PL;
    if (w === 6 || w === 14 || w === 15) return PD;
    return PMI;
  });
  // rivets along both plates
  const put = (u, w, c) => { if (u >= 0 && u < 16 && w >= 0 && w < 16) { if (kind === 'v') p.d[u * 16 + w] = c; else p.d[w * 16 + u] = c; } };
  for (let u = 1; u < 16; u += 4) { put(u, 3, K.stn4); put(u + 1, 4, K.stn0); put(u, 11, K.stn4); put(u + 1, 12, K.stn0); }
  // salvage: rust patch / patch plate
  if (v === 1) { put(10, 3, K.rust2); put(11, 4, K.rust1); put(12, 4, K.rust2); put(11, 5, K.rust1); put(13, 2, K.rust3); }
  if (v === 2) {
    for (let u = 2; u < 7; u++) for (let w = 10; w < 14; w++) put(u, w, w === 10 ? K.rust3 : w === 13 ? K.rust1 : K.rust2);
    put(2, 10, K.stn4); put(6, 10, K.stn4); put(2, 13, K.stn3); put(6, 13, K.stn3);
  }
}
function metalPost(p, n, v) {
  rect(p, 0, 0, 16, 16, K.stn1);
  rect(p, 2, 2, 12, 12, K.stn2);
  hl(p, 2, 13, 2, K.stn3); vl(p, 2, 2, 13, K.stn3);
  hl(p, 3, 13, 13, K.stn1); vl(p, 13, 3, 13, K.stn1);
  // cross brace plate
  for (let i = 4; i < 12; i++) { p.d[i * 16 + i] = K.stn3; p.d[i * 16 + 15 - i] = K.stn3; p.d[(i + 1) * 16 + i] = K.stn1; }
  rect(p, 6, 6, 4, 4, K.stn2); p.d[6 * 16 + 6] = K.stn4; p.d[9 * 16 + 9] = K.stn0;
  // corner bolts
  for (const [x, y] of [[3, 3], [11, 3], [3, 11], [11, 11]]) { rect(p, x, y, 2, 2, K.stn3); p.d[y * 16 + x] = K.stn4; p.d[(y + 1) * 16 + x + 1] = K.stn0; }
  if (v === 2) { p.d[12 * 16 + 5] = K.rust2; p.d[12 * 16 + 6] = K.rust1; p.d[13 * 16 + 6] = K.rust2; }
  hl(p, 0, 15, 0, K.stn0); hl(p, 0, 15, 15, K.stn0); vl(p, 0, 0, 15, K.stn0); vl(p, 15, 0, 15, K.stn0);
}
function metalFace(p, n, v, kind) {
  if (kind === 'post') {
    rect(p, 0, 16, 16, 7, K.stn1);
    rect(p, 3, 16, 10, 7, K.stn2); vl(p, 3, 16, 22, K.stn3); vl(p, 12, 16, 22, K.stn0);
    hl(p, 0, 15, 16, K.stn0);
    for (const x of [1, 14]) { p.d[18 * 16 + x] = K.stn3; p.d[21 * 16 + x] = K.stn3; }
    return;
  }
  rect(p, 0, 16, 16, 7, PMI);
  hl(p, 0, 15, 16, K.ink2);
  hl(p, 0, 15, 17, PL);
  hl(p, 0, 15, 22, PD);
  const sx = v === 1 ? 5 : v === 2 ? 11 : 8;
  vl(p, sx, 17, 22, K.ink2); vl(p, sx + 1, 17, 22, PL);
  for (let x = 2; x < 16; x += 4) { if (x === sx || x === sx + 1) continue; p.d[18 * 16 + x] = K.stn4; p.d[19 * 16 + x + 1] = PD; }
  // rust streak below a rivet
  const rx = v === 2 ? 2 : 14;
  if (v !== 0) { p.d[19 * 16 + rx] = K.rust2; p.d[20 * 16 + rx] = K.rust1; p.d[21 * 16 + rx] = K.rust2; p.d[22 * 16 + rx] = K.rust1; }
}

// ---------------------------------------------------------------- concrete
const CONC_PAINT = ['#6b5f62', '#8e8282', '#b3a8a2'];
function concCap(p, n, v, kind) {
  if (kind === 'post') return concPost(p, n, v);
  capUW(p, kind, (u, w) => {
    if (u === 7) return PD;      // cast joint
    if (u === 8) return PL;
    if (w === 1 || w === 2) return w === 1 ? PL : PMI;
    if (w >= 13) return PD;
    return PMI;
  });
  const put = (u, w, c) => { if (kind === 'v') p.d[u * 16 + w] = c; else p.d[w * 16 + u] = c; };
  const pits = [[3, 5], [12, 9], [5, 11], [13, 4], [2, 8]];
  for (let i = 0; i < 3; i++) { const [u, w] = pits[(i + v * 2) % 5]; put(u, w, PD); }
  if (v === 2) { put(10, 3, PD); put(11, 4, PD); put(11, 5, PD); put(12, 6, PD); put(12, 7, PD); }
}
function concPost(p, n, v) {
  rect(p, 0, 0, 16, 16, PMI);
  hl(p, 1, 14, 1, PL); vl(p, 1, 1, 14, PL);
  hl(p, 2, 14, 14, PD); vl(p, 14, 2, 14, PD);
  rect(p, 3, 3, 10, 10, PMI);
  hl(p, 3, 12, 3, PD); vl(p, 3, 3, 12, PD); hl(p, 4, 12, 12, PL); vl(p, 12, 4, 12, PL);
  for (const [x, y] of [[5, 5], [10, 5], [5, 10], [10, 10]]) p.d[y * 16 + x] = K.ink2;
  if (n & 1) hl(p, 0, 15, 0, PD);
  if (n & 4) hl(p, 0, 15, 15, PD);
  if (n & 8) vl(p, 0, 0, 15, PD);
  if (n & 2) vl(p, 15, 0, 15, PD);
}
function concFace(p, n, v, kind) {
  rect(p, 0, 16, 16, 7, PMI);
  hl(p, 0, 15, 16, PD);
  hl(p, 0, 15, 17, PL);
  hl(p, 0, 15, 20, PD); hl(p, 0, 15, 21, PL);
  hl(p, 0, 15, 22, PD);
  const ja = kind === 'post' ? 15 : 3, jb = kind === 'post' ? 15 : 11;
  vl(p, ja, 17, 19, PD); vl(p, jb, 21, 22, PD);
  for (const [x, y] of [[7, 18], [14, 18], [3, 21 + (v & 1)], [9, 21]]) if (x !== ja && x !== jb) p.d[y * 16 + x] = K.ink2;
}

// ---------------------------------------------------------------- generic wall
const WALLS = {
  wall_wood: { cap: woodCap, face: woodFace, paint: WOOD_PAINT, hi: PL, sh: PD },
  wall_brick: { cap: brickCap, face: brickFace, paint: BRICK_PAINT, hi: K.con4, sh: K.con2 },
  wall_metal: { cap: metalCap, face: metalFace, paint: METAL_PAINT, hi: PL, sh: PD },
  wall_concrete: { cap: concCap, face: concFace, paint: CONC_PAINT, hi: PL, sh: PD },
};
function wallSprite(m, n, v) {
  const p = new Px(16, 24);
  const kind = kindOf(n);
  m.cap(p, n, v, kind);
  if (kind === 'post') {
    // post rims are drawn by the post itself; only outline unconnected sides
    if (!(n & 1)) hl(p, 0, 15, 0, K.ink1);
    if (!(n & 8)) vl(p, 0, 0, 15, K.ink1);
    if (!(n & 2)) vl(p, 15, 0, 15, K.ink1);
  } else capEdges(p, n, m.hi, m.sh);
  if (!(n & 4)) { m.face(p, n, v, kind); faceEdges(p, n); }
  return p;
}

// ---------------------------------------------------------------- window
const WIN_PAINT = ['#6b4026', '#9a6236', '#c48a50'];
const GLASS = [H('#2c5a78'), H('#3f7f9c'), H('#67aec2'), H('#a8dde0'), H('#e4f6f2')];
function glassPane(p, x, y, w, h, v) {
  rect(p, x, y, w, h, GLASS[1]);
  rect(p, x, y + h - 2, w, 2, GLASS[0]);
  hl(p, x, x + w - 1, y, GLASS[2]);
  // diagonal reflections
  for (let i = 0; i < h; i++) {
    const a = x + 1 + i - 1, b = x + 3 + i;
    if (a >= x && a < x + w && y + h - 1 - i >= y) p.set(a, y + h - 1 - i - 0, GLASS[3]);
    if (b >= x && b < x + w && y + h - 1 - i >= y && i < h - 2) p.set(b, y + h - 1 - i, GLASS[2]);
  }
  if (v === 1) { // curtain glimpse
    for (let j = y + 1; j < y + h - 1; j++) p.set(x + w - 1, j, H('#c86a6a'));
  }
}
function windowSprite(n, v) {
  const p = new Px(16, 24);
  const kind = kindOf(n);
  const side = kind === 'v';
  const S = n & 4;
  if (side) {
    // window seen edge-on in a N-S run: frame cap with a glass strip
    rect(p, 0, 0, 16, 16, PMI);
    rect(p, 5, 0, 6, 16, PD);
    rect(p, 6, 0, 4, 16, GLASS[2]);
    vl(p, 7, 0, 15, GLASS[4]); vl(p, 9, 0, 15, GLASS[1]);
    capEdges(p, n, PL, PD);
    if (!S) {
      rect(p, 0, 16, 16, 7, PMI); hl(p, 0, 15, 16, PD); hl(p, 0, 15, 17, PL);
      rect(p, 5, 17, 6, 6, PD); rect(p, 6, 18, 4, 4, GLASS[1]); p.set(6, 18, GLASS[3]);
      faceEdges(p, n);
    }
    return p;
  }
  // front-facing window unit spanning the wall band
  const bottom = S ? 15 : 23;
  rect(p, 0, 0, 16, bottom + 1, PMI);
  // head
  hl(p, 0, 15, 1, PL); hl(p, 0, 15, 2, PMI); hl(p, 0, 15, 3, PD);
  const gy = 4, gh = S ? 8 : 10;
  // panes (2 sashes)
  glassPane(p, 2, gy, 5, gh, v);
  glassPane(p, 9, gy, 5, gh, v === 1 ? 0 : v);
  if (v === 1) for (let j = gy + 1; j < gy + gh - 1; j++) p.set(9, j, H('#c86a6a'));
  vl(p, 1, gy, gy + gh - 1, PD); vl(p, 14, gy, gy + gh - 1, PL);
  vl(p, 7, gy, gy + gh - 1, PL); vl(p, 8, gy, gy + gh - 1, PD);
  const my = gy + (gh >> 1) - 1;
  hl(p, 2, 6, my, PMI); hl(p, 9, 13, my, PMI); hl(p, 2, 6, my + 1, PD); hl(p, 9, 13, my + 1, PD);
  // sill
  const sy = gy + gh;
  hl(p, 0, 15, sy, PL); hl(p, 0, 15, sy + 1, PMI); hl(p, 0, 15, sy + 2, PD);
  if (!S) {
    rect(p, 0, sy + 3, 16, bottom - sy - 3, PMI);
    for (let x = 0; x < 16; x++) if ((x & 3) === 3) vl(p, x, sy + 3, 22, PD);
    hl(p, 0, 15, 22, PD);
    if (v === 2) { // little plant on the sill
      p.set(4, sy - 1, K.grn3); p.set(5, sy - 2, K.grn4); p.set(3, sy - 2, K.grn2); p.set(4, sy - 3, K.grn4);
      p.set(4, sy, K.rust2); p.set(5, sy, K.rust3);
    }
  }
  if (!(n & 1)) hl(p, 0, 15, 0, K.ink1);
  if (!(n & 8)) vl(p, 0, 0, bottom, K.ink1); else vl(p, 0, 1, bottom - 1, PL);
  if (!(n & 2)) vl(p, 15, 0, bottom, K.ink1); else vl(p, 15, 1, bottom - 1, PD);
  if (!S) hl(p, 0, 15, 23, K.ink1);
  return p;
}

// ---------------------------------------------------------------- fences
// Geometry: post x 6..9, post top rows 6..8, front rows 9..16. Rails E/W at rows 9-10 and 13-14.
const FENCE_PAINT = ['#8a5630', '#b57a45', '#d9a56a'];
function fenceWood(n, v) {
  const p = new Px(16, 24);
  const N = n & 1, E = n & 2, S = n & 4, W = n & 8;
  const rail = (x0, x1, y) => { hl(p, x0, x1, y, PL); hl(p, x0, x1, y + 1, PMI); hl(p, x0, x1, y + 2, PD); };
  // N/S rails (seen from above as a strip)
  if (N) { rect(p, 7, 0, 2, 8, PMI); vl(p, 7, 0, 7, PL); }
  if (W) { rail(0, 6, 9); rail(0, 6, 13); }
  if (E) { rail(9, 15, 9); rail(9, 15, 13); }
  // post
  rect(p, 6, 7, 4, 10, PMI);
  vl(p, 6, 7, 16, PL); vl(p, 9, 7, 16, PD);
  hl(p, 6, 9, 6, PL); hl(p, 7, 8, 5, PL);  // pointed top
  p.set(7, 6, PL); p.set(8, 6, PMI);
  hl(p, 6, 9, 16, PD);
  if (v === 1) p.set(7, 11, PD);
  if (S) { rect(p, 7, 9, 2, 7, PMI); vl(p, 7, 9, 15, PL); hl(p, 7, 8, 9, PL); }
  // nails
  if (W) p.set(6, 10, K.ink2);
  if (E) p.set(9, 10, K.ink2);
  p.outline(K.ink1);
  return groundShadow(p, n, 17);
}
function fenceMetal(n, v) {
  const p = new Px(16, 24);
  const N = n & 1, E = n & 2, S = n & 4, W = n & 8;
  const mesh = (x0, x1) => {
    for (let y = 9; y <= 16; y++) for (let x = x0; x <= x1; x++) {
      const a = (x + y) % 4 === 0, b = (x - y + 64) % 4 === 0;
      if (a || b) p.set(x, y, a && b ? K.stn4 : a ? K.stn3 : K.stn2);
    }
    hl(p, x0, x1, 8, K.stn3); hl(p, x0, x1, 9, K.stn1);  // top pipe rail
    hl(p, x0, x1, 17, K.stn1);                            // bottom tension wire
  };
  if (W) mesh(0, 6);
  if (E) mesh(9, 15);
  if (N) { rect(p, 7, 0, 2, 9, K.stn2); vl(p, 7, 0, 8, K.stn3); }
  // pipe post
  rect(p, 6, 6, 4, 12, K.stn2);
  vl(p, 6, 6, 17, K.stn3); vl(p, 9, 6, 17, K.stn1); vl(p, 7, 6, 17, K.stn4);
  hl(p, 6, 9, 5, K.stn3); hl(p, 6, 9, 6, K.stn4);
  if (v === 1) { p.set(8, 12, K.rust2); p.set(8, 13, K.rust1); }
  if (S) { rect(p, 7, 9, 2, 7, K.stn2); vl(p, 7, 9, 15, K.stn3); }
  // outline only the solid parts (keep mesh holes clean): outline everything, then the holes stay transparent
  p.outline(K.ink1);
  return groundShadow(p, n, 18);
}
function groundShadow(p, n, y) {
  const out = new Px(16, 24);
  const sh = A(K.ink0, 0.22);
  if (!(n & 4)) { rect(out, 5, y, 7, 2, sh); }
  if (n & 8) rect(out, 0, y, 6, 1, sh);
  if (n & 2) rect(out, 10, y, 6, 1, sh);
  out.blit(p);
  return out;
}

// ---------------------------------------------------------------- doors
const DOORS = {
  door_wood: { paint: ['#5a3420', '#8a5630', '#b57a45'], frame: [K.wood0, K.wood1, K.wood2, K.wood3] },
  door_metal: { paint: ['#4b5361', '#6d7787', '#96a0ae'], frame: [K.stn0, K.stn1, K.stn2, K.stn3] },
};
function doorLeafWood(p, x0, y0, x1, y1) {
  rect(p, x0, y0, x1 - x0 + 1, y1 - y0 + 1, PMI);
  for (let x = x0; x <= x1; x++) { const m = (x - x0) % 4; if (m === 0) vl(p, x, y0, y1, PL); if (m === 3) vl(p, x, y0, y1, PD); }
  // braces
  const by = [y0 + 3, y1 - 4];
  for (const y of by) { hl(p, x0, x1, y, PL); hl(p, x0, x1, y + 1, PMI); hl(p, x0, x1, y + 2, PD); }
  // diagonal brace between battens
  for (let i = 0; i < by[1] - by[0] - 3; i++) {
    const x = x0 + 1 + Math.round(i * (x1 - x0 - 2) / (by[1] - by[0] - 4)), y = by[1] - 1 - i;
    p.set(x, y, PL); p.set(x + 1, y, PMI); p.set(x + 1, y + 1, PD);
  }
  hl(p, x0, x1, y1, PD);
}
function doorLeafMetal(p, x0, y0, x1, y1) {
  rect(p, x0, y0, x1 - x0 + 1, y1 - y0 + 1, PMI);
  hl(p, x0, x1, y0, PL); vl(p, x0, y0, y1, PL); vl(p, x1, y0, y1, PD); hl(p, x0, x1, y1, PD);
  // inset panels
  const mid = (y0 + y1) >> 1;
  for (const [a, b] of [[y0 + 2, mid - 1], [mid + 1, y1 - 2]]) {
    rect(p, x0 + 2, a, x1 - x0 - 3, b - a + 1, PMI);
    hl(p, x0 + 2, x1 - 2, a, PD); vl(p, x0 + 2, a, b, PD); hl(p, x0 + 3, x1 - 2, b, PL); vl(p, x1 - 2, a + 1, b, PL);
  }
  // rivets
  for (const y of [y0 + 1, mid, y1 - 1]) { p.set(x0 + 1, y, K.stn4); p.set(x1 - 1, y, K.stn4); }
  // little window slot
  rect(p, x0 + 3, y0 + 3, x1 - x0 - 5, 2, K.ink2); hl(p, x0 + 4, x1 - 3, y0 + 3, K.tech1);
}
function doorSprite(key, orient, open) {
  const d = DOORS[key];
  const p = new Px(16, 24);
  const fr = d.frame;
  if (orient === 'h') {
    // frame: header rows 0-3, jambs x 0-1 / 14-15, down to the wall's base (row 23)
    rect(p, 0, 0, 16, 4, fr[2]); hl(p, 0, 15, 1, fr[3]); hl(p, 0, 15, 3, fr[1]);
    rect(p, 0, 4, 2, 19, fr[2]); rect(p, 14, 4, 2, 19, fr[1]);
    vl(p, 1, 4, 22, fr[3]); vl(p, 14, 4, 22, fr[0]);
    if (!open) {
      if (key === 'door_wood') doorLeafWood(p, 2, 4, 13, 22); else doorLeafMetal(p, 2, 4, 13, 22);
      // handle
      p.set(11, 13, K.amb2); p.set(11, 14, K.amb1); p.set(12, 13, K.ink2);
    } else {
      // open: passage is transparent; shadow under the header; leaf swung in against the left jamb
      for (let x = 2; x < 14; x++) { p.set(x, 4, A(K.ink0, 0.55)); p.set(x, 5, A(K.ink0, 0.3)); p.set(x, 6, A(K.ink0, 0.12)); }
      rect(p, 2, 4, 3, 19, PMI); vl(p, 2, 4, 22, PL); vl(p, 4, 4, 22, PD);
      hl(p, 2, 4, 7, PD); hl(p, 2, 4, 18, PD);
      p.set(3, 13, K.amb2);
      // threshold
      hl(p, 2, 13, 22, fr[1]);
    }
    hl(p, 0, 15, 0, K.ink1); vl(p, 0, 0, 23, K.ink1); vl(p, 15, 0, 23, K.ink1); hl(p, 0, 15, 23, K.ink1);
    if (open) { vl(p, 2, 5, 21, K.ink1); }
    return p;
  }
  // 'v': door in a N-S wall, seen edge-on. North jamb (cap + face) at the top, the leaf is a slab on the top face.
  rect(p, 0, 0, 16, 3, fr[2]); hl(p, 0, 15, 0, fr[3]); vl(p, 1, 0, 2, fr[3]);
  rect(p, 0, 3, 16, 4, fr[1]); hl(p, 0, 15, 3, fr[0]);
  // recessed doorway: shaded floor on both sides of the leaf
  for (let y = 7; y < 16; y++) { const a = y < 9 ? 0.45 : y < 12 ? 0.28 : 0.16; for (let x = 1; x < 15; x++) p.set(x, y, A(K.ink0, a)); }
  vl(p, 0, 0, 15, K.ink1); vl(p, 15, 0, 15, K.ink1); hl(p, 1, 14, 7, K.ink1);
  // south jamb stub (top edge of the wall below)
  hl(p, 1, 14, 15, fr[2]); hl(p, 0, 15, 14, K.ink1);
  if (!open) {
    rect(p, 5, 1, 6, 16, PMI);
    vl(p, 5, 1, 16, PL); vl(p, 6, 1, 16, PL); vl(p, 10, 1, 16, PD);
    for (let y = 4; y < 16; y += 4) hl(p, 6, 9, y, PD);
    // hinges + handle
    p.set(5, 3, K.stn3); p.set(5, 13, K.stn3); p.set(10, 8, K.amb3); p.set(10, 9, K.amb1);
    rect(p, 5, 17, 6, 5, PD); vl(p, 5, 17, 21, PMI);
    vl(p, 4, 0, 22, K.ink1); vl(p, 11, 0, 22, K.ink1); hl(p, 4, 11, 0, K.ink1); hl(p, 4, 11, 22, K.ink1);
  } else {
    // leaf swung open against the north jamb, seen face-on
    if (key === 'door_wood') doorLeafWood(p, 8, 1, 14, 12); else doorLeafMetal(p, 8, 1, 14, 12);
    vl(p, 7, 0, 13, K.ink1); vl(p, 15, 0, 13, K.ink1); hl(p, 7, 15, 13, K.ink1); hl(p, 7, 15, 0, K.ink1);
    p.set(9, 7, K.amb2);
  }
  return p;
}
function gateSprite(orient, open) {
  const p = new Px(16, 24);
  if (orient === 'h') {
    // two stout posts at the tile edges and a braced gate leaf between
    const post = (x) => { rect(p, x, 4, 3, 13, PMI); vl(p, x, 4, 16, PL); vl(p, x + 2, 4, 16, PD); hl(p, x, x + 2, 3, PL); p.set(x + 1, 2, PL); };
    if (!open) {
      const rl = (y) => { hl(p, 3, 12, y, PL); hl(p, 3, 12, y + 1, PMI); hl(p, 3, 12, y + 2, PD); };
      rl(8); rl(13);
      for (let x = 4; x <= 11; x += 3) { rect(p, x, 7, 2, 10, PMI); vl(p, x, 7, 16, PL); p.set(x, 6, PL); p.set(x + 1, 6, PMI); }
      for (let i = 0; i < 6; i++) { p.set(4 + i + (i >> 1), 14 - i, PD); }
      p.set(11, 11, K.stn3); p.set(12, 11, K.stn2);
    } else {
      // leaf swung back along the left post (edge-on)
      rect(p, 3, 5, 3, 12, PMI); vl(p, 3, 5, 16, PL); vl(p, 5, 5, 16, PD); hl(p, 3, 5, 4, PL);
    }
    post(0); post(13);
    p.outline(K.ink1);
    const out = new Px(16, 24); rect(out, 1, 17, 14, 1, A(K.ink0, 0.22)); out.blit(p); return out;
  }
  // 'v'
  if (!open) {
    rect(p, 6, 0, 4, 16, PMI); vl(p, 6, 0, 15, PL); vl(p, 9, 0, 15, PD);
    for (let y = 1; y < 16; y += 4) hl(p, 6, 9, y, PD);
    p.set(9, 8, K.stn3);
  } else {
    // swung open: short leaf seen face-on near the north
    for (let x = 7; x < 15; x += 3) { rect(p, x, 1, 2, 10, PMI); vl(p, x, 1, 10, PL); }
    hl(p, 7, 15, 3, PL); hl(p, 7, 15, 4, PD); hl(p, 7, 15, 8, PL); hl(p, 7, 15, 9, PD);
  }
  // posts at the north end
  rect(p, 6, 0, 4, 3, PMI); hl(p, 6, 9, 0, PL);
  p.outline(K.ink1);
  return p;
}

// ---------------------------------------------------------------- sandbags
const BAG = [H('#4a3f2a'), H('#6e5f3c'), H('#958452'), H('#b9a871'), H('#d8c995')];
const BAG2 = [H('#3f3a22'), H('#5d5430'), H('#807444'), H('#a89a5c'), H('#c6b97c')];
// one bag lying along x (w×h on screen), top face style
function bagTop(p, x, y, w, h, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const cornerCut = (i === 0 || i === w - 1) && (j === 0 || j === h - 1);
    if (cornerCut) continue;
    let k = 2;
    if (j === 0 || i === 0) k = 3;
    if (j === h - 1 || i === w - 1) k = 1;
    if (j === 1 && i > 0 && i < w - 2) k = 3;
    p.set(x + i, y + j, c[k]);
  }
  // tie seam at one end
  p.set(x + w - 2, y + 1, c[1]); if (h > 3) p.set(x + w - 2, y + 2, c[1]);
}
function sandbags(n, v) {
  const p = new Px(16, 24);
  const N = n & 1, E = n & 2, S = n & 4, W = n & 8;
  const ca = v === 1 ? BAG2 : BAG, cb = v === 1 ? BAG : BAG2;
  const H_ = N || S, V_ = E || W;
  // horizontal arms: two rows of bags across x, top face rows 4..11, front face rows 12..18
  if (E || W || !(N || S)) {
    const x0 = W ? 0 : 3, x1 = E ? 15 : 12;
    // front face (2 courses)
    for (let row = 0; row < 2; row++) {
      const y = 12 + row * 3, off = row ? 4 : 0;
      for (let bx = -8 + off; bx < 16; bx += 8) {
        const a = Math.max(bx, x0), b = Math.min(bx + 7, x1);
        if (b - a < 1) continue;
        for (let x = a; x <= b; x++) for (let j = 0; j < 3; j++) {
          const edge = x === bx || x === bx + 7;
          let k = j === 0 ? 3 : j === 1 ? 2 : 1;
          if (edge) k = Math.max(0, k - 1);
          p.set(x, y + j, (((bx >> 3) + row + v) & 1 ? cb : ca)[k]);
        }
      }
    }
    // top: two rows of bags
    for (let row = 0; row < 2; row++) {
      const y = 4 + row * 4, off = row ? 4 : 0;
      for (let bx = -8 + off; bx < 16; bx += 8) {
        const a = Math.max(bx, x0), b = Math.min(bx + 7, x1);
        if (b - a < 1) continue;
        const tmp = new Px(8, 4);
        bagTop(tmp, 0, 0, 8, 4, (((bx >> 3) + row + v + 1) & 1 ? cb : ca));
        for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const x = bx + i; if (x >= a && x <= b) { const c = tmp.d[j * 8 + i]; if (c) p.set(x, y + j, c); } }
      }
    }
  }
  if (N || S) {
    const y0 = N ? 0 : 4, y1 = S ? 15 : 11;
    for (let col = 0; col < 2; col++) {
      const x = 4 + col * 4, off = col ? 4 : 0;
      for (let by = -8 + off; by < 16; by += 8) {
        const a = Math.max(by, y0), b = Math.min(by + 7, y1);
        if (b - a < 1) continue;
        const tmp = new Px(4, 8);
        // vertical bag: transpose of bagTop
        const t2 = new Px(8, 4); bagTop(t2, 0, 0, 8, 4, (((by >> 3) + col + v) & 1 ? cb : ca));
        for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) tmp.d[j * 4 + i] = t2.d[i * 8 + j];
        for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const y = by + j; if (y >= a && y <= b) { const c = tmp.d[j * 4 + i]; if (c) p.set(x + i, y, c); } }
      }
    }
    if (!S) {
      // front of the N-S run end: two courses of bag ends
      for (let row = 0; row < 2; row++) for (let x = 4; x < 12; x++) for (let j = 0; j < 3; j++) {
        const edge = x === 4 || x === 7 + row * 0 || x === 8 || x === 11;
        let k = j === 0 ? 3 : j === 1 ? 2 : 1; if (edge) k = Math.max(0, k - 1);
        p.set(x, 12 + row * 3 + j, (row + v) & 1 ? cb[k] : ca[k]);
      }
    }
  }
  p.outline(K.ink1);
  const out = new Px(16, 24);
  if (!S) rect(out, V_ ? (W ? 0 : 3) : 4, 19, V_ ? ((E ? 16 : 13) - (W ? 0 : 3)) : 8, 2, A(K.ink0, 0.22));
  out.blit(p);
  return out;
}

// ---------------------------------------------------------------- hedge
const LEAF = [K.grn0, K.grn1, K.grn2, K.grn3, K.grn4, K.grn5];
function hedge(n, v) {
  const p = new Px(16, 24);
  const N = n & 1, E = n & 2, S = n & 4, W = n & 8;
  const x0 = W ? 0 : 1, x1 = E ? 15 : 14, y0 = N ? 0 : 1, y1 = 15;
  rect(p, x0, y0, x1 - x0 + 1, y1 - y0 + 1, K.grn3);
  // leaf clumps (period 16, deterministic): highlight top-left, shade bottom-right
  const clumps = [[2, 2], [7, 1], [12, 3], [4, 7], [10, 7], [1, 11], [7, 11], [13, 11], [15, 7], [5, 14], [11, 15]];
  for (const [cx, cy] of clumps) {
    const jx = (cx + v * 3) & 15, jy = cy;
    for (const [dx, dy, k] of [[0, 0, 4], [1, 0, 4], [0, 1, 4], [-1, 1, 3], [1, 1, 3], [2, 1, 2], [0, 2, 2], [1, 2, 2], [-1, 0, 5]]) {
      const x = (jx + dx) & 15, y = jy + dy;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      p.set(x, y, LEAF[k]);
    }
  }
  // small flowers in variant 2
  if (v === 2) { p.set(5, 4, K.pnk3); p.set(11, 9, K.yel3); p.set(3, 12, K.pnk3); }
  // bumpy unconnected edges
  if (!N) for (let x = x0; x <= x1; x++) { p.set(x, 1, LEAF[(x + v) % 3 === 0 ? 5 : 4]); if ((x + v) % 4 === 1) p.erase(x, 1); }
  if (!W) for (let y = y0; y <= y1; y++) { p.set(1, y, LEAF[4]); if ((y + v) % 4 === 2) p.erase(1, y); }
  if (!E) for (let y = y0; y <= y1; y++) { p.set(14, y, LEAF[2]); if ((y + v) % 4 === 0) p.erase(14, y); }
  if (!S) {
    // front face: darker foliage, stems at the base
    for (let y = 16; y <= 22; y++) for (let x = x0; x <= x1; x++) {
      const t = (x * 3 + y * 5 + v) % 7;
      let c = y === 16 ? K.grn3 : y < 19 ? (t < 2 ? K.grn3 : K.grn2) : y < 21 ? (t < 2 ? K.grn2 : K.grn1) : K.grn1;
      p.set(x, y, c);
    }
    for (let x = x0; x <= x1; x++) { if ((x + v) % 3 === 0) p.set(x, 17, K.grn4); if ((x * 7 + v) % 5 === 0) p.erase(x, 22); }
    hl(p, x0, x1, 15, K.grn2);
    for (let x = 3; x < 16; x += 5) p.set(x, 21, K.wood1);
  }
  p.outline(K.ink1);
  const out = new Px(16, 24);
  if (!S) rect(out, x0 + 1, 23, x1 - x0, 1, A(K.ink0, 0.25));
  out.blit(p);
  return out;
}

// ---------------------------------------------------------------- register
export function registerBlocks(S) {
  for (const key of Object.keys(WALLS)) {
    const m = WALLS[key];
    for (let n = 0; n < 16; n++) for (let v = 0; v < VARIANTS; v++) S.add(`b:${key}:${n}:${v}`, wallSprite(m, n, v), 0, 0, { paint: m.paint });
  }
  for (let n = 0; n < 16; n++) for (let v = 0; v < VARIANTS; v++) S.add(`b:window:${n}:${v}`, windowSprite(n, v), 0, 0, { paint: WIN_PAINT });
  for (let n = 0; n < 16; n++) for (let v = 0; v < 2; v++) {
    S.add(`b:fence_wood:${n}:${v}`, fenceWood(n, v), 0, 0, { paint: FENCE_PAINT });
    S.add(`b:fence_metal:${n}:${v}`, fenceMetal(n, v), 0, 0);
    S.add(`b:sandbags:${n}:${v}`, sandbags(n, v), 0, 0);
    S.add(`b:hedge:${n}:${v}`, hedge(n, v), 0, 0);
  }
  for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) S.add(`b:hedge:${n}:2`, hedge(n, 2), 0, 0);
  for (const key of Object.keys(DOORS)) for (const o of ['h', 'v']) for (const st of ['closed', 'open']) S.add(`b:${key}:${o}:${st}`, doorSprite(key, o, st === 'open'), 0, 0, { paint: DOORS[key].paint });
  for (const o of ['h', 'v']) for (const st of ['closed', 'open']) S.add(`b:gate_wood:${o}:${st}`, gateSprite(o, st === 'open'), 0, 0, { paint: FENCE_PAINT });
}
export const BLOCK_PAINTS = { wall_wood: WOOD_PAINT, wall_brick: BRICK_PAINT, wall_metal: METAL_PAINT, wall_concrete: CONC_PAINT, window: WIN_PAINT, fence_wood: FENCE_PAINT, door_wood: DOORS.door_wood.paint, door_metal: DOORS.door_metal.paint, gate_wood: FENCE_PAINT };

// ---------------------------------------------------------------- block icons (i:<key>)
export function registerBlockIcons(S, iconOf) {
  // walls: top half of the cap over the full front face, closed at both ends
  for (const key of Object.keys(WALLS)) {
    const m = WALLS[key], w = wallSprite(m, 10, 1), p = new Px(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.d[y * 16 + x] = w.d[(y < 8 ? y + 1 : y + 8) * 16 + x];
    hl(p, 0, 15, 0, K.ink1); vl(p, 0, 0, 15, K.ink1); vl(p, 15, 0, 15, K.ink1);
    S.add('i:' + key, p, 0, 0, { paint: m.paint });
  }
  // window: framed double pane with sill
  {
    const p = new Px(16, 16);
    rect(p, 1, 1, 14, 14, PMI); hl(p, 1, 14, 2, PL); hl(p, 1, 14, 3, PD);
    glassPane(p, 3, 4, 4, 7, 0); glassPane(p, 9, 4, 4, 7, 0);
    vl(p, 7, 4, 10, PL); vl(p, 8, 4, 10, PD);
    hl(p, 0, 15, 11, PL); hl(p, 0, 15, 12, PMI); hl(p, 1, 14, 13, PD); hl(p, 1, 14, 14, PMI);
    p.outline(K.ink1);
    S.add('i:window', p, 0, 0, { paint: WIN_PAINT });
  }
  // fences: two posts joined by rails
  const pair = (fn) => { const c = new Px(26, 24); c.blit(fn(2, 0), 0, 0); c.blit(fn(8, 0), 10, 0); return c; };
  S.add('i:fence_wood', iconOf(pair(fenceWood)), 0, 0, { paint: FENCE_PAINT });
  S.add('i:fence_metal', iconOf(pair(fenceMetal)), 0, 0);
  S.add('i:gate_wood', iconOf(gateSprite('h', false)), 0, 0, { paint: FENCE_PAINT });
  for (const key of Object.keys(DOORS)) S.add('i:' + key, iconOf(doorSprite(key, 'h', false)), 0, 0, { paint: DOORS[key].paint });
  S.add('i:sandbags', iconOf(sandbags(0, 0)), 0, 0);
  S.add('i:hedge', iconOf(hedge(0, 1)), 0, 0);
}
