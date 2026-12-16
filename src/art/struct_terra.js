// The Melimos Terraformer (5x5 footprint, top 48, 8 frames): an ancient garden engine of the old world.
// A stepped mossy dais, a ring of six rune pylons, a glowing core column crowned with metal petals and an
// energy orb; roots and vines everywhere; cyan-green energy pulses along the pylons into the core.
import { Px } from './core.js';
import { K, A, rect, hl, vl, H } from './struct_util.js';

const SW = 80, SH = 128, T = 48;
const STONE = [H('#2b2a33'), H('#433f47'), H('#5f5960'), H('#837a7c'), H('#a89d97'), H('#c9bfb5')];
const MOSS = [K.grn1, K.grn2, K.grn3, K.grn4, K.grn5];
const ROOT = [H('#2a1a16'), H('#43291f'), H('#5e3b2a'), H('#7d5238')];
const METAL = [H('#1d2a30'), H('#2f434a'), H('#4a6468'), H('#6f8e8c'), H('#a2c2b8')];
const GLOW = [H('#0f3a3a'), H('#17705f'), H('#2fb58c'), H('#7fe0b0'), H('#c8ffe6'), H('#ffffff')];
const DORM = [H('#0c2226'), H('#123438'), H('#18474a'), H('#21595a'), H('#2b6b68'), H('#357a74')];

const CX = 40, CY = 99;                     // dais centre (ground)
const PYL = [240, 300, 180, 0, 120, 60].map((d) => {
  const a = d * Math.PI / 180;
  return { a, x: Math.round(CX + Math.cos(a) * 31), y: Math.round(CY + Math.sin(a) * 19.5), h: d === 240 || d === 300 ? 36 : d === 0 || d === 180 ? 33 : 30 };
});

function tier(p, cx, cy, rx, ry, h, top, faceA, faceB, rim) {
  // front face band (below the lower half of the ellipse)
  for (let x = Math.ceil(cx - rx); x <= Math.floor(cx + rx); x++) {
    const t = (x + 0.5 - cx) / rx, ye = cy + ry * Math.sqrt(Math.max(0, 1 - t * t));
    for (let y = Math.round(ye) - 1; y < Math.round(ye) + h; y++) p.set(x, y, ((x - cx) % 7 === 0 || (x - cx) % 7 === -0) ? faceB : (x < cx - rx * 0.4 ? faceA : faceB === faceA ? faceA : (y === Math.round(ye) + h - 1 ? faceB : faceA)));
  }
  p.ellipse(cx, cy, rx, ry, top);
  p.ring(cx, cy, rx, ry, rim);
  // shade the front lip of the top face
  for (let x = Math.ceil(cx - rx); x <= Math.floor(cx + rx); x++) {
    const t = (x + 0.5 - cx) / rx, ye = cy + ry * Math.sqrt(Math.max(0, 1 - t * t));
    p.set(x, Math.round(ye) - 1, faceB);
  }
}

function pylon(p, P, g, phase) {
  const { x, y, h } = P, x0 = x - 3, top = y - h;
  // body
  rect(p, x0, top, 7, h, STONE[2]);
  vl(p, x0, top, y - 1, STONE[4]); vl(p, x0 + 1, top, y - 1, STONE[3]); vl(p, x0 + 6, top, y - 1, STONE[1]);
  for (let yy = top + 5; yy < y; yy += 7) { hl(p, x0, x0 + 6, yy, STONE[1]); hl(p, x0 + 1, x0 + 5, yy + 1, STONE[3]); }
  // pointed cap
  for (let j = 0; j < 4; j++) hl(p, x0 + j, x0 + 6 - j, top - 1 - j, j === 3 ? STONE[4] : STONE[3]);
  p.set(x0 + 3, top - 5, STONE[4]);
  // moss on the cap and shoulders
  for (const [dx, dy, k] of [[0, -1, 2], [1, -2, 3], [2, -3, 3], [5, -1, 1], [6, 0, 1], [0, 0, 3], [1, 1, 2], [4, -2, 2], [3, -4, 3]]) p.set(x0 + dx, top + dy, MOSS[k]);
  // glowing rune vein
  const gl = g[Math.min(5, 2 + Math.round(phase * 3))];
  vl(p, x, top + 3, y - 6, g[1]);
  vl(p, x, top + 4, y - 7, gl);
  for (let yy = top + 6; yy < y - 6; yy += 5) { p.set(x - 1, yy, gl); p.set(x + 1, yy + 2, gl); }
  p.set(x, top + 2, g[Math.min(5, 3 + Math.round(phase * 2))]);
  // hanging vines
  for (const [dx, len] of [[0, 9 + (h & 3)], [5, 6], [2, 4]]) {
    for (let j = 0; j < len; j++) p.set(x0 + dx + ((j >> 2) & 1), top + j, j % 3 === 2 ? MOSS[3] : MOSS[1]);
    p.set(x0 + dx, top + len, MOSS[3]);
  }
  // roots / rubble at the base
  p.set(x0 - 1, y - 1, ROOT[2]); p.set(x0 - 2, y, ROOT[1]); p.set(x0 + 7, y - 1, ROOT[1]); p.set(x0 + 8, y, ROOT[2]);
  hl(p, x0, x0 + 6, y - 1, STONE[1]);
  p.set(x0 + 1, y - 2, MOSS[2]); p.set(x0 + 5, y - 2, MOSS[1]);
}

function column(p, g, f) {
  const xL = 34, xR = 46, yB = 92, yT = 22;
  // body: ribs + glow channels
  for (let y = yT; y <= yB; y++) {
    const narrow = y < 40 ? 1 : 0;
    for (let x = xL + narrow; x <= xR - narrow; x++) {
      let c;
      if (x <= xL + 1 + narrow) c = x === xL + narrow ? METAL[4] : METAL[3];
      else if (x >= xR - 1 - narrow) c = x === xR - narrow ? METAL[0] : METAL[1];
      else if (x === 39 || x === 40) c = x === 39 ? METAL[3] : METAL[2];
      else { const d = x < 39 ? Math.abs(x - 37) : Math.abs(x - 42.5); c = d < 0.6 ? g[4] : d < 1.6 ? g[3] : g[2]; }
      p.set(x, y, c);
    }
  }
  // collars
  for (const cy of [34, 52, 70, 86]) {
    rect(p, 32, cy, 17, 3, METAL[2]); hl(p, 32, 48, cy, METAL[4]); hl(p, 32, 48, cy + 2, METAL[0]);
    p.set(32, cy + 1, METAL[3]); p.set(48, cy + 1, METAL[1]);
    for (let x = 35; x < 47; x += 4) p.set(x, cy + 1, g[3]);
  }
  // rising light inside the channels
  for (let k = 0; k < 4; k++) {
    const y = yB - 4 - ((f * 6 + k * 17) % (yB - yT - 8));
    p.set(37, y, g[5]); p.set(37, y + 1, g[4]); p.set(42, y + 9, g[5]); p.set(43, y + 10, g[4]);
  }
  // crown: petal fins around the orb
  const fins = [[-1, 30, 13], [1, 50, 13], [-1, 33, 8], [1, 47, 8]];
  for (const [s, fx, fy] of fins) {
    for (let j = 0; j < 10; j++) {
      const x = Math.round(40 + s * (2 + j * 0.9)), y = Math.round(23 - j * 0.9 + (j > 6 ? (j - 6) * 0.4 : 0));
      p.set(x, y, j < 3 ? METAL[2] : MOSS[1]); p.set(x, y - 1, s < 0 ? METAL[4] : METAL[2]); p.set(x - s, y + 1, METAL[0]);
    }
    void fx; void fy;
  }
  rect(p, 31, 22, 19, 3, METAL[2]); hl(p, 31, 49, 22, METAL[4]); hl(p, 31, 49, 24, METAL[0]);
  for (let x = 33; x < 49; x += 3) p.set(x, 23, g[3]);
  // leaves sprouting from the crown
  for (const [x, y] of [[29, 20], [28, 19], [51, 20], [52, 19], [30, 18], [50, 18]]) p.set(x, y, MOSS[3]);
  p.set(27, 18, MOSS[4]); p.set(53, 18, MOSS[4]);
  // vines wrapping the lower column
  for (let y = 60; y < 92; y++) { const x = Math.round(40 + Math.sin(y * 0.45) * 6.5); p.set(x, y, (y & 3) === 0 ? MOSS[3] : MOSS[1]); if ((y & 7) === 3) p.set(x + 1, y, MOSS[4]); }
}

function orb(p, g, f, pulse) {
  const r = 5.5 + pulse * 0.8;
  p.ellipse(40, 13, r + 2.5, r + 2.5, A(g[3], 0.25));
  p.ellipse(40, 13, r + 1, r + 1, A(g[3], 0.5));
  p.ellipse(40, 13, r, r, g[3]);
  p.ellipse(40, 13, r - 1.6, r - 1.6, g[4]);
  p.ellipse(39.5, 12.5, r - 3.2, r - 3.2, g[5]);
  // orbiting motes
  for (let k = 0; k < 3; k++) {
    const a = (f / 8) * Math.PI * 2 + k * 2.1;
    p.set(Math.round(40 + Math.cos(a) * 10), Math.round(13 + Math.sin(a) * 3.5), g[4]);
  }
}

function stream(p, P, g, f, k) {
  // energy arc from the pylon tip into the column
  const x0 = P.x, y0 = P.y - P.h - 2, x1 = P.x < CX ? 35 : 45, y1 = 44 + (k % 3) * 9;
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 10;
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
    if (i % 2 === 0) p.set(Math.round(x), Math.round(y), A(g[3], 0.55));
  }
  for (let j = 0; j < 2; j++) {
    const t = ((f / 8) + j * 0.5 + k * 0.13) % 1;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
    p.set(Math.round(x), Math.round(y), g[5]); p.set(Math.round(x) - 1, Math.round(y), A(g[4], 0.8));
  }
}

function roots(p) {
  const R = [[40, 90, 24, 96, 2], [40, 90, 57, 97, 2], [40, 91, 31, 104, 1], [40, 91, 50, 105, 1], [38, 89, 20, 88, 1], [42, 89, 61, 88, 1], [40, 92, 40, 108, 2]];
  for (const [x0, y0, x1, y1, w] of R) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, x = x0 + (x1 - x0) * t + Math.sin(t * 6 + x1) * 1.5, y = y0 + (y1 - y0) * t;
      const ww = Math.max(0, Math.round(w * (1 - t * 0.8)));
      for (let d = -ww; d <= ww; d++) p.set(Math.round(x + d * 0.3), Math.round(y + d), d < 0 ? ROOT[3] : d > 0 ? ROOT[1] : ROOT[2]);
    }
  }
}

function terraformer(f, off = false) {
  const g = off ? DORM : GLOW;
  const pulse = off ? 0 : 0.5 + 0.5 * Math.sin((f / 8) * Math.PI * 2);
  const o = new Px(SW, SH);
  // dais tiers
  tier(o, CX, CY, 38.5, 23.5, 5, STONE[2], STONE[1], STONE[0], STONE[3]);
  // moss + grass on the outer ring
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2, r = 0.82 + ((i * 7) % 5) * 0.03;
    const x = Math.round(CX + Math.cos(a) * 38.5 * r), y = Math.round(CY + Math.sin(a) * 23.5 * r);
    o.set(x, y, MOSS[(i * 3) % 4]); if (i % 3 === 0) o.set(x + 1, y, MOSS[2]);
    if (i % 5 === 0) o.set(x, y - 1, MOSS[3]);
  }
  tier(o, CX, CY - 3, 28.5, 17, 4, STONE[3], STONE[2], STONE[1], STONE[4]);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; o.set(Math.round(CX + Math.cos(a) * 24), Math.round(CY - 3 + Math.sin(a) * 14.3), STONE[2]); }
  tier(o, CX, CY - 6, 16.5, 10, 4, STONE[3], STONE[2], STONE[1], STONE[5]);
  // rune circle on the inner platform (pulsing)
  o.ring(CX, CY - 6, 13, 7.6, g[2 + Math.round(pulse * 2)]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + f * 0.1; o.set(Math.round(CX + Math.cos(a) * 11), Math.round(CY - 6 + Math.sin(a) * 6.3), g[3]); }
  // back + side pylons, column, roots, front pylons
  const phase = (k) => off ? 0 : 0.5 + 0.5 * Math.sin((f / 8 - k / 6) * Math.PI * 2);
  PYL.slice(0, 4).forEach((P, k) => pylon(o, P, g, phase(k)));
  column(o, g, off ? 0 : f);
  roots(o);
  PYL.slice(4).forEach((P, k) => pylon(o, P, g, phase(k + 4)));
  // flowers on the dais (life returning)
  for (const [x, y, c] of [[14, 106, K.pnk3], [20, 113, K.yel3], [62, 108, K.pnk3], [57, 114, H('#f4f0ff')], [8, 100, K.yel3], [70, 102, H('#f4f0ff')], [33, 117, K.pnk3], [47, 118, K.yel3]]) { o.set(x, y, c); o.set(x, y + 1, MOSS[2]); }
  o.outline(K.ink1);
  const out = new Px(SW, SH);
  out.ellipse(CX + 1.5, CY + 6, 40, 23, A(K.ink0, 0.3));
  out.blit(o);
  // energy layer (no outline)
  if (!off) {
    PYL.forEach((P, k) => stream(out, P, g, f, k));
    // ground pulse ring
    const rr = 18 + ((f * 2.5) % 20);
    out.ring(CX, CY - 3, rr, rr * 0.6, A(g[4], 0.55 - ((f * 2.5) % 20) / 50));
    // drifting spores
    for (let k = 0; k < 10; k++) {
      const x = 10 + ((k * 23) % 60), y = 100 - ((f * 5 + k * 31) % 90);
      out.set(x + Math.round(Math.sin(f + k) * 1.5), y, k & 1 ? A(g[4], 0.9) : A(MOSS[4], 0.9));
    }
  }
  orb(out, g, off ? 0 : f, pulse);
  return out;
}

export function registerTerraformer(S, add) {
  for (let f = 0; f < 8; f++) add('terraformer', 0, f, terraformer(f), T);
  S.add('s:terraformer:0:off', terraformer(0, true), 0, T);
}
export { terraformer as terraformerSprite };
