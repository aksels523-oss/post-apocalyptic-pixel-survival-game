// Melimos audio — generative music. Composer is pure (no WebAudio): a seeded state machine that emits note
// events {t, i, m, v, d, pan, b} (t = seconds since the piece started). MoodPlayer renders them ahead of time
// on the AudioContext clock (lookahead scheduler driven by Audio.update) and crossfades on mood change.
// Variety over long sessions: Markov chord changes, motif development (repeat / vary / replace), weighted
// sections (pads / melody / arpeggio / sparse), slow tempo + dynamics drift, and occasional key changes.
import { mulberry32 } from '../util/rng.js';
import { voice, osc, amp, biq, pan, perc, asr, tone, bell as fmBell, mtof, clamp, rr, pick, fadeParam } from './audio_core.js';

const HARM = {
  maj: [0, 2, 4, 5, 7, 9, 11], lyd: [0, 2, 4, 6, 7, 9, 11],
  min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], phr: [0, 1, 3, 5, 7, 8, 10],
};

export const STYLES = {
  day: {
    tempo: [66, 74], roots: [62, 60, 65, 67], harm: ['maj', 'maj', 'lyd'], mel: [0, 2, 4, 7, 9],
    prog: { 0: [[3, 3], [5, 3], [4, 2], [1, 1.5]], 1: [[4, 3], [3, 1], [5, 1]], 3: [[0, 3], [4, 2], [1, 1], [5, 2]], 4: [[0, 4], [5, 2], [3, 1]], 5: [[3, 3], [1, 2], [4, 1], [0, 1]] },
    chordBars: [2, 2, 4], ext: 0.5, modEvery: [24, 44],
    sections: [
      { id: 'pads', w: 2, bars: [8, 12], pad: 1, mel: 0.25, bass: 0.6 },
      { id: 'melody', w: 4, bars: [8, 16], pad: 0.9, mel: 0.85, bass: 1 },
      { id: 'arp', w: 2, bars: [8, 16], pad: 0.6, arp: 0.7, mel: 0.3, bass: 1 },
      { id: 'sparse', w: 1.5, bars: [4, 8], mel: 0.7, bass: 0.4, bell: 0.035 },
    ],
    rng: { mel: [64, 81], pad: [50, 64], bass: [38, 50], arp: [57, 74], bell: [72, 86] },
    notes: [3, 6],
  },
  night: {
    tempo: [50, 57], roots: [57, 55, 52, 53], harm: ['min', 'dor', 'min'], mel: [0, 3, 5, 7, 10],
    prog: { 0: [[5, 3], [3, 2], [6, 2], [2, 1]], 5: [[0, 2], [2, 2], [6, 2], [3, 1]], 3: [[0, 3], [6, 1], [4, 1]], 2: [[5, 2], [6, 2], [3, 1]], 6: [[0, 3], [2, 1], [5, 1]], 4: [[0, 2], [5, 1]] },
    chordBars: [4, 4, 8], ext: 0.4, modEvery: [16, 32],
    sections: [
      { id: 'drone', w: 2, bars: [8, 16], drone: 1, bell: 0.06 },
      { id: 'dronepad', w: 3, bars: [8, 16], drone: 1, pad: 0.8, bell: 0.045 },
      { id: 'melody', w: 2, bars: [8, 16], drone: 0.9, pad: 0.5, mel: 0.55, bell: 0.025 },
      { id: 'hush', w: 1, bars: [4, 8], drone: 0.6, bell: 0.03 },
    ],
    rng: { mel: [57, 74], pad: [45, 60], bass: [33, 45], drone: [33, 45], bell: [69, 86] },
    melBright: 2.5, notes: [2, 5],
  },
  danger: {
    tempo: [86, 96], roots: [50, 52, 49], harm: ['phr', 'min'], mel: [0, 1, 3, 7, 8],
    prog: { 0: [[1, 2], [5, 2], [6, 1], [4, 1.5]], 1: [[0, 4]], 5: [[6, 2], [0, 2]], 6: [[0, 3]], 4: [[0, 3], [5, 1]] },
    chordBars: [2, 2, 4], ext: 0, modEvery: [16, 32],
    sections: [
      { id: 'pulse', w: 3, bars: [8, 16], pulse: 1, string: 1, heart: 1 },
      { id: 'low', w: 2, bars: [8, 12], pulse: 0.5, string: 1, heart: 1, tension: 0.35 },
      { id: 'thin', w: 1.5, bars: [4, 8], pulse: 0.9, string: 0.3, heart: 0.6 },
    ],
    rng: { pulse: [38, 50], str: [50, 65], high: [70, 79] },
  },
  calm: {
    tempo: [46, 52], roots: [65, 60, 62], harm: ['maj', 'lyd'], mel: [0, 2, 4, 7, 9],
    prog: { 0: [[3, 2], [5, 2], [1, 1], [4, 1]], 1: [[4, 2], [0, 1]], 3: [[0, 2], [1, 1], [5, 1]], 4: [[0, 2], [3, 1]], 5: [[3, 2], [0, 1]] },
    chordBars: [4, 4, 8], ext: 0.6, modEvery: [12, 24],
    sections: [
      { id: 'pad', w: 2, bars: [8, 12], pad: 1, mel: 0.15, bell: 0.015 },
      { id: 'notes', w: 2, bars: [8, 12], pad: 0.85, mel: 0.3 },
      { id: 'still', w: 1, bars: [4, 8], pad: 1 },
    ],
    rng: { mel: [62, 79], pad: [48, 62], bass: [36, 48], bell: [72, 84] },
    melBright: 2.5, notes: [1, 3],
  },
  menu: { // a recognisable theme (fixed seed) with light variation, I-vi-IV-V / IV-I-ii-V
    tempo: [72, 72], roots: [55], harm: ['maj'], mel: [0, 2, 4, 7, 9], themeSeed: 777, rest: [0, 0],
    progA: [0, 5, 3, 4], progB: [3, 0, 1, 4], chordBars: [2], ext: 0.5,
    sections: [
      { id: 'A', w: 1, bars: [8, 8], pad: 0.9, mel: 1, bass: 1, arp: 0.45, prog: 'A', theme: 0 },
      { id: 'B', w: 1, bars: [8, 8], pad: 0.9, mel: 0.9, bass: 1, arp: 0.3, prog: 'B', theme: 1 },
      { id: 'I', w: 1, bars: [8, 8], pad: 0.8, arp: 0.75, bass: 0.8, prog: 'A' },
    ],
    order: ['A', 'A', 'B', 'A', 'I'],
    rng: { mel: [64, 81], pad: [50, 64], bass: [38, 50], arp: [57, 74] },
    notes: [4, 6],
  },
};
export const MUSIC_MOODS = Object.keys(STYLES);
/** Output level per mood (calibrated with tools/audiotest.mjs to ~-24 dBFS RMS). */
export const MOOD_LEVEL = { day: 1.9, night: 1.45, danger: 2.5, calm: 3, menu: 1.9 };

const PULSE_ACC = [1, 0.45, 0.6, 0.5, 0.85, 0.45, 0.65, 0.5];
const STEPS = [[-2, 1], [-1, 3], [0, 0.6], [1, 3], [2, 1.4], [3, 0.5], [-3, 0.5], [4, 0.25], [-4, 0.25]];
const SLOTS = [[0, 5], [2, 2], [3, 1.2], [4, 3], [6, 2], [7, 1], [8, 4], [10, 2], [11, 1], [12, 3], [14, 1.5]];

function wpick(r, list) { let s = 0; for (const e of list) s += e[1]; let x = r() * s; for (const e of list) { x -= e[1]; if (x <= 0) return e[0]; } return list[list.length - 1][0]; }
const randInt = (r, [a, b]) => a + Math.floor(r() * (b - a + 1));
const mod12 = (x) => ((x % 12) + 12) % 12;
function noteIn(m, [lo, hi]) { while (m < lo) m += 12; while (m > hi) m -= 12; return m; }
function chordTones(H, d, ext) {
  const at = (k) => H[(d + k) % 7] + 12 * Math.floor((d + k) / 7);
  const c = [at(0), at(2), at(4)];
  if (ext) c.push(at(ext));
  return c;
}
function voicing(root, pcs, [lo, hi]) {
  const out = [];
  for (const p of pcs) { let n = lo + mod12(root + p - lo); if (n > hi) n -= 12; if (n >= lo - 2 && !out.includes(n)) out.push(n); }
  return out.sort((a, b) => a - b);
}
function scaleNotes(root, scale, [lo, hi]) { const out = []; for (let m = lo; m <= hi; m++) if (scale.includes(mod12(m - root))) out.push(m); return out; }
function reflect(i, n) { if (i < 0) i = -i; if (i > n - 1) i = 2 * (n - 1) - i; return clamp(i, 0, n - 1); }
function makeMotif(r, S) {
  const [n0, n1] = S.notes || [3, 6];
  const n = n0 + Math.floor(r() * (n1 - n0 + 1));
  const avail = SLOTS.slice(), pos = [];
  while (pos.length < n && avail.length) { const s = wpick(r, avail.map((x) => [x, x[1]])); avail.splice(avail.indexOf(s), 1); pos.push(s[0]); }
  pos.sort((a, b) => a - b);
  return { pos, del: pos.map((_, i) => (i === 0 ? 0 : wpick(r, STEPS))) };
}
function varyMotif(r, m) {
  const pos = m.pos.slice(), del = m.del.slice(), x = r();
  if (x < 0.35 && del.length > 1) { const i = 1 + Math.floor(r() * (del.length - 1)); del[i] += r() < 0.5 ? -1 : 1; }
  else if (x < 0.55 && pos.length > 2) { const i = 1 + Math.floor(r() * (pos.length - 1)); pos.splice(i, 1); del.splice(i, 1); }
  else if (x < 0.75 && pos.length < 7) {
    const free = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14].filter((p) => !pos.includes(p));
    const p = pick(r, free); let i = pos.findIndex((q) => q > p); if (i < 0) i = pos.length;
    pos.splice(i, 0, p); del.splice(i, 0, pick(r, [-1, 1, 2, -2]));
  } else if (x < 0.9) del[del.length - 1] = -Math.abs(del[del.length - 1] || 1);
  return { pos, del };
}

export class Composer {
  constructor(mood, seed = 1) {
    this.mood = mood;
    const S = (this.S = STYLES[mood] || STYLES.calm);
    const r = (this.r = mulberry32((seed >>> 0) || 1));
    this.tempo = S.tempo[0] + (S.tempo[1] - S.tempo[0]) * r();
    this.rootI = S.themeSeed ? 0 : Math.floor(r() * S.roots.length);
    this.root = S.roots[this.rootI];
    this.harm = HARM[pick(r, S.harm)];
    this.t = 0; this.step = 0; this.bar = -1;
    this.chord = 0; this.chordLeft = 0; this.chordPcs = [0, 4, 7];
    this.sec = null; this.secLeft = 0; this.secIdx = -1; this.progPos = 0;
    this.modLeft = S.modEvery ? randInt(r, S.modEvery) : 1e9;
    this.phrase = null; this.restLeft = 1; this.motif = null; this.motifUses = 0; this.motifMax = 0;
    this.lvl = 0.85;
    if (S.themeSeed) { const tr = mulberry32(S.themeSeed); this.themes = [makeMotif(tr, S), makeMotif(tr, S)]; }
  }
  spb() { return 30 / this.tempo; } // seconds per 8th note
  /** Advance one 8th-note step, appending events to `out`. */
  next(out) {
    const s8 = this.step & 7;
    if (s8 === 0) this.barStart(out);
    this.stepEvents(out, s8);
    this.t += this.spb();
    this.step++;
  }
  eventsUntil(t) { const out = []; while (this.t < t) this.next(out); return out; }
  isChordTone(n) { for (const p of this.chordPcs) if (mod12(n - this.root - p) === 0) return true; return false; }

  barStart(out) {
    const S = this.S, r = this.r;
    this.bar++;
    if (--this.secLeft <= 0 || !this.sec) this.newSection();
    this.lvl = clamp(this.lvl + (r() - 0.5) * 0.1, 0.68, 1);
    this.tempo = clamp(this.tempo + (r() - 0.5) * 0.8, S.tempo[0], S.tempo[1]);
    this.modLeft--;
    if (--this.chordLeft <= 0) this.newChord(out); else this.barExtras(out);
    if (this.phrase && this.step >= this.phrase.end) { this.phrase = null; this.restLeft = randInt(r, S.rest || [1, 2]); }
    if (!this.phrase && this.sec.mel) {
      if (this.restLeft > 0) this.restLeft--;
      else if (r() < this.sec.mel) this.startPhrase();
    }
  }
  newSection() {
    const S = this.S, r = this.r;
    let sec;
    if (S.order) { this.secIdx = (this.secIdx + 1) % S.order.length; sec = S.sections.find((s) => s.id === S.order[this.secIdx]); }
    else sec = wpick(r, S.sections.filter((s) => s !== this.sec).map((s) => [s, s.w]));
    this.sec = sec; this.secLeft = randInt(r, sec.bars);
    if (S.order) { this.progPos = 0; this.chordLeft = 0; this.phrase = null; this.restLeft = 0; }
  }
  newChord(out) {
    const S = this.S, r = this.r, sec = this.sec;
    if (S.order) { const prog = sec.prog === 'B' ? S.progB : S.progA; this.chord = prog[this.progPos++ % prog.length]; }
    else if (this.modLeft <= 0) {
      let ni = this.rootI;
      while (ni === this.rootI && S.roots.length > 1) ni = Math.floor(r() * S.roots.length);
      this.rootI = ni; this.root = S.roots[ni]; this.harm = HARM[pick(r, S.harm)]; this.chord = 0;
      this.modLeft = randInt(r, S.modEvery);
    } else this.chord = wpick(r, S.prog[this.chord] || [[0, 1]]);
    this.chordLeft = pick(r, S.chordBars);
    const barDur = 8 * this.spb(), dur = this.chordLeft * barDur, t = this.t, lv = this.lvl;
    const ext = S.ext && r() < S.ext ? (r() < 0.6 ? 8 : 6) : 0;
    this.chordPcs = chordTones(this.harm, this.chord, ext);
    const root0 = this.root + this.chordPcs[0];
    if (sec.pad && r() < sec.pad) for (const m of voicing(this.root, this.chordPcs, S.rng.pad)) out.push({ t, i: 'pad', m, v: lv * 0.9, d: dur + 0.4, pan: rr(r, -0.35, 0.35) });
    if (sec.bass && r() < sec.bass) out.push({ t, i: 'bass', m: noteIn(root0, S.rng.bass), v: lv, d: Math.min(dur, barDur * 2) * 0.9 });
    if (sec.drone) out.push({ t, i: 'drone', m: noteIn(root0, S.rng.drone), v: lv * sec.drone, d: dur + 2 });
    if (sec.string) {
      const vs = voicing(this.root, this.chordPcs.slice(0, 3), S.rng.str);
      for (const m of (r() < 0.5 ? vs.slice(0, 2) : vs)) out.push({ t, i: 'string', m, v: lv * sec.string, d: dur + 0.3, pan: rr(r, -0.4, 0.4) });
    }
  }
  barExtras(out) {
    const S = this.S, r = this.r, sec = this.sec;
    if (sec.bass && r() < 0.35 * sec.bass) out.push({ t: this.t, i: 'bass', m: noteIn(this.root + this.chordPcs[r() < 0.5 ? 0 : 2], S.rng.bass), v: this.lvl * 0.8, d: 8 * this.spb() * 0.9 });
  }
  startPhrase() {
    const S = this.S, r = this.r;
    let motif;
    if (this.themes && this.sec.theme !== undefined) { const th = this.themes[this.sec.theme]; motif = r() < 0.7 ? th : varyMotif(r, th); }
    else {
      if (!this.motif || this.motifUses >= this.motifMax) { this.motif = makeMotif(r, S); this.motifUses = 0; this.motifMax = 2 + Math.floor(r() * 3); }
      else this.motif = varyMotif(r, this.motif);
      this.motifUses++;
      motif = this.motif;
    }
    const notes = scaleNotes(this.root, S.mel, S.rng.mel);
    const mid = (S.rng.mel[0] + S.rng.mel[1]) / 2 + rr(r, -4, 4);
    let base = 0, bd = 1e9;
    notes.forEach((n, i) => { if (this.isChordTone(n) && Math.abs(n - mid) < bd) { bd = Math.abs(n - mid); base = i; } });
    this.phrase = { start: this.step, end: this.step + 16, motif, base, notes };
  }
  stepEvents(out, s8) {
    const S = this.S, r = this.r, sec = this.sec, t = this.t, lv = this.lvl, spb = this.spb();
    const hum = () => Math.max(-t, (r() - 0.5) * 0.016);
    const ph = this.phrase;
    if (ph && ph.notes.length) {
      const k = this.step - ph.start, j = ph.motif.pos.indexOf(k);
      if (j >= 0) {
        let idx = ph.base;
        for (let q = 0; q <= j; q++) idx += ph.motif.del[q];
        idx = reflect(idx, ph.notes.length);
        let m = ph.notes[idx];
        if ((k & 3) === 0 && !this.isChordTone(m)) {
          const up = ph.notes[Math.min(idx + 1, ph.notes.length - 1)], dn = ph.notes[Math.max(idx - 1, 0)];
          if (this.isChordTone(up)) m = up; else if (this.isChordTone(dn)) m = dn;
        }
        const len = ((ph.motif.pos[j + 1] ?? 16) - k) * spb;
        out.push({ t: t + hum(), i: 'pluck', m, v: lv * (0.75 + 0.25 * r()) * ((k & 3) === 0 ? 1 : 0.85), d: clamp(len * 1.6 + 0.5, 0.7, 3), b: S.melBright || 4, pan: rr(r, -0.25, 0.25) });
      }
    }
    if (sec.arp && r() < sec.arp) {
      const vs = voicing(this.root, this.chordPcs, S.rng.arp);
      const seq = vs.concat(vs.slice(1, -1).reverse());
      const m = seq[this.step % seq.length];
      if (m !== undefined) out.push({ t: t + hum(), i: 'pluck', m, v: lv * 0.5 * (s8 & 1 ? 0.8 : 1), d: 1.1, b: 3, pan: rr(r, -0.4, 0.4) });
    }
    if (sec.bell && r() < sec.bell) out.push({ t: t + hum(), i: 'bell', m: pick(r, scaleNotes(this.root, S.mel, S.rng.bell)), v: lv * rr(r, 0.5, 1), d: 3, pan: rr(r, -0.6, 0.6) });
    if (sec.pulse) {
      const acc = PULSE_ACC[s8];
      if (r() < sec.pulse * (0.55 + 0.45 * acc)) {
        const rm = noteIn(this.root + this.chordPcs[0], S.rng.pulse);
        const m = s8 === 6 && r() < 0.3 ? rm + 7 : s8 === 3 && r() < 0.2 ? rm + 12 : rm;
        out.push({ t: t + hum() * 0.5, i: 'pulse', m, v: lv * acc });
      }
    }
    if (sec.heart && s8 === 0 && r() < sec.heart) out.push({ t, i: 'heart', m: 0, v: lv });
    if (sec.tension && s8 === 0 && r() < sec.tension * 0.2) out.push({ t, i: 'string', m: noteIn(this.root + this.chordPcs[0] + 1, S.rng.high), v: lv * 0.35, d: 8 * spb * 1.5, pan: rr(r, -0.5, 0.5) });
  }
}

// ---------------------------------------------------------------- instruments: (v, event, wetInput) => endTime
function fin(v, node, e, wet, send, end) {
  let o = node;
  if (e.pan) { const p = pan(v, e.pan); if (p) { node.connect(p); o = p; } }
  o.connect(v.out);
  if (wet && send > 0) { const s = amp(v, send); o.connect(s); s.connect(wet); }
  return end;
}
export const INSTR = {
  pluck(v, e, wet) {
    const f = mtof(e.m), t = v.t, d = clamp(e.d || 1.2, 0.5, 3.2), end = t + d + 0.03;
    const o1 = osc(v, 'triangle', f, t, end), o2 = osc(v, 'sine', f * 2, t, end);
    o2.detune.value = 5;
    const g2 = amp(v, 0.16); o2.connect(g2);
    const c0 = Math.min(f * (e.b || 4), 4200), lp = biq(v, 'lowpass', c0, 0.7);
    lp.frequency.setValueAtTime(c0, t); lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.1, 160), t + 0.7);
    const env = amp(v, 0); perc(env.gain, t, 0.12 * e.v, 0.006, d);
    o1.connect(lp); g2.connect(lp); lp.connect(env);
    return fin(v, env, e, wet, 0.35, end);
  },
  pad(v, e, wet) {
    const f = mtof(e.m), t = v.t, dur = Math.max(e.d || 4, 2.5), A = Math.min(2.2, dur * 0.4), Rl = 2.4, end = t + dur + Rl + 0.02;
    const o1 = osc(v, 'sawtooth', f, t, end), o2 = osc(v, 'triangle', f, t, end);
    o1.detune.value = -6; o2.detune.value = 6;
    const g1 = amp(v, 0.55); o1.connect(g1);
    const cMax = Math.min(f * 3, 1400), c0 = Math.max(Math.min(f * 1.3, cMax), 120), lp = biq(v, 'lowpass', c0, 0.4);
    lp.frequency.setValueAtTime(c0, t); lp.frequency.linearRampToValueAtTime(cMax, t + A + 0.4);
    lp.frequency.setValueAtTime(cMax, t + dur); lp.frequency.linearRampToValueAtTime(c0, t + dur + Rl);
    const env = amp(v, 0); asr(env.gain, t, 0.035 * e.v, A, dur - A, Rl);
    g1.connect(lp); o2.connect(lp); lp.connect(env);
    return fin(v, env, e, wet, 0.45, end);
  },
  bass(v, e, wet) {
    const f = mtof(e.m), t = v.t, d = clamp(e.d || 1.5, 0.8, 3.5), end = t + d + 0.03;
    const o1 = osc(v, 'sine', f, t, end), o2 = osc(v, 'triangle', f, t, end), g2 = amp(v, 0.5), lp = biq(v, 'lowpass', 420, 0.6);
    o2.connect(g2); g2.connect(lp); o1.connect(lp);
    const env = amp(v, 0); perc(env.gain, t, 0.13 * e.v, 0.012, d);
    lp.connect(env);
    return fin(v, env, e, wet, 0.12, end);
  },
  bell(v, e, wet) {
    const g = amp(v, 1);
    const end = fmBell(v, { f: mtof(e.m), peak: 0.05 * e.v, d: e.d || 3, ratio: 3.5, index: 0.8, lp: 3000, idxD: 0.6, out: g });
    return fin(v, g, e, wet, 0.7, end);
  },
  drone(v, e, wet) {
    const f = mtof(e.m), t = v.t, dur = Math.max(e.d || 8, 6), A = 3, Rl = 3.5, end = t + dur + Rl + 0.02;
    const o1 = osc(v, 'sine', f, t, end), o2 = osc(v, 'triangle', f * 2, t, end), o3 = osc(v, 'sine', f * 3, t, end);
    o2.detune.value = 4; o3.detune.value = -3;
    const g2 = amp(v, 0.3), g3 = amp(v, 0.1), lp = biq(v, 'lowpass', 320, 0.5);
    lp.frequency.setValueAtTime(320, t); lp.frequency.linearRampToValueAtTime(650, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(320, end);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); o3.connect(g3); g3.connect(lp);
    const env = amp(v, 0); asr(env.gain, t, 0.065 * e.v, A, dur - A, Rl);
    lp.connect(env);
    return fin(v, env, e, wet, 0.3, end);
  },
  string(v, e, wet) {
    const f = mtof(e.m), t = v.t, dur = Math.max(e.d || 3, 1.5), A = Math.min(1.1, dur * 0.4), Rl = 1.5, end = t + dur + Rl + 0.02;
    const o1 = osc(v, 'sawtooth', f, t, end), o2 = osc(v, 'sawtooth', f, t, end);
    o1.detune.value = -9; o2.detune.value = 9;
    const vib = osc(v, 'sine', rr(v.r, 4.5, 5.5), t, end), vg = amp(v, 7); vib.connect(vg); vg.connect(o1.detune); vg.connect(o2.detune);
    const lp = biq(v, 'lowpass', Math.min(f * 3, 1000), 0.6);
    const env = amp(v, 0); asr(env.gain, t, 0.035 * e.v, A, dur - A, Rl);
    o1.connect(lp); o2.connect(lp); lp.connect(env);
    return fin(v, env, e, wet, 0.4, end);
  },
  pulse(v, e, wet) {
    const f = mtof(e.m), t = v.t, end = t + 0.36;
    const o = osc(v, 'triangle', f, t, end), lp = biq(v, 'lowpass', 1000, 1);
    lp.frequency.setValueAtTime(1000, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.12);
    const env = amp(v, 0); perc(env.gain, t, 0.11 * e.v, 0.004, 0.3);
    o.connect(lp); lp.connect(env);
    return fin(v, env, e, wet, 0.15, end);
  },
  heart(v, e, wet) {
    const g = amp(v, 1); let end = v.t;
    for (const [k, s] of [[0, 1], [0.26, 0.7]]) {
      end = Math.max(end,
        tone(v, { f: 60, f2: 44, g: 0.09, at: k, peak: 0.22 * e.v * s, a: 0.006, d: 0.22, out: g }),
        tone(v, { f: 118, f2: 90, g: 0.07, at: k, peak: 0.06 * e.v * s, a: 0.006, d: 0.12, out: g }));
    }
    return fin(v, g, e, wet, 0.08, end);
  },
};
export function renderEvent(ctx, out, wet, when, e, rnd, nodes) {
  const v = voice(ctx, out, when, { rnd, nodes });
  return (INSTR[e.i] || INSTR.pluck)(v, e, wet);
}

/** One running mood: owns its composer, output gains (for crossfades) and its live notes. */
export class MoodPlayer {
  constructor(ctx, bus, mood, seed, t0, fadeIn) {
    this.ctx = ctx; this.mood = mood;
    this.comp = new Composer(mood, seed);
    this.rnd = mulberry32(((seed >>> 0) ^ 0x9e3779b9) >>> 0);
    this.out = ctx.createGain(); this.wet = ctx.createGain();
    this.out.connect(bus.in); this.wet.connect(bus.wet);
    const lvl = MOOD_LEVEL[mood] ?? 1;
    for (const g of [this.out, this.wet]) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(lvl, t0 + Math.max(0.05, fadeIn)); }
    this.t0 = t0; this.stopping = false; this.doneAt = Infinity; this.notes = 0; this.live = [];
  }
  schedule(now, until) {
    if (this.stopping) return;
    const c = this.comp;
    if (this.t0 + c.t < now) this.t0 = now - c.t + 0.05; // after a stall continue the piece instead of bursting
    const evs = [];
    while (this.t0 + c.t < until) c.next(evs);
    for (const e of evs) {
      const nodes = [];
      const end = renderEvent(this.ctx, this.out, this.wet, Math.max(this.t0 + e.t, now + 0.005), e, this.rnd, nodes);
      this.live.push({ end, nodes });
      this.notes++;
    }
  }
  sweep(now) {
    if (!this.live.length) return;
    const keep = [];
    for (const n of this.live) { if (n.end + 0.05 < now) killNodes(n.nodes, now); else keep.push(n); }
    this.live = keep;
  }
  fadeOut(now, dur) {
    this.stopping = true;
    fadeParam(this.out.gain, 0, now, dur); fadeParam(this.wet.gain, 0, now, dur);
    this.doneAt = now + dur + 0.1;
  }
  dispose(now) {
    for (const n of this.live) killNodes(n.nodes, now);
    this.live = [];
    try { this.out.disconnect(); this.wet.disconnect(); } catch (e) { /* ignore */ }
  }
}
/** Stop (if still scheduled) and disconnect a finished/abandoned sound's nodes. */
export function killNodes(nodes, now) {
  for (const n of nodes) {
    if (n.stop && now !== undefined) { try { n.stop(now); } catch (e) { /* not started / already stopped */ } }
    try { n.disconnect(); } catch (e) { /* ignore */ }
  }
}
