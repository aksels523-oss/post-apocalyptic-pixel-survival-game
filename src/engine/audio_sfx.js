// Melimos audio — one-shot SFX recipes. Pure WebAudio synthesis, soft and warm: sine/triangle bodies,
// filtered noise, gentle FM; every envelope starts and ends at 0. Each recipe is (v) => endTime where
// v = voice(ctx, out, when, { pitch, rnd, nodes }); synth() wraps them as (ctx, dest, when, params).
import { voice, tone, noiseHit, pluck, bell, osc, amp, biq, src, asr, perc, glide, rr, dbg, clamp } from './audio_core.js';

const M = Math.max;

const R = {
  // ------------------------------------------------------------------ UI
  ui_hover: (v) => tone(v, { f: rr(v.r, 1350, 1500), f2: 1200, g: 0.02, peak: 0.05, a: 0.004, d: 0.03 }),
  ui_click: (v) => M(
    tone(v, { f: rr(v.r, 1000, 1100), f2: 700, g: 0.025, peak: 0.12, a: 0.0018, d: 0.05 }),
    tone(v, { type: 'triangle', f: 480, peak: 0.07, a: 0.002, d: 0.06, lp: 1500 })),
  ui_open: (v) => M(
    pluck(v, { f: 523.25, peak: 0.14, d: 0.3, bright: 4 }),
    pluck(v, { f: 783.99, at: 0.065, peak: 0.13, d: 0.4, bright: 4 }),
    noiseHit(v, { f: 1100, f2: 2400, g: 0.14, q: 0.9, peak: 0.035, a: 0.05, d: 0.12, lp: 4000 })),
  ui_close: (v) => M(
    pluck(v, { f: 783.99, peak: 0.12, d: 0.25, bright: 3.5 }),
    pluck(v, { f: 523.25, at: 0.06, peak: 0.12, d: 0.32, bright: 3.5 }),
    noiseHit(v, { f: 2200, f2: 900, g: 0.12, q: 0.9, peak: 0.03, a: 0.03, d: 0.1, lp: 4000 })),
  ui_error: (v) => M(
    tone(v, { type: 'triangle', f: 233, peak: 0.2, a: 0.005, d: 0.13, lp: 900 }),
    tone(v, { f: 116.5, peak: 0.1, a: 0.005, d: 0.12 }),
    tone(v, { type: 'triangle', f: 207.7, at: 0.12, peak: 0.2, a: 0.005, d: 0.18, lp: 800 }),
    tone(v, { f: 103.8, at: 0.12, peak: 0.1, a: 0.005, d: 0.16 })),

  // ------------------------------------------------------------------ actions
  pickup: (v) => M(
    tone(v, { f: 520, f2: 880, g: 0.07, peak: 0.22, a: 0.004, d: 0.14 }),
    tone(v, { f: 1040, f2: 1760, g: 0.07, peak: 0.04, a: 0.004, d: 0.08 }),
    pluck(v, { f: 1318.5, at: 0.05, peak: 0.05, d: 0.25, bright: 2.5 })),
  craft: (v) => {
    const k = (at, f) => M(
      tone(v, { f, f2: f * 0.55, g: 0.05, at, peak: 0.28, a: 0.002, d: 0.09 }),
      noiseHit(v, { f: 950, q: 1.6, at, peak: 0.1, a: 0.0015, d: 0.035, lp: 3500 }));
    return M(k(0, 190), k(0.11, 210), pluck(v, { f: 659.25, at: 0.24, peak: 0.12, d: 0.4 }), pluck(v, { f: 987.77, at: 0.3, peak: 0.09, d: 0.5 }));
  },
  place: (v) => M(
    tone(v, { f: 150, f2: 62, g: 0.08, peak: 0.42, a: 0.003, d: 0.17 }),
    noiseHit(v, { type: 'lowpass', f: 900, f2: 300, g: 0.06, q: 0.7, peak: 0.18, a: 0.002, d: 0.06 }),
    tone(v, { type: 'triangle', f: 320, peak: 0.07, a: 0.003, d: 0.08, lp: 1200 })),
  deconstruct: (v) => M(
    noiseHit(v, { f: 700, q: 1.2, peak: 0.2, a: 0.003, d: 0.08, lp: 3000 }),
    noiseHit(v, { f: 520, q: 1.2, at: 0.07, peak: 0.18, a: 0.003, d: 0.09, lp: 3000 }),
    noiseHit(v, { f: 360, q: 1.2, at: 0.15, peak: 0.16, a: 0.003, d: 0.12, lp: 3000 }),
    tone(v, { f: 125, f2: 50, g: 0.15, at: 0.05, peak: 0.3, a: 0.004, d: 0.22 })),
  chop: (v) => M(
    noiseHit(v, { f: 1150, q: 2.5, peak: 0.3, a: 0.0015, d: 0.05, lp: 3200 }),
    tone(v, { type: 'triangle', f: 215, f2: 180, g: 0.08, peak: 0.2, a: 0.002, d: 0.13, lp: 900 }),
    tone(v, { f: 110, f2: 70, g: 0.06, peak: 0.25, a: 0.002, d: 0.08 })),
  mine: (v) => M(
    tone(v, { f: 1180, peak: 0.1, a: 0.0015, d: 0.13 }),
    tone(v, { f: 1180 * 1.51, peak: 0.05, a: 0.0015, d: 0.08 }),
    tone(v, { f: 1180 * 2.24, peak: 0.022, a: 0.0015, d: 0.05 }),
    noiseHit(v, { f: 2200, q: 2, peak: 0.1, a: 0.001, d: 0.02, lp: 4000 }),
    tone(v, { f: 140, f2: 70, g: 0.05, peak: 0.25, a: 0.002, d: 0.1 })),
  dig: (v) => M(
    noiseHit(v, { type: 'lowpass', f: 950, f2: 380, g: 0.15, q: 0.8, peak: 0.28, a: 0.012, d: 0.16 }),
    noiseHit(v, { f: 1900, q: 1, peak: 0.05, a: 0.005, d: 0.05, lp: 3500 }),
    tone(v, { f: 100, f2: 55, g: 0.08, peak: 0.25, a: 0.003, d: 0.12 })),
  fill: (v) => {
    let e = 0;
    for (let i = 0; i < 5; i++) e = M(e, noiseHit(v, { type: 'lowpass', f: rr(v.r, 700, 1200), q: 0.7, at: i * 0.045 + rr(v.r, 0, 0.015), peak: rr(v.r, 0.1, 0.17), a: 0.004, d: 0.05 }));
    return M(e, tone(v, { f: 90, f2: 50, g: 0.1, at: 0.22, peak: 0.25, a: 0.004, d: 0.15 }));
  },
  till: (v) => M(
    noiseHit(v, { f: 1400, f2: 600, g: 0.1, q: 1.2, peak: 0.24, a: 0.006, d: 0.1, lp: 3500 }),
    noiseHit(v, { f: 900, q: 1.2, at: 0.06, peak: 0.1, a: 0.004, d: 0.06, lp: 3000 }),
    tone(v, { f: 120, f2: 60, g: 0.06, peak: 0.2, a: 0.002, d: 0.08 })),
  water_splash: (v) => M(
    noiseHit(v, { f: 1700, f2: 480, g: 0.25, q: 0.9, peak: 0.28, a: 0.006, d: 0.3, lp: 4200 }),
    tone(v, { f: 300, f2: 700, g: 0.05, at: 0.02, peak: 0.08, a: 0.003, d: 0.06 }),
    tone(v, { f: 450, f2: 900, g: 0.05, at: 0.09, peak: 0.06, a: 0.003, d: 0.05 })),
  harvest: (v) => M(
    tone(v, { f: 700, f2: 350, g: 0.04, peak: 0.14, a: 0.002, d: 0.06 }),
    noiseHit(v, { f: 2000, q: 0.7, peak: 0.06, a: 0.01, d: 0.12, lp: 4000 }),
    pluck(v, { f: 783.99, at: 0.06, peak: 0.1, d: 0.3 })),
  plant: (v) => M(
    tone(v, { f: 150, f2: 80, g: 0.05, peak: 0.22, a: 0.002, d: 0.08 }),
    noiseHit(v, { type: 'lowpass', f: 700, q: 0.7, peak: 0.12, a: 0.003, d: 0.06 }),
    tone(v, { f: 130, f2: 75, g: 0.05, at: 0.11, peak: 0.14, a: 0.002, d: 0.07 }),
    noiseHit(v, { f: 1800, q: 0.8, at: 0.04, peak: 0.04, a: 0.01, d: 0.1, lp: 4000 })),
  belt_place: (v) => M(
    noiseHit(v, { f: 1600, q: 3, peak: 0.1, a: 0.001, d: 0.02, lp: 4000 }),
    tone(v, { type: 'triangle', f: 260, peak: 0.1, a: 0.002, d: 0.04, lp: 1200 }),
    noiseHit(v, { f: 1300, q: 3, at: 0.055, peak: 0.08, a: 0.001, d: 0.02, lp: 4000 }),
    tone(v, { type: 'triangle', f: 220, at: 0.055, peak: 0.09, a: 0.002, d: 0.04, lp: 1200 }),
    tone(v, { f: 120, f2: 70, g: 0.05, peak: 0.18, a: 0.002, d: 0.07 })),

  // ------------------------------------------------------------------ combat
  hit: (v) => M(
    tone(v, { f: 130, f2: 48, g: 0.1, peak: 0.45, a: 0.002, d: 0.16 }),
    noiseHit(v, { type: 'lowpass', f: 1600, f2: 400, g: 0.05, q: 0.7, peak: 0.28, a: 0.0015, d: 0.05 }),
    noiseHit(v, { f: 700, q: 1.5, peak: 0.14, a: 0.0015, d: 0.04, lp: 3000 })),
  hurt: (v) => M(
    tone(v, { f: 110, f2: 50, g: 0.12, peak: 0.38, a: 0.003, d: 0.18 }),
    tone(v, { type: 'triangle', f: 300, f2: 190, g: 0.12, peak: 0.14, a: 0.004, d: 0.2, lp: 1200 }),
    noiseHit(v, { f: 600, q: 1, peak: 0.1, a: 0.002, d: 0.06, lp: 2500 })),
  enemy_hurt: (v) => M(
    noiseHit(v, { f: 750, f2: 400, g: 0.06, q: 2, peak: 0.26, a: 0.002, d: 0.08, lp: 3000 }),
    tone(v, { f: 240, f2: 150, g: 0.08, peak: 0.22, a: 0.003, d: 0.12 }),
    tone(v, { f: 90, f2: 55, g: 0.08, peak: 0.2, a: 0.002, d: 0.1 })),
  enemy_die: (v) => M(
    noiseHit(v, { f: 900, f2: 180, g: 0.5, q: 3, peak: 0.2, a: 0.02, d: 0.6, lp: 3000 }),
    tone(v, { f: 160, f2: 55, g: 0.5, peak: 0.25, a: 0.01, d: 0.6 }),
    noiseHit(v, { type: 'lowpass', f: 600, q: 0.7, at: 0.1, peak: 0.14, a: 0.05, d: 0.4 })),
  swing: (v) => {
    const t = v.t, e = t + 0.26, s = src(v, 'pink', t, e + 0.02), bp = biq(v, 'bandpass', 450 * v.p, 1.4);
    bp.frequency.setValueAtTime(450 * v.p, t);
    bp.frequency.exponentialRampToValueAtTime(1700 * v.p, t + 0.09);
    bp.frequency.exponentialRampToValueAtTime(700 * v.p, t + 0.22);
    const g = amp(v, 0); asr(g.gain, t, 0.9, 0.06, 0.03, 0.14);
    s.connect(bp); bp.connect(g); g.connect(v.out);
    return e;
  },
  bow: (v) => M(
    tone(v, { type: 'triangle', f: 170, f2: 150, g: 0.2, peak: 0.2, a: 0.003, d: 0.25, lp: 1400 }),
    tone(v, { type: 'sawtooth', f: 170, peak: 0.035, a: 0.003, d: 0.1, lp: 700 }),
    noiseHit(v, { f: 1200, f2: 2800, g: 0.08, q: 1.5, peak: 0.08, a: 0.01, d: 0.08, lp: 4000 })),
  gun: (v) => M(
    tone(v, { f: 140, f2: 42, g: 0.12, peak: 0.5, a: 0.0018, d: 0.22 }),
    noiseHit(v, { type: 'lowpass', f: 2600, f2: 500, g: 0.1, q: 0.6, peak: 0.4, a: 0.0018, d: 0.12 }),
    noiseHit(v, { f: 900, q: 0.8, peak: 0.1, a: 0.004, d: 0.3, lp: 2500 })),
  turret: (v) => M(
    tone(v, { f: 180, f2: 60, g: 0.08, peak: 0.36, a: 0.0018, d: 0.12 }),
    noiseHit(v, { type: 'lowpass', f: 2000, f2: 600, g: 0.06, q: 0.6, peak: 0.26, a: 0.0018, d: 0.07 }),
    tone(v, { f: 1250, peak: 0.03, a: 0.002, d: 0.05, at: 0.01 })),
  arc_zap: (v) => {
    const t = v.t, e = t + 0.23, F = 600 * v.p;
    const c = osc(v, 'sine', F, t, e), m = osc(v, 'sine', 73 * v.p, t, e), mg = amp(v, 0);
    mg.gain.setValueAtTime(500, t); mg.gain.exponentialRampToValueAtTime(40, t + 0.18);
    m.connect(mg); mg.connect(c.frequency);
    glide(c.frequency, t, F, F * 0.45, 0.18);
    const lp = biq(v, 'lowpass', 3000, 0.7), g = amp(v, 0); perc(g.gain, t, 0.2, 0.004, 0.18);
    c.connect(lp); lp.connect(g); g.connect(v.out);
    return M(e, noiseHit(v, { f: 2300, q: 2, peak: 0.1, a: 0.003, d: 0.1, lp: 4000 }), tone(v, { f: 1400, f2: 300, g: 0.15, peak: 0.04, a: 0.003, d: 0.15 }));
  },

  // ------------------------------------------------------------------ creatures
  ghoul_growl: (v) => {
    const t = v.t, F = 72 * v.p * rr(v.r, 0.9, 1.1), dur = rr(v.r, 0.55, 0.85), e = t + 0.12 + dur + 0.38;
    const o = osc(v, 'sawtooth', F, t, e);
    o.frequency.setValueAtTime(F, t); o.frequency.linearRampToValueAtTime(F * 1.12, t + 0.25); o.frequency.linearRampToValueAtTime(F * 0.85, e);
    const vib = osc(v, 'sine', 5.5, t, e), vg = amp(v, F * 0.04); vib.connect(vg); vg.connect(o.frequency);
    const am = amp(v, 0.7), lfo = osc(v, 'sine', rr(v.r, 19, 26), t, e), lg = amp(v, 0.3); lfo.connect(lg); lg.connect(am.gain);
    const lp = biq(v, 'lowpass', 560, 1.4), bp = biq(v, 'bandpass', 380, 2.2), bpg = amp(v, 1.2);
    o.connect(am); am.connect(lp); am.connect(bp); bp.connect(bpg);
    const env = amp(v, 0); asr(env.gain, t, 0.3, 0.12, dur, 0.35);
    lp.connect(env); bpg.connect(env); env.connect(v.out);
    return M(e, noiseHit(v, { f: 420, q: 1.5, peak: 0.07, a: 0.12, hold: dur, d: 0.35, lp: 1500 }));
  },
  raider_shout: (v) => {
    const t = v.t, F = rr(v.r, 170, 210) * v.p, hold = rr(v.r, 0.16, 0.26), e = t + 0.03 + hold + 0.18;
    const o = osc(v, 'sawtooth', F, t, e);
    o.frequency.setValueAtTime(F, t); o.frequency.exponentialRampToValueAtTime(F * 1.35, t + 0.08); o.frequency.exponentialRampToValueAtTime(F * 1.05, t + 0.03 + hold + 0.12);
    const sum = amp(v, 1);
    for (const [ff, q, g] of [[730, 6, 1], [1150, 7, 0.55], [2450, 9, 0.18]]) { const b = biq(v, 'bandpass', ff * rr(v.r, 0.95, 1.05), q), bg = amp(v, g); o.connect(b); b.connect(bg); bg.connect(sum); }
    const lp = biq(v, 'lowpass', 3000, 0.5), env = amp(v, 0); asr(env.gain, t, 1.0, 0.03, hold, 0.16);
    sum.connect(lp); lp.connect(env); env.connect(v.out);
    return M(e, noiseHit(v, { f: 1500, q: 0.8, peak: 0.05, a: 0.005, d: 0.05, lp: 3500 }));
  },
  dog_bark: (v) => {
    const t = v.t, F = rr(v.r, 300, 360) * v.p, e = t + 0.21;
    const o = osc(v, 'sawtooth', F * 0.9, t, e);
    o.frequency.setValueAtTime(F * 0.9, t); o.frequency.exponentialRampToValueAtTime(F, t + 0.012); o.frequency.exponentialRampToValueAtTime(F * 0.65, t + 0.13);
    const sum = amp(v, 1);
    for (const [ff, q, g] of [[600, 3, 1], [1150, 4, 0.5]]) { const b = biq(v, 'bandpass', ff, q), bg = amp(v, g); o.connect(b); b.connect(bg); bg.connect(sum); }
    const lp = biq(v, 'lowpass', 2400, 0.5), env = amp(v, 0); perc(env.gain, t, 0.9, 0.006, 0.17);
    sum.connect(lp); lp.connect(env); env.connect(v.out);
    return M(e, noiseHit(v, { f: 700, q: 1, peak: 0.06, a: 0.003, d: 0.06, lp: 2500 }));
  },
  boar_grunt: (v) => {
    const t = v.t, F = rr(v.r, 95, 115) * v.p, hold = rr(v.r, 0.1, 0.18), e = t + 0.02 + hold + 0.17;
    const o = osc(v, 'sawtooth', F, t, e); o.frequency.setValueAtTime(F, t); o.frequency.linearRampToValueAtTime(F * 0.8, e);
    const am = amp(v, 0.6), lfo = osc(v, 'sine', rr(v.r, 24, 32), t, e), lg = amp(v, 0.4); lfo.connect(lg); lg.connect(am.gain);
    const lp = biq(v, 'lowpass', 650, 2), env = amp(v, 0); asr(env.gain, t, 0.4, 0.02, hold, 0.15);
    o.connect(am); am.connect(lp); lp.connect(env); env.connect(v.out);
    return M(e, noiseHit(v, { f: 450, q: 2, peak: 0.09, a: 0.01, hold, d: 0.12, lp: 1500 }));
  },
  crow_caw: (v) => {
    const t = v.t, F = rr(v.r, 520, 600) * v.p, hold = rr(v.r, 0.1, 0.16), e = t + 0.015 + hold + 0.14;
    const o = osc(v, 'sawtooth', F, t, e); glide(o.frequency, t, F, F * 0.78, hold + 0.1);
    const am = amp(v, 0.6), lfo = osc(v, 'sine', 65, t, e), lg = amp(v, 0.4); lfo.connect(lg); lg.connect(am.gain);
    o.connect(am);
    const sum = amp(v, 1);
    for (const [ff, q, g] of [[1300, 3, 1], [2100, 4, 0.4]]) { const b = biq(v, 'bandpass', ff, q), bg = amp(v, g); am.connect(b); b.connect(bg); bg.connect(sum); }
    const lp = biq(v, 'lowpass', 3200, 0.5), env = amp(v, 0); asr(env.gain, t, 1.0, 0.015, hold, 0.12);
    sum.connect(lp); lp.connect(env); env.connect(v.out);
    return e;
  },
  wolf_howl: (v) => {
    const t = v.t, F = rr(v.r, 320, 360) * v.p, A = 0.3, H = rr(v.r, 0.8, 1.1), Rl = 0.6, e = t + A + H + Rl + 0.02;
    const o = osc(v, 'triangle', F, t, e);
    o.frequency.setValueAtTime(F, t); o.frequency.exponentialRampToValueAtTime(F * 1.5, t + 0.45);
    o.frequency.linearRampToValueAtTime(F * 1.42, t + A + H); o.frequency.exponentialRampToValueAtTime(F * 1.15, e);
    const vib = osc(v, 'sine', 5.2, t, e), vg = amp(v, 0); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(F * 0.025, t + A + H);
    vib.connect(vg); vg.connect(o.frequency);
    const lp = biq(v, 'lowpass', 1400, 0.7), env = amp(v, 0); asr(env.gain, t, 0.2, A, H, Rl);
    o.connect(lp); lp.connect(env); env.connect(v.out);
    return M(e, noiseHit(v, { kind: 'pink', f: 900, q: 1, peak: 0.05, a: A, hold: H, d: Rl }));
  },

  // ------------------------------------------------------------------ world / household
  door_open: (v) => {
    const t = v.t, F = rr(v.r, 170, 200) * v.p, e = t + 0.05 + 0.18 + 0.14;
    const o = osc(v, 'sawtooth', F, t, e); o.frequency.setValueAtTime(F, t); o.frequency.linearRampToValueAtTime(F * 1.3, t + 0.3);
    const vib = osc(v, 'sine', rr(v.r, 8, 11), t, e), vg = amp(v, 7); vib.connect(vg); vg.connect(o.frequency);
    const bp = biq(v, 'bandpass', 850, 4), g = amp(v, 0); asr(g.gain, t, 0.3, 0.05, 0.18, 0.12);
    o.connect(bp); bp.connect(g); g.connect(v.out);
    return M(e,
      noiseHit(v, { f: 1800, q: 2, peak: 0.08, a: 0.0012, d: 0.015, lp: 4000 }),
      noiseHit(v, { type: 'lowpass', f: 700, q: 0.7, peak: 0.05, a: 0.05, d: 0.2, at: 0.05 }));
  },
  door_close: (v) => M(
    tone(v, { f: 120, f2: 60, g: 0.08, peak: 0.38, a: 0.003, d: 0.15 }),
    noiseHit(v, { type: 'lowpass', f: 900, q: 0.7, peak: 0.18, a: 0.002, d: 0.05 }),
    noiseHit(v, { f: 2000, q: 2, at: 0.045, peak: 0.07, a: 0.0012, d: 0.015, lp: 4000 })),
  eat: (v) => {
    let e = 0;
    for (let i = 0; i < 3; i++) {
      const at = i * 0.13 + rr(v.r, 0, 0.02);
      e = M(e, noiseHit(v, { f: rr(v.r, 1400, 2300), q: 1.2, at, peak: rr(v.r, 0.13, 0.18), a: 0.003, d: 0.06, lp: 3800 }),
        tone(v, { f: 160, f2: 100, g: 0.04, at, peak: 0.08, a: 0.003, d: 0.05 }));
    }
    return e;
  },
  drink: (v) => {
    let e = 0;
    for (let i = 0; i < 2; i++) {
      const at = i * 0.22;
      e = M(e, tone(v, { f: 220, f2: 430, g: 0.06, at, peak: 0.24, a: 0.01, d: 0.1, lp: 1200 }),
        noiseHit(v, { type: 'lowpass', f: 600, q: 0.7, at, peak: 0.05, a: 0.01, d: 0.08 }));
    }
    return e;
  },
  sleep: (v) => M(
    bell(v, { f: 659.25, peak: 0.12, d: 1.4, ratio: 2, index: 0.6 }),
    bell(v, { f: 523.25, at: 0.35, peak: 0.11, d: 1.4, ratio: 2, index: 0.6 }),
    bell(v, { f: 440, at: 0.7, peak: 0.1, d: 1.8, ratio: 2, index: 0.6 }),
    tone(v, { f: 220, peak: 0.05, a: 0.3, d: 1.4 })),
  coins: (v) => {
    let e = 0; const n = 3 + ((v.r() * 2) | 0);
    for (let i = 0; i < n; i++) e = M(e, bell(v, { f: rr(v.r, 1500, 2100), at: i * 0.055 + rr(v.r, 0, 0.03), peak: rr(v.r, 0.05, 0.09), d: rr(v.r, 0.15, 0.3), ratio: 2.4, index: 0.35, lp: 4500 }));
    return e;
  },
  fishing_cast: (v) => M(
    noiseHit(v, { kind: 'pink', f: 600, f2: 2200, g: 0.15, q: 1.2, peak: 0.5, a: 0.04, d: 0.2 }),
    tone(v, { f: 1400, f2: 800, g: 0.25, at: 0.05, peak: 0.025, a: 0.01, d: 0.25 }),
    tone(v, { f: 520, f2: 260, g: 0.06, at: 0.55, peak: 0.14, a: 0.003, d: 0.12 }),
    noiseHit(v, { f: 900, q: 1, at: 0.55, peak: 0.06, a: 0.003, d: 0.08, lp: 3000 })),
  fishing_bite: (v) => M(
    tone(v, { f: 380, f2: 720, g: 0.05, peak: 0.22, a: 0.004, d: 0.12 }),
    tone(v, { f: 450, f2: 820, g: 0.05, at: 0.09, peak: 0.12, a: 0.004, d: 0.1 }),
    noiseHit(v, { f: 1200, f2: 500, g: 0.15, q: 1, peak: 0.1, a: 0.004, d: 0.15, lp: 3500 })),
  engine_start: (v) => {
    const t = v.t, s = src(v, 'pink', t, t + 0.62), bp = biq(v, 'bandpass', 380, 2.5);
    const am = amp(v, 0.5), lfo = osc(v, 'sine', 13, t, t + 0.62), lg = amp(v, 0.5); lfo.connect(lg); lg.connect(am.gain);
    const g1 = amp(v, 0); asr(g1.gain, t, 1.2, 0.03, 0.4, 0.12);
    s.connect(bp); bp.connect(am); am.connect(g1); g1.connect(v.out);
    const t2 = t + 0.42, F = 32 * v.p, e = t2 + 0.04 + 0.45 + 0.4;
    const o = osc(v, 'sawtooth', F, t2, e);
    o.frequency.setValueAtTime(F, t2); o.frequency.exponentialRampToValueAtTime(F * 1.6, t2 + 0.25); o.frequency.exponentialRampToValueAtTime(F * 1.25, t2 + 0.7);
    const lp = biq(v, 'lowpass', 340, 2), am2 = amp(v, 0.55), lfo2 = osc(v, 'sine', 13, t2, e), lg2 = amp(v, 0.45);
    lfo2.frequency.setValueAtTime(13, t2); lfo2.frequency.linearRampToValueAtTime(17, t2 + 0.5);
    lfo2.connect(lg2); lg2.connect(am2.gain);
    const env = amp(v, 0); asr(env.gain, t2, 0.5, 0.04, 0.45, 0.35);
    o.connect(lp); lp.connect(am2); am2.connect(env); env.connect(v.out);
    return M(e, tone(v, { f: 48, at: 0.42, peak: 0.12, a: 0.05, hold: 0.4, d: 0.35 }));
  },
  thunder: (v) => {
    const t = v.t, dur = rr(v.r, 2.6, 3.6);
    const e1 = noiseHit(v, { type: 'lowpass', f: 1600, f2: 350, g: 0.35, q: 0.5, peak: 0.1, a: 0.04, d: 0.6 });
    const s = src(v, 'brown', t, t + 0.18 + dur + 0.2), lp = biq(v, 'lowpass', 280, 0.6), bumps = amp(v, 0.6);
    let tt = t; bumps.gain.setValueAtTime(0.6, t);
    while (tt < t + dur) { tt += rr(v.r, 0.08, 0.3); bumps.gain.linearRampToValueAtTime(rr(v.r, 0.35, 1), tt); }
    const env = amp(v, 0); const e2 = asr(env.gain, t, 0.9, 0.18, dur * 0.2, dur * 0.8);
    s.connect(lp); lp.connect(bumps); bumps.connect(env); env.connect(v.out);
    return M(e1, e2, tone(v, { f: 48, f2: 34, g: 1.5, peak: 0.1, a: 0.2, d: 2 }));
  },

  // ------------------------------------------------------------------ steps (quiet; played often)
  step_grass: (v) => M(
    noiseHit(v, { f: rr(v.r, 1200, 2000), q: 0.8, peak: 0.07, a: 0.006, d: 0.07, lp: 3500 }),
    noiseHit(v, { f: rr(v.r, 2000, 2800), q: 1, at: 0.02, peak: 0.03, a: 0.004, d: 0.04, lp: 4000 })),
  step_hard: (v) => M(
    tone(v, { f: 140, f2: 90, g: 0.03, peak: 0.1, a: 0.002, d: 0.05 }),
    noiseHit(v, { f: 1000, q: 1.5, peak: 0.05, a: 0.0015, d: 0.025, lp: 3500 })),
  step_snow: (v) => {
    let e = 0;
    for (let i = 0; i < 4; i++) e = M(e, noiseHit(v, { f: rr(v.r, 1800, 2700), q: 1, at: i * 0.017 + rr(v.r, 0, 0.008), peak: rr(v.r, 0.03, 0.055), a: 0.002, d: 0.015, lp: 4000 }));
    return M(e, noiseHit(v, { type: 'lowpass', f: 500, q: 0.7, peak: 0.06, a: 0.004, d: 0.06 }));
  },
  step_water: (v) => M(
    noiseHit(v, { f: 900, f2: 500, g: 0.08, q: 1, peak: 0.08, a: 0.006, d: 0.1, lp: 3500 }),
    tone(v, { f: 260, f2: 500, g: 0.04, peak: 0.03, a: 0.004, d: 0.05, at: 0.01 })),

  // ------------------------------------------------------------------ progress / notifications (musical)
  research_done: (v) => {
    let e = 0;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { e = M(e, pluck(v, { f, at: i * 0.09, peak: 0.13, d: 0.6, bright: 3.5 })); });
    for (const f of [261.63, 329.63, 392]) e = M(e, tone(v, { f, at: 0.05, peak: 0.04, a: 0.1, d: 1.2 }));
    return M(e, bell(v, { f: 1046.5, at: 0.3, peak: 0.06, d: 1.3, ratio: 2, index: 0.5 }));
  },
  objective_done: (v) => {
    let e = 0;
    for (const f of [392, 493.88, 587.33]) e = M(e, pluck(v, { f, peak: 0.1, d: 0.35, bright: 3 }));
    for (const f of [523.25, 659.25, 783.99]) e = M(e, pluck(v, { f, at: 0.16, peak: 0.11, d: 1.1, bright: 3 }));
    return M(e, bell(v, { f: 1046.5, at: 0.16, peak: 0.05, d: 1.4, ratio: 2, index: 0.5 }));
  },
  level_up: (v) => {
    let e = 0;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { e = M(e, pluck(v, { f, at: i * 0.07, peak: 0.12, d: 0.5, bright: 3 })); });
    for (const f of [261.63, 392, 523.25, 659.25]) e = M(e, tone(v, { f, at: 0.3, peak: 0.04, a: 0.06, d: 1.4 }));
    return M(e, bell(v, { f: 1046.5, at: 0.32, peak: 0.07, d: 1.5, ratio: 2, index: 0.5 }));
  },
  notify: (v) => M(
    bell(v, { f: 880, peak: 0.1, d: 0.8, ratio: 2, index: 0.5 }),
    bell(v, { f: 1318.5, at: 0.12, peak: 0.07, d: 1.0, ratio: 2, index: 0.4 })),
  alarm: (v) => {
    let e = 0;
    for (let i = 0; i < 3; i++) for (const [k, f] of [[0, 660], [1, 520]]) {
      e = M(e, tone(v, { type: 'triangle', f, at: i * 0.42 + k * 0.21, peak: 0.16, a: 0.025, hold: 0.13, d: 0.06, lp: 1800 }));
    }
    return e;
  },

  // ------------------------------------------------------------------ machines / power
  power_on: (v) => M(
    tone(v, { f: 110, f2: 440, g: 0.35, peak: 0.14, a: 0.03, hold: 0.25, d: 0.2 }),
    tone(v, { type: 'triangle', f: 220, f2: 880, g: 0.35, peak: 0.04, a: 0.03, hold: 0.25, d: 0.15, lp: 2000 }),
    tone(v, { f: 110, at: 0.3, peak: 0.06, a: 0.1, d: 0.4 }),
    noiseHit(v, { f: 1500, q: 1.5, peak: 0.05, a: 0.0012, d: 0.012, lp: 4000 })),
  power_off: (v) => M(
    tone(v, { f: 440, f2: 80, g: 0.5, peak: 0.14, a: 0.01, hold: 0.3, d: 0.25 }),
    tone(v, { type: 'triangle', f: 880, f2: 160, g: 0.5, peak: 0.04, a: 0.01, hold: 0.3, d: 0.2, lp: 2000 }),
    tone(v, { f: 90, f2: 50, g: 0.06, at: 0.45, peak: 0.15, a: 0.003, d: 0.1 })),
  machine_done: (v) => M(
    tone(v, { f: 140, f2: 80, g: 0.05, peak: 0.2, a: 0.002, d: 0.08 }),
    noiseHit(v, { f: 900, q: 1.5, peak: 0.09, a: 0.0015, d: 0.03, lp: 3000 }),
    bell(v, { f: 1046.5, at: 0.05, peak: 0.1, d: 0.7, ratio: 2, index: 0.5 })),
};

export const SFX_NAMES = Object.freeze(Object.keys(R));

/** Target peak level (dBFS at full volume) — used to rank voices and checked by tools/audiotest.mjs. */
export const SFX_LEVEL = {
  ui_hover: -30, ui_click: -16, ui_open: -13, ui_close: -14, ui_error: -12,
  pickup: -10, craft: -8, place: -8, deconstruct: -8, chop: -7, mine: -8, dig: -8, fill: -9, till: -9, water_splash: -8,
  harvest: -9, plant: -10, belt_place: -11,
  hit: -6, hurt: -7, enemy_hurt: -8, enemy_die: -8, swing: -12, bow: -9, gun: -6, turret: -9, arc_zap: -9,
  ghoul_growl: -8, raider_shout: -9, dog_bark: -9, boar_grunt: -9, crow_caw: -11, wolf_howl: -10,
  door_open: -11, door_close: -9, eat: -11, drink: -11, sleep: -10, coins: -10,
  fishing_cast: -11, fishing_bite: -9, engine_start: -8, thunder: -7,
  step_grass: -20, step_hard: -20, step_snow: -20, step_water: -19,
  research_done: -7, objective_done: -7, level_up: -6, notify: -11, alarm: -9,
  power_on: -10, power_off: -10, machine_done: -10,
};
/** Per-sound trim (dB) so measured peaks land on SFX_LEVEL — filled in from tools/audiotest.mjs measurements. */
export const SFX_TRIM = {ui_hover: 1, ui_click: 4, ui_open: 4, ui_close: 5, ui_error: 1.5, pickup: 7, craft: 4, place: 4, deconstruct: 4.5, chop: 5, mine: 5, dig: 5.5, fill: 5.5, till: 7, water_splash: 8.5, harvest: 12, plant: 7.5, belt_place: 7, hit: 4, hurt: 4.5, enemy_hurt: 4.5, enemy_die: 4, swing: 0, bow: 8.5, gun: 2, turret: 3, arc_zap: 7.5, ghoul_growl: -2, raider_shout: -0.5, dog_bark: 1, boar_grunt: -2, crow_caw: -5.5, wolf_howl: 1.5, door_open: 8.5, door_close: 4, eat: 6, drink: 1.5, sleep: 6, coins: 12, fishing_cast: 6, fishing_bite: 7.5, engine_start: -4, thunder: -2.5, step_grass: 9.5, step_hard: 3.5, step_snow: 9, step_water: 8, research_done: 6.5, objective_done: 2, level_up: 8.5, notify: 8.5, alarm: 7, power_on: 5.5, power_off: 5.5, machine_done: 7.5};
/** Reverb send per sound (default 0.12); creatures / thunder / musical cues are a bit wetter. */
const WET = { thunder: 0.45, wolf_howl: 0.4, crow_caw: 0.25, ghoul_growl: 0.22, raider_shout: 0.22, dog_bark: 0.2, research_done: 0.3, objective_done: 0.3, level_up: 0.3, sleep: 0.35, notify: 0.25, coins: 0.2, gun: 0.22, ui_hover: 0.04, ui_click: 0.05, step_grass: 0.06, step_hard: 0.06, step_snow: 0.06, step_water: 0.06 };
export const sfxWet = (name) => WET[name] ?? 0.12;

/**
 * Render SFX `name` into `dest` starting at `when` on any BaseAudioContext. params: { pitch, vol, rnd, nodes }.
 * Every created node is appended to params.nodes (if given). Returns the end time (seconds), or `when` if unknown.
 */
export function synth(name, ctx, dest, when, params = {}) {
  const fn = R[name];
  if (!fn) return when;
  const rnd = params.rnd || Math.random;
  const nodes = params.nodes || [];
  const trim = ctx.createGain();
  trim.gain.value = dbg(SFX_TRIM[name] || 0) * clamp(params.vol ?? 1, 0, 4);
  trim.connect(dest);
  nodes.push(trim);
  const pitch = (params.pitch > 0 ? params.pitch : 1) * (1 + (rnd() - 0.5) * 0.07); // slight variation per play
  const v = voice(ctx, trim, when, { pitch, rnd, nodes });
  return fn(v);
}
