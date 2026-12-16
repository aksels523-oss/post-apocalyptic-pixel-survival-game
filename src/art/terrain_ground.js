// Ground (dual-grid) tiles: g:<type>:<mask 1..15>:<variant>.
// Each material = a seamless periodic 16x16 base texture (mostly calm) + variant clusters
// (tufts, pebbles, cracks...) placed strictly inside the cell, cut by a displaced corner field
// (terrain_lib) and finished with edge rules: dark south lip, lit north/west rim, soft drop
// shadow down-right, optional protrusions (grass blades, stray pebbles).
import { P, PA, buf, toPx, wset, wget, wblend, stamp, stampW, stampC, stampSize, pfbm, tileField, FM, FE, WINT, rng, lerpC, over, fade } from './terrain_lib.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const SH = PA('#140c18', 0.3), SH2 = PA('#140c18', 0.13);

// ------------------------------------------------------------------ generic builder
function buildMaterial(S, mat) {
  const seed = mat.seed;
  const base = buf(16, 16, P(mat.fill));
  if (mat.base) mat.base(base, rng(seed + 1));
  const shared = pfbm(seed + 2, mat.noise);
  const nVar = mat.variants || 2, nFull = mat.full || 4;
  const varNoise = [];
  for (let v = 0; v < nVar; v++) varNoise.push(pfbm(seed + 100 + v * 31, mat.noise));
  const spS = mat.spikes ? mat.spikes(rng(seed + 3)) : null;
  const spV = [];
  if (mat.spikes) for (let v = 0; v < nVar; v++) spV.push(mat.spikes(rng(seed + 200 + v * 17)));
  for (let m = 1; m <= 15; m++) {
    const nv = m === 15 ? nFull : nVar;
    for (let v = 0; v < nv; v++) {
      const a = maskTile(mat, m, v, base, shared, varNoise[v % nVar], spS, spV[v % nVar]);
      S.add(`g:${mat.key}:${m}:${v}`, toPx(a));
    }
  }
}

function maskTile(mat, m, v, base, shared, vnoise, spS, spV) {
  const F = tileField(m, mat.p || 2, shared, vnoise, mat.amp);
  if (spS && m !== 15) {
    for (let j = 0; j < FE; j++) for (let i = 0; i < FE; i++) {
      const k = j * FE + i, n = (((j - FM) & 15) << 4) | ((i - FM) & 15);
      F[k] += WINT[k] > 0.5 ? spV[n] : spS[n];
    }
  }
  const at = (x, y) => F[(y + FM) * FE + x + FM];
  const a = buf();
  const fill = base.slice();
  if (mat.deco) {
    const ok = (x, y, w, h, margin = 1.5) => {
      if (x < 1 || y < 1 || x + w > 15 || y + h > 15) return false;
      if (m === 15) return true;
      for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) if (at(xx, yy) < margin) return false;
      return true;
    };
    mat.deco(fill, rng(mat.seed * 7 + m * 131 + v * 977), ok, v, m);
  }
  const E = mat.edge || {};
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const f = at(x, y), i = y * 16 + x;
    if (f >= 0) {
      let c = fill[i];
      if (m !== 15) {
        const s = at(x, y + 1) < 0, n = at(x, y - 1) < 0, w = at(x - 1, y) < 0, e = at(x + 1, y) < 0;
        if (s && E.lip) c = E.lip;
        else if (E.lip2 && at(x, y + 2) < 0) c = E.lip2;
        else if (n && E.hi) c = E.hi;
        else if (w && (E.hiW || E.hi)) c = E.hiW || E.hi;
        else if (e && E.side) c = E.side;
        if (mat.inner) c = mat.inner(c, x, y, at, f, fill);
      }
      a[i] = c;
    } else {
      let c = 0;
      if (E.shadow && at(x, y - 1) >= 0) c = E.shadow;
      else if (E.shadow2 && (at(x - 1, y - 1) >= 0 || at(x - 1, y) >= 0)) c = E.shadow2;
      if (mat.outer) c = mat.outer(c, x, y, at, f);
      a[i] = c;
    }
  }
  if (mat.post) mat.post(a, at, m, v);
  return a;
}

// Places random stamps where ok() allows. Returns count placed.
function scatter(t, r, ok, list, max, margin = 1.5, tries = 40) {
  let n = 0;
  for (let k = 0; k < tries && n < max; k++) {
    const s = pick(r, list), [w, h] = stampSize(s);
    const x = 1 + Math.floor(r() * (15 - w)), y = 1 + Math.floor(r() * (15 - h));
    if (ok(x, y, w, h, margin)) { stampC(t, 16, 16, s, x, y, r() < 0.5); n++; }
  }
  return n;
}
// Short vertical blade protrusions (periodic) -> tufty contours.
function bladeSpikes(count, strength) {
  return (r) => {
    const s = new Float32Array(256);
    for (let k = 0; k < count; k++) {
      const x = Math.floor(r() * 16), y = Math.floor(r() * 16), h = 1 + (r() < 0.5 ? 1 : 0), st = strength * (0.8 + r() * 0.4);
      const pair = r() < 0.4;
      for (let d = 0; d < h + 1; d++) {
        const i = (((y + d) & 15) << 4) | x;
        s[i] = Math.max(s[i], st - d * 0.45);
        if (pair) { const i2 = (((y + d + 1) & 15) << 4) | ((x + 2) & 15); s[i2] = Math.max(s[i2], st - d * 0.45 - 0.3); }
      }
    }
    return s;
  };
}
// Small round bumps (pebbles / lumps) along contours.
function bumpSpikes(count, strength, rad = 1.2) {
  return (r) => {
    const s = new Float32Array(256);
    for (let k = 0; k < count; k++) {
      const cx = r() * 16, cy = r() * 16, st = strength * (0.7 + r() * 0.5);
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
        const px = Math.floor(cx) + x, py = Math.floor(cy) + y;
        const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
        if (d < rad + 1) { const i = ((py & 15) << 4) | (px & 15); s[i] = Math.max(s[i], st * (1 - d / (rad + 1))); }
      }
    }
    return s;
  };
}
// Periodic Voronoi: returns {id:Int8Array(256), edge:Uint8Array(256)} (edge=1 on cell borders).
function voronoi(r, n, minD = 0) {
  const pts = [];
  for (let k = 0; k < n * 20 && pts.length < n; k++) {
    const p = [r() * 16, r() * 16];
    if (pts.every((q) => wd(p, q) >= minD)) pts.push(p);
  }
  function wd(p, q) { let dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]); dx = Math.min(dx, 16 - dx); dy = Math.min(dy, 16 - dy); return Math.hypot(dx, dy); }
  const id = new Int8Array(256), d1 = new Float32Array(256), d2 = new Float32Array(256);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let a = 1e9, b = 1e9, ai = 0;
    for (let k = 0; k < pts.length; k++) { const d = wd([x + 0.5, y + 0.5], pts[k]); if (d < a) { b = a; a = d; ai = k; } else if (d < b) b = d; }
    id[y * 16 + x] = ai; d1[y * 16 + x] = a; d2[y * 16 + x] = b;
  }
  const edge = new Uint8Array(256);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const i = y * 16 + x, me = id[i];
    // crack on the pixel whose right or bottom neighbour belongs to another cell
    if (id[(y << 4) | ((x + 1) & 15)] !== me || id[(((y + 1) & 15) << 4) | x] !== me) edge[i] = 1;
  }
  return { id, edge, pts, d1, d2 };
}

// ------------------------------------------------------------------ shared stamps
function tuftSet(leg) {
  return {
    small: [stamp(['l.l', 'd.d', '.d.'], leg), stamp(['l', 'd'], leg), stamp(['.l', 'ld', 'd.'], leg), stamp(['l..', 'd.l', '..d'], leg)],
    big: [stamp(['l.L.l', 'd.d.d', '.d.d.'], leg), stamp(['.L..', 'ld.l', 'd.ld', '..d.'], leg), stamp(['..L..', '.lLl.', 'ld.dl', '.d.d.'], leg)],
  };
}

// ------------------------------------------------------------------ materials
function grassMat(key, seed, pal, opts = {}) {
  const leg = { l: pal.hi, L: pal.tip, d: pal.lo, D: pal.deep };
  const T = tuftSet(leg);
  return {
    key, seed, fill: pal.base, amp: 1.8, noise: [[2, 0.55], [4, 0.35], [8, 0.15]], full: 8,
    deco(t, r, ok, v, m) {
      if (m === 15) {
        const plan = [[2, 0], [3, 1], [1, 0], [2, 1], [2, 0], [3, 0], [1, 1], [4, 0]][v];
        if (opts.patch && (v === 2 || v === 6)) opts.patch(t, r, ok);
        scatter(t, r, ok, T.big, plan[1]);
        scatter(t, r, ok, T.small, plan[0]);
        if (opts.extra) opts.extra(t, r, ok, v, m);
      } else {
        scatter(t, r, ok, T.small, 1 + (v & 1), 1.5);
        if (opts.extraEdge) opts.extraEdge(t, r, ok, v, m);
      }
    },
    spikes: bladeSpikes(opts.blades || 6, 2.0),
    edge: { lip: P(pal.lo), hi: P(pal.hi), shadow: SH, shadow2: SH2 },
  };
}

function flowers(cols, stem) {
  return cols.map((c) => stamp(['.p.', 'pyp', '.s.'], { p: c, y: 'yel3', s: stem }))
    .concat(cols.map((c) => stamp(['p', 's'], { p: c, s: stem })));
}

function dirtLike(key, seed, pal, opts = {}) {
  const leg = { a: pal.hi2, b: pal.hi, c: pal.base, d: pal.lo, e: pal.deep, s: 'con3', S: 'con2', t: 'con1', w: 'wood1', W: 'wood2' };
  const pebbles = [stamp(['ab', 'bd'], leg), stamp(['.ab', 'abd', '.d.'], leg), stamp(['sS', 'St'], leg), stamp(['ab.', 'bdS', '.st'], leg)];
  const clods = [stamp(['dd.', '.dd'], leg), stamp(['.d', 'dd'], leg), stamp(['bb', 'b.'], leg), stamp(['.bb', 'bb.'], leg)];
  const twig = [stamp(['W...', '.WW.', '...w'], leg), stamp(['..W', 'WW.', '..w'], leg)];
  return {
    key, seed, fill: pal.base, amp: opts.amp || 1.5, noise: [[2, 0.6], [4, 0.3], [8, 0.18]], full: 8,
    base(t, r) { if (opts.base) opts.base(t, r, leg); },
    deco(t, r, ok, v, m) {
      if (m === 15) {
        const plan = [[1, 1, 0], [2, 1, 0], [0, 2, 0], [1, 2, 1], [0, 1, 0], [3, 1, 0], [1, 3, 0], [2, 0, 1]][v];
        scatter(t, r, ok, pebbles, plan[0]);
        scatter(t, r, ok, clods, plan[1]);
        if (plan[2] && !opts.noTwig) scatter(t, r, ok, twig, 1);
        if (opts.extra) opts.extra(t, r, ok, v, m, leg);
      } else {
        scatter(t, r, ok, v ? pebbles : clods, 1, 1.5);
        if (opts.extra) opts.extra(t, r, ok, v, m, leg);
      }
    },
    spikes: opts.spikes || null,
    edge: Object.assign({ lip: P(pal.lo), hi: P(pal.hi), shadow: PA('#140c18', 0.26), shadow2: PA('#140c18', 0.1) }, opts.edge || {}),
    inner: opts.inner, outer: opts.outer, post: opts.post,
  };
}

function tilledMat(key, seed, wet) {
  const ridge = P(wet ? 'dirt1' : 'dirt2'), top = P(wet ? 'dirt2' : 'dirt3'), furrow = P(wet ? 'dirt0' : 'dirt1'), deep = P(wet ? '#2c1c1d' : 'dirt0');
  const glint = P(wet ? '#7d8fa6' : 'dirt3');
  return {
    key, seed, fill: ridge, amp: 1.2, p: 3, noise: [[2, 0.6], [4, 0.3], [8, 0.2]], full: 4,
    base(t, r) {
      // 4 furrows per tile, running E-W: lit ridge top, ridge, furrow side, furrow bottom
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const k = y & 3;
        t[y * 16 + x] = k === 0 ? top : k === 1 ? ridge : k === 2 ? furrow : deep;
      }
      // irregular clods breaking the ridge lines
      for (let row = 0; row < 4; row++) {
        for (let n = 0; n < 3; n++) {
          const x = Math.floor(r() * 16), y = row * 4;
          wset(t, x, y, ridge); wset(t, x + 1, y + 1, top);
          if (r() < 0.5) wset(t, x + 3, y + 2, ridge);
        }
      }
      if (wet) for (let n = 0; n < 4; n++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 4) * 4 + 3; wset(t, x, y, glint); }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: wet ? 'dirt2' : 'dirt4', b: wet ? 'dirt1' : 'dirt3', d: wet ? 'dirt0' : 'dirt1' };
      if (m === 15) scatter(t, r, ok, [stamp(['ab', 'bd'], leg), stamp(['a', 'd'], leg)], v);
    },
    edge: { lip: furrow, hi: top, shadow: PA('#140c18', 0.25), shadow2: PA('#140c18', 0.1) },
  };
}

function sandMat() {
  const s1 = P('sand1'), s2 = P('sand2'), s3 = P('sand3'), s4 = P('sand4');
  return {
    key: 'sand', seed: 41, fill: 'sand3', amp: 1.6, noise: [[2, 0.7], [4, 0.3]], full: 6,
    base(t, r) {
      // gentle wind ripples: 3 wavy lines per tile
      for (let k = 0; k < 3; k++) {
        const y0 = 2 + k * 5.33, ph = r() * 6.28, amp = 0.9 + r() * 0.5;
        for (let x = 0; x < 16; x++) {
          if ((x + k * 5) % 16 === 13 || (x + k * 5) % 16 === 14) continue; // breaks
          const y = Math.round(y0 + amp * Math.sin((x / 16) * 6.283 + ph));
          wset(t, x, y, s2); wset(t, x, y - 1, s4);
        }
      }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: 'sand4', b: 'sand2', c: 'sand1', w: 'snow3', W: 'con3', g: 'dry2', G: 'dry3' };
      const pebbles = [stamp(['ab', 'bc'], leg), stamp(['a', 'c'], leg)];
      const shell = [stamp(['ww', 'Wc'], leg)];
      const tuft = [stamp(['G.G', 'g.g', '.g.'], leg), stamp(['.G', 'Gg', 'g.'], leg)];
      if (m === 15) {
        if (v === 1 || v === 4) scatter(t, r, ok, pebbles, 2);
        if (v === 2) scatter(t, r, ok, shell, 1);
        if (v === 3 || v === 5) scatter(t, r, ok, tuft, 1);
      } else if (v === 1) scatter(t, r, ok, pebbles, 1);
    },
    edge: { lip: s2, hi: s4, shadow: PA('#5a3020', 0.2), shadow2: PA('#5a3020', 0.08) },
  };
}

function crackedMat() {
  const plate = P('dirt4'), hi = P('sand2'), shade = P('dirt3'), crack = P('dirt1');
  return {
    key: 'cracked_earth', seed: 53, fill: 'dirt4', amp: 1.3, p: 2.5, noise: [[2, 0.5], [4, 0.4], [8, 0.2]], full: 6,
    base(t, r) {
      const V = voronoi(r, 5, 4.5);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const i = y * 16 + x;
        if (V.edge[i]) { t[i] = crack; continue; }
        const up = V.edge[(((y - 1) & 15) << 4) | x] || V.edge[(y << 4) | ((x - 1) & 15)];
        const dn = V.edge[(((y + 1) & 15) << 4) | x] || V.edge[(y << 4) | ((x + 1) & 15)];
        t[i] = up ? hi : dn ? shade : plate;
      }
    },
    deco(t, r, ok, v, m) {
      // extra hairline cracks splitting plates
      if (m !== 15 && v === 0) return;
      const n = m === 15 ? [0, 1, 1, 2, 0, 1][v] : 1;
      for (let k = 0; k < n; k++) {
        let x = 3 + Math.floor(r() * 10), y = 3 + Math.floor(r() * 10);
        if (!ok(x - 1, y - 1, 3, 3, 2)) continue;
        const dx = r() < 0.5 ? 1 : -1;
        for (let s = 0; s < 4; s++) {
          if (x < 1 || y < 1 || x > 14 || y > 14) break;
          if (t[y * 16 + x] === crack) break;
          t[y * 16 + x] = crack;
          if (r() < 0.5) x += dx; else y += 1;
        }
      }
    },
    edge: { lip: shade, hi: hi, shadow: PA('#3a2016', 0.22), shadow2: PA('#3a2016', 0.08) },
  };
}

function gravelMat() {
  const gap = P('con1'), body = P('con2'), hi = P('con3'), lo = P('con0'), cb = P('stn2'), ch = P('stn3');
  return {
    key: 'gravel', seed: 61, fill: 'con1', amp: 1.4, noise: [[2, 0.5], [4, 0.35], [8, 0.25]], full: 6,
    base(t, r) {
      // dense pebbles on a dark bed (periodic)
      const pts = [];
      for (let k = 0; k < 200 && pts.length < 22; k++) {
        const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
        if (pts.every(([a, b]) => { const dx = Math.min(Math.abs(a - x), 16 - Math.abs(a - x)), dy = Math.min(Math.abs(b - y), 16 - Math.abs(b - y)); return dx > 2 || dy > 2; })) pts.push([x, y]);
      }
      for (const [x, y] of pts) {
        const cool = r() < 0.3, b = cool ? cb : body, h = cool ? ch : hi;
        const w = r() < 0.5 ? 2 : 3;
        for (let i = 0; i < w; i++) { wset(t, x + i, y, i === 0 ? h : b); wset(t, x + i, y + 1, i === w - 1 ? lo : b); }
        if (w === 3) wset(t, x, y + 1, b);
      }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: 'con4', b: 'con3', c: 'con2', d: 'con0', e: 'stn3', f: 'stn2' };
      const big = [stamp(['.ab.', 'abbc', 'bccd', '.dd.'], leg), stamp(['eff', 'ffd', '.d.'], leg), stamp(['ab', 'cd'], leg)];
      if (m === 15) scatter(t, r, ok, big, [0, 1, 1, 2, 0, 1][v]);
    },
    spikes: bumpSpikes(6, 2.0, 0.9),
    edge: { lip: lo, hi: hi, shadow: SH, shadow2: SH2 },
  };
}

function rockFloorMat() {
  const base = P('stn2'), hi = P('stn3'), shade = P('stn1'), crack = P('stn0'), lt = P('stn4');
  return {
    key: 'rock_floor', seed: 71, fill: 'stn2', amp: 1.2, p: 3, noise: [[2, 0.6], [4, 0.35]], full: 6,
    base(t, r) {
      const V = voronoi(r, 3, 6);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const i = y * 16 + x;
        if (V.edge[i]) { t[i] = crack; continue; }
        const up = V.edge[(((y - 1) & 15) << 4) | x] || V.edge[(y << 4) | ((x - 1) & 15)];
        const dn = V.edge[(((y + 1) & 15) << 4) | x] || V.edge[(y << 4) | ((x + 1) & 15)];
        t[i] = up ? hi : dn ? shade : base;
      }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: 'stn4', b: 'stn3', c: 'stn1', d: 'stn0' };
      const bits = [stamp(['ab', 'bd'], leg), stamp(['a', 'c'], leg), stamp(['b.', 'cb', '.d'], leg)];
      if (m === 15) scatter(t, r, ok, bits, [0, 1, 2, 1, 0, 2][v]);
    },
    edge: { lip: crack, hi: lt, shadow: SH, shadow2: SH2 },
  };
}

function asphaltMat() {
  const base = P('stn1'), lo = P('stn0'), agg = P('#5a6170'), crack = P('#1f2330'), crackHi = P('stn2');
  return {
    key: 'asphalt', seed: 83, fill: 'stn1', amp: 1.6, p: 3, noise: [[2, 0.45], [4, 0.35], [8, 0.3]], full: 8,
    base(t, r) {
      // sparse aggregate clusters
      for (let k = 0; k < 7; k++) {
        const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
        wset(t, x, y, agg); if (r() < 0.5) wset(t, x + 1, y, agg); else wset(t, x, y + 1, lo);
      }
    },
    deco(t, r, ok, v, m) {
      const crackLine = (len) => {
        let x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 12), n = 0;
        const dx = r() < 0.5 ? 1 : -1;
        const pts = [];
        for (let s = 0; s < len; s++) {
          if (x < 1 || y < 1 || x > 14 || y > 14 || !ok(x, y, 1, 1, 1.5)) break;
          pts.push([x, y]);
          const q = r(); if (q < 0.45) x += dx; else if (q < 0.9) y += 1; else { x += dx; y += 1; }
        }
        for (const [px, py] of pts) { t[py * 16 + px] = crack; if (py > 0 && t[(py - 1) * 16 + px] !== crack) t[(py - 1) * 16 + px] = crackHi; n++; }
        return pts;
      };
      const weeds = (pts) => {
        if (!pts.length) return;
        const [x, y] = pts[Math.floor(r() * pts.length)];
        const leg = { l: 'grn4', d: 'grn2', m: 'grn3' };
        const s = pick(r, [stamp(['l.l', '.d.'], leg), stamp(['.l.', 'lml', '.d.'], leg)]);
        stampC(t, 16, 16, s, x - 1, y - 2);
      };
      const paint = () => {
        // faded lane-paint fragment: short worn bar
        const yel = r() < 0.6, c1 = P(yel ? '#b5a05a' : '#a9a49c'), c2 = P(yel ? '#8f8250' : '#878580');
        const x0 = 2 + Math.floor(r() * 6), y0 = 3 + Math.floor(r() * 9), w = 5 + Math.floor(r() * 4);
        if (!ok(x0, y0, w, 2, 2)) return;
        for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + 2; y++) { const q = r(); if (q < 0.7) t[y * 16 + x] = q < 0.45 ? c1 : c2; }
      };
      if (m === 15) {
        if (v === 1 || v === 4) weeds(crackLine(7));
        if (v === 2) crackLine(9);
        if (v === 3) paint();
        if (v === 5) { paint(); crackLine(5); }
        if (v === 6) { const p = crackLine(8); weeds(p); weeds(p); }
      } else if (v === 1) crackLine(5);
    },
    edge: { lip: lo, hi: P('stn2'), shadow: SH, shadow2: SH2 },
  };
}

function pavementMat() {
  const slab = P('con3'), slab2 = P('#a89c97'), hi = P('con4'), seam = P('con1'), seamLo = P('con0');
  return {
    key: 'pavement', seed: 97, fill: 'con3', amp: 1.0, p: 4, noise: [[2, 0.6], [4, 0.4]], full: 8,
    base(t, r) {
      // 8x8 slabs (cell quadrants): lit top/left edge, dark seam bottom/right
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const lx = x & 7, ly = y & 7, q = (x >> 3) + (y >> 3) * 2;
        let c = q === 1 || q === 2 ? slab2 : slab;
        if (lx === 7 || ly === 7) c = seam;
        else if (lx === 0 || ly === 0) c = hi;
        t[y * 16 + x] = c;
      }
      // a few pits in slabs
      for (let k = 0; k < 3; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); if ((x & 7) > 1 && (x & 7) < 6 && (y & 7) > 1 && (y & 7) < 6) wset(t, x, y, P('con2')); }
    },
    deco(t, r, ok, v, m) {
      const quad = (q, fn) => { const ox = (q & 1) * 8, oy = (q >> 1) * 8; if (!ok(ox, oy, 7, 7, 1) && m !== 15) return; for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) fn(ox + x, oy + y, x, y); };
      const qv = Math.floor(r() * 4);
      if (m !== 15 && v === 0) return;
      const kind = m === 15 ? v : 1 + (v % 3);
      if (kind === 1) { // cracked slab
        let x = 1 + Math.floor(r() * 5), y = 0;
        quad(qv, () => {});
        const ox = (qv & 1) * 8, oy = (qv >> 1) * 8;
        if (m === 15 || ok(ox, oy, 7, 7, 1)) for (y = 0; y < 7; y++) { t[(oy + y) * 16 + ox + x] = seam; if (r() < 0.4) x = Math.max(1, Math.min(5, x + (r() < 0.5 ? -1 : 1))); }
      } else if (kind === 2) { // moss in seams
        const g2 = P('grn2'), g3 = P('grn3');
        for (let k = 0; k < 16; k++) {
          const s = Math.floor(r() * 16), horiz = r() < 0.5;
          const x = horiz ? s : 7 + (r() < 0.5 ? 0 : 8), y = horiz ? 7 + (r() < 0.5 ? 0 : 8) : s;
          if (x < 1 || y < 1 || x > 14 || y > 14) continue;
          if (m !== 15 && !ok(x, y, 1, 1, 1)) continue;
          t[y * 16 + x] = r() < 0.6 ? g2 : g3;
        }
      } else if (kind === 3) { // sunken darker slab
        const d = P('con2'), dl = P('#7d7272');
        quad(qv, (x, y, lx, ly) => { t[y * 16 + x] = lx === 0 || ly === 0 ? dl : d; });
      } else if (kind === 4) { // weed tuft in a seam crossing
        const leg = { l: 'grn4', d: 'grn2', m: 'grn3' };
        if (ok(5, 5, 4, 4, 1)) stampC(t, 16, 16, stamp(['l.l.', '.ml.', 'lddl'], leg), 5, 5);
      } else if (kind === 5) { // chipped corner
        const ox = (qv & 1) * 8, oy = (qv >> 1) * 8;
        if (m === 15 || ok(ox, oy, 7, 7, 1)) { const c = P('con2'), cd = P('con1'); t[(oy + 1) * 16 + ox + 1] = cd; t[(oy + 1) * 16 + ox + 2] = c; t[(oy + 2) * 16 + ox + 1] = c; }
      } else if (kind === 6) {
        const g2 = P('grn2');
        for (let x = 1; x < 15; x++) if (r() < 0.45) t[7 * 16 + x] = g2;
      } else if (kind === 7) {
        const leg = { a: 'dirt3', b: 'dirt2', d: 'dirt1' };
        const ox = (qv & 1) * 8, oy = (qv >> 1) * 8;
        if (m === 15 || ok(ox, oy, 7, 7, 1)) stampC(t, 16, 16, stamp(['.aa.', 'abbd', '.dd.'], leg), ox + 2, oy + 2);
      }
    },
    edge: { lip: seamLo, hi: hi, shadow: SH, shadow2: SH2 },
  };
}

function snowMat() {
  const s1 = P('snow1'), s2 = P('snow2'), s3 = P('snow3'), s4 = P('snow4');
  return {
    key: 'snow', seed: 109, fill: 'snow3', amp: 1.6, noise: [[2, 0.75], [4, 0.3]], full: 6,
    deco(t, r, ok, v, m) {
      const leg = { a: 'snow4', b: 'snow2', c: 'snow1' };
      const drifts = [stamp(['.aaa.', 'b...b'], leg), stamp(['aaa..', '...bb'], leg), stamp(['..aa', 'bb..'], leg), stamp(['.aaaa.', 'b....b', '.bbbb.'], leg)];
      const spark = [stamp(['a'], leg)];
      if (m === 15) {
        scatter(t, r, ok, drifts, [1, 2, 1, 2, 0, 3][v]);
        scatter(t, r, ok, spark, [1, 0, 2, 1, 2, 0][v]);
      } else scatter(t, r, ok, drifts, v, 1.5);
    },
    edge: { lip: s1, lip2: s2, hi: s4, shadow: PA('#3c4a78', 0.34), shadow2: PA('#3c4a78', 0.16) },
    outer(c, x, y, at) { if (!c && at(x, y - 2) >= 0) return PA('#3c4a78', 0.14); return c; },
  };
}

function iceMat() {
  const b = P('wat5'), st = P('snow3'), st2 = P('snow4'), cr = P('wat4'), cr2 = P('wat3');
  return {
    key: 'ice', seed: 127, fill: 'wat5', amp: 1.3, noise: [[2, 0.6], [4, 0.4]], full: 6,
    base(t, r) {
      // long diagonal sheen streaks (periodic)
      for (let k = 0; k < 2; k++) {
        const o = Math.floor(r() * 16), len = 4 + Math.floor(r() * 4);
        for (let s = 0; s < len; s++) { wset(t, o + s, k * 8 + 3 + s, s === 0 || s === len - 1 ? st : st2); }
      }
      for (let k = 0; k < 3; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); wset(t, x, y, P('#9fd2da')); wset(t, x + 1, y, P('#9fd2da')); }
    },
    deco(t, r, ok, v, m) {
      if (m === 15 && (v === 1 || v === 3 || v === 4)) {
        let x = 2 + Math.floor(r() * 10), y = 2 + Math.floor(r() * 10);
        for (let s = 0; s < 7; s++) { if (x < 1 || y < 1 || x > 14 || y > 14) break; t[y * 16 + x] = s % 3 === 2 ? cr2 : cr; if (r() < 0.5) x++; else y++; if (s === 3 && x < 14) { t[y * 16 + x + 1] = cr; } }
      }
      if (m === 15 && v === 2) { const leg = { a: 'snow4', b: 'snow3', c: 'wat4' }; scatter(t, r, ok, [stamp(['.a.', 'a.b', '.c.'], leg)], 2); }
      if (m === 15 && v === 5) { const leg = { a: 'snow3', b: 'snow2' }; scatter(t, r, ok, [stamp(['aab', 'bb.'], leg)], 2); }
    },
    edge: { lip: cr2, hi: st2, hiW: st, shadow: PA('#0e2440', 0.28), shadow2: PA('#0e2440', 0.12) },
  };
}

function pitMat() {
  const floor = P('dirt0'), floor2 = P('#2e1e1e'), wallHi = P('dirt3'), wall1 = P('dirt2'), wall2 = P('dirt1'), crumb = P('dirt1'), side = P('#4a3026');
  const H = 5;
  return {
    key: 'pit', seed: 139, fill: 'dirt0', amp: 1.1, noise: [[2, 0.6], [4, 0.3]], full: 4,
    base(t, r) {
      for (let k = 0; k < 4; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); wset(t, x, y, floor2); wset(t, x + 1, y, floor2); wset(t, x, y + 1, floor2); }
      for (let k = 0; k < 3; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); wset(t, x, y, crumb); }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: 'dirt2', b: 'dirt1', d: '#2e1e1e' };
      if (m === 15 && v) scatter(t, r, ok, [stamp(['ab', 'bd'], leg), stamp(['b', 'd'], leg)], v);
    },
    edge: { lip: P('dirt1'), hi: 0, shadow: 0, shadow2: 0 },
    inner(c, x, y, at) {
      // north inner wall: rows just below an open boundary above (same cell only)
      for (let k = 1; k <= H + 1 && y - k >= -1; k++) {
        if (y - k >= 0 || k === 1) {
          if (at(x, y - k) < 0) {
            if (k === 1) return wallHi;
            if (k === H + 1) return floor2;
            const stripe = ((x * 7) % 5 === 0);
            return k <= 3 ? (stripe ? wall2 : wall1) : (stripe ? floor : wall2);
          }
        }
      }
      if (at(x - 1, y) < 0 || at(x + 1, y) < 0) return side;
      if (at(x, y + 1) < 0) return P('dirt1');
      return c;
    },
    outer(c, x, y, at) {
      // lit lip of the surrounding ground just outside the south rim
      if (at(x, y - 1) >= 0) return PA('#f0d8a8', 0.35);
      return 0;
    },
  };
}

function tarMat() {
  const b = P('ink1'), d = P('ink0'), s2 = P('pur1'), s3 = P('pur2'), s4 = P('pur3'), gl = P('pur4');
  return {
    key: 'tar', seed: 151, fill: 'ink1', amp: 1.7, noise: [[2, 0.7], [4, 0.35]], full: 6,
    base(t, r) {
      for (let k = 0; k < 2; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); for (let i = 0; i < 4; i++) { wset(t, x + i, y, d); if (i > 0 && i < 3) wset(t, x + i, y + 1, d); } }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: 'pur4', b: 'pur3', c: 'pur2', e: 'pur1', d: 'ink0', k: 'ink2', w: '#e8d8f0' };
      const sheen = [stamp(['.bcc', 'b...', 'c...'], leg), stamp(['ccb.', '...b', '...c'], leg), stamp(['.abbc.', 'c....e'], leg), stamp(['bbc', 'c..'], leg)];
      const bubble = [stamp(['.k.', 'kwk', '.k.'], leg), stamp(['kc', 'ck'], leg), stamp(['w'], leg)];
      if (m === 15) { scatter(t, r, ok, sheen, [1, 1, 2, 0, 1, 2][v]); scatter(t, r, ok, bubble, [0, 1, 0, 2, 1, 1][v]); }
      else scatter(t, r, ok, sheen, 1, 1.5);
    },
    edge: { lip: d, hi: s3, shadow: PA('#241a22', 0.4), shadow2: PA('#241a22', 0.2) },
  };
}

function mossMat() {
  return {
    key: 'moss', seed: 163, fill: 'grn2', amp: 1.6, noise: [[2, 0.6], [4, 0.35], [8, 0.15]], full: 6,
    base(t, r) {
      // velvety cushions: rounded clumps lit top-left
      const hi = P('grn3'), lo = P('grn1'), mid = P('#286036');
      for (let k = 0; k < 5; k++) {
        const x = Math.floor(r() * 16), y = Math.floor(r() * 16), w = 3 + Math.floor(r() * 2);
        for (let i = 1; i < w; i++) wset(t, x + i, y, hi);
        wset(t, x, y + 1, hi);
        for (let i = 1; i < w; i++) wset(t, x + i, y + 1, P('grn2'));
        for (let i = 1; i < w; i++) wset(t, x + i, y + 2, i === w - 1 ? lo : mid);
        wset(t, x + w, y + 1, lo);
      }
    },
    deco(t, r, ok, v, m) {
      const leg = { a: 'grn4', b: 'grn3', c: 'grn1', s: 'rust3', S: 'rust4', k: 'dry3' };
      const caps = [stamp(['S.s', 'k.k'], leg), stamp(['s', 'k'], leg)];
      const cushion = [stamp(['.bb.', 'bab.', '.bcc'], leg), stamp(['bb.', 'bac', '.c.'], leg)];
      if (m === 15) { scatter(t, r, ok, cushion, [1, 2, 0, 1, 2, 1][v]); if (v === 2 || v === 5) scatter(t, r, ok, caps, 2); }
      else scatter(t, r, ok, cushion, 1, 1.5);
    },
    edge: { lip: P('grn1'), hi: P('grn3'), shadow: SH, shadow2: SH2 },
  };
}

// ------------------------------------------------------------------ registry
export function registerGround(S) {
  const lushBase = lerpC(P('grn2'), P('grn3'), 0.55);
  const mats = [
    grassMat('grass', 11, { base: 'grn3', hi: 'grn4', tip: 'grn5', lo: 'grn2', deep: 'grn1' }, {
      extra(t, r, ok, v) { if (v === 4) scatter(t, r, ok, flowers(['snow4'], 'grn2').slice(0, 1), 1); if (v === 7) scatter(t, r, ok, flowers(['yel3'], 'grn2').slice(1), 2); },
    }),
    grassMat('grass_lush', 13, { base: lushBase, hi: 'grn3', tip: 'grn4', lo: 'grn2', deep: 'grn1' }, {
      blades: 8,
      extra(t, r, ok, v) {
        const leg = { a: 'grn4', b: 'grn3', d: 'grn1' };
        const clover = [stamp(['a.a', '.b.', 'a.d'], leg), stamp(['.a.', 'aba', '.d.'], leg)];
        scatter(t, r, ok, clover, [1, 0, 2, 1, 0, 1, 2, 0][v]);
        scatter(t, r, ok, flowers(['pnk3', 'snow4', 'yel3', 'blu4'], 'grn1'), [1, 2, 1, 2, 3, 1, 2, 2][v]);
      },
      extraEdge(t, r, ok, v) { if (v) scatter(t, r, ok, flowers(['pnk3', 'snow4', 'yel3'], 'grn1').slice(3), 1, 2); },
    }),
    grassMat('grass_dry', 17, { base: 'dry2', hi: 'dry3', tip: 'dry4', lo: 'dry1', deep: 'dry0' }, {
      blades: 5,
      patch(t, r, ok) {
        const leg = { a: 'dirt3', b: 'dirt2', d: 'dry1' };
        scatter(t, r, ok, [stamp(['.bbb.', 'babbb', '.bbd.'], leg), stamp(['bb.', 'abb', '.bd'], leg)], 1);
      },
      extra(t, r, ok, v) { if (v === 3 || v === 5) { const leg = { a: 'dry4', b: 'dry3', d: 'dry1' }; scatter(t, r, ok, [stamp(['a.a', 'b.b', '.d.'], leg)], 1); } },
    }),
    dirtLike('dirt', 23, { base: 'dirt2', hi: 'dirt3', hi2: 'dirt4', lo: 'dirt1', deep: 'dirt0' }),
    dirtLike('dead_soil', 29, { base: 'dead2', hi: 'dead3', hi2: 'dead4', lo: 'dead1', deep: 'dead0' }, { noTwig: false }),
    dirtLike('mud', 31, { base: 'dirt1', hi: 'dirt2', hi2: 'dirt3', lo: 'dirt0', deep: '#2c1c1d' }, {
      amp: 1.7, noTwig: true,
      extra(t, r, ok, v, m) {
        const leg = { a: '#8d97a8', d: '#2c1c1d', D: 'dirt0', b: 'dirt2' };
        const puddle = [stamp(['.dddD.', 'ddadddD', '.Dddd.'], leg), stamp(['dda', 'Ddd'], leg), stamp(['.dd', 'dad', 'Dd.'], leg)];
        if (m === 15 ? v % 2 === 0 : v === 1) scatter(t, r, ok, puddle, 1, 2);
      },
      edge: { lip: P('#2c1c1d'), hi: P('dirt2') },
    }),
    tilledMat('tilled', 37, false),
    tilledMat('tilled_wet', 39, true),
    sandMat(),
    crackedMat(),
    gravelMat(),
    rockFloorMat(),
    asphaltMat(),
    pavementMat(),
    snowMat(),
    iceMat(),
    pitMat(),
    tarMat(),
    mossMat(),
  ];
  for (const m of mats) buildMaterial(S, m);
}
