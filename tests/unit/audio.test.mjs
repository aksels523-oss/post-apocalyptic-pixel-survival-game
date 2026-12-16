import test from 'node:test';
import assert from 'node:assert/strict';
import { Audio, SOUND_NAMES, distGain, panFor, audioDebug } from '../../src/engine/audio.js';
import { Composer, MUSIC_MOODS } from '../../src/engine/audio_music.js';
import { birdActivity, cricketActivity } from '../../src/engine/audio_amb.js';

const REQUIRED = 'ui_click ui_open ui_close ui_error ui_hover pickup craft place deconstruct chop mine dig fill till water_splash hit hurt enemy_hurt enemy_die ghoul_growl raider_shout swing bow gun arc_zap turret door_open door_close eat drink sleep research_done objective_done coins alarm thunder dog_bark boar_grunt crow_caw wolf_howl fishing_cast fishing_bite engine_start notify step_grass step_hard step_snow step_water harvest plant level_up power_on power_off machine_done belt_place'.split(' ');

test('contract shape and SOUND_NAMES coverage', () => {
  for (const k of ['init', 'setMuted', 'isMuted', 'setVolumes', 'getVolumes', 'play', 'listener', 'setMood', 'setWeather', 'setTimeOfDay', 'loop', 'update']) assert.equal(typeof Audio[k], 'function', k);
  for (const n of REQUIRED) assert.ok(SOUND_NAMES.includes(n), 'missing sound ' + n);
  assert.equal(new Set(SOUND_NAMES).size, SOUND_NAMES.length);
});

test('every method is a safe no-op without init / without AudioContext', () => {
  assert.equal(typeof globalThis.AudioContext, 'undefined');
  assert.equal(Audio.isMuted(), true, 'muted by default');
  for (const n of SOUND_NAMES) assert.equal(Audio.play(n, { x: 3, y: 4, vol: 0.5, pitch: 1.2 }), false);
  Audio.play('no_such_sound'); Audio.play(); Audio.play('hit', null);
  Audio.listener(1, 2); Audio.listener(NaN, undefined);
  for (const m of ['menu', 'day', 'night', 'danger', 'calm', 'none', 'bogus']) Audio.setMood(m);
  for (const w of ['clear', 'rain', 'storm', 'snow', 'dust', 'fog', 'bogus']) Audio.setWeather(w, 0.5);
  Audio.setWeather('rain'); Audio.setTimeOfDay(23.5); Audio.setTimeOfDay('x');
  for (const l of ['fire', 'machines', 'rover', 'rain_roof', 'bogus']) { Audio.loop(l, true, { vol: 0.4 }); Audio.loop(l, false); }
  Audio.update(0.016); Audio.update();
  Audio.setVolumes({ master: 2, music: -1, sfx: 0.25 }); Audio.setVolumes(null);
  assert.deepEqual(Audio.getVolumes(), { master: 1, sfx: 0.25, music: 0, ambience: 1 });
  assert.equal(Audio.init(), false);
  Audio.setMuted(false); assert.equal(Audio.isMuted(), false);
  Audio.setMuted(true); assert.equal(Audio.isMuted(), true);
  assert.equal(audioDebug().errors, 0);
});

test('distance attenuation and pan', () => {
  assert.equal(distGain(0), 1); assert.equal(distGain(2), 1);
  assert.equal(distGain(24), 0); assert.equal(distGain(30), 0);
  for (let d = 2; d < 24; d += 0.5) assert.ok(distGain(d + 0.5) <= distGain(d), 'monotonic at ' + d);
  assert.ok(Math.abs(panFor(100, 100)) <= 0.75 && panFor(-5, 5) < 0 && panFor(5, 5) > 0 && panFor(0, 0) === 0);
});

test('time of day: birds by day, crickets by night', () => {
  assert.ok(birdActivity(7) > 0.5 && birdActivity(2) === 0 && birdActivity(23) === 0);
  assert.ok(cricketActivity(23) > 0.9 && cricketActivity(2) > 0.9 && cricketActivity(13) === 0);
});

test('composer: deterministic, in range, and not repetitive over 12 minutes', () => {
  for (const mood of MUSIC_MOODS) {
    const a = new Composer(mood, 42).eventsUntil(720), b = new Composer(mood, 42).eventsUntil(720), c = new Composer(mood, 43).eventsUntil(120);
    assert.deepEqual(a.slice(0, 200), b.slice(0, 200), mood + ' deterministic');
    assert.notDeepEqual(a.slice(0, 40).map((e) => e.m), c.slice(0, 40).map((e) => e.m), mood + ' seed matters');
    assert.ok(a.length > 30, mood + ' produces notes: ' + a.length);
    for (const e of a) { assert.ok(Number.isFinite(e.t) && e.t >= 0 && e.v >= 0 && e.v <= 1.01, mood + ' event ' + JSON.stringify(e)); if (e.i !== 'heart') assert.ok(e.m >= 24 && e.m <= 90, mood + ' pitch ' + e.m); }
    if (mood === 'menu') continue; // the menu theme repeats on purpose
    // no 8-bar window of melodic content may repeat exactly
    const bars = new Map(); // 4-second windows of melodic events (instrument + pitch)
    for (const e of a) { if (e.i === 'pad' || e.i === 'drone' || e.i === 'bass') continue; const bar = Math.floor(e.t / 4); (bars.get(bar) || bars.set(bar, []).get(bar)).push(e.i + e.m); }
    const sig = []; const last = Math.max(...bars.keys());
    for (let i = 0; i <= last; i++) sig.push((bars.get(i) || []).join(','));
    const seen = new Map(); let rep = 0, wins = 0;
    for (let i = 0; i + 8 <= sig.length; i++) { const w = sig.slice(i, i + 8); if (w.filter((s) => s).length < 4) continue; wins++; const k = w.join('|'); if (seen.has(k)) rep++; else seen.set(k, i); }
    assert.ok(wins === 0 || rep / wins < 0.02, `${mood}: ${rep}/${wins} repeated windows`);
  }
});
