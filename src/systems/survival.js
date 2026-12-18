// Survival: hunger, thirst, energy, body warmth, health regen, status effects, sleeping in beds,
// campfires (fuel, cooking, warmth) and the felt temperature shown on the HUD.
import { registerSystem } from '../game/game.js';
import { ITEM } from '../data/items.js';
import { HOUR_SECONDS } from '../config.js';
import { SLEEP_LINES } from '../data/lore.js';
import { h } from '../ui/ui.js';
import { craftPanel, watch, fuelRow } from '../ui/panels.js';
import { pixelText } from '../game/fx.js';

// per in-game hour at difficulty needs = 1
const DRAIN = { hunger: 2.6, thirst: 3.6, energy: 2.9 };
const COMFORT_LO = 9, COMFORT_HI = 31;   // felt °C range that needs no protection
const WAKE_HOUR = 6;

const CAMPFIRE_BURN = 1.6;   // a campfire burns each fuel item for this many times its fuel seconds

// dt = 0 lights an unlit campfire at once when it has fuel (windows pause the game).
function campfireBurn(game, s, dt) {
  // fuel burns in "seconds of fire"; st.burn counts down, refilled from the fuel slot
  const st = s.st;
  if (!(st.burn > 0)) {
    const f = s.fuel && s.fuel.slots[0];
    if (f && ITEM[f.id] && ITEM[f.id].fuel) { st.burn = ITEM[f.id].fuel * CAMPFIRE_BURN; st.burnMax = st.burn; s.fuel.removeAt(0, 1); game.world.touchStruct(s); }
  }
  const was = s.working;
  if (st.burn > 0) { st.burn -= dt; s.working = true; } else s.working = false;
  if (was !== s.working) game.world.touchStruct(s);
}

class Survival {
  constructor() { this.name = 'survival'; this.feels = 18; this.air = 18; this.heatT = 0; this.campfires = new Set(); this.lastDay = 0; this.sleep = null; this.regenHold = 0; }
  start(game, data) {
    this.g = game;
    this.lastDay = game.world.day;
    this.campfires.clear();
    for (const s of game.world.structs.values()) if (s.def.kind === 'campfire' || s.def.heat) this.campfires.add(s);
    this._unsub = [
      game.events.on('structAdded', (s) => { if (s.def.kind === 'campfire' || s.def.heat) this.campfires.add(s); }),
      game.events.on('structLoaded', (s) => { if (s.def.kind === 'campfire' || s.def.heat) this.campfires.add(s); }),
      game.events.on('structRemoved', (s) => { this.campfires.delete(s); }),
      game.events.on('hurt', (t) => { if (t === game.player) { this.regenHold = 6; if (this.sleep) this.wake('You were woken up!'); } }),
    ];
    if (data && data.sleepDebt) this.sleepDebt = data.sleepDebt;
  }
  stop() { for (const u of this._unsub || []) if (typeof u === 'function') u(); this.sleep = null; }
  save() { return null; }

  // ---------------------------------------------------------------- temperature
  airTemp(x, y) {
    const g = this.g, w = g.world;
    let t = w.gen && w.gen.baseTempAt ? w.gen.baseTempAt(Math.floor(x), Math.floor(y)) : 18;
    // daily swing: coldest ~4:00, warmest ~14:00
    const hr = w.hour;
    t += Math.cos(((hr - 14) / 24) * Math.PI * 2) * 6 - 2;
    const wi = g.weatherInfo ? g.weatherInfo() : null;
    if (wi && wi.temp) t += wi.temp;
    return t;
  }
  heatAt(x, y) {
    let heat = 0;
    for (const s of this.campfires) {
      const d = s.def;
      if (!d.heat || s.removed) continue;
      if ((d.kind === 'campfire' || d.light && d.light.working) && !s.working) continue;
      const dx = x - (s.x + s.w / 2), dy = y - (s.y + s.h / 2), dist = Math.hypot(dx, dy), R = (d.heatR || 3) + Math.max(s.w, s.h) / 2;
      if (dist < R) heat = Math.max(heat, d.heat * (1 - (dist / R) * 0.6));
    }
    return heat;
  }
  sheltered(x, y) {
    // standing on a built floor with walls nearby counts as indoors
    const w = this.g.world, tx = Math.floor(x), ty = Math.floor(y);
    if (!w.floor(tx, ty)) return false;
    let walls = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 6; k++) { if (w.block(tx + dx * k, ty + dy * k)) { walls++; break; } }
    return walls >= 3;
  }
  playerTemperature() { return this.g.player ? this.feels : undefined; }

  // ---------------------------------------------------------------- per frame
  update(game, dt) {
    const p = game.player, w = game.world, diff = game.difficulty;
    if (!p || p.dead) return;
    // campfires burn (game-time dt)
    for (const s of this.campfires) if (s.def.kind === 'campfire' && !s.removed && !s.st.town) campfireBurn(game, s, dt);
    if (this.sleep) this._sleepUpdate(game, dt);
    // new day
    if (w.day !== this.lastDay) {
      this.lastDay = w.day; game.stats.days = Math.max(game.stats.days || 0, w.day - 1);
      game.events.emit('newDay', w.day);
      if (!this.sleep) game.toast(`Day ${w.day}`, { kind: 'info' });
    }
    // temperature (twice a second is plenty)
    this.heatT -= dt;
    if (this.heatT <= 0) {
      this.heatT = 0.5;
      const air = this.airTemp(p.x, p.y);
      const heat = this.heatAt(p.x, p.y);
      const inside = this.sheltered(p.x, p.y) || !!this.sleep;
      let feels = air + heat;
      if (inside) feels += (19 - feels) * 0.45;
      const wi = game.weatherInfo ? game.weatherInfo() : null;
      if (wi && wi.wet && !inside) feels -= 3 * wi.intensity;
      if (feels < 18) feels = Math.min(18, feels + p.warmthGear);
      if (feels > 24) feels = Math.max(24, feels - p.coolGear);
      this.air = air; this.feels = feels;
      this.inside = inside; this.nearFire = heat > 2;
      if (wi && wi.wet && !inside && wi.intensity > 0.3) p.effects.wet = Math.max(p.effects.wet || 0, 40);
      if (this.nearFire) { p.effects.warm_by_fire = 1.2; if (p.effects.wet) p.effects.wet = Math.max(0, p.effects.wet - 6); }
    }
    const needs = diff.needs || 0;
    const hrs = dt / HOUR_SECONDS;  // game hours passed this frame
    const st = p.stats;
    if (needs > 0) {
      const act = p.sprinting ? 1.6 : p.useT > 0 ? 1.25 : 1;
      const hot = this.feels > COMFORT_HI ? 1 + (this.feels - COMFORT_HI) * 0.07 : 1;
      const sleeping = this.sleep ? 0.45 : 1;
      st.hunger = Math.max(0, st.hunger - DRAIN.hunger * needs * act * sleeping * hrs);
      st.thirst = Math.max(0, st.thirst - DRAIN.thirst * needs * act * hot * sleeping * hrs);
      if (!this.sleep) st.energy = Math.max(0, st.energy - DRAIN.energy * needs * (p.effects.wet ? 1.2 : 1) * hrs);
      // body warmth drifts toward comfort when the felt temperature allows it
      let target = 50, rate = 18;
      if (this.feels < COMFORT_LO) { target = 0; rate = (COMFORT_LO - this.feels) * 0.9 * needs; }
      else if (this.feels > COMFORT_HI + 6) { target = 100; rate = (this.feels - COMFORT_HI - 6) * 0.8 * needs; }
      const dW = (target - st.warmth);
      st.warmth += Math.sign(dW) * Math.min(Math.abs(dW), rate * hrs);
      // effects
      const fx = p.effects;
      const flag = (k, on) => { if (on) fx[k] = 1.2; };
      flag('starving', st.hunger <= 0); flag('parched', st.thirst <= 0); flag('exhausted', st.energy <= 0);
      flag('tired', st.energy > 0 && st.energy < 18); flag('cold', st.warmth < 25 && st.warmth > 0); flag('freezing', st.warmth <= 0);
      flag('overheated', st.warmth >= 95); flag('hot', this.feels > COMFORT_HI + 2 && st.warmth < 95);
      // damage from neglect (in game hours, so it is gentle)
      let dmg = 0;
      if (st.hunger <= 0) dmg += 8; if (st.thirst <= 0) dmg += 10; if (st.warmth <= 0) dmg += 9; if (st.warmth >= 100) dmg += 6;
      if (dmg > 0 && diff.key !== 'creative') {
        this._dmgAcc = (this._dmgAcc || 0) + dmg * hrs * (diff.key === 'cozy' ? 0.5 : 1);
        if (this._dmgAcc >= 1) { const n = Math.floor(this._dmgAcc); this._dmgAcc -= n; game.hurt(p, n, null, { pierce: true, noKnock: true, showNumber: false, cause: 'needs' }); }
      }
    }
    // regen when fed and watered
    if (this.regenHold > 0) this.regenHold -= dt;
    else if (p.hp < p.maxHp && (needs === 0 || (st.hunger > 35 && st.thirst > 35))) {
      const fed = needs === 0 || (st.hunger > 75 && st.thirst > 75);
      p.hp = Math.min(p.maxHp, p.hp + dt * (fed ? 0.9 : 0.35) * (this.sleep ? 3 : 1));
      if (fed) p.effects.well_fed = Math.max(p.effects.well_fed || 0, 1.2);
    }
  }

  playerSpeedMul() {
    const p = this.g.player; if (!p) return undefined;
    let m = 1;
    if (p.effects.exhausted) m *= 0.72; else if (p.effects.tired) m *= 0.9;
    if (p.effects.freezing) m *= 0.75; else if (p.effects.cold) m *= 0.92;
    if (p.effects.starving || p.effects.parched) m *= 0.85;
    return m === 1 ? undefined : m;
  }

  // ---------------------------------------------------------------- beds & campfires
  structAction(s) {
    const k = s.def.kind;
    if (k === 'bed') {
      const night = this.g.world.isNight || this.g.world.hour >= 19;
      return { label: night ? 'Sleep until morning' : 'Nap (and set respawn point)', icon: 'ui:moon', reach: 2.4 };
    }
    if (k === 'campfire') return { label: s.working ? 'Cook at the campfire' : 'Light the campfire (add fuel)', icon: 'ui:craft', reach: 2.6 };
    if (k === 'well') {
      const sl = this.g.player && this.g.player.inv.slots[this.g.player.hot];
      if (sl && sl.id === 'watering_can') return undefined;   // the watering can fills here (terrain.js)
      return this.g.difficulty.needs ? { label: 'Drink from the well', icon: 'ui:thirst', reach: 2.6 } : { label: 'A well', icon: 'ui:thirst', reach: 2.6, disabled: 'Clean water, if you ever need it.' };
    }
    return undefined;
  }
  openStruct(s, app) {
    const k = s.def.kind;
    if (k === 'bed') { this.trySleep(s); return true; }
    if (k === 'campfire') return this.campfirePanel(s);
    if (k === 'well') {
      const p = this.g.player;
      if (this.g.difficulty.needs) p.stats.thirst = Math.min(100, p.stats.thirst + 35);
      p.swing && p.swing(0.3);
      this.g.sfx('drink');
      return true;
    }
    return undefined;
  }
  // The campfire's window: its fuel (an "Add 5 wood" button, or click the empty slot) above the
  // cooking recipes. Fuel put in by any means lights it at once.
  campfirePanel(s) {
    const game = this.g, ui = game.ui;
    const cp = craftPanel(game, { station: 'fire', struct: s });
    const inner = cp.build;
    const status = h('span', { class: 'dim' });
    let fuel = null;
    const upd = () => {
      if (!(s.st.burn > 0) && !s.fuel.isEmpty()) campfireBurn(game, s, 0);
      const left = (s.st.burn || 0) + s.fuel.slots.reduce((a, f) => a + (f ? (ITEM[f.id].fuel || 0) * CAMPFIRE_BURN * f.n : 0), 0);
      const hours = left / HOUR_SECONDS;
      const text = s.st.burn > 0 ? `Burning · fuel for ${hours >= 1.5 ? `about ${Math.round(hours)} hours` : hours >= 0.75 ? 'about an hour' : 'less than an hour'}` : 'Out. Add fuel to light it.';
      if (status.textContent !== text) status.textContent = text;
    };
    cp.title = 'Campfire';
    cp.build = (panel) => {
      fuel = fuelRow(game, s.fuel, { after: upd, extra: [status] });
      upd();
      return h('div', { class: 'col' },
        h('div', { class: 'row', style: { alignItems: 'center', gap: '10px' } }, h('span', null, 'Fuel'), fuel.el),
        h('div', { class: 'sep' }), inner(panel));
    };
    const prev = cp.update;
    cp.update = (p) => { if (prev) prev(p); upd(); if (fuel) fuel.refresh(); };
    watch(ui, cp, [s.fuel]);
    return cp;
  }
  hostilesNear(r = 14) {
    const p = this.g.player;
    return this.g.world.near(p.x, p.y, r, (e) => !e.dead && (e.team === 'hostile' || e.team === 'raider' || (e.team === 'wild' && e.angry))).length > 0;
  }
  trySleep(s) {
    const g = this.g, p = g.player, w = g.world;
    p.bed = { x: s.x, y: s.y };
    if (this.hostilesNear()) { g.toast('You can\'t sleep with enemies nearby', { kind: 'bad' }); return; }
    const night = w.isNight || w.hour >= 19;
    if (!night && p.stats.energy > 70) { g.toast('Respawn point set. You are not tired yet.'); g.saveSoon(1); return; }
    const comfort = s.def.comfort || 1;
    this.sleep = { s, until: night ? WAKE_HOUR : null, comfort, t: 0, px: p.x, py: p.y, fade: 0 };
    p.sleeping = true; p.hidden = true; p.x = s.x + s.w / 2; p.y = s.y + s.h - 0.4;
    g.controller.reset();
    g.timeScale = night ? 40 : 16;
    g.sfx('sleep');
    const line = SLEEP_LINES && SLEEP_LINES.length ? SLEEP_LINES[Math.floor(g.rng() * SLEEP_LINES.length)] : 'You drift off.';
    g.toast(line, { time: 4 });
    g.events.emit('sleepStart', s);
  }
  _sleepUpdate(game, dt) {
    const sl = this.sleep, p = game.player, w = game.world, inp = game.input;
    sl.t += dt;
    p.stats.energy = Math.min(100, p.stats.energy + (dt / HOUR_SECONDS) * 14 * sl.comfort);
    const hr = w.hour;
    const morning = sl.until !== null && hr >= sl.until && hr < sl.until + 2;
    const rested = sl.until === null && p.stats.energy >= 99;
    if (sl.t > 1.5 && (morning || rested)) { this.wake(morning ? 'Good morning!' : 'You feel rested.'); p.effects.rested = HOUR_SECONDS * 4; return; }
    // any key or click wakes you (after a moment)
    if (sl.t > 1 * game.timeScale && (inp.pressed.size || inp.clicked)) this.wake('You get up.');
  }
  wake(msg) {
    const g = this.g, p = g.player, sl = this.sleep;
    if (!sl) return;
    this.sleep = null;
    g.timeScale = 1;
    p.sleeping = false; p.hidden = false;
    const s = sl.s;
    if (s && !s.removed) { p.x = s.x + s.w / 2; p.y = s.y + s.h + 0.45; if (g.world.collides(p.x, p.y, p.r, p)) { p.x = sl.px; p.y = sl.py; } }
    else { p.x = sl.px; p.y = sl.py; }
    if (msg) g.toast(msg, { kind: 'good' });
    g.events.emit('sleepEnd');
    g.saveSoon(1);
  }
  // a soft personal glow so nights are moody but never pitch black around you
  collectLights(r) {
    const p = this.g.player;
    if (!p || p.hidden || p.light) return;
    r.addLight(p.x, p.y - 0.4, 3.4, '#ffe2b8', 0.55);
  }
  drawOverlay(r) {
    if (!this.sleep) return;
    const s = this.sleep.s, c = r.ctx;
    // dim the world and float a few Zzz over the bed
    c.fillStyle = 'rgba(8,6,16,0.35)'; c.fillRect(0, 0, r.buf.width, r.buf.height);
    if (s && !s.removed) {
      const t = this.sleep.t / Math.max(1, this.g.timeScale) * 40;
      for (let i = 0; i < 3; i++) {
        const k = ((t * 0.6 + i / 3) % 1);
        const img = pixelText(i === 1 ? 'z' : 'Z', '#cfe3ff');
        c.globalAlpha = 1 - k;
        c.drawImage(img, Math.round((s.x + s.w / 2) * 16 + r.ox + 4 + k * 8 + i * 3), Math.round((s.y + 0.2) * 16 + r.oy - k * 18 - i * 4));
      }
      c.globalAlpha = 1;
    }
  }
}

registerSystem(() => new Survival(), 20);
