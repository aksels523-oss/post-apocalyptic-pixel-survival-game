// Trees, bushes, plants for world objects (objects art agent).
import { px, rand, C, ramp, mixc, canopy, tubes, groundShadow, stack, outline, INK, isOp, hsh, lam, quant, clamp } from './object_lib.js';

// ---------------------------------------------------------------- palettes
export const FOL = {
  oak: ramp('grn0', 'grn1', 'grn2', 'grn3', 'grn4'),
  oakHi: C.grn5,
  autumn: ramp('rust0', 'rust1', 'rust2', 'rust3', 'amb2'),
  autumnHi: C.amb3,
};
const WOOD = ramp('wood0', 'wood1', 'wood2', 'wood3');

// ---------------------------------------------------------------- oak
const OAK_SHAPES = [
  { clumps: [[16, 9, 7.5], [9, 14, 7], [23, 13, 7], [6.5, 21, 6], [25.5, 20.5, 6], [16, 17, 8], [11, 26, 6], [21, 26, 6.5]], lean: 0 },
  { clumps: [[13, 8, 7], [22, 10, 6.5], [7, 16, 6.5], [26, 18, 5.5], [15, 15, 8], [8.5, 24, 6], [19, 23, 7.5], [26, 26, 4.5]], lean: -1 },
  { clumps: [[17, 7, 6.5], [10, 12, 6.5], [24, 14, 6.5], [16, 15, 7.5], [6.5, 20, 5.5], [26, 23, 5.5], [12, 24, 7], [21, 25, 6]], lean: 1 },
];

function trunkLayer(w, h, segs, pal, seed, o = {}) {
  const t = px(w, h);
  tubes(t, segs, pal, { seed, th: o.th || [0.16, 0.38, 0.7], amb: 0.1 });
  // bark grooves: short dark vertical strokes on the main trunk (segment 0)
  const [x0, y0, x1, y1] = segs[0];
  const r = rand(seed);
  for (let k = 0; k < (o.grooves || 4); k++) {
    const t0 = 0.15 + r() * 0.6, len = 2 + Math.floor(r() * 3);
    const off = Math.round((r() - 0.3) * 2.2);
    for (let j = 0; j < len; j++) {
      const tt = t0 + j / Math.abs(y1 - y0);
      const xx = Math.round(x0 + (x1 - x0) * tt) + off, yy = Math.round(y0 + (y1 - y0) * tt);
      if (isOp(t, xx - 1, yy) && isOp(t, xx + 1, yy)) t.set(xx, yy, pal[0]);
    }
  }
  outline(t);
  return t;
}

export function oak(v, leaves = FOL.oak, hi = FOL.oakHi, co = {}) {
  const S = OAK_SHAPES[v % OAK_SHAPES.length];
  const W = 32, H = 48;
  const sh = px(W, H); groundShadow(sh, 17, 43, 11, 3.2);
  const lx = S.lean;
  const tr = trunkLayer(W, H, [
    [16, 44, 16 + lx, 27, 2.9, 2.1],
    [15.5, 43.2, 11.5, 45, 1.3, 0.7], [16.5, 43.2, 21, 45, 1.3, 0.7],
    [16 + lx, 32, 10, 25, 1.4, 0.8], [16 + lx, 31, 22.5, 24, 1.4, 0.8],
  ], WOOD, 11 + v);
  const cn = px(W, H);
  const cl = S.clumps.map(([x, y, r]) => ({ x, y, r }));
  const res = canopy(cn, cl, leaves, { seed: 5 + v * 7, ...co });
  // sparkle highlights on lit clump tops
  const r = rand(91 + v);
  for (let i = 0; i < 60; i++) {
    const x = 2 + Math.floor(r() * 28), y = 1 + Math.floor(r() * 28);
    const k = y * W + x;
    if (res.lev[k] === 4 && res.lev[k - W] === 4 && res.own[k + W] >= 0 && res.lev[k + W] <= 4 && r() < 0.5) cn.d[k] = hi;
  }
  outline(cn);
  return { p: stack(W, H, sh, tr, cn), ax: 16, ay: 46 };
}

export function registerFlora(S) {
  for (let v = 0; v < 3; v++) { const t = oak(v); S.add('o:tree_oak:' + v, t.p, t.ax, t.ay); }
  { const t = oak(0, FOL.autumn, FOL.autumnHi); S.add('o:tree_oak:autumn', t.p, t.ax, t.ay); }
  // DEV sweep (temporary)
  const B = [[16, 10, 9], [8, 18, 7], [24, 17, 7.5], [12, 26, 7], [22, 26, 6.5]];
  const base = { global: 0.25, ao: 0.5, th: [0.2, 0.38, 0.58, 0.8] };
  const sw = [
    [OAK_SHAPES[0].clumps, base], [B, base], [B, { ...base, bump: 1.8, bumpW: 4.5 }], [B, { ...base, flat: 0.7 }],
    [B, { ...base, global: 0.15, ao: 0.6 }], [B, { ...base, th: [0.18, 0.36, 0.55, 0.74], bump: 1.6, bumpW: 4 }],
  ];
  sw.forEach(([cl, co], i) => { OAK_SHAPES[9] = { clumps: cl, lean: 0 }; const t = oak(9, FOL.oak, FOL.oakHi, co); S.add(`o:zz${i}:0`, t.p, t.ax, t.ay); });
}
