// Trees, bushes, saplings for world objects (objects art agent).
import { px, rand, C, ramp, mixc, canopy, tubes, groundShadow, stack, outline, INK, isOp, quant, clamp } from './object_lib.js';

// ---------------------------------------------------------------- palettes
export const FOL = {
  oak: ramp('grn0', 'grn1', 'grn2', 'grn3', 'grn4'),
  oakHi: C.grn5,
  autumn: ramp('rust0', 'rust1', 'rust2', 'rust3', 'amb2'),
  autumnHi: C.amb3,
  birch: ramp('grn1', 'grn2', 'grn3', 'grn4', 'grn5'),
  birchHi: ramp('#e4f0a0')[0],
  fruit: ramp('grn0', 'grn1', 'grn2', 'grn3', 'grn4'),
  bush: ramp('grn0', 'grn1', 'grn2', 'grn3', 'grn4'),
  berry: ramp('grn0', mixc('grn1', 'grn0', 0.3), 'grn1', 'grn2', 'grn3'),
  dry: ramp('dry0', 'dry1', 'dry2', 'dry3', 'dry4'),
  pine: ramp(mixc('grn0', 'blu0', 0.25), 'grn0', mixc('grn1', 'blu1', 0.15), mixc('grn2', 'grn1', 0.35), 'grn3'),
};
export const BARK = ramp('wood0', 'wood1', mixc('wood2', 'dead2', 0.25), mixc('wood3', 'dead3', 0.35));
export const SNOW = ramp('snow0', 'snow1', 'snow2', 'snow3', 'snow4');
export const DEADW = ramp('dead0', 'dead1', 'dead2', 'dead3', 'dead4');
export const BIRCHW = ramp(mixc('con2', 'stn2', 0.3), 'con3', 'con4', 'snow3');
const SHADOW_A = 0.35;

// ---------------------------------------------------------------- shared pieces
function trunkLayer(w, h, segs, pal, seed, o = {}) {
  const t = px(w, h);
  tubes(t, segs, pal, { seed, th: o.th || [0.16, 0.38, 0.7], amb: 0.1 });
  // bark grooves: short dark vertical strokes on the main trunk (segment 0)
  const [x0, y0, x1, y1] = segs[0];
  const r = rand(seed);
  for (let k = 0; k < (o.grooves == null ? 4 : o.grooves); k++) {
    const t0 = 0.12 + r() * 0.6, len = 2 + Math.floor(r() * 3);
    const off = Math.round((r() - 0.3) * 2.2);
    for (let j = 0; j < len; j++) {
      const tt = t0 + j / Math.abs(y1 - y0);
      const xx = Math.round(x0 + (x1 - x0) * tt) + off, yy = Math.round(y0 + (y1 - y0) * tt);
      if (isOp(t, xx - 1, yy) && isOp(t, xx + 1, yy)) t.set(xx, yy, pal[0]);
    }
  }
  if (o.decorate) o.decorate(t);
  outline(t);
  return t;
}
// grass blades hugging the base of tall things (drawn last, over the trunk outline)
export function baseTuft(p, x, y, seed, n = 3, pal = [C.grn1, C.grn2, C.grn3]) {
  const r = rand(seed);
  for (let i = 0; i < n; i++) {
    const bx = x + Math.round((r() - 0.5) * 6), h = 2 + Math.floor(r() * 2);
    const lean = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < h; k++) p.set(bx + (k === h - 1 ? lean : 0), y - k, k === 0 ? pal[0] : k === h - 1 ? pal[2] : pal[1]);
  }
}
function sparkle(cn, res, hi, seed, n = 60) {
  const W = cn.w, r = rand(seed);
  for (let i = 0; i < n; i++) {
    const x = 1 + Math.floor(r() * (W - 2)), y = 1 + Math.floor(r() * (cn.h - 2));
    const k = y * W + x;
    if (res.lev[k] === 4 && res.lev[k - W] === 4 && res.own[k + W] >= 0 && r() < 0.5) cn.d[k] = hi;
  }
}
export const CAN = { global: 0.25, ao: 0.5, th: [0.19, 0.37, 0.56, 0.77], bump: 1.6, bumpW: 4.2 };

// ---------------------------------------------------------------- oak
const OAK_SHAPES = [
  { cl: [[3, 22, 3], [16, 10, 9], [7.5, 18, 7], [24.5, 17, 7.5], [11.5, 26, 7], [21.5, 26, 7]], lean: 0 },
  { cl: [[28.5, 25, 3], [11, 10, 8], [22, 12, 7.5], [6.5, 20, 6], [17, 19, 8.5], [26, 22, 5.5], [10.5, 27, 6]], lean: -1 },
  { cl: [[4, 13, 3], [18, 8, 8], [10, 14, 7], [25, 15, 6.5], [16, 20, 8.5], [7.5, 25, 5.5], [22.5, 27, 6.5]], lean: 1 },
];
export function oak(v, leaves = FOL.oak, hi = FOL.oakHi) {
  const S = OAK_SHAPES[v % OAK_SHAPES.length];
  const W = 32, H = 48;
  const sh = px(W, H); groundShadow(sh, 17, 43, 11, 3.2, SHADOW_A);
  const lx = S.lean;
  const tr = trunkLayer(W, H, [
    [16, 44, 16 + lx, 29, 2.6, 2.0],
    [15, 43.5, 11.5, 45.2, 1.1, 0.6], [17, 43.5, 20.5, 45.2, 1.1, 0.6],
    [16 + lx, 32, 11, 25, 1.3, 0.8], [16.5 + lx, 31, 21.5, 24, 1.3, 0.8],
  ], BARK, 11 + v);
  const cn = px(W, H);
  const res = canopy(cn, S.cl.map(([x, y, r]) => ({ x, y, r })), leaves, { seed: 5 + v * 7, ...CAN });
  sparkle(cn, res, hi, 91 + v);
  outline(cn);
  const out = stack(W, H, sh, tr, cn);
  baseTuft(out, 16, 45, 40 + v);
  return { p: out, ax: 16, ay: 46 };
}

// ---------------------------------------------------------------- fruit (apple) tree
const FRUIT_CL = [[16, 10, 8], [8.5, 15, 6.5], [23.5, 14.5, 6.5], [6.5, 22, 5], [25.5, 21.5, 5], [12, 22, 7], [21, 22.5, 6.5]];
const APPLE = ramp('red0', 'red1', 'red2', 'red3', 'red4');
function apple(p, x, y) {
  // 3x3 round fruit, lit top-left
  p.set(x, y, APPLE[3]); p.set(x + 1, y, APPLE[2]);
  p.set(x - 1, y + 1, APPLE[2]); p.set(x, y + 1, APPLE[2]); p.set(x + 1, y + 1, APPLE[1]);
  p.set(x, y + 2, APPLE[1]); p.set(x - 1, y + 2, APPLE[1]); p.set(x + 1, y + 2, APPLE[0]);
  p.set(x - 1, y, APPLE[4]);
}
export function fruitTree(v, picked = false) {
  const W = 32, H = 44;
  const sh = px(W, H); groundShadow(sh, 17, 39.5, 10.5, 3, SHADOW_A);
  const tr = trunkLayer(W, H, [
    [16, 40, 16, 26, 2.7, 2.2],
    [15, 39.5, 11.5, 41.2, 1.1, 0.6], [17, 39.5, 20.5, 41.2, 1.1, 0.6],
    [16, 29, 11, 22, 1.4, 0.9], [16.5, 28, 21, 21, 1.4, 0.9],
  ], BARK, 21);
  const cn = px(W, H);
  const res = canopy(cn, FRUIT_CL.map(([x, y, r]) => ({ x, y, r })), FOL.fruit, { seed: 17, ...CAN });
  sparkle(cn, res, FOL.oakHi, 77);
  outline(cn);
  const out = stack(W, H, sh, tr, cn);
  if (!picked) {
    const spots = [[[8, 12], [19, 9], [25, 15], [13, 20], [6, 21], [21, 21], [16, 15], [27, 21]],
      [[10, 9], [22, 13], [16, 18], [7, 17], [24, 21], [12, 24], [19, 25]],
      [[14, 8], [6, 14], [26, 12], [18, 16], [10, 21], [23, 20], [15, 25], [28, 18]]][v % 3];
    for (const [x, y] of spots) if (res.own[(y + 1) * W + x] >= 0 && res.own[(y + 2) * W + x] >= 0) apple(out, x, y);
  } else {
    for (const [x, y] of [[11, 14], [22, 19]]) { out.set(x, y, C.grn4); out.set(x + 1, y, C.grn3); out.set(x, y + 1, C.grn3); out.set(x + 1, y + 1, C.grn2); }
  }
  baseTuft(out, 16, 41, 52);
  return { p: out, ax: 16, ay: 42 };
}

// ---------------------------------------------------------------- birch
const BIRCH_SHAPES = [
  { trunk: [[16, 44, 16, 12, 1.9, 1.3]], limbs: [[16, 30, 11, 24, 0.9, 0.6], [16, 25, 21, 18, 0.9, 0.6], [16, 18, 12, 12, 0.8, 0.5]],
    cl: [[16, 8, 6], [10, 13, 5], [22, 14, 5.5], [16, 15, 5.5], [9, 22, 5], [23, 22, 5.5], [14, 27, 4.5], [20, 28, 4]] },
  { trunk: [[16, 44, 17, 12, 1.9, 1.3]], limbs: [[16.5, 32, 22, 26, 0.9, 0.6], [16.5, 26, 11, 20, 0.9, 0.6], [17, 18, 22, 12, 0.8, 0.5]],
    cl: [[18, 7, 5.5], [12, 11, 5], [23, 13, 5], [17, 14, 5.5], [10, 19, 5], [22, 21, 5.5], [24, 28, 4.5], [15, 24, 5]] },
  { trunk: [[15, 44, 13, 14, 1.8, 1.2], [16.5, 43, 21, 18, 1.4, 1.0]], limbs: [[13.5, 28, 8, 22, 0.8, 0.5], [20, 26, 25, 21, 0.8, 0.5]],
    cl: [[13, 9, 5.5], [21, 12, 5], [8, 15, 4.5], [17, 16, 5], [25, 18, 4.5], [8, 23, 4.5], [14, 24, 4.5], [23, 25, 4.5]] },
];
export function birch(v) {
  const S = BIRCH_SHAPES[v % BIRCH_SHAPES.length];
  const W = 32, H = 48;
  const sh = px(W, H); groundShadow(sh, 17, 43, 9.5, 3, SHADOW_A);
  const segs = [...S.trunk, [15, 43.5, 12.5, 45, 0.9, 0.5], [17, 43.5, 19.5, 45, 0.9, 0.5], ...S.limbs];
  const tr = trunkLayer(W, H, segs, BIRCHW, 31 + v, {
    grooves: 0, th: [0.2, 0.42, 0.72],
    decorate(t) { // dark horizontal lenticel marks
      const r = rand(61 + v);
      for (const s of S.trunk) {
        for (let y = Math.ceil(s[3]) + 1; y < s[1] - 1; y++) {
          if (r() < 0.3) {
            const tt = (y - s[1]) / (s[3] - s[1]), cx = s[0] + (s[2] - s[0]) * tt;
            const len = 1 + Math.floor(r() * 2), x0 = Math.round(cx - 1 + r() * 1.5);
            for (let k = 0; k < len; k++) if (isOp(t, x0 + k, y)) t.set(x0 + k, y, k === 0 ? C.ink2 : C.dead1);
            y += 1;
          }
        }
      }
    },
  });
  const cn = px(W, H);
  const res = canopy(cn, S.cl.map(([x, y, r]) => ({ x, y, r })), FOL.birch, { seed: 41 + v, ...CAN, bump: 1.3, bumpW: 3.4, ao: 0.45 });
  sparkle(cn, res, FOL.birchHi, 51 + v);
  outline(cn);
  const out = stack(W, H, sh, tr, cn);
  baseTuft(out, 16, 45, 70 + v);
  return { p: out, ax: 16, ay: 46 };
}

// ---------------------------------------------------------------- pine
const PINE_TIERS = [
  [[2, 11, 4.5], [6, 17, 7.5], [11, 24, 10], [17, 31, 12.5], [23, 38, 14]],
  [[3, 12, 4.5], [7, 18, 7], [12, 25, 9.5], [18, 32, 11.5], [24, 38, 13]],
  [[1, 10, 4], [5, 15, 6.5], [9, 21, 8.5], [14, 27, 10.5], [19, 33, 12.5], [25, 38.5, 13.5]],
];
export function pine(v, snow = false) {
  const tiers = PINE_TIERS[v % PINE_TIERS.length];
  const W = 32, H = 48, cx = 16 + (v === 1 ? 0.5 : 0);
  const sh = px(W, H); groundShadow(sh, 17, 43, 10, 3, SHADOW_A);
  const tr = trunkLayer(W, H, [[16, 44, 16, 30, 2.1, 1.6], [15, 43.5, 12.5, 45, 1, 0.5], [17, 43.5, 19.5, 45, 1, 0.5]], BARK, 81 + v, { grooves: 2 });
  const cn = px(W, H);
  const r = rand(101 + v);
  const pal = FOL.pine;
  const own = new Int16Array(W * H).fill(-1);
  const lev = new Int8Array(W * H).fill(-1);
  const isSnow = new Uint8Array(W * H);
  // bottom edge of a tier at column x (jagged drooping branch tips)
  const edges = tiers.map(([, bot, hw]) => {
    const ph = r() * 6.28, per = 3.2 + r() * 0.6;
    return (x) => {
      const dx = (x + 0.5 - cx) / hw;
      if (Math.abs(dx) > 1.08) return -1;
      const zig = Math.abs(Math.sin((x + 0.5) * Math.PI / per + ph));
      return bot - 2.2 * zig * zig + 1.6 * dx * dx;
    };
  });
  for (let i = tiers.length - 1; i >= 0; i--) {
    const [top, bot, hw] = tiers[i];
    const edge = edges[i];
    const prevEdge = i > 0 ? edges[i - 1] : null;
    for (let y = Math.floor(top); y <= Math.ceil(bot + 2); y++) for (let x = 0; x < W; x++) {
      const e = edge(x);
      if (e < 0 || y + 0.5 > e) continue;
      const f = clamp((y + 0.5 - top) / (bot - top), 0, 1);
      const half = hw * Math.pow(f, 0.85) + 0.6;
      const dx = x + 0.5 - cx;
      if (Math.abs(dx) > half) continue;
      let val = 0.55 - (dx / hw) * 0.42 + (f - 0.5) * 0.35;
      if (prevEdge) { const pe = prevEdge(x); if (pe > 0 && y + 0.5 - pe < 3) val -= 0.35 * (1 - (y + 0.5 - pe) / 3); }
      const sx = dx < 0 ? -1 : 1;
      const stripe = ((Math.floor((y + sx * -dx * 0.7) / 2) + i) & 1) ? 0.07 : -0.07;
      val += stripe * (Math.abs(dx) > 1.5 ? 1 : 0);
      if (e - (y + 0.5) < 1.2) val += dx < 0 ? 0.12 : -0.05;
      const k = y * W + x;
      own[k] = i;
      lev[k] = quant(val, [0.2, 0.4, 0.62, 0.85]);
      if (snow) {
        const depth = (y + 0.5 - (prevEdge ? Math.max(top, prevEdge(x) - 0.5) : top));
        const lim = (bot - top) * 0.42 + Math.sin(x * 1.7 + i) * 0.8 - Math.abs(dx) / hw * 1.2;
        isSnow[k] = depth < lim && depth > -1 ? 1 : 0;
      }
    }
  }
  for (let k = 0; k < W * H; k++) {
    if (own[k] < 0) continue;
    if (snow && isSnow[k]) {
      const x = k % W, dx = x + 0.5 - cx;
      let sl = dx < -2 ? 4 : dx < 3 ? 3 : 2;
      const below = k + W < W * H ? isSnow[k + W] : 0;
      if (!below && own[k + W] >= 0) sl = Math.max(1, sl - 2);
      cn.d[k] = SNOW[sl];
    } else cn.d[k] = pal[lev[k]];
  }
  for (let i = 0; i < tiers.length; i++) for (let x = 0; x < W; x++) {
    const e = edges[i](x); if (e < 0) continue;
    const y = Math.floor(e - 0.5), k = y * W + x;
    if (y > 0 && own[k] === i && x + 0.5 < cx - 2 && !isSnow[k]) cn.d[k] = pal[4];
  }
  outline(cn);
  const out = stack(W, H, sh, tr, cn);
  if (snow) { out.ellipse(16.5, 44.5, 6, 1.6, SNOW[2]); out.hline(12, 18, 44, SNOW[3]); out.hline(14, 16, 43, SNOW[4]); }
  else baseTuft(out, 16, 45, 90 + v, 2);
  return { p: out, ax: 16, ay: 46 };
}

// ---------------------------------------------------------------- dead tree
const DEAD_SHAPES = [
  { segs: [[16, 44, 15, 26, 2.8, 1.9], [15, 26, 13, 14, 1.9, 1.1], [15.5, 30, 22, 22, 1.4, 0.8], [22, 22, 25, 13, 0.8, 0.5], [14, 20, 8, 13, 1.0, 0.6], [15, 35, 9, 30, 1.2, 0.6], [13, 14, 15, 7, 0.9, 0.5], [22, 22, 28, 19, 0.6, 0.45]],
    twigs: [[25, 13, 26, 9], [25, 13, 23, 9], [8, 13, 6, 9], [8, 13, 9, 9], [15, 7, 14, 3], [15, 7, 18, 5], [9, 30, 5, 29], [28, 19, 30, 16], [13, 14, 10, 11]] },
  { segs: [[16, 44, 17, 28, 2.8, 2.0], [17, 28, 19, 17, 1.8, 1.1], [17, 28, 10, 20, 1.3, 0.8], [19, 17, 24, 10, 1.0, 0.6], [19, 17, 16, 9, 0.9, 0.5], [17, 36, 23, 32, 1.1, 0.6], [10, 20, 6, 15, 0.8, 0.5]],
    twigs: [[24, 10, 27, 7], [24, 10, 24, 6], [16, 9, 13, 6], [16, 9, 17, 4], [6, 15, 3, 13], [6, 15, 6, 11], [23, 32, 27, 30], [10, 20, 9, 16]] },
  { segs: [[16, 44, 16, 33, 2.9, 2.2], [16, 33, 11, 21, 1.9, 1.2], [16, 33, 22, 22, 1.8, 1.1], [11, 21, 9, 12, 1.1, 0.6], [22, 22, 26, 14, 1.0, 0.6], [22, 22, 19, 13, 0.8, 0.5], [11, 21, 5, 18, 0.8, 0.5]],
    twigs: [[9, 12, 7, 8], [9, 12, 11, 8], [26, 14, 29, 11], [26, 14, 25, 9], [19, 13, 18, 9], [5, 18, 2, 16], [19, 13, 21, 10]] },
];
export function deadTree(v, snow = false) {
  const S = DEAD_SHAPES[v % DEAD_SHAPES.length];
  const W = 32, H = 48;
  const sh = px(W, H); groundShadow(sh, 17, 43, 9, 2.8, SHADOW_A);
  const t = px(W, H);
  tubes(t, [...S.segs, [15, 43.5, 11.5, 45, 1.2, 0.6], [17, 43.5, 20.5, 45, 1.2, 0.6]], DEADW, { th: [0.14, 0.32, 0.55, 0.8], amb: 0.1 });
  const r = rand(131 + v);
  for (let k = 0; k < 3; k++) {
    const x = 15 + Math.floor(r() * 3), y0 = 31 + Math.floor(r() * 9);
    for (let j = 0; j < 3; j++) if (isOp(t, x - 1, y0 + j) && isOp(t, x + 1, y0 + j)) t.set(x, y0 + j, DEADW[0]);
  }
  if (v !== 1) { t.set(16, 36, C.ink1); t.set(16, 37, C.ink1); t.set(15, 37, DEADW[1]); }
  outline(t);
  for (const [x0, y0, x1, y1] of S.twigs) t.line(x0, y0, x1, y1, DEADW[1]);
  if (snow) { // snow settles on every upward-facing limb surface (outline kept above it)
    const src = t.d.slice();
    const open = (k) => !(src[k] >>> 24) || src[k] === INK;
    for (let y = 2; y < 41; y++) for (let x = 1; x < W - 1; x++) {
      const k = y * W + x;
      if (open(k) || !open(k - W)) continue;
      t.d[k] = open(k - 1) || open(k + 1) ? SNOW[3] : SNOW[4];
      if (!open(k + W) && src[k + W] !== src[k] && y < 40 && !open(k + 1) && !open(k - 1)) t.d[k + W] = SNOW[1];
    }
    for (const [, , x1, y1] of S.twigs) t.set(x1, y1, SNOW[4]);
  }
  const out = stack(W, H, sh, t);
  if (snow) { out.ellipse(16.5, 44.5, 6, 1.6, SNOW[2]); out.hline(12, 18, 44, SNOW[3]); out.hline(14, 16, 43, SNOW[4]); }
  else baseTuft(out, 16, 45, 140 + v, 2, [C.dry1, C.dry2, C.dry3]);
  return { p: out, ax: 16, ay: 46 };
}

// ---------------------------------------------------------------- bushes
const BUSH_SHAPES = [
  [[6, 9, 4.5], [14, 8.5, 4.5], [10, 7, 5], [6.5, 12, 4], [13.5, 12, 4.2]],
  [[7, 8, 5], [13, 9, 4.5], [10, 11.5, 4.8], [4.5, 12, 3.2], [15.5, 12.5, 3]],
  [[9, 7.5, 4.8], [5, 11, 4], [15, 10, 4.2], [10, 12, 4.5]],
];
const BERRY = ramp('red0', 'red1', 'red2', 'red3', 'red4');
function berryCluster(p, x, y, res, W) {
  for (const [dx, dy] of [[0, 0], [1, 1], [-1, 1]]) {
    const xx = x + dx, yy = y + dy;
    if (res.own[yy * W + xx] >= 0) p.set(xx, yy, BERRY[2]);
  }
  p.set(x, y, BERRY[4]);
  if (res.own[(y + 2) * W + x] >= 0) p.set(x, y + 2, BERRY[0]);
}
export function bush(v, kind = 'green') {
  const W = 20, H = 18;
  const berryish = kind === 'berry' || kind === 'picked';   // berry variants share one shape so :picked matches
  const S = BUSH_SHAPES[berryish ? 0 : v % BUSH_SHAPES.length];
  const sh = px(W, H); groundShadow(sh, 10.5, 14.5, 8, 2.4, SHADOW_A);
  const cn = px(W, H);
  const pal = kind === 'dry' ? FOL.dry : kind === 'berry' || kind === 'picked' ? FOL.berry : FOL.bush;
  const res = canopy(cn, S.map(([x, y, r]) => ({ x, y: y + 0.5, r })), pal, { seed: berryish ? 3 : 3 + v * 5 + (kind === 'dry' ? 50 : 0), ...CAN, bump: 1.2, bumpW: 3.3, th: [0.2, 0.38, 0.58, 0.78] });
  if (kind === 'snow') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (res.own[k] < 0) continue;
      const c = S[res.own[k]];
      const dy = (y + 0.5 - (c[1] + 0.5)) / c[2];
      const lim = -0.25 + Math.sin(x * 1.9 + c[0]) * 0.12;
      if (dy < lim) cn.d[k] = SNOW[res.lev[k] >= 3 ? 4 : res.lev[k] >= 2 ? 3 : 2];
      else if (dy < lim + 0.22) cn.d[k] = SNOW[1];
    }
  }
  if (kind === 'dry') {
    const r = rand(9 + v);
    for (let i = 0; i < 3; i++) { const x = 4 + Math.floor(r() * 12), y = 3 + Math.floor(r() * 3); cn.set(x, y, C.dead2); cn.set(x + (i & 1 ? 1 : -1), y - 1, C.dead2); }
  }
  outline(cn);
  const out = stack(W, H, sh, cn);
  if (kind === 'berry') {
    const spots = [[[5, 7], [12, 5], [15, 9], [8, 11], [12, 12], [4, 12]], [[6, 6], [13, 7], [9, 10], [15, 12], [4, 11], [11, 13]]][v % 2];
    for (const [x, y] of spots) berryCluster(out, x, y, res, W);
  }
  return { p: out, ax: 10, ay: 16 };
}

// ---------------------------------------------------------------- saplings (0 oak, 1 pine, 2 fruit, 3 birch)
export function sapling(type) {
  const W = 16, H = 24;
  const p = px(W, H);
  groundShadow(p, 8.5, 20.5, 4.5, 1.6, 0.3);
  const body = px(W, H);
  body.ellipse(8, 20.5, 4, 1.6, C.dirt1); body.hline(6, 9, 19, C.dirt2); body.set(7, 19, C.dirt3);
  if (type === 1) {
    tubes(body, [[8, 20, 8, 15, 0.8, 0.7]], BARK, { th: [0.2, 0.5, 0.8] });
    const tiers = [[6, 10, 2], [9, 14, 3.5], [12, 17.5, 4.5]];
    for (let i = tiers.length - 1; i >= 0; i--) {
      const [t, b, hw] = tiers[i];
      for (let y = t; y <= b; y++) {
        const f = (y - t) / (b - t), half = Math.max(0.5, hw * f);
        for (let x = Math.floor(8 - half); x <= Math.ceil(8 + half) - 1; x++) {
          const dx = x + 0.5 - 8;
          body.set(x, y, FOL.pine[dx < -0.5 ? (y === Math.floor(b) ? 4 : 3) : dx < 1 ? 2 : 1]);
        }
      }
    }
  } else if (type === 3) {
    tubes(body, [[8, 20, 8.5, 8, 0.8, 0.6], [8.5, 13, 11, 10, 0.5, 0.4]], BIRCHW, { th: [0.2, 0.5, 0.8] });
    body.set(8, 16, C.ink2); body.set(8, 12, C.ink2);
    const cn = px(W, H);
    canopy(cn, [{ x: 8.5, y: 6.5, r: 3.2 }, { x: 11.5, y: 9, r: 2.6 }, { x: 5.5, y: 10, r: 2.4 }], FOL.birch, { seed: 3, ...CAN, bump: 0.8, bumpW: 3 });
    body.blit(cn);
  } else {
    tubes(body, [[8, 20, 8, 10, 0.8, 0.6], [8, 14, 5.5, 11.5, 0.5, 0.4]], BARK, { th: [0.2, 0.5, 0.8] });
    const cn = px(W, H);
    const pal = type === 2 ? FOL.fruit : FOL.oak;
    canopy(cn, type === 2 ? [{ x: 8, y: 7.5, r: 4 }, { x: 5, y: 10, r: 2.6 }, { x: 11, y: 10, r: 2.8 }] : [{ x: 8.5, y: 7, r: 3.4 }, { x: 5, y: 10, r: 2.6 }, { x: 11, y: 10.5, r: 2.4 }], pal, { seed: 7 + type, ...CAN, bump: 0.8, bumpW: 3 });
    body.blit(cn);
    if (type === 2) { body.set(6, 6, C.pnk3); body.set(10, 8, C.pnk3); body.set(7, 10, C.snow4); body.set(11, 6, C.snow4); }
  }
  outline(body);
  // little support stake (player planted)
  body.vline(12, 14, 20, C.wood2); body.vline(13, 14, 20, C.wood1); body.set(12, 13, C.ink1); body.set(13, 13, C.ink1);
  body.set(11, 16, C.dry3);
  p.blit(body);
  return { p, ax: 8, ay: 22 };
}

// ---------------------------------------------------------------- register
export function registerTrees(S) {
  const add = (k, t) => S.add(k, t.p, t.ax, t.ay);
  for (let v = 0; v < 3; v++) add('o:tree_oak:' + v, oak(v));
  add('o:tree_oak:autumn', oak(0, FOL.autumn, FOL.autumnHi));
  for (let v = 0; v < 3; v++) add('o:tree_pine:' + v, pine(v));
  add('o:tree_pine:snow', pine(0, true));
  for (let v = 0; v < 3; v++) add('o:tree_dead:' + v, deadTree(v));
  add('o:tree_dead:snow', deadTree(0, true));
  for (let v = 0; v < 3; v++) add('o:tree_birch:' + v, birch(v));
  for (let v = 0; v < 3; v++) add('o:tree_fruit:' + v, fruitTree(v));
  add('o:tree_fruit:picked', fruitTree(0, true));
  for (let v = 0; v < 4; v++) add('o:sapling:' + v, sapling(v));
  for (let v = 0; v < 3; v++) add('o:bush:' + v, bush(v));
  add('o:bush:snow', bush(0, 'snow'));
  add('o:bush:dry', bush(1, 'dry'));
  for (let v = 0; v < 2; v++) add('o:berry_bush:' + v, bush(v, 'berry'));
  add('o:berry_bush:picked', bush(0, 'picked'));
}
