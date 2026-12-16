// Melimos audio — shared WebAudio building blocks. Side-effect free on import (no DOM / AudioContext use).
// Every synth helper takes a "voice" v = { ctx, out, t, p, r, nodes }: it creates nodes with the factory
// helpers below (which register them in v.nodes) so the owner can disconnect the whole sound when it ends.
// All synth functions work on any BaseAudioContext, so they render offline (tests) exactly like live.
import { mulberry32 } from '../util/rng.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbg = (d) => Math.pow(10, d / 20); // dB -> linear gain
export const rr = (r, a, b) => a + (b - a) * r();
export const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const nyq = (ctx) => ctx.sampleRate * 0.5 - 100;

export function voice(ctx, out, t, o = {}) {
  return { ctx, out, t, p: o.pitch > 0 ? o.pitch : 1, r: o.rnd || Math.random, nodes: o.nodes || [] };
}

// ---------------------------------------------------------------- node factories (tracked)
export function osc(v, type, f, t0, t1) {
  const o = v.ctx.createOscillator();
  o.type = type;
  o.frequency.value = clamp(f, 1, nyq(v.ctx));
  o.start(t0);
  if (t1 !== undefined && t1 !== null) o.stop(Math.max(t1, t0 + 0.001));
  v.nodes.push(o);
  return o;
}
export function amp(v, g = 0) { const n = v.ctx.createGain(); n.gain.value = g; v.nodes.push(n); return n; }
export function biq(v, type, f, q = 0.7071) {
  const n = v.ctx.createBiquadFilter();
  n.type = type; n.frequency.value = clamp(f, 10, nyq(v.ctx)); n.Q.value = q;
  v.nodes.push(n);
  return n;
}
/** Looping buffer source of a generated buffer, started at a random offset. */
export function src(v, kind, t0, t1, rate = 1) {
  const b = getBuffer(v.ctx, kind);
  const s = v.ctx.createBufferSource();
  s.buffer = b; s.loop = true; s.playbackRate.value = rate;
  s.start(t0, v.r() * b.duration * 0.95);
  if (t1 !== undefined && t1 !== null) s.stop(Math.max(t1, t0 + 0.001));
  v.nodes.push(s);
  return s;
}
export function pan(v, p) {
  if (!v.ctx.createStereoPanner) return null;
  const n = v.ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); v.nodes.push(n); return n;
}
/** Two decorrelated copies of a buffer (different offsets/rates) merged to L/R: wide stereo bed. */
export function stereoSrc(v, kind, t0, rates = [1, 1]) {
  const m = v.ctx.createChannelMerger(2); v.nodes.push(m);
  const a = src(v, kind, t0, null, rates[0]), b = src(v, kind, t0, null, rates[1]);
  a.connect(m, 0, 0); b.connect(m, 0, 1);
  return { out: m, sources: [a, b] };
}

// ---------------------------------------------------------------- envelopes (always start/end at 0: no clicks)
/** Linear attack to peak, exponential decay to -60 dB after d seconds, then to exactly 0. Returns end time. */
export function perc(p, t, peak, a, d) {
  peak = Math.max(peak, 1e-4);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.exponentialRampToValueAtTime(peak * 1e-3, t + a + d);
  p.linearRampToValueAtTime(0, t + a + d + 0.004);
  return t + a + d + 0.005;
}
/** Attack, hold at peak, exponential release (-60 dB after r). Returns end time. */
export function asr(p, t, peak, a, hold, r) {
  peak = Math.max(peak, 1e-4);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setValueAtTime(peak, t + a + Math.max(0, hold));
  p.exponentialRampToValueAtTime(peak * 1e-3, t + a + Math.max(0, hold) + r);
  p.linearRampToValueAtTime(0, t + a + Math.max(0, hold) + r + 0.004);
  return t + a + Math.max(0, hold) + r + 0.005;
}
export function glide(p, t, f0, f1, dur) {
  p.setValueAtTime(Math.max(f0, 1), t);
  p.exponentialRampToValueAtTime(Math.max(f1, 1), t + Math.max(dur, 0.002));
}
/** Live control: move a param smoothly toward target (time constant tau) from wherever it is now. */
export function rampParam(param, target, now, tau) {
  try {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { const cur = param.value; param.cancelScheduledValues(now); param.setValueAtTime(cur, now); }
  } catch (e) { /* ignore */ }
  param.setTargetAtTime(target, now, Math.max(0.002, tau));
}
/** Live control: linear fade from the current value to target over dur. */
export function fadeParam(param, target, now, dur) {
  try {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { const cur = param.value; param.cancelScheduledValues(now); param.setValueAtTime(cur, now); }
  } catch (e) { /* ignore */ }
  param.linearRampToValueAtTime(target, now + Math.max(0.005, dur));
}

// ---------------------------------------------------------------- generic voices used by SFX + music
/** Oscillator tone with optional exponential pitch glide; percussive (or held, if `hold`) envelope. */
export function tone(v, o) {
  const { type = 'sine', f, f2, g = 0.08, at = 0, peak = 0.2, a = 0.003, d = 0.2, hold = 0, lp, out = v.out } = o;
  const t = v.t + at, F = f * v.p;
  const end = (hold ? t + a + hold + d : t + a + d) + 0.01;
  const n = osc(v, type, F, t, end + 0.01);
  if (f2) glide(n.frequency, t, F, f2 * v.p, g);
  const e = amp(v, 0);
  if (hold) asr(e.gain, t, peak, a, hold, d); else perc(e.gain, t, peak, a, d);
  let x = n;
  if (lp) { const fl = biq(v, 'lowpass', lp * v.p, 0.5); n.connect(fl); x = fl; }
  x.connect(e); e.connect(out);
  return end + 0.01;
}
/** Filtered noise burst. White noise is level-compensated for the filter bandwidth so `peak` ~ output peak. */
export function noiseHit(v, o) {
  const { kind = 'white', type = 'bandpass', f = 1000, f2, g = 0.1, q = 1, at = 0, peak = 0.2, a = 0.002, d = 0.1, hold = 0, lp, out = v.out, rate = 1 } = o;
  const t = v.t + at, F = f * v.p;
  const end = (hold ? t + a + hold + d : t + a + d) + 0.01;
  const s = src(v, kind, t, end + 0.01, rate);
  const fl = biq(v, type, F, q);
  if (f2) glide(fl.frequency, t, F, f2 * v.p, g);
  let comp = 1;
  if (kind === 'white') {
    const ny = v.ctx.sampleRate / 2;
    const bw = type === 'bandpass' ? F / q : type === 'lowpass' ? F : Math.max(ny - F, 100);
    comp = clamp(Math.sqrt(ny / Math.max(bw, 50)), 1, 12) * 0.9;
  }
  const e = amp(v, 0);
  if (hold) asr(e.gain, t, peak * comp, a, hold, d); else perc(e.gain, t, peak * comp, a, d);
  s.connect(fl);
  let x = fl;
  if (lp) { const l2 = biq(v, 'lowpass', lp, 0.5); fl.connect(l2); x = l2; }
  x.connect(e); e.connect(out);
  return end + 0.01;
}
/** Soft synth pluck: triangle + quiet octave sine through a closing lowpass. */
export function pluck(v, o) {
  const { f, at = 0, peak = 0.15, d = 0.6, bright = 4, out = v.out, type = 'triangle', a = 0.004, oct = 0.2 } = o;
  const t = v.t + at, F = f * v.p, end = t + a + d + 0.02;
  const o1 = osc(v, type, F, t, end), o2 = osc(v, 'sine', F * 2, t, end);
  o2.detune.value = 4;
  const g2 = amp(v, oct); o2.connect(g2);
  const c0 = Math.min(F * bright, 5000);
  const lp = biq(v, 'lowpass', c0, 0.6);
  lp.frequency.setValueAtTime(c0, t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(F * 1.2, 200), t + Math.min(d * 0.6, 0.5));
  o1.connect(lp); g2.connect(lp);
  const e = amp(v, 0); perc(e.gain, t, peak, a, d);
  lp.connect(e); e.connect(out);
  return end;
}
/** FM bell / e-piano: sine carrier, sine modulator with fast-decaying index. */
export function bell(v, o) {
  const { f, at = 0, peak = 0.1, d = 1.5, ratio = 2, index = 1, a = 0.004, out = v.out, lp = 3800, idxD } = o;
  const t = v.t + at, F = f * v.p, end = t + a + d + 0.02;
  const c = osc(v, 'sine', F, t, end), m = osc(v, 'sine', F * ratio, t, end);
  const mg = amp(v, 0);
  mg.gain.setValueAtTime(F * index, t);
  mg.gain.exponentialRampToValueAtTime(Math.max(F * index * 0.03, 0.5), t + (idxD || d * 0.35));
  m.connect(mg); mg.connect(c.frequency);
  const e = amp(v, 0); perc(e.gain, t, peak, a, d);
  let x = c;
  if (lp) { const l = biq(v, 'lowpass', lp, 0.5); c.connect(l); x = l; }
  x.connect(e); e.connect(out);
  return end;
}

// ---------------------------------------------------------------- generated buffers (cached per sample rate)
const BUFS = new Map();
export function getBuffer(ctx, kind) {
  const key = kind + '@' + ctx.sampleRate;
  let b = BUFS.get(key);
  if (!b) {
    const g = GEN[kind];
    if (!g) throw new Error('unknown audio buffer ' + kind);
    b = g(ctx, ctx.sampleRate);
    BUFS.set(key, b);
  }
  return b;
}
function mkBuf(ctx, data) { const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.getChannelData(0).set(data); return b; }
function normRms(d, target) {
  let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
  const k = target / (Math.sqrt(s / d.length) || 1);
  for (let i = 0; i < d.length; i++) d[i] *= k;
  return d;
}
function normPeak(d, target) {
  let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  const k = target / (m || 1);
  for (let i = 0; i < d.length; i++) d[i] *= k;
  return d;
}
function removeDC(d) { let s = 0; for (let i = 0; i < d.length; i++) s += d[i]; s /= d.length; for (let i = 0; i < d.length; i++) d[i] -= s; return d; }
/** Seamless loop: crossfade the X samples generated past the end into the start (equal power). */
function loopify(raw, N, X) {
  const out = raw.slice(0, N);
  for (let i = 0; i < X; i++) { const w = Math.sin(0.5 * Math.PI * i / X); out[i] = raw[i] * w + raw[N + i] * Math.cos(0.5 * Math.PI * i / X); }
  return out;
}
/** Sparse damped-sinusoid events (drops / crackle / grit textures), wrapped so the buffer loops seamlessly. */
function events(sr, seconds, seed, o) {
  const N = Math.floor(sr * seconds), d = new Float32Array(N), r = mulberry32(seed);
  let t = 0, burst = 0;
  while (true) {
    const rate = burst > 0 ? o.burstRate : o.rate;
    t += -Math.log(1 - r() * 0.999) / rate;
    if (t >= seconds) break;
    if (burst > 0) burst--; else if (o.burstP && r() < o.burstP) burst = 2 + Math.floor(r() * o.burstLen);
    const s0 = Math.floor(t * sr);
    const low = o.lowP && r() < o.lowP;
    const f = low ? o.lf0 * Math.pow(o.lf1 / o.lf0, r()) : o.f0 * Math.pow(o.f1 / o.f0, r());
    const tau = (low ? o.ld : o.d0 + (o.d1 - o.d0) * r()) * sr;
    const A = o.amin + (1 - o.amin) * Math.pow(r(), o.apow);
    const len = Math.min(N, Math.floor(tau * 6) + 8);
    const att = Math.max(3, Math.floor(o.att * sr));
    const rise = o.rise || 0, nz = o.noise || 0;
    let ph = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / tau) * (i < att ? i / att : 1);
      const fi = f * (1 + rise * (1 - Math.exp(-i / (tau * 0.8))));
      ph += TAU * fi / sr;
      let x = Math.sin(ph);
      if (nz) x += nz * (r() * 2 - 1);
      d[(s0 + i) % N] += A * env * x;
    }
  }
  return removeDC(d);
}
/** One-pole lowpass in place (smooths sharp texture transients so nothing is harsh). */
function onePole(d, sr, fc) { const a = Math.exp(-TAU * fc / sr); let y = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < d.length; i++) { y = y * a + (1 - a) * d[i]; d[i] = y; } return d; }

const GEN = {
  white(ctx, sr) {
    const N = Math.floor(sr * 4), d = new Float32Array(N), r = mulberry32(11);
    for (let i = 0; i < N; i++) d[i] = r() * 2 - 1;
    return mkBuf(ctx, normRms(d, 0.3));
  },
  pink(ctx, sr) {
    const N = Math.floor(sr * 5), X = Math.floor(sr * 0.25), raw = new Float32Array(N + X), r = mulberry32(23);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < N + X; i++) {
      const w = r() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    }
    return mkBuf(ctx, normRms(removeDC(loopify(raw, N, X)), 0.3));
  },
  brown(ctx, sr) {
    const N = Math.floor(sr * 5), X = Math.floor(sr * 0.3), raw = new Float32Array(N + X), r = mulberry32(37);
    let last = 0, hp = 0, prev = 0;
    const ah = Math.exp(-TAU * 22 / sr);
    for (let i = 0; i < N + X; i++) {
      last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
      hp = ah * (hp + last - prev); prev = last; // 22 Hz highpass: no sub-sonic drift / DC
      raw[i] = hp;
    }
    return mkBuf(ctx, normRms(removeDC(loopify(raw, N, X)), 0.3));
  },
  drops_light(ctx, sr) { return mkBuf(ctx, normPeak(onePole(events(sr, 4.3, 51, { rate: 26, f0: 1300, f1: 3400, d0: 0.002, d1: 0.007, amin: 0.04, apow: 3, att: 0.0006, rise: 0.35, noise: 0.25 }), sr, 6000), 0.9)); },
  drops_heavy(ctx, sr) { return mkBuf(ctx, normPeak(onePole(events(sr, 3.7, 52, { rate: 130, f0: 900, f1: 3000, d0: 0.0015, d1: 0.006, amin: 0.03, apow: 2.5, att: 0.0006, rise: 0.3, noise: 0.3 }), sr, 6000), 0.9)); },
  roof(ctx, sr) { return mkBuf(ctx, normPeak(onePole(events(sr, 3.9, 53, { rate: 75, f0: 260, f1: 1100, d0: 0.004, d1: 0.013, amin: 0.05, apow: 2, att: 0.0008, rise: 0.05, noise: 0.5, lowP: 0.05, lf0: 1500, lf1: 2000, ld: 0.02 }), sr, 4000), 0.9)); },
  crackle(ctx, sr) { return mkBuf(ctx, normPeak(onePole(events(sr, 6.1, 54, { rate: 7, burstRate: 45, burstP: 0.16, burstLen: 7, f0: 1100, f1: 3800, d0: 0.0003, d1: 0.0016, amin: 0.03, apow: 4, att: 0.00025, noise: 0.9, lowP: 0.08, lf0: 380, lf1: 800, ld: 0.004 }), sr, 5500), 0.9)); },
  grit(ctx, sr) { return mkBuf(ctx, normRms(onePole(events(sr, 3.3, 55, { rate: 500, f0: 2200, f1: 4800, d0: 0.00015, d1: 0.0005, amin: 0.05, apow: 3, att: 0.0002, noise: 0.5 }), sr, 6000), 0.3)); },
};

/** Generated stereo impulse response: soft, darkening diffuse tail (~1.7 s), short pre-delay. */
export function getIR(ctx) {
  const key = 'ir@' + ctx.sampleRate;
  let b = BUFS.get(key);
  if (b) return b;
  const sr = ctx.sampleRate, N = Math.floor(sr * 2.2), pre = Math.floor(0.012 * sr), fade = Math.floor(0.025 * sr), rt60 = 1.7;
  b = ctx.createBuffer(2, N, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch), r = mulberry32(101 + ch * 7);
    let lp = 0, a = 0;
    for (let i = pre; i < N; i++) {
      const t = (i - pre) / sr;
      if (((i - pre) & 63) === 0) a = Math.exp(-TAU * (500 + 5500 * Math.exp(-t * 2.4)) / sr);
      lp = lp * a + (1 - a) * (r() * 2 - 1);
      d[i] = lp * Math.exp(-6.9 * t / rt60) * Math.min(1, (i - pre) / fade);
    }
    removeDC(d);
  }
  BUFS.set(key, b);
  return b;
}

// ---------------------------------------------------------------- mixer (identical live and offline)
export const CHAIN_TRIM_DB = -4; // compensates the compressor's automatic makeup gain (measured by tools/audiotest.mjs)
/**
 * Bus layout:  sources -> bus.in -> [bus.lp] -> bus.vol -> master -> highshelf -> limiter -> destination
 *              sources -> bus.wet -> bus.wetVol -> reverb -> master        (bus.direct skips bus.lp)
 */
export function createMixer(ctx, dest) {
  const nodes = [];
  const g = (v) => { const n = ctx.createGain(); n.gain.value = v; nodes.push(n); return n; };
  const master = g(0); // master volume * mute fade * chain trim (set by the owner)
  const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 5500; shelf.gain.value = -3; nodes.push(shelf);
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -8; lim.knee.value = 4; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.2;
  nodes.push(lim);
  master.connect(shelf); shelf.connect(lim); lim.connect(dest);
  const verb = ctx.createConvolver(); verb.buffer = getIR(ctx); nodes.push(verb);
  const verbOut = g(0.8); verb.connect(verbOut); verbOut.connect(master);
  const bus = (lpOn) => {
    const b = { in: g(1), direct: g(1), vol: g(1), wet: g(1), wetVol: g(1), lp: null };
    if (lpOn) {
      b.lp = ctx.createBiquadFilter(); b.lp.type = 'lowpass'; b.lp.frequency.value = 16000; b.lp.Q.value = 0.5; nodes.push(b.lp);
      b.in.connect(b.lp); b.lp.connect(b.vol);
    } else b.in.connect(b.vol);
    b.direct.connect(b.vol);
    b.vol.connect(master);
    b.wet.connect(b.wetVol); b.wetVol.connect(verb);
    return b;
  };
  return { ctx, master, lim, verb, sfx: bus(false), music: bus(false), amb: bus(true), nodes };
}
