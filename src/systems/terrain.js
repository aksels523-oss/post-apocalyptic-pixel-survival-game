// Terrain & farming: dig pits (water floods in), fill with dirt, break old pavement, till, plant
// seeds and saplings, water, fertilize, fish, drink; crops/saplings/bushes grow each game hour;
// rain waters fields; bloom emitters and the Terraformer bring dead land back to life.
import { registerSystem } from '../game/game.js';
import { ITEM } from '../data/items.js';
import { G, GROUND_BY_ID } from '../data/ground.js';
import { O, OBJ_BY_ID, SEED_TO_CROP, SAPLING_GROWS_INTO } from '../data/objects.js';
import { HOUR_SECONDS, CHUNK, CHUNK_SHIFT } from '../config.js';
import { bestTool } from '../game/core_actions.js';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const CAN_MAX = 20;
const DEAD_GROUND = new Set([G.dead_soil, G.cracked_earth, G.sand, G.gravel, G.mud, G.dirt]);

function heldId(t) { return t.slot ? t.slot.id : null; }
function heldTool(t, type) { const d = t.slot && ITEM[t.slot.id]; return d && d.tool && (d.tool.type === type || (d.tool.type === 'multi' && type !== 'can' && type !== 'rod')) ? d.tool : null; }
function emptyTile(t) { return !t.obj && !t.struct && !t.block && !t.floor; }

class Terrain {
  constructor() { this.name = 'terrain'; this.hourAcc = 0; this.flood = []; this.floodT = 0; this.fishing = null; this.lastDryDay = 0; this.greeners = new Set(); }
  start(game, data) {
    this.g = game;
    this.hourAcc = 0; this.flood = []; this.fishing = null;
    this.lastDryDay = data && data.dry || game.world.day;
    this.greeners.clear();
    for (const s of game.world.structs.values()) this._track(s);
    const add = (s) => this._track(s);
    this._un = [game.events.on('structAdded', add), game.events.on('structLoaded', add), game.events.on('structRemoved', (s) => this.greeners.delete(s))];
    this._registerActions(game);   // replaces handlers by id: closures must point at this (live) instance
  }
  stop() { for (const u of this._un || []) u(); this.fishing = null; }
  save() { return { dry: this.lastDryDay }; }
  _track(s) { const k = s.def.kind; if (s.st.town) return; if (k === 'bloomer' || k === 'terraformer' || k === 'sprinkler' || k === 'collector' || k === 'planter' || k === 'scarecrow') this.greeners.add(s); }

  // ---------------------------------------------------------------- actions
  _registerActions(game) {
    const A = game.actions, self = this;
    const ok = (g, t, info) => ({ reach: 2.4, kind: 'interact', anim: 'use', ...info });
    // fishing rod on water
    A.register({
      id: 'fish', prio: 47,
      test(g, t) { if (!heldTool(t, 'rod') || !g.world.isWater(t.x, t.y)) return null; return ok(g, t, { label: self.fishing ? 'Reel in' : 'Cast your line', icon: 'i:fishing_rod', reach: 5 }); },
      run(g, t) { self.castOrReel(t); return false; },
    });
    // watering can: refill at water, water soil
    A.register({
      id: 'water', prio: 46,
      test(g, t) {
        if (!heldTool(t, 'can')) return null;
        const w = g.world, d = t.slot.d || {}, n = d.w || 0;
        const well = t.struct && t.struct.def.kind === 'well';
        if (w.isWater(t.x, t.y) || well) return ok(g, t, { label: `Fill the watering can${well ? ' at the well' : ''} (${n}/${CAN_MAX})`, icon: 'i:watering_can', reach: 3 });
        if (t.ground === G.tilled || (t.struct && t.struct.def.kind === 'planter' && !t.struct.st.wet)) return n > 0 ? ok(g, t, { label: `Water the soil (${n} left)`, icon: 'i:watering_can', repeat: false }) : ok(g, t, { label: 'The can is empty: click water to fill it', disabled: 'empty', icon: 'i:watering_can' });
        return null;
      },
      run(g, t) {
        const w = g.world, sl = g.player.inv.slots[g.player.hot]; if (!sl) return false;
        g.player.swing(0.3);
        if (w.isWater(t.x, t.y) || (t.struct && t.struct.def.kind === 'well')) { sl.d = { ...(sl.d || {}), w: CAN_MAX }; g.player.inv.changed(); g.sfxAt('water_splash', t.x + 0.5, t.y + 0.5); g.fx.splash && g.fx.splash(t.x + 0.5, t.y + 0.5); return false; }
        let n = (sl.d && sl.d.w) || 0; if (n <= 0) return false;
        // water a 3-wide line facing away from the player (or just the tile)
        const tiles = [[t.x, t.y]];
        for (const [x, y] of tiles) {
          const s = w.structAt(x, y);
          if (s && s.def.kind === 'planter') { s.st.wet = true; w.touchStruct(s); }
          else if (w.ground(x, y) === G.tilled) w.setGround(x, y, G.tilled_wet);
        }
        sl.d = { ...(sl.d || {}), w: n - 1 }; g.player.inv.changed();
        g.sfxAt('water_splash', t.x + 0.5, t.y + 0.5, { vol: 0.6 });
        g.fx.burst(t.x + 0.5, t.y + 0.7, '#6fb3e0', 5, { speed: 1 });
        g.events.emit('watered', t.x, t.y);
        return false;
      },
    });
    // plant seeds / saplings
    A.register({
      id: 'plant', prio: 45,
      test(g, t) {
        const id = heldId(t); if (!id) return null; const d = ITEM[id]; if (!d) return null;
        if (d.seed) {
          const s = t.struct;
          if (s && s.def.kind === 'planter') return s.st.crop ? null : ok(g, t, { label: `Plant ${d.name} in the planter`, icon: 'i:' + id, repeat: false });
          if (t.obj || t.struct || t.block) return null;
          if (t.ground === G.tilled || t.ground === G.tilled_wet) return ok(g, t, { label: `Plant ${d.name}`, icon: 'i:' + id });
          const gd = GROUND_BY_ID[t.ground];
          if (gd && gd.till && !t.floor) return ok(g, t, { label: 'Till the soil first (hold a hoe)', icon: 'i:hoe', disabled: 'till first' });
          return null;
        }
        if (d.plant) {   // planted as it is, anywhere on land, floors too (a glowcap)
          const gd = GROUND_BY_ID[t.ground];
          if (t.obj || t.struct || t.block || !gd || gd.water) return null;
          return ok(g, t, { label: `Plant ${d.name}`, icon: 'i:' + id });
        }
        if (d.sapling !== undefined) {
          if (!emptyTile(t)) return null;
          const gd = GROUND_BY_ID[t.ground];
          if (!gd || !gd.fertile) return ok(g, t, { label: 'Saplings need soil', disabled: 'soil', icon: 'i:' + id });
          return ok(g, t, { label: `Plant ${d.name}`, icon: 'i:' + id });
        }
        return null;
      },
      run(g, t) {
        const w = g.world, p = g.player, id = heldId(t), d = ITEM[id];
        if (!d || !p.inv.has(id)) return false;
        p.swing(0.3);
        if (d.seed) {
          const s = w.structAt(t.x, t.y);
          if (s && s.def.kind === 'planter') { s.st.crop = d.seed; s.st.stage = 0; s.st.prog = 0; w.touchStruct(s); }
          else { const crop = SEED_TO_CROP[id] || d.seed; if (!O[crop]) return false; w.setObj(t.x, t.y, O[crop], 0); }
        } else if (d.plant) { if (!O[d.plant]) return false; w.setObj(t.x, t.y, O[d.plant], 0); }
        else w.setObj(t.x, t.y, O.sapling, d.sapling & 3);
        p.inv.remove(id, 1);
        g.sfxAt('plant', t.x + 0.5, t.y + 0.5);
        g.fx.burst(t.x + 0.5, t.y + 0.8, '#7fb04a', 4, { speed: 0.8 });
        g.events.emit('planted', id, t.x, t.y);
        return false;
      },
    });
    // fertilizer: revive soil 3x3 (5x5 with research)
    A.register({
      id: 'fertilize', prio: 44,
      test(g, t) {
        if (heldId(t) !== 'fertilizer' || t.block || (t.struct && t.struct.def.kind !== 'planter')) return null;
        const od = OBJ_BY_ID[t.obj];
        return ok(g, t, { label: od && od.crop ? 'Fertilize the crop (+yield)' : 'Spread fertilizer (revives the land)', icon: 'i:fertilizer' });
      },
      run(g, t) {
        const w = g.world, p = g.player; if (!p.inv.has('fertilizer')) return false;
        p.swing(0.3); p.inv.remove('fertilizer', 1);
        const R = (g.ask('fertR') ?? (g.unlocks.has('soil_revival') ? 2 : 1));
        const od = OBJ_BY_ID[t.obj];
        if (od && od.crop) w.setOdata(t.x, t.y, t.odata | 16);
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) self.revive(t.x + dx, t.y + dy, 1, true);
        g.sfxAt('plant', t.x + 0.5, t.y + 0.5, { pitch: 0.8 });
        g.fx.burst(t.x + 0.5, t.y + 0.6, '#8fd06a', 12, { speed: 1.6 });
        g.events.emit('fertilized', t.x, t.y);
        return false;
      },
    });
    // fill pits / water with dirt (or sand / stone)
    A.register({
      id: 'fill', prio: 43,
      test(g, t) {
        const id = heldId(t); if (id !== 'dirt' && id !== 'sand' && id !== 'stone') return null;
        if (t.obj || t.struct || t.block) return null;
        const gd = GROUND_BY_ID[t.ground]; if (!gd || !gd.fill) return null;
        const n = gd.fill.n || 1, have = g.player.inv.count(id);
        if (have < n) return ok(g, t, { label: `Needs ${n} ${ITEM[id].name.toLowerCase()} to fill`, disabled: 'more', icon: 'i:' + id });
        return ok(g, t, { label: `Fill ${gd.name.toLowerCase()} (${n} ${ITEM[id].name.toLowerCase()})`, icon: 'i:' + id, repeat: false });
      },
      run(g, t) {
        const w = g.world, p = g.player, id = heldId(t), gd = GROUND_BY_ID[w.ground(t.x, t.y)];
        if (!gd || !gd.fill || !p.inv.has(id, gd.fill.n || 1)) return false;
        p.swing(0.3); p.inv.remove(id, gd.fill.n || 1);
        const to = id === 'sand' && gd.fill.to === 'dirt' ? 'sand' : id === 'stone' && gd.fill.to === 'dirt' ? 'gravel' : gd.fill.to;
        w.setGround(t.x, t.y, G[to]);
        g.sfxAt('fill', t.x + 0.5, t.y + 0.5);
        g.fx.burst(t.x + 0.5, t.y + 0.7, '#7c5436', 6);
        g.events.emit('terrain', 'fill', t.x, t.y);
        return false;
      },
    });
    // hoe: till soil
    A.register({
      id: 'till', prio: 42,
      test(g, t) {
        if (!heldTool(t, 'hoe') || !emptyTile(t)) return null;
        const gd = GROUND_BY_ID[t.ground]; if (!gd || !gd.till) return null;
        return ok(g, t, { label: 'Till the soil', icon: 'i:' + t.slot.id });
      },
      run(g, t) {
        const w = g.world; g.player.swing(0.32);
        w.setGround(t.x, t.y, w.isWater(t.x, t.y) ? w.ground(t.x, t.y) : G.tilled);
        if (w.life(t.x, t.y) < 1) w.setLife(t.x, t.y, 1);
        g.sfxAt('till', t.x + 0.5, t.y + 0.5);
        g.fx.burst(t.x + 0.5, t.y + 0.7, '#613a22', 5, { speed: 1 });
        g.events.emit('terrain', 'till', t.x, t.y);
        return false;
      },
    });
    // shovel: dig (and floods), pickaxe: break pavement
    A.register({
      id: 'dig', prio: 36,
      test(g, t) {
        if (!emptyTile(t)) return null;
        const gd = GROUND_BY_ID[t.ground]; if (!gd) return null;
        if (heldTool(t, 'shovel') && gd.dig) return ok(g, t, { label: gd.dig.to === 'pit' ? `Dig a pit${self.nextToWater(t.x, t.y) ? ' (water will flood in)' : ''}` : 'Shovel the snow away', icon: 'i:' + t.slot.id, kind: 'gather' });
        if (heldTool(t, 'pick') && gd.hard) return ok(g, t, { label: `Break up ${gd.name.toLowerCase()}`, icon: 'i:' + t.slot.id, kind: 'gather' });
        return null;
      },
      run(g, t) {
        const w = g.world, gd = GROUND_BY_ID[w.ground(t.x, t.y)]; if (!gd) return false;
        const p = g.player; p.swing(0.35);
        const rule = heldTool(t, 'shovel') ? gd.dig : gd.hard; if (!rule) return false;
        w.setGround(t.x, t.y, G[rule.to]);
        w.setLife(t.x, t.y, 0);
        if (rule.item) g.giveItem(rule.item, 1);
        g.sfxAt(gd.hard ? 'mine' : 'dig', t.x + 0.5, t.y + 0.5);
        g.fx.burst(t.x + 0.5, t.y + 0.7, gd.color || '#7c5436', 7, { speed: 1.2 });
        g.renderer.shakeTile(t.x, t.y);
        if (rule.to === 'pit') self.checkFlood(t.x, t.y);
        g.events.emit('terrain', 'dig', t.x, t.y);
        return false;
      },
    });
    // drink from water with an empty hand
    A.register({
      id: 'drink', prio: 8,
      test(g, t) { if (t.slot || !g.world.isWater(t.x, t.y) || !g.difficulty.needs) return null; return ok(g, t, { label: 'Drink (untreated water)', icon: 'ui:thirst', reach: 2.6 }); },
      run(g, t) {
        const p = g.player; p.swing(0.3);
        p.stats.thirst = Math.min(100, p.stats.thirst + 14);
        if (g.rng() < 0.35) { g.hurt(p, 3, null, { pierce: true, noKnock: true }); g.toast('That water tasted off. Boil it at a campfire next time.', { kind: 'bad' }); }
        g.sfx('drink');
        return false;
      },
    });
  }

  nextToWater(x, y) { const w = this.g.world; for (const [dx, dy] of N4) if (w.isWater(x + dx, y + dy)) return true; return false; }
  checkFlood(x, y) {
    if (!this.nextToWater(x, y)) return;
    this.flood.push([x, y]);
  }
  _floodStep(game) {
    const w = game.world;
    let n = Math.min(this.flood.length, 3);
    while (n-- > 0) {
      const [x, y] = this.flood.shift();
      if (w.ground(x, y) !== G.pit || w.structAt(x, y) || w.block(x, y)) continue;
      w.setGround(x, y, G.water_shallow);
      w.setObj(x, y, 0);
      game.fx.burst(x + 0.5, y + 0.6, '#6fb3e0', 4, { speed: 0.8 });
      if (game.rng() < 0.5) game.sfxAt('water_splash', x + 0.5, y + 0.5, { vol: 0.5 });
      for (const [dx, dy] of N4) if (w.isLoaded(x + dx, y + dy) && w.ground(x + dx, y + dy) === G.pit && this.flood.length < 400) this.flood.push([x + dx, y + dy]);
    }
  }

  // Bring a tile back to life. strength: 1 normal, 2 strong (terraformer).
  revive(x, y, strength = 1, fertilizer = false) {
    const w = this.g.world;
    if (!w.isLoaded(x, y) || w.block(x, y) || w.isWater(x, y)) return false;
    const gid = w.ground(x, y), gd = GROUND_BY_ID[gid];
    if (!gd) return false;
    let changed = false;
    if (gid === G.dead_soil || gid === G.cracked_earth || gid === G.mud) { w.setGround(x, y, strength > 1 || fertilizer ? G.grass : G.dirt); changed = true; }
    else if (gid === G.dirt && !w.floor(x, y) && (strength > 1 || this.g.rng() < 0.6)) { w.setGround(x, y, G.grass); changed = true; }
    else if (strength > 1 && (gid === G.sand || gid === G.gravel) && this.g.rng() < 0.35) { w.setGround(x, y, G.dirt); changed = true; }
    else if (strength > 1 && gid === G.tar && this.g.rng() < 0.2) { w.setGround(x, y, G.mud); changed = true; }
    if (w.ground(x, y) === G.grass || gd.farm) {
      const l = w.life(x, y);
      if (l < 3) { w.setLife(x, y, l + 1); changed = true; }
    }
    // dead trees leaf out, dry scrub becomes a shrub
    const od = OBJ_BY_ID[w.obj(x, y)];
    if (od && strength > 1) {
      if (od.key === 'tree_dead' && this.g.rng() < 0.25) { w.setObj(x, y, O.tree_oak, 0); changed = true; }
      else if (od.key === 'dead_bush') { w.setObj(x, y, O.bush, 0); changed = true; }
    }
    return changed;
  }

  // ---------------------------------------------------------------- fishing
  castOrReel(t) {
    const g = this.g, p = g.player;
    if (this.fishing) {
      const f = this.fishing; this.fishing = null;
      if (f.bite > 0 && f.t >= f.bite && f.t < f.bite + 1.6) this._catch(f); else g.toast('Nothing on the line.');
      return;
    }
    this.fishing = { x: t.x + 0.5, y: t.y + 0.5, t: 0, bite: 2.5 + g.rng() * 6, px: p.x, py: p.y };
    p.swing(0.4);
    g.sfx('fishing_cast');
  }
  _catch(f) {
    const g = this.g, w = g.world;
    const cold = w.gen && w.gen.baseTempAt && w.gen.baseTempAt(Math.floor(f.x), Math.floor(f.y)) < 4;
    const r = g.rng();
    const id = r < 0.08 ? 'scrap' : r < 0.12 && ITEM.relic_scrap ? 'relic_scrap' : 'fish';
    g.giveItem(id, 1 + (id === 'fish' && g.rng() < (cold ? 0.35 : 0.2) ? 1 : 0));
    g.sfx('pickup'); g.sfx('water_splash');
    g.fx.splash && g.fx.splash(f.x, f.y);
    g.events.emit('fished', id);
  }
  _fishUpdate(game, dt) {
    const f = this.fishing, p = game.player;
    if (Math.hypot(p.x - f.px, p.y - f.py) > 0.6 || p.held && !ITEM[p.held.id].tool) { this.fishing = null; return; }
    const before = f.t;
    f.t += dt;
    if (before < f.bite && f.t >= f.bite) { game.sfx('fishing_bite'); game.fx.text && game.fx.text(f.x, f.y - 0.8, '!', '#ffe9a8'); }
    // trackpad friendly: a bite you don't react to is still caught most of the time
    if (f.t >= f.bite + 1.3) { this.fishing = null; if (game.rng() < 0.75) this._catch(f); else game.toast('It got away…'); }
  }
  drawWorldTop(r) {
    const f = this.fishing; if (!f) return;
    const p = this.g.player, c = r.ctx;
    const x0 = Math.round(p.x * 16 + r.ox + (p.dir === 2 ? -6 : 6)), y0 = Math.round(p.y * 16 + r.oy - 18);
    const bob = f.t >= f.bite && f.t < f.bite + 1.6 ? Math.round(Math.sin(f.t * 30) * 1.5) + 1 : Math.round(Math.sin(f.t * 3));
    const x1 = Math.round(f.x * 16 + r.ox), y1 = Math.round(f.y * 16 + r.oy) + bob;
    c.strokeStyle = 'rgba(240,236,220,0.75)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x0 + 0.5, y0 + 0.5); c.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 6, x1 + 0.5, y1 + 0.5); c.stroke();
    c.fillStyle = '#e8483a'; c.fillRect(x1 - 1, y1 - 1, 3, 2); c.fillStyle = '#fff4dc'; c.fillRect(x1 - 1, y1 - 2, 3, 1);
  }

  // ---------------------------------------------------------------- growth (each game hour)
  update(game, dt) {
    if (!game.player) return;
    if (this.flood.length) { this.floodT -= dt; if (this.floodT <= 0) { this.floodT = 0.14; this._floodStep(game); } }
    if (this.fishing) this._fishUpdate(game, dt);
    this.hourAcc += dt;
    if (this.hourAcc >= HOUR_SECONDS) { this.hourAcc -= HOUR_SECONDS; this._hour(game); }
    // continuous greening devices (every 2 s of game time)
    this._gT = (this._gT || 0) + dt;
    if (this._gT >= 2) { const step = this._gT; this._gT = 0; for (const s of this.greeners) if (!s.removed) this._device(game, s, step); }
  }
  _hour(game) {
    const w = game.world, rng = game.rng, wi = game.weatherInfo ? game.weatherInfo() : null;
    const raining = !!(wi && wi.wet);
    const morning = w.hour >= 6 && w.hour < 7;
    const dryOut = morning && w.day !== this.lastDryDay;
    if (dryOut) this.lastDryDay = w.day;
    for (const c of w.chunks.values()) {
      if (c.town) continue;   // a town grows its own fields (towns system)
      const x0 = c.cx << CHUNK_SHIFT, y0 = c.cy << CHUNK_SHIFT;
      const obj = c.obj, od8 = c.odata, gr = c.ground;
      let any = false;
      for (let i = 0; i < CHUNK * CHUNK; i++) {
        const g0 = gr[i];
        if (g0 === G.tilled || g0 === G.tilled_wet) {
          if (raining && g0 === G.tilled) { w.setGround(x0 + (i & (CHUNK - 1)), y0 + (i >> CHUNK_SHIFT), G.tilled_wet); }
          else if (dryOut && g0 === G.tilled_wet && !raining) { w.setGround(x0 + (i & (CHUNK - 1)), y0 + (i >> CHUNK_SHIFT), G.tilled); }
          any = true;
        }
        const oid = obj[i]; if (!oid) continue;
        const od = OBJ_BY_ID[oid]; if (!od) continue;
        const x = x0 + (i & (CHUNK - 1)), y = y0 + (i >> CHUNK_SHIFT);
        if (od.crop) {
          const v = od8[i], stage = v & 7; if (stage >= 4) continue;
          const wet = gr[i] === G.tilled_wet || raining;
          const stageHours = od.crop.hours / 4;
          let rate = (8 / stageHours) * (wet ? 1 : 0.3) * (v & 16 ? 1.4 : 1);
          let prog = (v >> 5) & 7;
          prog += Math.floor(rate) + (rng() < rate % 1 ? 1 : 0);
          let st = stage;
          while (prog >= 8 && st < 4) { prog -= 8; st++; }
          if (st >= 4) prog = 0;
          w.setOdata(x, y, (v & 24) | st | (prog << 5));
          if (st === 4 && stage < 4) game.events.emit('cropRipe', od, x, y);
        } else if (od.key === 'sapling') {
          if (rng() < 1 / (od.grow ? od.grow.hours : 72)) w.setObj(x, y, O[SAPLING_GROWS_INTO[od8[i] & 3]] || O.tree_oak, 0);
        } else if (od.harvest && (od8[i] & 128)) {
          if (rng() < 1 / od.harvest.regrowHours) w.setOdata(x, y, od8[i] & 127);
        }
      }
      void any;
    }
    // planter boxes
    for (const s of this.greeners) {
      if (s.removed || s.def.kind !== 'planter' || !s.st.crop) continue;
      const crop = OBJ_BY_ID[O[SEED_TO_CROP[s.st.crop]]]; if (!crop || s.st.stage >= 4) continue;
      const rate = (8 / (crop.crop.hours / 4)) * (s.st.wet || raining ? 1 : 0.3);
      s.st.prog = (s.st.prog || 0) + rate;
      while (s.st.prog >= 8 && s.st.stage < 4) { s.st.prog -= 8; s.st.stage++; }
      if (dryOut) s.st.wet = false;
      w.touchStruct(s);
    }
  }
  // sprinklers water every morning; collectors fill; bloomers and the terraformer heal the land
  _device(game, s, dt) {
    const w = game.world, k = s.def.kind, rng = game.rng;
    if (k === 'sprinkler') {
      s.working = !!s.powered && w.hour >= 6 && w.hour < 6.5;
      if (s.working) { const R = s.def.range || 2; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const x = s.x + dx, y = s.y + dy; if (w.ground(x, y) === G.tilled) w.setGround(x, y, G.tilled_wet); const ps = w.structAt(x, y); if (ps && ps.def.kind === 'planter') ps.st.wet = true; } }
      return;
    }
    if (k === 'collector') {
      const wi = game.weatherInfo ? game.weatherInfo() : null;
      const product = s.def.product || 'clean_water';
      let rate = (s.def.rate || 1 / 60) * dt;
      if (product === 'clean_water' && wi && wi.wet) rate *= 4;
      if (product === 'honey') { let fl = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const od = OBJ_BY_ID[w.obj(s.x + dx, s.y + dy)]; if (od && (od.key === 'flowers' || od.key === 'crop_flowers')) fl++; } rate *= 1 + Math.min(4, fl * 0.35); }
      s.st.acc = (s.st.acc || 0) + rate;
      if (s.st.acc >= 1 && s.outs && ITEM[product]) { if (s.outs.add(product, 1) === 0) { s.st.acc -= 1; w.touchStruct(s); } else s.st.acc = 1; }
      s.working = s.st.acc > 0.05;
      return;
    }
    if (k === 'bloomer') {
      s.working = !!s.powered && !!(s.st.fert > 0 || (s.ins && s.ins.count('fertilizer') > 0));
      if (!s.working) return;
      if (!(s.st.fert > 0) && s.ins.take('fertilizer')) { s.st.fert = 60; w.touchStruct(s); }
      const R = s.def.range || 6;
      for (let n = 0; n < 3; n++) {
        const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R;
        if (this.revive(Math.round(s.x + 0.5 + Math.cos(a) * d), Math.round(s.y + 0.5 + Math.sin(a) * d), 1)) s.st.fert -= 1;
      }
      if (rng() < 0.15) this._sprout(Math.round(s.x + (rng() - 0.5) * R * 2), Math.round(s.y + (rng() - 0.5) * R * 2));
      return;
    }
    if (k === 'terraformer') this._terraform(game, s, dt);
  }
  _sprout(x, y) {
    const w = this.g.world, rng = this.g.rng;
    if (!w.isLoaded(x, y) || w.obj(x, y) || w.structAt(x, y) || w.block(x, y) || w.floor(x, y)) return;
    if (w.ground(x, y) !== G.grass || w.life(x, y) < 2) return;
    const r = rng();
    w.setObj(x, y, r < 0.45 ? O.tall_grass : r < 0.75 ? O.flowers : r < 0.85 ? O.berry_bush : r < 0.93 ? O.sapling : O.bush, r < 0.75 && r >= 0.45 ? Math.floor(rng() * 4) : r >= 0.85 && r < 0.93 ? Math.floor(rng() * 4) : 0);
  }
  _terraform(game, s, dt) {
    const st = s.st;
    const maxR = 40 + (game.ask('terraR') ?? (game.unlocks.has('terraformer_range') ? 24 : 0));
    const fed = st.gel > 0 || (s.ins && s.ins.count('bio_gel') > 0);
    s.working = !!s.powered && fed && s.power > 0.5;
    if (!s.working) return;
    if (!(st.gel > 0)) { if (s.ins.take('bio_gel')) { st.gel = 90; game.world.touchStruct(s); } }
    st.gel -= dt;
    st.r = Math.min(maxR, (st.r || 4) + dt * 0.06);
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2, R = st.r, rng = game.rng;
    let healed = 0;
    for (let n = 0; n < 14; n++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R;
      const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d);
      if (this.revive(x, y, 2)) healed++;
      if (rng() < 0.08) this._sprout(x, y);
    }
    st.healed = (st.healed || 0) + healed;
    if (!st.done && st.r >= maxR) { st.done = true; game.events.emit('terraformed', s); }
    game.world.touchStruct(s);
  }
}

registerSystem(() => new Terrain(), 30);
export { DEAD_GROUND };
