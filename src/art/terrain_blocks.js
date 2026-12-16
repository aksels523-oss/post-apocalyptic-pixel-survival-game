// Natural blocks b:<key>:<n>:<v> (n = connectivity N=1 E=2 S=4 W=8 within the connect group),
// 16x24, anchor (0,0): rows 0-15 top face exactly over the footprint, rows 16-23 front face only
// when S is open (else transparent so the top runs into the block below). Tops/faces use periodic
// textures so connected blocks join seamlessly; unconnected sides get an ink outline plus a lit
// (N/W) or shaded (E) edge. Also crack:<0..3> damage overlays.
import { P, PA, buf, toPx, rng, cset, cblend, shadedRock } from './terrain_lib.js';

const OL = P('ink1');
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Periodic Voronoi slab top: base/hi/shade/crack colours.
function slabTop(seed, n, cols) {
  const r = rng(seed), pts = [];
  for (let k = 0; k < n; k++) pts.push([r() * 16, r() * 16]);
  const wd = (x, y, p) => { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, 16 - dx); dy = Math.min(dy, 16 - dy); return dx * dx + dy * dy; };
  const id = new Int8Array(256);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { let b = 1e9, bi = 0; pts.forEach((p, k) => { const d = wd(x + 0.5, y + 0.5, p); if (d < b) { b = d; bi = k; } }); id[y * 16 + x] = bi; }
  const t = buf(), [base, hi, sh, cr] = cols.map(P);
  const g = (x, y) => id[((y & 15) << 4) | (x & 15)];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const me = g(x, y);
    let c = base;
    if (g(x + 1, y) !== me || g(x, y + 1) !== me) c = cr;
    else if (g(x - 1, y) !== me || g(x, y - 1) !== me) c = hi;
    else if (g(x + 2, y) !== me || g(x, y + 2) !== me) c = sh;
    t[y * 16 + x] = c;
  }
  return t;
}
// Front face strata texture (16x8, periodic in x).
function strata(seed, rows, crack) {
  const r = rng(seed), t = new Uint32Array(128);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) t[y * 16 + x] = P(rows[y]);
  // vertical cracks and ledge breaks
  for (let k = 0; k < 3; k++) {
    const x = Math.floor(r() * 16), y0 = 1 + Math.floor(r() * 3), len = 2 + Math.floor(r() * 3);
    for (let y = y0; y < Math.min(7, y0 + len); y++) t[y * 16 + ((x + (y > y0 + 1 ? 1 : 0)) & 15)] = P(crack);
  }
  return t;
}

// Generic block assembler.
function assemble(top, face, n, cfg) {
  const a = buf(16, 24);
  const N = n & 1, E = n & 2, Sc = n & 4, W = n & 8;
  for (let i = 0; i < 256; i++) a[i] = top[i];
  if (!Sc && face) for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) a[(16 + y) * 16 + x] = face[y * 16 + x];
  const hi = P(cfg.hi), hiW = P(cfg.hiW || cfg.hi), sh = P(cfg.sh), rim = P(cfg.rim), fol = P(cfg.faceOl || cfg.ol || 'ink1');
  const ol = P(cfg.ol || 'ink1');
  // top-face edges
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const i = y * 16 + x;
    if ((!N && y === 0) || (!W && x === 0) || (!E && x === 15)) a[i] = ol;
    else if (!Sc && y === 15) a[i] = rim;
    else if (!N && y === 1) a[i] = hi;
    else if (!W && x === 1) a[i] = hiW;
    else if (!E && x === 14) a[i] = sh;
  }
  // face edges: side outlines, dark base line
  if (!Sc && face) {
    for (let y = 16; y < 24; y++) { if (!W) a[y * 16] = fol; if (!E) a[y * 16 + 15] = fol; }
    for (let x = 0; x < 16; x++) a[23 * 16 + x] = fol;
    if (!W) { a[23 * 16] = 0; a[22 * 16] = fol; a[22 * 16 + 1] = fol; }
    if (!E) { a[23 * 16 + 15] = 0; a[22 * 16 + 15] = fol; a[22 * 16 + 14] = fol; }
  }
  // rounded outer corners on the top face
  if (!N && !W) { a[0] = 0; a[1] = ol; a[16] = ol; a[17] = ol; }
  if (!N && !E) { a[15] = 0; a[14] = ol; a[31] = ol; a[30] = ol; }
  if (Sc && !W && !(n & 0)) { /* top continues south: no corner */ }
  if (!Sc && !W && !face) { a[240] = 0; }
  if (!Sc && !E && !face) { a[255] = 0; }
  return a;
}

// Ore nuggets (outlined 2x2..3x2 clusters lit top-left) on top (away from the rim) and on the face.
function oreSpecks(a, r, cols, nTop, nFace, glow) {
  const [dk, md, lt] = cols.map(P), ol = P(cols[3] || 'ink1');
  const put = (x, y) => {
    const w = r() < 0.5 ? 3 : 2;
    if (glow) for (let yy = y - 1; yy <= y + 2; yy++) for (let xx = x - 1; xx <= x + w; xx++) cblend(a, 16, 24, xx, yy, glow);
    for (let i = 0; i < w; i++) { cset(a, 16, 24, x + i, y - 1, ol); cset(a, 16, 24, x + i, y + 2, ol); }
    cset(a, 16, 24, x - 1, y, ol); cset(a, 16, 24, x - 1, y + 1, ol); cset(a, 16, 24, x + w, y, ol); cset(a, 16, 24, x + w, y + 1, ol);
    for (let i = 0; i < w; i++) { cset(a, 16, 24, x + i, y, i === 0 ? lt : md); cset(a, 16, 24, x + i, y + 1, i === w - 1 ? dk : md); }
  };
  const spots = [];
  for (let k = 0, tries = 0; k < nTop && tries < 60; tries++) {
    const x = 3 + Math.floor(r() * 9), y = 3 + Math.floor(r() * 9);
    if (spots.some(([sx, sy]) => Math.abs(sx - x) < 5 && Math.abs(sy - y) < 4)) continue;
    spots.push([x, y]); put(x, y); k++;
  }
  for (let k = 0; k < nFace; k++) put(2 + k * 7 + Math.floor(r() * 3), 18 + Math.floor(r() * 2));
}
function tufts(a, r, n) {
  const g2 = P('grn2'), g3 = P('grn3'), g4 = P('grn4');
  for (let k = 0; k < n; k++) {
    const x = 3 + Math.floor(r() * 9), y = 3 + Math.floor(r() * 8);
    a[y * 16 + x] = g4; a[(y + 1) * 16 + x] = g2; a[(y + 1) * 16 + x + 1] = g3; a[y * 16 + x + 2] = g4; a[(y + 1) * 16 + x + 2] = g2;
    if (r() < 0.6) { a[(y + 1) * 16 + x - 1] = g3; a[(y + 2) * 16 + x] = g2; a[(y + 2) * 16 + x + 1] = g2; }
  }
}
function vines(a, r, n, startY = 16) {
  const g1 = P('grn1'), g2 = P('grn2'), g3 = P('grn3'), g4 = P('grn4');
  for (let k = 0; k < n; k++) {
    let x = 1 + Math.floor(r() * 14); const len = 3 + Math.floor(r() * 5);
    for (let y = startY - 1; y < Math.min(22, startY + len); y++) {
      a[y * 16 + x] = y === startY - 1 ? g3 : (y & 1 ? g2 : g1);
      if ((y + k) % 3 === 0) { cset(a, 16, 24, x + 1, y, g3); cset(a, 16, 24, x + 1, y - 1, g4); }
      if (r() < 0.2) x = Math.max(1, Math.min(14, x + (r() < 0.5 ? -1 : 1)));
    }
  }
}

const ROCK = { hi: 'stn4', sh: 'stn2', rim: 'stn4', ol: 'ink1' };
const rockTop = () => shadedRock(507, ['stn2', 'stn3', '#a3abb8', 'stn4'], { crack: 'stn1', k: 1, t1: 0.09, t2: 0.3, layers: [[2, 0.6], [4, 0.3], [8, 0.1]] });
const ROCK_FACE = ['stn3', 'stn2', 'stn2', 'stn1', 'stn2', 'stn1', 'stn1', 'stn0'];

function rockDeco(a, r, v) {
  if (v === 1 || v === 3) tufts(a, r, 1);
  if (v === 2 || v === 3) { const x = 4 + Math.floor(r() * 7), y = 4 + Math.floor(r() * 6); a[y * 16 + x] = P('stn4'); a[y * 16 + x + 1] = P('stn3'); a[(y + 1) * 16 + x] = P('stn3'); a[(y + 1) * 16 + x + 1] = P('stn1'); a[(y + 2) * 16 + x + 1] = P('stn0'); }
  if (v === 2) { let x = 3 + Math.floor(r() * 8), y = 3 + Math.floor(r() * 3); for (let k = 0; k < 6 && y < 13; k++) { a[y * 16 + x] = P('stn1'); if (r() < 0.5) x++; y++; } }
}
const DEFS = {
  rock: { cfg: ROCK, top: rockTop, face: (v) => strata(600 + v, ROCK_FACE, 'ink2'), deco: (a, r, v) => rockDeco(a, r, v) },
  rock_iron: { cfg: ROCK, top: rockTop, face: (v) => strata(600 + v, ROCK_FACE, 'ink2'), deco: (a, r) => oreSpecks(a, r, ['rust1', 'rust3', 'rust4', 'rust0'], 3, 1) },
  rock_copper: { cfg: ROCK, top: rockTop, face: (v) => strata(600 + v, ROCK_FACE, 'ink2'), deco: (a, r) => { oreSpecks(a, r, ['#2a7a68', '#3fae94', '#8fe8c8', '#163a34'], 2, 1); oreSpecks(a, r, ['rust2', 'rust3', 'amb3', 'rust0'], 1, 0); } },
  rock_coal: { cfg: ROCK, top: rockTop, face: (v) => strata(600 + v, ROCK_FACE, 'ink2'), deco: (a, r) => oreSpecks(a, r, ['ink0', 'ink2', 'stn3', 'ink0'], 3, 1) },
  rock_relic: { cfg: ROCK, top: rockTop, face: (v) => strata(600 + v, ROCK_FACE, 'ink2'), deco: (a, r) => oreSpecks(a, r, ['tech2', 'tech3', 'tech4', 'tech0'], 2, 1, PA('#48d8c8', 0.28)) },
  sandstone: {
    cfg: { hi: 'sand4', sh: 'sand1', rim: 'sand4', ol: 'sand0', faceOl: '#4a2a1c' },
    top: (v) => {
      const t = shadedRock(700 + v * 5, ['sand1', 'sand2', 'sand3', 'sand4'], { crack: 'sand0', k: 1.1, level: 0.3 });
      // banded layers
      for (let x = 0; x < 16; x++) for (const [y0, c] of [[4, 'rust3'], [11, 'sand1']]) { const y = (y0 + Math.round(1.2 * Math.sin(x / 2.55 + v + y0))) & 15; if (t[y * 16 + x] !== P('sand0')) t[y * 16 + x] = P(c); }
      return t;
    },
    face: (v) => strata(800 + v, ['sand3', 'sand2', 'rust3', 'sand2', 'sand1', 'rust2', 'sand1', 'sand0'], 'sand0'),
    deco: (a, r, v) => { if (v === 1) { a[6 * 16 + 9] = P('dry3'); a[7 * 16 + 9] = P('dry1'); a[6 * 16 + 11] = P('dry3'); a[7 * 16 + 11] = P('dry1'); } },
  },
  ruin_concrete: {
    cfg: { hi: 'con4', sh: 'con2', rim: 'con4', ol: 'ink1' },
    top: (v) => {
      const r = rng(900 + v), t = buf(16, 16, P('con3'));
      for (let k = 0; k < 5; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); t[y * 16 + x] = P('con2'); t[y * 16 + ((x + 1) & 15)] = P('con2'); }
      // a hairline crack
      let x = Math.floor(r() * 16); for (let y = 0; y < 16; y++) { if (y > 3 && y < 12) t[y * 16 + x] = P('con1'); if (r() < 0.4) x = (x + 1) & 15; }
      return t;
    },
    face: (v) => {
      const t = strata(950 + v, ['con3', 'con2', 'con2', 'con2', 'con1', 'con2', 'con1', 'con0'], 'con0');
      const r = rng(960 + v);
      for (let k = 0; k < 3; k++) { const x = Math.floor(r() * 16); for (let y = 1; y < 4 + Math.floor(r() * 3); y++) t[y * 16 + x] = P('con1'); }
      t[4 * 16 + ((5 + v * 6) & 15)] = P('rust2'); t[5 * 16 + ((6 + v * 6) & 15)] = P('rust1');
      return t;
    },
    deco: (a, r, v, n) => {
      // moss on top, vines hanging down the face
      const g2 = P('grn2'), g3 = P('grn3'), g4 = P('grn4');
      const cx = 4 + Math.floor(r() * 8), cy = 4 + Math.floor(r() * 7);
      for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) if (x * x / 9 + y * y / 4 <= 1 && (x + y + v) % 4 !== 0) a[(cy + y) * 16 + cx + x] = y < 0 ? g3 : y === 0 ? g2 : (x & 1 ? g2 : g3);
      a[(cy - 2) * 16 + cx] = g4;
      if (!(n & 4)) vines(a, r, 1 + v, 16);
    },
  },
  ruin_brick: {
    cfg: { hi: 'rust3', sh: 'rust1', rim: 'rust4', ol: 'ink1' },
    top: (v) => {
      const t = buf();
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const row = y >> 2, lx = (x + (row & 1) * 4) & 7, ly = y & 3;
        t[y * 16 + x] = P(ly === 3 || lx === 7 ? 'con2' : ly === 0 ? 'rust3' : 'rust2');
      }
      const r = rng(1000 + v);
      for (let k = 0; k < 2; k++) { const x = 2 + Math.floor(r() * 11), y = 2 + Math.floor(r() * 11); t[y * 16 + x] = P('dirt0'); t[y * 16 + x + 1] = P('rust1'); }
      return t;
    },
    face: (v) => {
      const t = new Uint32Array(128), r = rng(1100 + v);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
        const course = Math.floor((y - 1) / 3), ly = (y - 1) % 3, lx = (x + (course & 1) * 3) % 6;
        let c = 'rust2';
        if (y === 0) c = 'rust3';
        else if (y === 7) c = 'rust0';
        else if (ly === 2 || lx === 5) c = 'con1';
        else if (ly === 0) c = 'rust3';
        t[y * 16 + x] = P(c);
      }
      // missing bricks (dark holes)
      for (let k = 0; k < 2; k++) {
        const course = Math.floor(r() * 2), bx = Math.floor(r() * 3) * 6 - (course & 1) * 3, y0 = 1 + course * 3;
        for (let y = y0; y < y0 + 2; y++) for (let x = bx; x < bx + 5; x++) if (x >= 0 && x < 16) t[y * 16 + x] = P(y === y0 ? 'ink1' : 'ink2');
      }
      return t;
    },
    deco: (a, r, v, n) => { if (v === 1) tufts(a, r, 1); if (!(n & 4) && v === 0) vines(a, r, 1, 16); },
  },
  ice_block: {
    cfg: { hi: 'snow4', sh: 'snow1', rim: 'snow4', ol: '#3a5a7a', faceOl: '#2e4a6a' },
    top: (v) => {
      const t = buf(16, 16, P('snow2')), r = rng(1200 + v);
      for (let k = 0; k < 2; k++) { const o = Math.floor(r() * 16); for (let s = 0; s < 6; s++) t[(((k * 8 + 2 + s) & 15) << 4) | ((o + s) & 15)] = P(s === 0 ? 'snow3' : 'snow4'); }
      let x = Math.floor(r() * 16); for (let y = 3; y < 12; y++) { t[y * 16 + (x & 15)] = P('wat4'); if (r() < 0.5) x++; }
      for (let k = 0; k < 4; k++) t[Math.floor(r() * 256)] = P('wat5');
      return t;
    },
    face: (v) => {
      const t = new Uint32Array(128);
      const rows = ['snow3', 'wat5', 'wat5', 'wat4', 'wat4', 'wat4', 'wat3', 'wat3'];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
        let c = P(rows[y]);
        if ((x + v * 5) % 7 === 2 && y > 0 && y < 6) c = P('snow3');
        if ((x + v * 5) % 7 === 3 && y > 1 && y < 5) c = P('wat5');
        t[y * 16 + x] = (c & 0xffffff) | (0xe6 << 24);
      }
      return t;
    },
    deco: () => {},
  },
};

function crackOverlay(level) {
  const a = buf(16, 24), r = rng(1300 + level * 7);
  const c = PA('ink1', 0.88), c2 = PA('ink1', 0.5);
  // crack = polyline walking mostly in direction (dx,dy) with jitter; returns points
  const walk = (x, y, dx, dy, len) => {
    const pts = [];
    for (let s = 0; s < len; s++) {
      if (x < 1 || x > 14 || y < 1 || y > 22) break;
      pts.push([x, y]); cset(a, 16, 24, x, y, c);
      if (r() < 0.65) { x += dx; y += dy; } else if (dx) y += r() < 0.5 ? 1 : -1; else x += r() < 0.5 ? 1 : -1;
    }
    return pts;
  };
  const plan = [
    [[6, 4, 1, 1, 5]],
    [[4, 3, 1, 1, 8], [11, 17, -1, 1, 4]],
    [[3, 2, 1, 1, 10], [12, 4, -1, 1, 7], [7, 16, 0, 1, 6]],
    [[2, 2, 1, 1, 12], [13, 2, -1, 1, 10], [5, 10, 1, 0, 6], [9, 15, 0, 1, 8], [3, 17, 1, 1, 5]],
  ][level];
  for (const [x, y, dx, dy, len] of plan) {
    const pts = walk(x, y, dx, dy, len);
    if (pts.length > 4 && level > 0) { const [bx, by] = pts[Math.floor(pts.length / 2)]; walk(bx, by, dy ? -dx || 1 : 0, dy ? 0 : 1, 3); }
  }
  if (level === 3) for (const [x, y] of [[4, 6], [10, 9], [6, 19], [12, 20]]) { cset(a, 16, 24, x, y, c2); cset(a, 16, 24, x + 1, y, c); }
  return a;
}

export function registerBlocks(S) {
  for (const [key, d] of Object.entries(DEFS)) {
    // one seamless top + face per material; variants differ only by interior decorations
    const top0 = d.top(0), face0 = d.face(0);
    for (let n = 0; n < 16; n++) for (let v = 0; v < (n === 15 ? 4 : 2); v++) {
      const a = assemble(top0.slice(), face0, n, d.cfg);
      if (d.deco) d.deco(a, rng(2000 + n * 13 + v * 101 + key.length * 7), v, n);
      S.add(`b:${key}:${n}:${v}`, toPx(a, 16, 24));
    }
  }
  for (let l = 0; l < 4; l++) S.add(`crack:${l}`, toPx(crackOverlay(l), 16, 24));
}
