// Melimos audio engine — public API (DESIGN.md §6). Pure WebAudio synthesis, no files, no network.
// Muted by default. Every method is a safe no-op before init() and when there is no AudioContext (Node).
//
// Engine usage:
//   unmute click handler:  Audio.init(); Audio.setMuted(false);      (must run inside the user gesture)
//   blur / mute button:    Audio.setMuted(true)                       (instant ~40 ms fade, then the context is suspended)
//   every frame:           Audio.listener(px, py); Audio.update(dt)
//   state changes:         setMood('menu'|'day'|'night'|'danger'|'calm'|'none'), setWeather(kind, 0..1), setTimeOfDay(h)
//   loops:                 loop('fire'|'machines'|'rain_roof', on, { vol }) (ambience bus), loop('rover', on, { vol, rate }) (sfx bus)
// Volumes are 0..1 slider values mapped to gain with a perceptual square curve.
import { createMixer, CHAIN_TRIM_DB, dbg, clamp, rampParam } from './audio_core.js';
import { SFX_NAMES, SFX_LEVEL, synth, sfxWet } from './audio_sfx.js';
import { MoodPlayer, killNodes } from './audio_music.js';
import { Ambience, Loop, LOOP_NAMES, WEATHERS } from './audio_amb.js';

const MOODS = ['menu', 'day', 'night', 'danger', 'calm', 'none'];
const MAX_VOICES = 12;      // concurrent one-shot SFX
const RATE_LIMIT = 0.04;    // s between two plays of the same name
const HEAR = 24;            // tiles: silent beyond
const LOOKAHEAD = 0.8;      // s of music/ambience scheduled ahead
const XFADE = 3;            // s mood crossfade
const TICK = 0.045;         // s minimum between scheduler passes

const st = {
  ctx: null, mix: null, amb: null, player: null, fading: [], seed: 1,
  muted: true, vol: { master: 0.8, sfx: 1, music: 1, ambience: 1 },
  lx: 0, ly: 0, mood: 'none', weather: 'clear', wint: 1, hour: 12,
  loops: {}, voices: [], trash: [], last: Object.create(null), unknown: Object.create(null),
  lastTick: -1, lastSweep: 0, lastUpdateMs: 0, suspendTimer: 0, ticker: 0, resumeTry: 0, hooked: null, moodCount: 0,
  stats: { played: 0, rateLimited: 0, dropped: 0, stolen: 0, errors: 0 },
};

let warned = 0;
function report(e) { st.stats.errors++; if (warned++ < 5 && typeof console !== 'undefined') console.warn('[audio]', (e && e.message) || e); }
const safe = (fn, dflt) => (...a) => { try { return fn(...a); } catch (e) { report(e); return typeof dflt === 'function' ? dflt() : dflt; } };
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const curve = (x) => x * x;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Distance attenuation (tiles): 1 within 2 tiles, ~(2/d)^0.75 beyond, fading to 0 at 24. */
export function distGain(d) {
  if (!(d > 2)) return 1;
  if (d >= HEAR) return 0;
  return Math.pow(2 / d, 0.75) * (d > 16 ? 1 - smooth((d - 16) / (HEAR - 16)) : 1);
}
/** Stereo pan from horizontal offset; never hard-panned (comfortable on headphones). */
export function panFor(dx, d) { return clamp(dx / 14, -1, 1) * 0.75 * clamp(d / 1.5, 0, 1); }
/** Distant sounds get duller. */
export function distCutoff(d) { return clamp(20000 / (1 + (d / 6) * (d / 6)), 900, 18000); }

// ---------------------------------------------------------------- context lifecycle
function init() {
  if (st.ctx) { if (!st.muted) unmuteNow(); return true; }
  const AC = typeof globalThis !== 'undefined' ? (globalThis.AudioContext || globalThis.webkitAudioContext) : null;
  if (!AC) return false;
  let ctx;
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { report(e2); return false; } }
  st.ctx = ctx;
  st.seed = ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  if (ctx.addEventListener) ctx.addEventListener('statechange', () => { try { onState(); } catch (e) { report(e); } });
  if (st.muted) suspendCtx(); else unmuteNow();
  return true;
}
function suspendCtx() { const c = st.ctx; if (c && c.state === 'running' && c.suspend) c.suspend().catch(() => {}); }
function ensureGraph() {
  if (st.mix || !st.ctx) return;
  const ctx = st.ctx, now = ctx.currentTime;
  st.mix = createMixer(ctx, ctx.destination);
  st.mix.master.gain.value = 0;
  for (const [k, bus] of busList()) { bus.vol.gain.value = curve(st.vol[k]); bus.wetVol.gain.value = curve(st.vol[k]); }
  st.amb = new Ambience(ctx, st.mix.amb, pushTrash);
  st.amb.setHour(st.hour);
  st.amb.kind = '';
  st.amb.setWeather(st.weather, st.wint, now);
}
const busList = () => [['sfx', st.mix.sfx], ['music', st.mix.music], ['ambience', st.mix.amb]];
const masterTarget = () => (st.muted ? 0 : curve(st.vol.master) * dbg(CHAIN_TRIM_DB));
function unmuteNow() {
  const ctx = st.ctx;
  if (!ctx) return;
  clearTimeout(st.suspendTimer); st.suspendTimer = 0;
  ensureGraph();
  if (ctx.state === 'running') onRunning();
  else {
    hookGesture();
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
}
function onRunning() {
  if (st.muted || !st.mix) return;
  unhookGesture();
  rampParam(st.mix.master.gain, masterTarget(), st.ctx.currentTime, 0.12); // gentle ~0.4 s fade-in
  applyMood(); applyLoops(); startTicker();
}
function onState() {
  const ctx = st.ctx;
  if (!ctx) return;
  if (ctx.state === 'running') { if (st.muted) { if (!st.suspendTimer) suspendCtx(); } else onRunning(); }
  else if (!st.muted && ctx.state !== 'closed') hookGesture(); // 'suspended' / 'interrupted' by the OS: retry on next gesture
}
function maybeResume() {
  const ctx = st.ctx, t = nowMs();
  if (st.muted || !ctx || ctx.state === 'running' || ctx.state === 'closed' || t - st.resumeTry < 1000) return;
  st.resumeTry = t;
  try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
}
function hookGesture() {
  if (st.hooked || typeof window === 'undefined' || !window.addEventListener) return;
  const h = () => { if (!st.muted && st.ctx && st.ctx.state !== 'running') { const p = st.ctx.resume(); if (p && p.catch) p.catch(() => {}); } };
  st.hooked = h;
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, h, { capture: true, passive: true });
}
function unhookGesture() {
  if (!st.hooked || typeof window === 'undefined') return;
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(ev, st.hooked, { capture: true });
  st.hooked = null;
}
function startTicker() {
  // Fallback scheduler in case update() stops being called while unmuted (e.g. a paused game loop).
  if (st.ticker || typeof setInterval === 'undefined') return;
  st.ticker = setInterval(() => { try { if (!st.muted && st.mix && nowMs() - st.lastUpdateMs > 300) tick(1.5); } catch (e) { report(e); } }, 250);
}
function stopTicker() { if (st.ticker) { clearInterval(st.ticker); st.ticker = 0; } }

function setMuted(b) {
  b = !!b;
  const was = st.muted;
  st.muted = b;
  if (!st.ctx) { if (!b) init(); return; }
  if (b) {
    stopTicker();
    if (st.mix) rampParam(st.mix.master.gain, 0, st.ctx.currentTime, 0.006); // inaudible in ~40 ms, no click
    clearTimeout(st.suspendTimer);
    st.suspendTimer = setTimeout(() => { st.suspendTimer = 0; if (st.muted) suspendCtx(); }, st.mix ? 60 : 0);
  } else if (was || st.ctx.state !== 'running') unmuteNow();
}

// ---------------------------------------------------------------- volumes
function setVolumes(o) {
  if (!o || typeof o !== 'object') return;
  for (const k of ['master', 'sfx', 'music', 'ambience']) if (o[k] !== undefined && Number.isFinite(+o[k])) st.vol[k] = clamp(+o[k], 0, 1);
  if (!st.mix) return;
  const now = st.ctx.currentTime;
  for (const [k, bus] of busList()) { const g = curve(st.vol[k]); rampParam(bus.vol.gain, g, now, 0.06); rampParam(bus.wetVol.gain, g, now, 0.06); }
  if (!st.muted) rampParam(st.mix.master.gain, masterTarget(), now, 0.06);
}

// ---------------------------------------------------------------- one-shot SFX
function play(name, o) {
  const ctx = st.ctx;
  if (st.muted || !ctx || !st.mix || ctx.state !== 'running') return false;
  if (SFX_LEVEL[name] === undefined) {
    if (!st.unknown[name]) { st.unknown[name] = 1; if (typeof console !== 'undefined') console.warn('[audio] unknown sound', name); }
    return false;
  }
  const { vol = 1, pitch = 1, x, y } = o || {};
  const now = ctx.currentTime;
  const last = st.last[name];
  if (last !== undefined && now - last < RATE_LIMIT && now >= last) { st.stats.rateLimited++; return false; }
  let g = clamp(+vol || 0, 0, 2), pv = 0, dist = 0;
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const dx = x - st.lx, dy = y - st.ly;
    dist = Math.sqrt(dx * dx + dy * dy);
    if (dist >= HEAR) return false;
    g *= distGain(dist); pv = panFor(dx, dist);
  }
  if (g < 0.003) return false;
  const level = dbg(SFX_LEVEL[name]) * g;
  sweepVoices(now);
  if (st.voices.length >= MAX_VOICES) {
    let victim = null, vs = Infinity;
    for (const v of st.voices) { const s = v.level * clamp((v.end - now) / Math.max(0.05, v.end - v.t0), 0.1, 1); if (s < vs) { vs = s; victim = v; } }
    if (!victim || vs > level) { st.stats.dropped++; return false; }
    killVoice(victim, now);
  }
  st.last[name] = now;
  const t = now + 0.012, nodes = [];
  const vg = ctx.createGain(); vg.gain.value = g; nodes.push(vg);
  let tail = vg;
  if (dist > 4) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = distCutoff(dist); lp.Q.value = 0.5; tail.connect(lp); tail = lp; nodes.push(lp); }
  if (pv && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pv; tail.connect(p); tail = p; nodes.push(p); }
  tail.connect(st.mix.sfx.in);
  const send = ctx.createGain(); send.gain.value = sfxWet(name) + 0.25 * (dist / HEAR); tail.connect(send); send.connect(st.mix.sfx.wet); nodes.push(send);
  const end = synth(name, ctx, vg, t, { pitch: +pitch > 0 ? +pitch : 1, rnd: Math.random, nodes });
  st.voices.push({ name, t0: t, end, level, nodes, gain: vg });
  st.stats.played++;
  return true;
}
function killVoice(v, now) {
  st.stats.stolen++;
  rampParam(v.gain.gain, 0, now, 0.005);
  st.voices.splice(st.voices.indexOf(v), 1);
  pushTrash(now + 0.04, v.nodes);
}
function sweepVoices(now) {
  let j = 0;
  for (const v of st.voices) { if (v.end + 0.05 < now) killNodes(v.nodes); else st.voices[j++] = v; }
  st.voices.length = j;
}
function pushTrash(end, nodes) { st.trash.push({ end, nodes }); }
function sweepTrash(now) {
  let j = 0;
  for (const e of st.trash) { if (e.end + 0.05 < now) killNodes(e.nodes, now); else st.trash[j++] = e; }
  st.trash.length = j;
}
function listener(x, y) { if (Number.isFinite(+x) && Number.isFinite(+y)) { st.lx = +x; st.ly = +y; } }

// ---------------------------------------------------------------- music
function setMood(m) {
  m = MOODS.includes(m) ? m : 'none';
  if (m === st.mood) return;
  st.mood = m;
  applyMood();
}
function applyMood() {
  const ctx = st.ctx;
  if (!ctx || !st.mix) return;
  if (st.player && st.player.mood === st.mood) return;
  const audible = !st.muted && ctx.state === 'running', now = ctx.currentTime;
  if (st.player) {
    if (audible) { st.player.fadeOut(now, XFADE); st.fading.push(st.player); } else st.player.dispose(now);
    st.player = null;
  }
  if (st.mood !== 'none' && audible) {
    st.moodCount++;
    const seed = (st.seed ^ Math.imul(st.moodCount, 0x9e3779b1)) >>> 0;
    st.player = new MoodPlayer(ctx, st.mix.music, st.mood, seed, now + 0.05, st.fading.length ? XFADE : 2);
  }
}

// ---------------------------------------------------------------- ambience
function setWeather(kind, intensity) {
  st.weather = WEATHERS.includes(kind) ? kind : 'clear';
  st.wint = intensity === undefined ? 1 : clamp(+intensity || 0, 0, 1);
  if (st.amb) st.amb.setWeather(st.weather, st.wint, st.ctx.currentTime);
  const L = st.loops.rain_roof;
  if (L && L.inst) L.inst.setRain(roofRain(), st.ctx.currentTime);
}
function setTimeOfDay(h) {
  if (!Number.isFinite(+h)) return;
  st.hour = ((+h % 24) + 24) % 24;
  if (st.amb) st.amb.setHour(st.hour);
}
const roofRain = () => (st.weather === 'rain' ? 0.3 + 0.7 * st.wint : st.weather === 'storm' ? 0.8 + 0.2 * st.wint : 0);
function loop(name, on, o) {
  if (!LOOP_NAMES.includes(name)) return;
  const L = st.loops[name] || (st.loops[name] = { on: false, vol: 1, rate: 0.5, inst: null });
  L.on = !!on;
  L.vol = o && o.vol !== undefined ? clamp(+o.vol || 0, 0, 1) : 1;
  if (o && o.rate !== undefined) L.rate = clamp(+o.rate || 0, 0, 1);
  applyLoop(name);
}
function applyLoop(name) {
  const ctx = st.ctx, L = st.loops[name];
  if (!ctx || !st.mix || !L) return;
  const now = ctx.currentTime;
  if (L.on) {
    if (!L.inst) {
      L.inst = new Loop(name, ctx, name === 'rover' ? st.mix.sfx : st.mix.amb, pushTrash, Math.random, now);
      if (name === 'rain_roof') L.inst.setRain(roofRain(), now);
    }
    L.inst.setVol(L.vol, now);
    if (name === 'rover') L.inst.setRate(L.rate, now);
  } else if (L.inst) { L.inst.stop(now); L.inst = null; }
  if (name === 'rain_roof' && st.amb) st.amb.setIndoor(L.on ? L.vol : 0, now);
}
function applyLoops() { for (const n in st.loops) applyLoop(n); }

// ---------------------------------------------------------------- per-frame
function update() {
  if (!st.ctx || !st.mix || st.muted) return;
  st.lastUpdateMs = nowMs();
  tick(LOOKAHEAD);
}
function tick(look) {
  const ctx = st.ctx;
  if (ctx.state !== 'running') { maybeResume(); return; }
  const now = ctx.currentTime;
  if (st.lastTick >= 0 && now - st.lastTick < TICK && now >= st.lastTick) return;
  st.lastTick = now;
  const until = now + look;
  if (st.player) st.player.schedule(now, until);
  if (st.amb) st.amb.schedule(now, until);
  for (const n in st.loops) { const L = st.loops[n]; if (L.inst) L.inst.schedule(now, until); }
  if (now - st.lastSweep > 0.25 || now < st.lastSweep) {
    st.lastSweep = now;
    sweepVoices(now); sweepTrash(now);
    if (st.player) st.player.sweep(now);
    if (st.fading.length) st.fading = st.fading.filter((p) => { if (now > p.doneAt) { p.dispose(now); return false; } p.sweep(now); return true; });
  }
}

export const Audio = {
  init: safe(init, false),
  setMuted: safe(setMuted),
  isMuted: () => st.muted,
  setVolumes: safe(setVolumes),
  getVolumes: () => ({ ...st.vol }),
  play: safe(play, false),
  listener: safe(listener),
  setMood: safe(setMood),
  setWeather: safe(setWeather),
  setTimeOfDay: safe(setTimeOfDay),
  loop: safe(loop),
  update: safe(update),
};
export const SOUND_NAMES = SFX_NAMES;

/** Debug / test hook (not part of the engine contract). */
export function audioDebug() {
  let trashNodes = 0;
  for (const e of st.trash) trashNodes += e.nodes.length;
  return {
    ctx: st.ctx, state: st.ctx ? st.ctx.state : 'none', muted: st.muted, graph: !!st.mix,
    voices: st.voices.length, trash: st.trash.length, trashNodes,
    wantMood: st.mood, weather: st.weather, weatherLevel: st.wint,
    mood: st.player ? st.player.mood : 'none', playerNotes: st.player ? st.player.live.length : 0, fading: st.fading.length,
    layers: st.amb ? Object.keys(st.amb.L) : [], loops: Object.keys(st.loops).filter((n) => st.loops[n].inst),
    ...st.stats,
  };
}
