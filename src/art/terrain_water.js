// Animated water (4 frames, calm, seamless): g:water_deep:15:<f>, g:water_shallow:<mask>:<f>,
// g:shore:<landMask>:<f>. The engine draws these under the land layer: deep full, shallow by
// corner mask over deep, then the semi-transparent shore foam (landMask bit = land corner).
// Land tiles are drawn on top afterwards and cover the land side of the foam band.
import { P, PA, buf, toPx, pfbm, fields, FM, FE, lerpC, rng } from './terrain_lib.js';

// Ripple set shared by deep and shallow water so ripples continue across the depth boundary.
// Each ripple sways 0..1 px and breathes in length over the 4 frames (phase-shifted).
const SWAY = [0, 1, 1, 0], GROW = [0, 1, 2, 1];
function ripples(seed) {
  const r = rng(seed), out = [];
  const spots = [[3, 2], [11, 7], [6, 12]];
  for (const [x, y] of spots) out.push({ x: x + Math.floor(r() * 2), y, ph: Math.floor(r() * 4), len: 2 + Math.floor(r() * 2) });
  return out;
}
function drawRipples(t, rp, f, cLine, cCore, cUnder) {
  for (const q of rp) {
    const s = (f + q.ph) & 3, half = (q.len + GROW[s]) / 2, cx = q.x + SWAY[s];
    const x0 = Math.round(cx - half), x1 = Math.round(cx + half) - 1;
    for (let x = x0; x <= x1; x++) {
      const i = ((q.y & 15) << 4) | (x & 15);
      t[i] = GROW[s] === 2 && x === Math.round(cx) - 1 ? cCore : cLine;
      if (cUnder) { const j = (((q.y + 1) & 15) << 4) | ((x + 1) & 15); t[j] = cUnder; }
    }
  }
}

export function registerWater(S) {
  const deep = P('wat2'), deepLo = P('#1d4e74'), shallow = P('#3d8aa6'), shallowLo = P('#367d9c');
  const rp = ripples(5);
  const shNoise = pfbm(808, [[2, 0.7], [4, 0.3]]);
  const shoreNoise = pfbm(909, [[2, 0.6], [4, 0.4]]);
  const F2 = fields(2);
  for (let f = 0; f < 4; f++) {
    // ---- deep
    const d = buf(16, 16, deep);
    drawRipples(d, rp, f, P('#2f6890'), P('wat3'), deepLo);
    S.add(`g:water_deep:15:${f}`, toPx(d));
    // ---- shallow (lighter turquoise), soft 2-step gradient toward deep
    const s = buf(16, 16, shallow);
    drawRipples(s, rp, f, P('#4f9ab2'), P('#8fcad4'), shallowLo);
    const mid1 = lerpC(deep, shallow, 0.4), mid2 = lerpC(deep, shallow, 0.72);
    for (let m = 1; m <= 15; m++) {
      const a = buf();
      const base = F2[m];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const k = (y + FM) * FE + x + FM, i = y * 16 + x;
        const v = m === 15 ? 8 : base[k] + 1.4 * shNoise[i];
        if (v < 0) continue;
        a[i] = v < 1 ? mid1 : v < 2.2 ? (s[i] === shallow ? mid2 : s[i]) : s[i];
      }
      S.add(`g:water_shallow:${m}:${f}`, toPx(a));
    }
    // ---- shore foam: wash hugging the land + a broken foam line 2-3 px out that breathes
    const dist = [2.4, 3.0, 3.4, 3.0][f];
    for (let lm = 1; lm <= 14; lm++) {
      const a = buf(), base = F2[lm];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const k = (y + FM) * FE + x + FM, i = y * 16 + x;
        const v = base[k] + 0.6 * shoreNoise[i];
        if (v > 3 || v < -5) continue;
        let c = 0;
        if (v >= -1.3) c = PA('#e9f4f2', v >= 0 ? 0.55 : 0.42);
        else {
          const dd = Math.abs(-v - dist);
          const brk = Math.sin(((x + y * 0.7) / 16) * 6.283 * 2 + f * 1.571 + shoreNoise[i] * 3);
          if (dd < 0.55 && brk > -0.35) c = PA('#f4fbfa', 0.5 + 0.15 * brk);
          else if (-v < dist - 0.5) c = PA('#cfe9ea', 0.16);
        }
        a[i] = c;
      }
      S.add(`g:shore:${lm}:${f}`, toPx(a));
    }
  }
}
