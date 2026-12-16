// Melimos audio — ambience (weather beds + time-of-day wildlife) and continuous loops (fire, machines,
// rover, rain_roof). Beds are wide stereo (two decorrelated noise copies), created lazily and freed again
// after being silent for a while. Discrete events (droplets live in pre-rendered textures; birds, crickets,
// owls, gusts, thunder, drips are scheduled ahead on the AudioContext clock by schedule(now, until)).
import { voice, osc, amp, biq, pan, src, stereoSrc, perc, asr, tone, noiseHit, rampParam, rr, pick, clamp } from './audio_core.js';
import { synth } from './audio_sfx.js';
import { killNodes } from './audio_music.js';

export const WEATHERS = ['clear', 'rain', 'storm', 'snow', 'dust', 'fog'];
const s01 = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
/** Bird activity by hour: dawn chorus, quieter midday, small evening bump, none at night. */
export function birdActivity(h) {
  h = ((h % 24) + 24) % 24;
  return s01(4.5, 6, h) * (1 - s01(19, 20.5, h)) * (1 - 0.5 * s01(8, 10.5, h) + 0.25 * s01(16, 18, h));
}
/** Cricket activity by hour: evening to pre-dawn. */
export function cricketActivity(h) {
  h = ((h % 24) + 24) % 24;
  return h >= 12 ? s01(19, 21, h) : 1 - s01(4, 5.5, h);
}
const BIRD_W = { clear: () => 1, fog: () => 0.5, rain: (I) => 0.3 * (1 - I), storm: () => 0, snow: (I) => 0.3 * (1 - I), dust: (I) => 0.2 * (1 - I) };
const CRICKET_W = { clear: () => 1, fog: () => 0.6, rain: (I) => 0.3 * (1 - I), storm: () => 0, snow: () => 0, dust: (I) => 0.3 * (1 - I) };
// wind character per weather: [centre Hz, Q, gust depth]
const WIND = { clear: [400, 1, 0.3], rain: [500, 0.9, 0.3], storm: [450, 0.8, 0.55], snow: [700, 3.2, 0.45], dust: [1000, 1.3, 0.5], fog: [300, 1, 0.2] };
// calibration gain per layer (tools/audiotest.mjs)
export const LAYER_GAIN = { hiss: 0.16, rumble: 0.13, drops: 0.17, dropsH: 0.15, wind: 0.34, grit: 0.07, air: 0.11 };
const LAYER_WET = { hiss: 0.1, rumble: 0.05, drops: 0.15, dropsH: 0.12, wind: 0.12, grit: 0.08, air: 0.05 };

export class Ambience {
  constructor(ctx, bus, trash, rnd = Math.random) {
    this.ctx = ctx; this.bus = bus; this.trash = trash; this.r = rnd;
    this.kind = 'clear'; this.I = 0; this.hour = 12; this.indoor = 0;
    this.L = {}; this.nx = {};
    this.crickets = [0, 1, 2].map(() => ({ f: rr(rnd, 3000, 3700), pan: rr(rnd, -0.7, 0.7), per: rr(rnd, 0.45, 0.8), pulses: 3 + ((rnd() * 2) | 0), amp: rr(rnd, 0.6, 1) }));
  }
  setWeather(kind, I, now) {
    if (kind === this.kind && Math.abs(I - this.I) < 0.01) return;
    this.kind = kind; this.I = I; this.apply(now);
  }
  setHour(h) { this.hour = h; }
  setIndoor(x, now) { if (Math.abs(x - this.indoor) < 0.01) return; this.indoor = x; this.apply(now); }
  targets() {
    const I = this.I, T = { hiss: 0, rumble: 0, drops: 0, dropsH: 0, wind: 0, grit: 0, air: 0 };
    switch (this.kind) {
      case 'rain': T.hiss = 0.3 + 0.7 * I; T.rumble = 0.15 + 0.5 * I; T.drops = 0.4 + 0.6 * I; T.dropsH = I * I; T.wind = 0.15 * I; T.air = 0.1; break;
      case 'storm': T.hiss = 0.6 + 0.2 * I; T.rumble = 0.5 + 0.3 * I; T.drops = 0.6; T.dropsH = 0.55 + 0.25 * I; T.wind = 0.45 + 0.35 * I; break;
      case 'snow': T.wind = 0.35 + 0.65 * I; T.air = 0.3; break;
      case 'dust': T.wind = 0.45 + 0.55 * I; T.grit = 0.3 + 0.7 * I; T.air = 0.2; break;
      case 'fog': T.air = 0.55 + 0.45 * I; T.wind = 0.08; break;
      default: T.air = 0.35;
    }
    const o = 1 - 0.75 * this.indoor;
    for (const k in T) T[k] *= o;
    return T;
  }
  apply(now, tau = 1.4) {
    const T = this.targets();
    for (const name in T) {
      let L = this.L[name];
      const tgt = T[name] * LAYER_GAIN[name];
      if (tgt > 1e-4 && !L) L = this.L[name] = this.build(name, now);
      if (!L) continue;
      L.target = tgt;
      if (tgt > 1e-4) L.quietSince = Infinity; else if (L.quietSince === Infinity) L.quietSince = now;
      rampParam(L.level.gain, tgt, now, tau);
    }
    const w = this.L.wind;
    if (w) rampParam(w.bp.Q, (WIND[this.kind] || WIND.clear)[1], now, 2);
    if (this.bus.lp) {
      let cut = 16000;
      if (this.kind === 'fog') cut = 2400 - 1400 * this.I;
      if (this.indoor > 0) cut = Math.min(cut, 16000 - 15000 * this.indoor);
      rampParam(this.bus.lp.frequency, Math.max(600, cut), now, tau);
    }
  }
  build(name, now) {
    const nodes = [], v = voice(this.ctx, null, now, { rnd: this.r, nodes });
    const level = amp(v, 0);
    level.connect(this.bus.in);
    const send = amp(v, LAYER_WET[name] || 0.1); level.connect(send); send.connect(this.bus.wet);
    const L = { name, nodes, level, target: 0, quietSince: Infinity };
    const chain = (s, ...fs) => { let x = s; for (const [ty, f, q] of fs) { const b = biq(v, ty, f, q); x.connect(b); x = b; } return x; };
    let x;
    switch (name) {
      case 'hiss': x = chain(stereoSrc(v, 'pink', now).out, ['highpass', 450, 0.5], ['lowpass', 3600, 0.5]); break;
      case 'rumble': x = chain(stereoSrc(v, 'brown', now).out, ['lowpass', 420, 0.6]); break;
      case 'drops': x = chain(stereoSrc(v, 'drops_light', now, [0.97, 1.03]).out, ['highpass', 600, 0.5], ['lowpass', 5000, 0.5]); break;
      case 'dropsH': x = chain(stereoSrc(v, 'drops_heavy', now, [0.98, 1.02]).out, ['highpass', 500, 0.5], ['lowpass', 4500, 0.5]); break;
      case 'grit': x = chain(stereoSrc(v, 'grit', now, [1, 0.93]).out, ['bandpass', 2600, 0.8], ['lowpass', 4500, 0.5]); break;
      case 'air': { x = chain(stereoSrc(v, 'brown', now, [1, 0.97]).out, ['lowpass', 300, 0.5]); const g = amp(v, 1); x.connect(g); x = g; L.gust = g; break; }
      case 'wind': {
        const [c, q] = WIND[this.kind] || WIND.clear;
        const s = stereoSrc(v, 'pink', now, [1, 0.96]).out;
        L.bp = biq(v, 'bandpass', c, q); s.connect(L.bp);
        L.gust = amp(v, 1); L.bp.connect(L.gust); x = L.gust;
        break;
      }
      default: x = null;
    }
    if (x) x.connect(level);
    return L;
  }
  schedule(now, until) {
    const r = this.r, nx = this.nx;
    const sync = (k, lo, hi) => { if (nx[k] === undefined || nx[k] < now - 0.5) nx[k] = now + rr(r, lo, hi); };
    // layers: free the ones that have been silent for a while
    for (const k in this.L) { const L = this.L[k]; if (now - L.quietSince > 8) { killNodes(L.nodes, now); delete this.L[k]; } }
    // gusts / slow breeze movement
    const w = WIND[this.kind] || WIND.clear;
    if (this.L.wind) {
      sync('gust', 0.2, 1);
      while (nx.gust < until) {
        this.L.wind.bp.frequency.setTargetAtTime(w[0] * rr(r, 0.7, 1.45), nx.gust, rr(r, 0.4, 1.2));
        this.L.wind.gust.gain.setTargetAtTime(Math.max(0.15, 1 + w[2] * rr(r, -0.75, 1)), nx.gust, rr(r, 0.3, 1));
        nx.gust += rr(r, 0.5, 1.8);
      }
    }
    if (this.L.air) {
      sync('breeze', 0.5, 2);
      while (nx.breeze < until) { this.L.air.gust.gain.setTargetAtTime(rr(r, 0.55, 1.3), nx.breeze, rr(r, 0.8, 2)); nx.breeze += rr(r, 1.5, 4); }
    }
    const out = 1 - 0.85 * this.indoor;
    // birds (day)
    const bird = birdActivity(this.hour) * (BIRD_W[this.kind] || BIRD_W.clear)(this.I) * out;
    sync('bird', 0.3, 3);
    while (nx.bird < until) { if (bird > 0.02 && r() < bird) this.birdSong(nx.bird, bird); nx.bird += rr(r, 1.2, 4.5); }
    // crickets (night): each cricket chirps in bouts
    const cr = cricketActivity(this.hour) * (CRICKET_W[this.kind] || CRICKET_W.clear)(this.I) * out;
    this.crickets.forEach((c, i) => {
      const k = 'cr' + i; sync(k, 0.2, 3);
      while (nx[k] < until) nx[k] = cr > 0.03 && r() < 0.35 + 0.65 * cr ? this.cricketBout(nx[k], c, cr) + rr(r, 0.8, 5) : nx[k] + rr(r, 2, 6);
    });
    // owl (rare, night, calm weather)
    sync('owl', 20, 60);
    while (nx.owl < until) { if (cr > 0.3 && this.kind !== 'storm' && r() < 0.5) this.owl(nx.owl, cr); nx.owl += rr(r, 35, 100); }
    // thunder (storm)
    sync('thunder', 4, 12);
    while (nx.thunder < until) { if (this.kind === 'storm') this.thunder(nx.thunder); nx.thunder += rr(r, 9, 28) / (0.5 + this.I); }
    // drips (fog, light rain)
    const dripRate = this.kind === 'fog' ? 0.6 : this.kind === 'rain' ? 0.25 * (1 - this.I) : 0;
    sync('drip', 0.5, 3);
    while (nx.drip < until) { if (dripRate > 0 && r() < dripRate) this.drip(nx.drip); nx.drip += rr(r, 0.6, 2.5); }
  }
  emit(t, build, panV, wet) {
    const nodes = [], v = voice(this.ctx, null, t, { rnd: this.r, nodes });
    const p = pan(v, panV);
    const head = amp(v, 1);
    if (p) { head.connect(p); p.connect(this.bus.in); } else head.connect(this.bus.in);
    const s = amp(v, wet); (p || head).connect(s); s.connect(this.bus.wet);
    v.out = head;
    const end = build(v);
    this.trash(end, nodes);
    return end;
  }
  birdSong(t, level) {
    const r = this.r, sp = (r() * 3) | 0, pk = 0.035 * level * rr(r, 0.5, 1), ch = [];
    let tt = 0;
    const chirp = (f0, f1, dur, a = pk) => { ch.push([tt, f0, f1, dur, a]); tt += dur; };
    if (sp === 0) { const f = rr(r, 2100, 2600); for (let i = 0, n = 1 + ((r() * 2) | 0); i < n; i++) { chirp(f, f * 1.06, 0.13); tt += 0.07; chirp(f * 0.82, f * 0.78, 0.2); tt += rr(r, 0.3, 0.5); } }
    else if (sp === 1) { const n = 5 + ((r() * 5) | 0), f = rr(r, 2500, 3000); for (let i = 0; i < n; i++) { chirp(f, f * 0.78, 0.045, pk * (0.55 + 0.45 * Math.sin(Math.PI * (i + 0.5) / n))); tt += 0.035; } }
    else { const n = 4 + ((r() * 4) | 0), b = rr(r, 1900, 2500); for (let i = 0; i < n; i++) { chirp(b * rr(r, 0.9, 1.15), b * rr(r, 0.85, 1.2), rr(r, 0.06, 0.11)); tt += rr(r, 0.01, 0.05); } }
    this.emit(t, (v) => {
      const end = t + tt + 0.05, o = osc(v, 'sine', ch[0][1], t, end), g = amp(v, 0), lp = biq(v, 'lowpass', 4200, 0.5);
      g.gain.setValueAtTime(0, t);
      for (const [c0, f0, f1, d, a] of ch) {
        const s = t + c0;
        o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + d);
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(a, s + Math.min(0.012, d * 0.3)); g.gain.linearRampToValueAtTime(a * 0.7, s + d * 0.7); g.gain.linearRampToValueAtTime(0, s + d);
      }
      o.connect(lp); lp.connect(g); g.connect(v.out);
      return end;
    }, rr(r, -0.7, 0.7), 0.4);
  }
  cricketBout(t, c, level) {
    const r = this.r, n = 6 + ((r() * 9) | 0), pk = 0.012 * level * c.amp;
    let end = t;
    this.emit(t, (v) => {
      const times = []; let tc = t;
      for (let i = 0; i < n; i++) { times.push(tc); tc += c.per * rr(r, 0.95, 1.05); }
      end = tc + 0.15;
      const o = osc(v, 'sine', c.f, t, end), g = amp(v, 0);
      g.gain.setValueAtTime(0, t);
      for (const t0 of times) for (let p = 0; p < c.pulses; p++) {
        const s = t0 + p * 0.03;
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(pk, s + 0.006); g.gain.linearRampToValueAtTime(pk * 0.6, s + 0.013); g.gain.linearRampToValueAtTime(0, s + 0.02);
      }
      o.connect(g); g.connect(v.out);
      return end;
    }, c.pan, 0.2);
    return end;
  }
  owl(t, level) {
    const r = this.r, f = rr(r, 360, 410), pk = 0.05 * level;
    this.emit(t, (v) => {
      let e = t;
      for (const [k, d] of [[0, 0.32], [0.55, 0.16], [0.82, 0.34]]) e = Math.max(e, tone(v, { f, f2: f * 0.94, g: d, at: k, peak: pk, a: 0.05, hold: d * 0.4, d: d * 0.6 }));
      return e;
    }, rr(r, -0.8, 0.8), 0.5);
  }
  thunder(t) {
    const r = this.r;
    this.emit(t, (v) => {
      const lp = biq(v, 'lowpass', rr(r, 500, 1100), 0.5); lp.connect(v.out);
      return synth('thunder', this.ctx, lp, t, { vol: rr(r, 0.45, 0.9) * (0.6 + 0.4 * this.I), rnd: r, nodes: v.nodes });
    }, rr(r, -0.6, 0.6), 0.5);
  }
  drip(t) {
    const r = this.r;
    this.emit(t, (v) => tone(v, { f: rr(r, 1000, 1500), f2: 700, g: 0.03, peak: 0.018, a: 0.002, d: 0.06 }), rr(r, -0.8, 0.8), 0.3);
  }
  dispose(now) { for (const k in this.L) killNodes(this.L[k].nodes, now); this.L = {}; }
}

// ---------------------------------------------------------------- continuous loops
export const LOOP_NAMES = ['fire', 'machines', 'rover', 'rain_roof'];
export const LOOP_GAIN = { fire: 0.31, machines: 0.18, rover: 0.32, rain_roof: 0.33 };

export class Loop {
  /** bus: { in|direct, wet } of the category the loop plays on. */
  constructor(name, ctx, bus, trash, rnd = Math.random, now = ctx.currentTime) {
    this.name = name; this.ctx = ctx; this.trash = trash; this.r = rnd;
    this.nodes = []; this.vol = 0; this.rate = 0.5; this.rain = 1; this.nx = {}; this.stopped = false;
    const v = (this.v = voice(ctx, null, now, { rnd, nodes: this.nodes }));
    this.out = amp(v, 0);
    this.out.connect(bus.direct || bus.in);
    const send = amp(v, name === 'rover' ? 0.06 : 0.1); this.out.connect(send); send.connect(bus.wet);
    v.out = this.out;
    this.build(now);
  }
  build(now) {
    const v = this.v, out = this.out;
    if (this.name === 'fire') {
      const roar = stereoSrc(v, 'brown', now, [1, 0.95]).out, lp = biq(v, 'lowpass', 520, 0.6);
      this.flutter = amp(v, 0.5); roar.connect(lp); lp.connect(this.flutter); this.flutter.connect(out);
      const cr = stereoSrc(v, 'crackle', now, [1, 0.87]).out, hp = biq(v, 'highpass', 350, 0.5), lp2 = biq(v, 'lowpass', 5000, 0.5), cg = amp(v, 0.55);
      cr.connect(hp); hp.connect(lp2); lp2.connect(cg); cg.connect(out);
    } else if (this.name === 'machines') {
      const hum = amp(v, 0.22), lp = biq(v, 'lowpass', 420, 0.6);
      for (const [ty, f, g] of [['triangle', 73.42, 1], ['triangle', 73.42 * 1.0123, 0.8], ['sine', 110, 0.5]]) { const o = osc(v, ty, f, now); const og = amp(v, g); o.connect(og); og.connect(lp); }
      lp.connect(hum); hum.connect(out);
      const wh = stereoSrc(v, 'pink', now).out, bp = biq(v, 'bandpass', 650, 3), wg = amp(v, 0.5);
      const lfo = osc(v, 'sine', 5.3, now), lg = amp(v, 0.25); lfo.connect(lg); lg.connect(wg.gain);
      wh.connect(bp); bp.connect(wg); wg.connect(out);
    } else if (this.name === 'rover') {
      this.eng = osc(v, 'sawtooth', 50, now); this.sub = osc(v, 'sine', 50, now);
      this.elp = biq(v, 'lowpass', 500, 2.5);
      this.am = amp(v, 0.6); this.lfo = osc(v, 'sine', 16, now); const lg = amp(v, 0.4); this.lfo.connect(lg); lg.connect(this.am.gain);
      const sg = amp(v, 0.5);
      this.eng.connect(this.elp); this.elp.connect(this.am); this.sub.connect(sg); sg.connect(this.am);
      const rn = stereoSrc(v, 'brown', now).out, rlp = biq(v, 'lowpass', 300, 0.5), rg = amp(v, 0.35); rn.connect(rlp); rlp.connect(rg); rg.connect(out);
      const eg = amp(v, 0.35); this.am.connect(eg); eg.connect(out);
      this.setRate(this.rate, now, true);
    } else if (this.name === 'rain_roof') {
      const m = stereoSrc(v, 'pink', now).out, lp = biq(v, 'lowpass', 650, 0.5), mg = amp(v, 0.5);
      const pt = stereoSrc(v, 'roof', now, [1, 0.94]).out, lp2 = biq(v, 'lowpass', 2400, 0.5), pg = amp(v, 0.45);
      this.rainG = amp(v, 0);
      m.connect(lp); lp.connect(mg); mg.connect(this.rainG); pt.connect(lp2); lp2.connect(pg); pg.connect(this.rainG); this.rainG.connect(out);
      this.setRain(this.rain, now);
    }
  }
  setVol(x, now, force) {
    x = clamp(x, 0, 1);
    if (!force && Math.abs(x - this.vol) < 0.004) return;
    this.vol = x;
    rampParam(this.out.gain, x * LOOP_GAIN[this.name], now, 0.15);
  }
  setRate(x, now, force) {
    x = clamp(x, 0, 1);
    if (!this.eng || (!force && Math.abs(x - this.rate) < 0.01)) return;
    this.rate = x;
    rampParam(this.eng.frequency, 34 + 30 * x, now, 0.15); rampParam(this.sub.frequency, 34 + 30 * x, now, 0.15);
    rampParam(this.elp.frequency, 260 + 520 * x, now, 0.15); rampParam(this.lfo.frequency, 9 + 15 * x, now, 0.15);
  }
  setRain(x, now) { this.rain = x; if (this.rainG) rampParam(this.rainG.gain, x, now, 1.2); }
  schedule(now, until) {
    if (this.stopped) return;
    const r = this.r, nx = this.nx;
    const sync = (k, lo, hi) => { if (nx[k] === undefined || nx[k] < now - 0.5) nx[k] = now + rr(r, lo, hi); };
    if (this.name === 'fire') {
      sync('fl', 0.05, 0.2);
      while (nx.fl < until) { this.flutter.gain.setTargetAtTime(rr(r, 0.32, 0.6), nx.fl, rr(r, 0.05, 0.15)); nx.fl += rr(r, 0.12, 0.4); }
      sync('pop', 1, 4);
      while (nx.pop < until) { this.event(nx.pop, (v) => Math.max(noiseHit(v, { type: 'lowpass', f: 900, q: 0.7, peak: rr(r, 0.08, 0.16), a: 0.002, d: 0.05 }), tone(v, { f: 170, f2: 90, g: 0.04, peak: rr(r, 0.06, 0.12), a: 0.002, d: 0.06 }))); nx.pop += rr(r, 1.5, 5); }
    } else if (this.name === 'machines') {
      sync('cl', 0.2, 1);
      while (nx.cl < until) { this.event(nx.cl, (v) => Math.max(tone(v, { f: 170, f2: 95, g: 0.04, peak: 0.12, a: 0.002, d: 0.07 }), noiseHit(v, { f: 1300, q: 2, peak: 0.05, a: 0.0015, d: 0.02, lp: 3500 }))); nx.cl += rr(r, 0.85, 1.4); }
    }
  }
  event(t, build) {
    const nodes = [], v = voice(this.ctx, this.out, t, { rnd: this.r, nodes });
    this.trash(build(v), nodes);
  }
  stop(now) {
    this.stopped = true;
    rampParam(this.out.gain, 0, now, 0.12);
    this.trash(now + 0.8, this.nodes);
  }
}
