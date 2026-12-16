// Browser side of tools/audiotest.mjs: offline renders + measurements + live-path test. Exposes window.AT.
import { Audio, SOUND_NAMES, audioDebug } from '../src/engine/audio.js';
import { createMixer, CHAIN_TRIM_DB, dbg } from '../src/engine/audio_core.js';
import { synth, sfxWet, SFX_LEVEL } from '../src/engine/audio_sfx.js';
import { MoodPlayer } from '../src/engine/audio_music.js';
import { Ambience, Loop } from '../src/engine/audio_amb.js';
import { mulberry32 } from '../src/util/rng.js';

const SR = 44100;
function offline(sec) {
  const oc = new OfflineAudioContext(2, Math.ceil(sec * SR), SR);
  const mix = createMixer(oc, oc.destination);
  mix.master.gain.value = dbg(CHAIN_TRIM_DB); // master volume 1
  return { oc, mix };
}
const trash = () => {};

// ------------------------------------------------------------------ analysis
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], xr = re[i + k + len / 2], xi = im[i + k + len / 2];
        const vr = xr * cr - xi * ci, vi = xr * ci + xi * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
function mono(buf) { const a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a, m = new Float32Array(a.length); for (let i = 0; i < a.length; i++) m[i] = (a[i] + b[i]) * 0.5; return m; }
function analyze(buf, from = 0) {
  const chs = [...Array(buf.numberOfChannels)].map((_, c) => buf.getChannelData(c));
  let peak = 0, nan = 0, sum = 0, sq = 0, n = 0, last = 0;
  const s0 = Math.floor(from * SR);
  for (const d of chs) for (let i = 0; i < d.length; i++) { const x = d[i]; if (!Number.isFinite(x)) { nan++; continue; } const ax = Math.abs(x); if (ax > peak) peak = ax; }
  for (const d of chs) for (let i = s0; i < d.length; i++) { const x = d[i]; if (!Number.isFinite(x)) continue; sum += x; sq += x * x; n++; if (Math.abs(x) > peak * 0.001) last = Math.max(last, i); }
  // spectrum (energy-weighted over frames of the analysed region)
  const m = mono(buf), N = 2048, spec = new Float64Array(N / 2);
  for (let off = s0; off + N <= m.length; off += N) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = m[off + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    fft(re, im);
    for (let k = 0; k < N / 2; k++) spec[k] += re[k] * re[k] + im[k] * im[k];
  }
  let tot = 0, cen = 0, hf6 = 0, hf10 = 0;
  for (let k = 1; k < N / 2; k++) { const f = k * SR / N; tot += spec[k]; cen += f * spec[k]; if (f > 6000) hf6 += spec[k]; if (f > 10000) hf10 += spec[k]; }
  // onset click check: largest single-sample jump relative to peak within the first 3 ms after onset
  let on = m.findIndex((x) => Math.abs(x) > peak * 0.01), jump = 0;
  if (on >= 0) for (let i = Math.max(1, on - 5); i < Math.min(m.length, on + 132); i++) jump = Math.max(jump, Math.abs(m[i] - m[i - 1]));
  const rms = Math.sqrt(sq / Math.max(1, n));
  return { peak, peakDb: 20 * Math.log10(peak || 1e-9), rmsDb: 20 * Math.log10(rms || 1e-9), nan, dc: sum / Math.max(1, n), dur: last / SR, centroid: tot ? cen / tot : 0, hf6: tot ? hf6 / tot : 0, hf10: tot ? hf10 / tot : 0, onsetJump: peak ? jump / peak : 0 };
}

// ------------------------------------------------------------------ renders
async function renderSfx(name, seed = 1, dry = false) {
  const { oc, mix } = offline(name === 'thunder' ? 6 : 4);
  const rnd = mulberry32(seed), vg = oc.createGain();
  if (dry) vg.connect(oc.destination);
  else { vg.connect(mix.sfx.in); const s = oc.createGain(); s.gain.value = sfxWet(name); vg.connect(s); s.connect(mix.sfx.wet); }
  synth(name, oc, vg, 0.05, { rnd });
  return oc.startRendering();
}
async function renderMood(mood, sec, seed = 7) {
  const { oc, mix } = offline(sec);
  const p = new MoodPlayer(oc, mix.music, mood, seed, 0.05, 2);
  p.schedule(0, sec);
  const t0 = performance.now(), buf = await oc.startRendering();
  return { buf, ms: performance.now() - t0, notes: p.notes };
}
async function renderWeather(kind, I, hour, sec, seed = 3) {
  const { oc, mix } = offline(sec);
  const a = new Ambience(oc, mix.amb, trash, mulberry32(seed));
  a.setHour(hour); a.kind = ''; a.setWeather(kind, I, 0); a.schedule(0, sec);
  return oc.startRendering();
}
async function renderLoop(name, sec) {
  const { oc, mix } = offline(sec);
  const l = new Loop(name, oc, name === 'rover' ? mix.sfx : mix.amb, trash, mulberry32(5), 0);
  l.setVol(1, 0, true); if (name === 'rain_roof') l.setRain(1, 0);
  l.schedule(0, sec);
  return oc.startRendering();
}
async function renderMix(sec) { // CPU proxy: day music + storm + fire + machines + 20 sfx, timed
  const { oc, mix } = offline(sec), r = mulberry32(9);
  new MoodPlayer(oc, mix.music, 'day', 3, 0.05, 2).schedule(0, sec);
  const a = new Ambience(oc, mix.amb, trash, r); a.setHour(13); a.kind = ''; a.setWeather('storm', 1, 0); a.schedule(0, sec);
  for (const n of ['fire', 'machines']) { const l = new Loop(n, oc, mix.amb, trash, r, 0); l.setVol(1, 0, true); l.schedule(0, sec); }
  for (let i = 0; i < 20; i++) synth(SOUND_NAMES[(i * 7) % SOUND_NAMES.length], oc, mix.sfx.in, 0.5 + i * (sec - 2) / 20, { rnd: r });
  const t0 = performance.now(); const buf = await oc.startRendering();
  return { ms: performance.now() - t0, sec, a: analyze(buf, 2) };
}

// ------------------------------------------------------------------ plots + wav
function plot(list, W = 900, H = 120) { // list: [{label, buf}] -> waveform (top) + spectrogram 0..11 kHz (bottom)
  const c = document.createElement('canvas'); c.width = W; c.height = list.length * (H * 2 + 16); document.body.appendChild(c);
  const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
  list.forEach(({ label, buf }, k) => {
    const y0 = k * (H * 2 + 16), m = mono(buf), spp = m.length / W;
    g.fillStyle = '#7fd'; for (let x = 0; x < W; x++) { let lo = 0, hi = 0; for (let i = Math.floor(x * spp); i < Math.floor((x + 1) * spp); i++) { lo = Math.min(lo, m[i]); hi = Math.max(hi, m[i]); } g.fillRect(x, y0 + 14 + H / 2 - hi * H / 2, 1, Math.max(1, (hi - lo) * H / 2)); }
    const N = 512, hop = Math.max(64, Math.floor(m.length / W));
    for (let x = 0; x < W; x++) {
      const off = Math.floor(x * m.length / W); if (off + N > m.length) break;
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) re[i] = m[off + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
      fft(re, im);
      for (let yy = 0; yy < H; yy++) { const k2 = Math.floor((1 - yy / H) * (11000 / (SR / N))); const db = 10 * Math.log10(re[k2] * re[k2] + im[k2] * im[k2] + 1e-12); const v = Math.max(0, Math.min(255, (db + 90) * 3)); g.fillStyle = `rgb(${v},${v * 0.6},${255 - v})`; g.fillRect(x, y0 + 14 + H + yy, 1, 1); }
    }
    g.fillStyle = '#ff0'; g.fillRect(0, y0 + 14 + H + H * (1 - 6000 / 11000), W, 1); // 6 kHz line
    g.fillStyle = '#fff'; g.font = '12px monospace'; g.fillText(label, 4, y0 + 11);
    void hop;
  });
  return c.width + 'x' + c.height;
}
function wav(bufs, gap = 0.3) { // concat buffers -> 16-bit stereo WAV, base64
  const len = bufs.reduce((s, b) => s + b.length + Math.floor(gap * SR), 0), d = new DataView(new ArrayBuffer(44 + len * 4));
  const w = (o, s) => [...s].forEach((ch, i) => d.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + len * 4, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true);
  d.setUint32(24, SR, true); d.setUint32(28, SR * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 4, true);
  let o = 44;
  for (const b of bufs) { const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < b.length; i++) { d.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true); d.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true); o += 4; } o += Math.floor(gap * SR) * 4; }
  let s = ''; const u = new Uint8Array(d.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s);
}

// ------------------------------------------------------------------ live path
async function live() {
  const errors = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  const liveSet = new Set();
  for (const k of Object.getOwnPropertyNames(BaseAudioContext.prototype).filter((k) => k.startsWith('create'))) {
    const orig = BaseAudioContext.prototype[k];
    BaseAudioContext.prototype[k] = function (...a) { const n = orig.apply(this, a); if (this instanceof AudioContext && n instanceof AudioNode) liveSet.add(n); return n; };
  }
  const disc = AudioNode.prototype.disconnect;
  AudioNode.prototype.disconnect = function (...a) { if (!a.length) liveSet.delete(this); return disc.apply(this, a); };
  const minCount = async (ms) => { let m = 1e9; for (let t = 0; t < ms; t += 50) { Audio.update(0.05); m = Math.min(m, liveSet.size); await sleep(50); } return m; };
  const r = {};
  for (const n of SOUND_NAMES) Audio.play(n); // before init: no-ops
  Audio.setMood('day'); Audio.setWeather('clear', 0); Audio.setTimeOfDay(13); Audio.listener(10, 10);
  Audio.init();
  r.stateAfterInitMuted = (await sleep(100), audioDebug().state);
  r.nodesWhileMuted = liveSet.size;
  Audio.setMuted(false); await sleep(300);
  r.stateUnmuted = audioDebug().state;
  Audio.setMood('none'); await minCount(4000);
  r.baseline = await minCount(2500);
  r.rl0 = audioDebug().rateLimited; Audio.play('ui_click'); Audio.play('ui_click'); r.rateLimitedDelta = audioDebug().rateLimited - r.rl0;
  // stress
  Audio.setMood('day');
  for (const n of SOUND_NAMES) { Audio.play(n, { x: 10 + Math.random() * 30 - 15, y: 10, vol: 0.8 }); Audio.update(0.016); }
  r.voicesAfterBurst = audioDebug().voices;
  for (const [mood, w, h] of [['night', 'rain', 23], ['danger', 'storm', 2], ['calm', 'snow', 8], ['menu', 'dust', 12], ['day', 'fog', 15]]) {
    Audio.setMood(mood); Audio.setWeather(w, 0.8); Audio.setTimeOfDay(h);
    Audio.loop('fire', true, { vol: 0.7 }); Audio.loop('machines', true, { vol: 0.5 }); Audio.loop('rover', true, { vol: 0.6, rate: Math.random() }); Audio.loop('rain_roof', true, { vol: 1 });
    for (let i = 0; i < 40; i++) { Audio.update(0.05); if (i % 8 === 0) Audio.play(SOUND_NAMES[(Math.random() * SOUND_NAMES.length) | 0], { x: 12, y: 9 }); await sleep(50); }
  }
  r.peakNodes = liveSet.size; r.statsMid = audioDebug();
  Audio.setVolumes({ master: 0.5, music: 0.3 }); r.vols = Audio.getVolumes();
  // update() cost
  let t0 = performance.now(); for (let i = 0; i < 2000; i++) Audio.update(0.016); r.updateUs = (performance.now() - t0) * 1000 / 2000;
  // mute is fast; play while muted creates nothing
  Audio.setMuted(true); await sleep(200); r.stateMuted = audioDebug().state;
  const before = liveSet.size; Audio.play('hit'); Audio.play('gun'); r.nodesCreatedWhileMuted = liveSet.size - before;
  // back to the baseline state -> transient nodes must be freed
  Audio.setMuted(false); await sleep(200);
  Audio.setMood('none'); Audio.setWeather('clear', 0); Audio.setTimeOfDay(13);
  for (const n of ['fire', 'machines', 'rover', 'rain_roof']) Audio.loop(n, false);
  await minCount(12000);
  r.after = await minCount(3000);
  // OS interruption: suspend behind our back -> update() resumes
  const ctx = audioDebug().ctx; await ctx.suspend(); for (let i = 0; i < 30; i++) { Audio.update(0.05); await sleep(50); } r.resumedAfterExternalSuspend = ctx.state;
  r.statsEnd = audioDebug(); delete r.statsEnd.ctx; delete r.statsMid.ctx; r.errors = errors;
  return r;
}

window.AT = { SOUND_NAMES, SFX_LEVEL, renderSfx, renderMood, renderWeather, renderLoop, renderMix, analyze, plot, wav, live };
window.__ready = true;
