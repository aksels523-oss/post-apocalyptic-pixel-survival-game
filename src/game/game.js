// The game: owns the world, player, camera, systems and the fixed-step update. Systems extend it
// through a small interface (see SYSTEMS.md):
//   { name, start(game, data), save() -> json, update(game, dt), tick20(game, dt),
//     stop(game), and optional render hooks drawFlat/collectSorted/drawWorldTop/collectLights/
//     drawWeather/drawOverlay(renderer) and UI hooks }.
import { Emitter } from '../engine/events.js';
import { Camera } from '../engine/camera.js';
import { World, ckey, ckeyX, ckeyY } from '../world/world.js';
import { townBlockFromChunks } from '../world/gen_towns.js';
import { Renderer } from '../render/renderer.js';
import { Drop } from '../entities/entity.js';
import { createEntity, registerEntity } from '../entities/registry.js';
import { ITEM } from '../data/items.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { DIFFICULTIES, START_KITS } from '../data/difficulty.js';
import { CHUNK, CHUNK_SHIFT, TILE, SAVE_VERSION, MACHINE_HZ } from '../config.js';
import { mulberry32 } from '../util/rng.js';
import { Actions } from './actions.js';
import { Fx } from './fx.js';
import { Crafting } from './crafting.js';
import { Build } from './build.js';
import { Controller } from './controller.js';
import { registerCoreActions } from './core_actions.js';
import { RECIPE } from '../data/recipes.js';
import { S } from '../art/core.js';
import '../entities/player.js';

// Sound names used by core code -> names the audio module knows.
const SFX_ALIAS = { ui_deny: 'ui_error', rotate: 'ui_click', place_soft: 'place', pickup_build: 'deconstruct', paint: 'ui_click', break: 'mine' };

registerEntity('drop', (o) => {
  const d = new Drop(o.x, o.y, o.it ? o.it.id : 'scrap', o.it ? o.it.n : 1, o.it && o.it.d);
  if (o.bag) d.bag = o.bag;
  d.pickDelay = 0;
  return d;
});

const SYSTEM_FACTORIES = [];
// Systems register a factory at import time: () => system object.
export function registerSystem(factory, order = 50) { SYSTEM_FACTORIES.push({ factory, order }); SYSTEM_FACTORIES.sort((a, b) => a.order - b.order); }

export const ACTIVE_R = 56;    // entities further than this (tiles, x + y) from the player are frozen
const UNLOAD_R = 4;            // pristine chunks beyond this chunk distance are dropped
const AUTOSAVE_S = 20;

export class Game {
  constructor({ canvas, input, save, audio, settings }) {
    this.canvas = canvas;
    this.input = input;
    this.saves = save;
    this.audio = audio;
    this.settings = settings;
    this.events = new Emitter();
    this.camera = new Camera();
    this.renderer = new Renderer(canvas, this);
    this.actions = new Actions(this);
    this.fx = new Fx(this);
    this.world = null; this.player = null; this.worldId = null; this.meta = null;
    this.systems = []; this.sys = {};
    this.paused = false; this.pauseReasons = new Set();
    this.difficulty = DIFFICULTIES.balanced;
    this.ui = null;              // set by main (UI manager)
    this.machineAcc = 0;
    this.saveTimer = 0;
    this.playTime = 0;           // seconds played in this world
    this.timeScale = 1;          // >1 while sleeping
    this.rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
    this.chunkSeq = 0;
    this.flags = {};             // misc persistent flags (tutorial steps, unlocks...)
    this.knownStations = new Set(); // station types ever built (build menu auto-craft)
    this.stats = { built: 0, mined: 0, crafted: 0, killed: 0, days: 0 };
    this.unlocks = new Set();      // research keys unlocked (recipes with r.unlock)
    this.crafting = new Crafting(this);
    this.build = new Build(this);
    this.controller = new Controller(this);
    registerCoreActions(this);
    this._tmp = [];
  }
  _resetSession() {
    this.crafting.reset(); this.build.cancel(); this.controller.reset(); this.fx.clear();
    this.timeScale = 1; this.saveTimer = 0; this.pauseReasons.delete('dead');
  }

  // ------------------------------------------------------------------ lifecycle
  get running() { return !!this.world; }
  _makeSystems() {
    this.systems = SYSTEM_FACTORIES.map((f) => f.factory());
    this.sys = {};
    for (const s of this.systems) this.sys[s.name] = s;
  }
  _makeWorld(seed, worldgen) {
    const w = new World({ seed, worldgen, events: this.events });
    w.entityFactory = (json, home) => {
      const e = createEntity(json, this);
      if (e) { e.home = home; }
      return e;
    };
    return w;
  }

  // opts: { id, name, seed, difficulty, look, worldgen }
  async startNew(opts) {
    this.stop();
    this.worldId = opts.id;
    this.difficulty = DIFFICULTIES[opts.difficulty] || DIFFICULTIES.balanced;
    this.world = this._makeWorld(opts.seed, opts.worldgen);
    this.playTime = 0; this.flags = {}; this.knownStations = new Set(); this.chunkSeq = 0; this.unlocks = new Set();
    this._resetSession();
    this.stats = { built: 0, mined: 0, crafted: 0, killed: 0, days: 0 };
    this.meta = { id: opts.id, name: opts.name, seed: opts.seed, difficulty: this.difficulty.key, created: Date.now(), look: opts.look, townsV: 1 };
    this._makeSystems();
    const [sx, sy] = opts.worldgen && opts.worldgen.findSpawn ? opts.worldgen.findSpawn(this.world) : [0, 0];
    this.player = this.makePlayer({ x: sx + 0.5, y: sy + 0.5, look: opts.look, name: opts.playerName });
    this.player.spawnX = sx + 0.5; this.player.spawnY = sy + 0.5;
    for (const [id, n] of START_KITS[this.difficulty.startKit] || []) if (ITEM[id]) this.player.inv.add(id, n);
    this._ensureChunks(true);
    this.world.addEntity(this.player);
    for (const s of this.systems) { try { s.start && s.start(this, null); } catch (e) { console.error('[sys] start', s.name, e); } }
    this.events.emit('worldStarted', { fresh: true });
    this.camera.follow(this.player.x, this.player.y, 0, true);
    this.renderer.invalidate();
    this.renderer.nightAmbient = this.difficulty.nightLight || 1;
    await this.saves.createWorld(this.serializeMeta());
    this.saveSoon(1);
  }

  async load(id, worldgenFor, onProgress) {
    this.stop();
    const { meta, chunks } = await this.saves.loadWorld(id, onProgress);
    this.worldId = id;
    this.meta = meta;
    this.difficulty = DIFFICULTIES[meta.difficulty] || DIFFICULTIES.balanced;
    this.world = this._makeWorld(meta.seed, worldgenFor(meta.seed));
    const w = this.world;
    // towns came later: in an older world they never take land the player already knows
    if (meta.townsV === undefined) meta.townBlock = townBlockFromChunks([...chunks.keys(), ...(meta.explored || [])], ckeyX, ckeyY);
    if (w.gen && w.gen.setTownBlock) w.gen.setTownBlock(meta.townBlock || []);
    w.t = meta.t || 0;
    w.nextId = Math.max(w.nextId, meta.nextId || 1);
    for (const [k, rec] of chunks) w.saved.set(k, rec);
    this.chunkSeq = meta.chunkSeq || chunks.size;
    for (const p of meta.pois || []) w.pois.set(p.x + ',' + p.y, p);
    for (const k of meta.explored || []) w.explored.add(k);
    this.playTime = meta.played || 0;
    this.flags = meta.flags || {};
    this.knownStations = new Set(meta.stations || []);
    this.unlocks = new Set(meta.unlocks || []);
    this._resetSession();
    this.crafting.load(meta.craft, RECIPE);
    this.stats = { built: 0, mined: 0, crafted: 0, killed: 0, days: 0, ...(meta.stats || {}) };
    this._makeSystems();
    const pj = meta.player || {};
    this.player = this.makePlayer(pj);
    // chunks holding structures must be live so factories keep running while you are away
    for (const k of [...w.saved.keys()]) { const rec = w.saved.get(k); if (rec && rec.structs && rec.structs.length) w.getChunk(ckeyX(k), ckeyY(k)); }
    this._ensureChunks(true);
    w.addEntity(this.player);
    const sd = meta.sys || {};
    for (const s of this.systems) { try { s.start && s.start(this, sd[s.name] || null); } catch (e) { console.error('[sys] start', s.name, e); } }
    this.events.emit('worldStarted', { fresh: false });
    this.camera.follow(this.player.x, this.player.y, 0, true);
    this.renderer.invalidate();
    this.renderer.nightAmbient = this.difficulty.nightLight || 1;
  }

  // Close the current world (after saving).
  stop() {
    if (!this.world) return;
    for (const s of this.systems) { try { s.stop && s.stop(this); } catch (e) { console.error(e); } }
    this.events.emit('worldStopped');
    this.world = null; this.player = null; this.systems = []; this.sys = {};
    this.renderer.invalidate();
  }

  makePlayer(json) {
    const e = createEntity({ t: 'player', ...json }, this);
    if (!e) throw new Error('player entity type not registered');
    e.onSpill = (slots) => this.spawnDrops(e.x, e.y, slots);
    return e;
  }

  setDifficulty(key) {
    const d = DIFFICULTIES[key]; if (!d) return;
    this.difficulty = d; this.renderer.nightAmbient = d.nightLight || 1;
    this.events.emit('difficulty', d);
    this.saveSoon(1);
  }

  // ------------------------------------------------------------------ persistence
  nextChunkSeq() { return ++this.chunkSeq; }
  serializeMeta() {
    const w = this.world;
    const sys = {};
    for (const s of this.systems) { if (s.save) { try { const d = s.save(this); if (d !== undefined && d !== null) sys[s.name] = d; } catch (e) { console.error('[sys] save', s.name, e); } } }
    const pois = [...w.pois.values()].filter((p) => p.found || p.keep).slice(0, 600);
    return {
      v: SAVE_VERSION, id: this.worldId, name: this.meta.name, seed: w.seed, difficulty: this.difficulty.key,
      created: this.meta.created || Date.now(), look: this.player ? this.player.look : this.meta.look,
      day: w.day, t: Math.round(w.t * 100) / 100, nextId: w.nextId, played: Math.round(this.playTime), chunkSeq: this.chunkSeq,
      player: this.player ? this.player.toJSON() : null, sys, pois, explored: [...w.explored].slice(-4000),
      flags: this.flags, stations: [...this.knownStations], stats: this.stats, unlocks: [...this.unlocks], craft: this.crafting.save(),
      townsV: 1, townBlock: this.meta.townBlock && this.meta.townBlock.length ? this.meta.townBlock : undefined,
    };
  }
  // Contents of a chunk for saving: structures whose origin is in it, and persistent entities
  // currently standing in it (global entities like the player and settlers are saved by systems).
  chunkExtras(k) {
    const w = this.world;
    const set = w.structsByChunk.get(k);
    const structs = set ? [...set].map((s) => s.toJSON()) : [];
    const cx = ckeyX(k), cy = ckeyY(k), ents = [];
    for (const e of w.entities) {
      if (e.removed || !e.persistent || e.global) continue;
      if ((Math.floor(e.x) >> CHUNK_SHIFT) === cx && (Math.floor(e.y) >> CHUNK_SHIFT) === cy) ents.push(e.toJSON());
    }
    return { structs, ents };
  }
  saveSoon(sec = 2) { this.saveTimer = Math.min(this.saveTimer, AUTOSAVE_S - sec); }
  async saveNow(reason = 'manual') {
    if (!this.world) return;
    this.world.markModifiedAt(Math.floor(this.player.x), Math.floor(this.player.y)); // player's area always kept
    this.saveTimer = 0;
    await this.saves.save(this, reason);
  }

  // ------------------------------------------------------------------ pausing
  setPaused(reason, on) {
    if (on) this.pauseReasons.add(reason); else this.pauseReasons.delete(reason);
    const p = this.pauseReasons.size > 0;
    if (p !== this.paused) { this.paused = p; this.events.emit('paused', p); }
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    const w = this.world;
    if (!w) { this.input.endFrame(); return; }
    if (this.paused) {
      // hand crafting keeps going while only a menu is open, so the queue visibly finishes in the craft panel
      if (this.crafting && this.crafting.queue.length && [...this.pauseReasons].every((r) => r.startsWith('panel:'))) this.crafting.update(dt);
      this.hook('pausedUpdate', dt); this.input.endFrame(); return;
    }
    const sdt = dt * this.timeScale;
    this.playTime += dt;
    w.t += sdt;
    // player control first
    if (this.controller) this.controller.update(dt);
    this.crafting.update(sdt);
    // systems
    for (const s of this.systems) if (s.update) { try { s.update(this, sdt); } catch (e) { this._sysErr(s, e); } }
    this.machineAcc += sdt;
    const mdt = 1 / MACHINE_HZ;
    let n = 0;
    while (this.machineAcc >= mdt && n < 8) {
      this.machineAcc -= mdt; n++;
      for (const s of this.systems) if (s.tick20) { try { s.tick20(this, mdt); } catch (e) { this._sysErr(s, e); } }
    }
    if (n === 8) this.machineAcc = 0;
    // entities (only near the player)
    const p = this.player, ents = w.entities;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (e.removed) continue;
      if (e !== p && !e.alwaysActive && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) > ACTIVE_R) continue;
      try { e.update(this, e === p ? dt : sdt); } catch (err) { console.error('[entity] update', e.type, err); e.removed = true; }
      if (e.kx || e.ky) e.applyKnock(w, sdt);
      if (e.kind === 'drop') this._dropPickup(e);
    }
    w.sweepEntities();
    w.rebuildGrid();
    this.fx.update(sdt);
    this._ensureChunks(false);
    this.camera.follow(p.x, p.y, dt);
    // autosave
    this.saveTimer += dt;
    if (this.saveTimer >= AUTOSAVE_S) { this.saveTimer = 0; this.saves.save(this, 'auto'); }
    this.input.endFrame();
  }
  _sysErr(s, e) {
    s._errs = (s._errs || 0) + 1;
    if (s._errs < 5) console.error('[sys]', s.name, e);
  }
  hook(name, a, b, c) {
    for (const s of this.systems) {
      const f = s[name];
      if (f) { try { f.call(s, a, b, c); } catch (e) { this._sysErr(s, e); } }
    }
    if (name === 'drawWorldTop') this.fx.draw(a);
    else if (name === 'drawOverlay') { this.build.drawOverlay(a); this.fx.drawTexts(a); this._drawHover(a); }
  }
  // Ask systems a question: first non-undefined answer wins.
  ask(name, a, b, c, d) {
    for (const s of this.systems) {
      const f = s[name];
      if (f) { try { const r = f.call(s, a, b, c, d); if (r !== undefined) return r; } catch (e) { this._sysErr(s, e); } }
    }
    return undefined;
  }

  // Keep chunks around the player generated; unload far pristine chunks.
  _ensureChunks(all) {
    const w = this.world, cam = this.camera, p = this.player;
    const pcx = Math.floor(p.x) >> CHUNK_SHIFT, pcy = Math.floor(p.y) >> CHUNK_SHIFT;
    // visible chunks are required right now
    const vx0 = Math.floor((cam.left - 48) / TILE) >> CHUNK_SHIFT, vy0 = Math.floor((cam.top - 48) / TILE) >> CHUNK_SHIFT;
    const vx1 = Math.floor((cam.left + cam.vw + 48) / TILE) >> CHUNK_SHIFT, vy1 = Math.floor((cam.top + cam.vh + 64) / TILE) >> CHUNK_SHIFT;
    for (let cy = Math.min(vy0, pcy - 1); cy <= Math.max(vy1, pcy + 1); cy++) for (let cx = Math.min(vx0, pcx - 1); cx <= Math.max(vx1, pcx + 1); cx++) w.getChunk(cx, cy);
    // preload a ring of 2 around the player, one chunk per tick
    let budget = all ? 99 : 1;
    for (let r = 1; r <= 2 && budget > 0; r++) {
      for (let cy = pcy - r; cy <= pcy + r && budget > 0; cy++) for (let cx = pcx - r; cx <= pcx + r && budget > 0; cx++) {
        if (!w.peekChunk(cx, cy)) { w.getChunk(cx, cy); budget--; }
      }
    }
    for (let cy = pcy - 1; cy <= pcy + 1; cy++) for (let cx = pcx - 1; cx <= pcx + 1; cx++) w.explored.add(ckey(cx, cy));
    // unload far pristine chunks (at most 2 per tick)
    if ((this._unloadT = (this._unloadT || 0) + 1) % 30 === 0) {
      let un = 0;
      for (const [k, c] of w.chunks) {
        if (c.modified || c.pinned) continue;
        if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cy - pcy)) > UNLOAD_R && (c.cx < vx0 || c.cx > vx1 || c.cy < vy0 || c.cy > vy1)) {
          w.unloadChunk(k); if (++un >= 2) break;
        }
      }
    }
  }

  // ------------------------------------------------------------------ render
  render(dt) {
    if (!this.world) return;
    const cam = this.camera;
    cam.update(this.paused ? 0 : dt, this.settings && this.settings.reduceMotion);
    if (this.audio && this.player) this.audio.listener(this.player.x, this.player.y);
    this.renderer.render(this.paused ? 0 : dt);
  }

  // ------------------------------------------------------------------ helpers for systems
  toast(text, opts = {}) { if (this.ui) this.ui.toast(text, opts); }
  sfx(name, opts = {}) {
    if (!this.audio) return;
    try { this.audio.play(SFX_ALIAS[name] || name, opts); } catch (e) { /* audio is optional */ }
  }
  iconUrl(key) { return S.has(key) ? S.icon(key) : ''; }
  // Sound at a world position (tile units)
  sfxAt(name, x, y, opts = {}) { this.sfx(name, { ...opts, x, y }); }
  // Give items to the player; overflow is dropped at their feet. Returns amount added to inventory.
  giveItem(id, n = 1, d = null, opts = {}) {
    if (!ITEM[id] || n <= 0) return 0;
    const p = this.player;
    const left = p.inv.add(id, n, d);
    if (left > 0) this.spawnDrop(p.x, p.y, id, left, d, { noScatter: true });
    if (!opts.silent && n - left > 0) this.events.emit('itemGained', id, n - left);
    return n - left;
  }
  spawnDrop(x, y, id, n = 1, d = null, opts = {}) {
    if (!ITEM[id] || n <= 0) return null;
    const e = new Drop(x, y, id, n, d);
    if (!opts.noScatter) { const a = this.rng() * Math.PI * 2, v = 1.4 + this.rng() * 1.6; e.vx = Math.cos(a) * v; e.vy = Math.sin(a) * v; e.vz = 9; }
    if (opts.pickDelay !== undefined) e.pickDelay = opts.pickDelay;
    this.world.addEntity(e);
    this.world.markModifiedAt(x, y);
    return e;
  }
  // Drop a list of slot objects as individual drops
  spawnDrops(x, y, slots) { for (const s of slots) if (s) this.spawnDrop(x, y, s.id, s.n, s.d); }
  // Roll a drop table [{item, n:[a,b], p}] and spawn the results.
  rollDrops(x, y, table, mult = 1) {
    if (!table) return;
    for (const d of table) {
      if (d.p !== undefined && this.rng() > d.p) continue;
      const lo = d.n ? d.n[0] : 1, hi = d.n ? d.n[1] : 1;
      const n = Math.round((lo + Math.floor(this.rng() * (hi - lo + 1))) * mult);
      if (n > 0) this.spawnDrop(x, y, d.item, n);
    }
  }
  _dropPickup(e) {
    if (e.pickDelay > 0 || e.removed) return;
    const p = this.player;
    if (!p || p.dead) return;
    const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
    if (d2 > 2.6 * 2.6) return;
    if (d2 > 0.5 * 0.5) { // magnet
      if (!p.inv.canAdd(e.item.id, 1) && !e.bag) return;
      const d = Math.sqrt(d2), sp = 7 / Math.max(0.4, d);
      e.x += (dx / d) * sp * (1 / 60); e.y += (dy / d) * sp * (1 / 60);
      return;
    }
    if (e.bag) {
      const left = [];
      for (const s of e.bag) { if (!s) continue; const l = p.inv.add(s.id, s.n, s.d); if (l > 0) left.push({ ...s, n: l }); }
      e.bag = left.length ? left : null;
      this.toast(left.length ? 'Recovered some of your things (inventory full)' : 'Recovered your backpack', { kind: 'good' });
      if (!left.length) { e.removed = true; this.world.markModifiedAt(e.x, e.y); }
      this.sfx('pickup');
      return;
    }
    const left = p.inv.add(e.item.id, e.item.n, e.item.d);
    const got = e.item.n - left;
    if (got > 0) {
      this.events.emit('itemGained', e.item.id, got);
      this.sfx('pickup', { pitch: 0.9 + this.rng() * 0.2 });
    }
    if (left > 0) e.item.n = left; else e.removed = true;
    this.world.markModifiedAt(e.x, e.y);
  }

  // Make noise that ghouls can hear (machines, fights, explosions).
  noise(x, y, amount) { this.events.emit('noise', x, y, amount); }

  // Damage an entity. Systems can intercept via the 'hurt' ask (return true to cancel).
  hurt(target, amount, source = null, opts = {}) {
    if (!target || target.dead || target.removed || amount <= 0) return 0;
    if (target.invulnerable) return 0;
    if (this.ask('beforeHurt', target, amount, { source, ...opts }) === true) return 0;
    const armor = target.armor || 0;
    const dmg = Math.max(1, amount * (opts.pierce ? 1 : 100 / (100 + armor * 8)));
    target.hp -= dmg;
    target.flash = 0.18;
    if (source && !opts.noKnock) {
      const dx = target.x - source.x, dy = target.y - source.y, d = Math.hypot(dx, dy) || 1, k = (opts.knock ?? 5) / (target.mass || 1);
      target.kx += (dx / d) * k; target.ky += (dy / d) * k;
    }
    this.fx.hitSpark(target.x, target.y - 0.5, opts.color);
    if (opts.showNumber !== false) this.fx.number(target.x, target.y - 1.2, Math.round(dmg), target === this.player ? '#ff7a6a' : '#ffe9a8');
    this.events.emit('hurt', target, dmg, source, opts);
    if (target.onHurt) target.onHurt(this, dmg, source, opts);
    if (target.hp <= 0) this.kill(target, source, opts);
    return dmg;
  }
  kill(target, source = null, opts = {}) {
    if (target.dead) return;
    target.hp = 0; target.dead = true;
    if (target.onDeath) target.onDeath(this, source, opts);
    this.events.emit('death', target, source, opts);
    if (target === this.player) this.onPlayerDeath();
    if (target !== this.player && !target.keepOnDeath) target.removed = true;
  }

  // Structures & blocks take damage (from ghouls, raiders, explosions).
  damageStruct(s, amount, source = null) {
    if (!s || s.removed || this.difficulty.freeBuild) return;
    s.hp -= amount; s.flash = 0.2;
    this.world.touchStruct(s);
    this.events.emit('structHurt', s, amount, source);
    if (s.hp <= 0) {
      this.world.removeStructure(s, { destroyed: true });
      for (const inv of s.allInvs()) this.spawnDrops(s.cx, s.cy, inv.slots);
      this.fx.burst(s.cx, s.cy, '#8a7a6a', 14);
      this.sfxAt('break', s.cx, s.cy);
    }
  }
  damageBlock(x, y, amount, source = null) {
    const w = this.world, id = w.block(x, y);
    if (!id) return false;
    const def = this.blockDef(id);
    if (!def) return false;
    const cur = w.get('bhp', x, y) + amount;
    this.renderer.shakeTile(x, y);
    if (cur >= def.hp) {
      const data = w.bdata(x, y);
      w.setBlock(x, y, 0);
      this.events.emit('blockBroken', x, y, def, source, data);
      if (!source || source === this.player || def.built) this.rollDrops(x + 0.5, y + 0.5, def.drops);
      this.fx.burst(x + 0.5, y + 0.6, def.color || '#8a7a6a', 10);
      this.sfxAt('break', x + 0.5, y + 0.5);
      return true;
    }
    w.set('bhp', x, y, cur);
    return false;
  }
  blockDef(id) { return BLOCK_BY_ID[id] || null; }

  // Outline the tile under the pointer when an action is available there.
  _drawHover(r) {
    const c = this.controller;
    if (!c.hover || !c.hover.res || this.build.active()) return;
    const t = c.hover.t, ctx = r.ctx;
    ctx.strokeStyle = c.hover.res.info.disabled ? 'rgba(255,106,90,0.7)' : 'rgba(255,244,220,0.55)';
    ctx.lineWidth = 1;
    if (t.ent) { const e = t.ent; ctx.strokeRect(Math.round(e.x * 16 + r.ox) - 6.5, Math.round(e.y * 16 + r.oy) - 18.5, 13, 20); return; }
    const s = t.struct;
    if (s) ctx.strokeRect(s.x * 16 + r.ox + 0.5, s.y * 16 + r.oy + 0.5, s.w * 16 - 1, s.h * 16 - 1);
    else ctx.strokeRect(t.x * 16 + r.ox + 0.5, t.y * 16 + r.oy + 0.5, 15, 15);
  }

  // ------------------------------------------------------------------ eating & items
  // Eat/drink/use the item in inventory slot i.
  consume(i) {
    const p = this.player, s = p.inv.slots[i];
    if (!s) return false;
    const d = ITEM[s.id];
    if (!d || !d.food) return false;
    if (this.ask('beforeConsume', s.id) === false) return false;
    const f = d.food, st = p.stats;
    if (f.hunger) st.hunger = Math.max(0, Math.min(100, st.hunger + f.hunger));
    if (f.thirst) st.thirst = Math.max(0, Math.min(100, st.thirst + f.thirst));
    if (f.energy) st.energy = Math.max(0, Math.min(100, st.energy + f.energy));
    if (f.stamina) st.stamina = Math.max(0, Math.min(100, st.stamina + f.stamina));
    if (f.health) { if (f.health > 0) p.hp = Math.min(p.maxHp, p.hp + f.health); else this.hurt(p, -f.health, null, { pierce: true, noKnock: true }); }
    if (f.warm) st.warmth = Math.min(100, st.warmth + f.warm);
    p.inv.removeAt(i, 1);
    if (d.returns) this.giveItem(d.returns, 1, null, { silent: true });
    p.swing(0.25);
    this.sfx(f.thirst && !f.hunger ? 'drink' : d.cat === 'med' ? 'craft' : 'eat');
    this.events.emit('consumed', s.id);
    return true;
  }
  // Pick the best food for whatever need is lowest (F key).
  eatBest() {
    const p = this.player, st = p.stats;
    const hurt = p.hp < p.maxHp * 0.5;
    let best = -1, bs = 0;
    for (let i = 0; i < p.inv.size; i++) {
      const s = p.inv.slots[i]; if (!s) continue;
      const f = ITEM[s.id] && ITEM[s.id].food; if (!f) continue;
      if ((f.health || 0) < 0) continue;
      let score = Math.min(f.hunger || 0, 100 - st.hunger) * (st.hunger < 60 ? 1.5 : 0.5) + Math.min(f.thirst || 0, 100 - st.thirst) * (st.thirst < 60 ? 1.5 : 0.5) + (hurt ? (f.health || 0) * 2 : 0) + Math.min(f.energy || 0, 100 - st.energy) * 0.3;
      score -= (ITEM[s.id].value || 1) * 0.05;
      if (score > bs) { bs = score; best = i; }
    }
    if (best < 0) { this.toast(this.difficulty.needs ? 'Nothing good to eat or drink' : 'You are not hungry'); return false; }
    return this.consume(best);
  }

  // ------------------------------------------------------------------ fainting
  onPlayerDeath() {
    const p = this.player;
    this.setPaused('dead', true);
    this.events.emit('playerDied');
    this.toast('You fainted…', { kind: 'bad', time: 4 });
    return p;
  }
  respawn() {
    const p = this.player, w = this.world;
    if (this.difficulty.death === 'bag') {
      const slots = p.inv.slots.filter(Boolean).map((s) => ({ ...s }));
      if (slots.length) {
        const bag = this.spawnDrop(p.x, p.y, 'big_pack', 1, null, { noScatter: true, pickDelay: 2 });
        if (bag) { bag.bag = slots; bag.item = { id: 'big_pack', n: 1 }; bag.isBag = true; }
        p.inv.slots.fill(null); p.inv.changed();
        this.flags.lastBag = { x: Math.round(p.x), y: Math.round(p.y), day: w.day };
      }
    }
    let x = p.spawnX, y = p.spawnY;
    if (p.bed) { const s = w.structAt(p.bed.x, p.bed.y); if (s && s.def.kind === 'bed') { x = s.x + s.w / 2; y = s.y + s.h + 0.5; } else p.bed = null; }
    p.x = x; p.y = y;
    if (w.collides(p.x, p.y, p.r, p)) { for (let r = 1; r < 6; r++) { let ok = false; for (let a = 0; a < 8 && !ok; a++) { const nx = x + Math.cos(a * 0.785) * r, ny = y + Math.sin(a * 0.785) * r; if (!w.collides(nx, ny, p.r, p)) { p.x = nx; p.y = ny; ok = true; } } if (ok) break; } }
    p.dead = false; p.hp = p.maxHp * 0.6; p.kx = p.ky = 0;
    p.stats.hunger = Math.max(p.stats.hunger, 50); p.stats.thirst = Math.max(p.stats.thirst, 50); p.stats.energy = Math.max(p.stats.energy, 50); p.stats.stamina = 100; p.stats.warmth = 50;
    this.controller.reset();
    this.camera.follow(p.x, p.y, 0, true);
    this.setPaused('dead', false);
    this.events.emit('playerRespawned');
    this.saveSoon(1);
  }
}
