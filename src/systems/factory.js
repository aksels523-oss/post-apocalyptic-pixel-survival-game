// Factory: conveyor belts (curves, side-loading, splitters, sorters, junctions, tunnels), grabber
// arms, drills, pumps, crafting machines (fuel or power, auto or chosen recipe), and the power grid
// (generators, solar, wind, batteries, poles and towers with wires). Machines get a control panel.
import { registerSystem } from '../game/game.js';
import { ITEM, isFuel } from '../data/items.js';
import { RECIPE, recipesFor } from '../data/recipes.js';
import { ORE_BY_ID } from '../data/ores.js';
import { DIRS } from '../config.js';
import { S } from '../art/core.js';
import { h, icon, button, itemName } from '../ui/ui.js';
import { watch, quickMoveFactory, fuelRow } from '../ui/panels.js';
import { ARM_CLAW, WIRE } from '../art/machines.js';

const SPACING = 0.5;          // min distance between items on one belt tile
const POWER_KINDS = new Set(['generator', 'solar', 'wind', 'battery', 'pole']);
// How many tiles around itself a power node powers machines: poles by their supply, generators and the like 2.
const supplyOf = (n) => (n.def.kind === 'pole' ? n.def.supply ?? 3 : 2);
const LOGI = new Set(['belt', 'splitter', 'junction', 'tunnel']);
const rightOf = (d) => (d + 1) & 3, leftOf = (d) => (d + 3) & 3;

function needOf(r, id) { return (r && r.inputs && r.inputs[id]) || 0; }
function hasInputs(inv, r) { for (const [id, n] of Object.entries(r.inputs)) if (inv.count(id) < n) return false; return true; }
function takeInputs(inv, r) { for (const [id, n] of Object.entries(r.inputs)) inv.remove(id, n); }

class Factory {
  constructor() {
    this.name = 'factory';
    this.belts = new Set(); this.arms = new Set(); this.machines = new Set(); this.drills = new Set(); this.splitters = new Set();
    this.power = new Set(); this.consumers = new Set(); this.nets = []; this.netDirty = true; this.noiseT = 0; this.groupCache = new Map();
  }
  start(game) {
    this.g = game;
    for (const set of this._sets()) set.clear();
    this.groupCache.clear();
    for (const s of game.world.structs.values()) this._add(s, true);
    for (const s of this.belts) this._shape(s);
    const on = (s) => { this._add(s); this._near(s); this.netDirty = true; };
    this._un = [
      game.events.on('structAdded', on), game.events.on('structLoaded', (s) => { this._add(s, true); this._near(s); this.netDirty = true; }),
      game.events.on('structRemoved', (s) => { this._remove(s); this._near(s); this.netDirty = true; }),
      // pristine chunks unload their (worldgen) structures without a structRemoved event
      game.events.on('chunkUnloaded', () => { const W = game.world.structs; for (const set of this._sets()) for (const s of set) if (!W.has(s.id)) set.delete(s); this.netDirty = true; }),
    ];
    this.netDirty = true;
  }
  stop() { for (const u of this._un || []) u(); this._un = null; }
  _sets() { return [this.belts, this.arms, this.machines, this.drills, this.splitters, this.power, this.consumers]; }
  save() { return null; }

  _add(s, loaded = false) {
    if (s.st.town) return;   // a town's lamps and machines are run by the towns system
    const k = s.def.kind;
    if (k === 'belt') { this.belts.add(s); s.alwaysAnim = true; }
    else if (k === 'arm') this.arms.add(s);
    else if (k === 'machine') this.machines.add(s);
    else if (k === 'drill' || k === 'pump') this.drills.add(s);
    else if (k === 'splitter') { this.splitters.add(s); s.alwaysAnim = true; }
    else if (k === 'tunnel') { if (!loaded && s.st.exit === undefined) this._pairTunnel(s); s.frameOverride = s.st.exit ? 1 : 0; }
    if (POWER_KINDS.has(k)) this.power.add(s);
    else if (s.def.power > 0) this.consumers.add(s);
    if (k === 'arm') s.drawExtra = (r) => this._drawArmItem(r, s);
  }
  _remove(s) {
    for (const set of this._sets()) set.delete(s);
    // items riding a removed belt drop to the ground
    if (s.st && s.st.items && s.st.items.length && this.g.world) for (const [id] of s.st.items) this.g.spawnDrop(s.x + 0.5, s.y + 0.5, id, 1);
    if (s.st && s.st.item) this.g.spawnDrop(s.x + 0.5, s.y + 0.5, s.st.item, 1);
    if (s.st && s.st.buf) for (const id of s.st.buf) this.g.spawnDrop(s.x + 0.5, s.y + 0.5, id, 1);
    if (s.def.kind === 'tunnel' && s.st.pair) { const o = this.g.world.structs.get(s.st.pair); if (o) { o.st.pair = null; } }
  }
  _near(s) {
    const w = this.g.world;
    for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) { const b = w.structAt(x, y); if (b && b.def.kind === 'belt') this._shape(b); }
  }
  // belt curve: 's' straight, 'r' fed from its right side, 'l' fed from its left side
  _feeds(x, y, dir) { const b = this.g.world.structAt(x, y); return !!(b && (b.def.kind === 'belt' || b.def.kind === 'splitter' || b.def.kind === 'arm') && b.rot === dir); }
  _shape(s) {
    const d = s.rot, [fx, fy] = DIRS[d], R = DIRS[rightOf(d)];
    const behind = this._feeds(s.x - fx, s.y - fy, d);
    const fromR = this._feeds(s.x + R[0], s.y + R[1], leftOf(d));
    const fromL = this._feeds(s.x - R[0], s.y - R[1], rightOf(d));
    s.shape = !behind && fromR && !fromL ? 'r' : !behind && fromL && !fromR ? 'l' : 's';
  }
  _pairTunnel(s) {
    const w = this.g.world, [dx, dy] = DIRS[s.rot], R = s.def.range || 5;
    for (let k = 1; k <= R + 1; k++) {
      const o = w.structAt(s.x - dx * k, s.y - dy * k);
      if (o && o.def.kind === 'tunnel' && o.rot === s.rot && !o.st.exit && !o.st.pair) { s.st.exit = true; s.st.pair = o.id; o.st.pair = s.id; w.touchStruct(o); return; }
    }
    for (let k = 1; k <= R + 1; k++) {
      const o = w.structAt(s.x + dx * k, s.y + dy * k);
      if (o && o.def.kind === 'tunnel' && o.rot === s.rot && o.st.exit && !o.st.pair) { s.st.exit = false; s.st.pair = o.id; o.st.pair = s.id; w.touchStruct(o); return; }
    }
    s.st.exit = false;
  }
  tunnelExit(s) { const o = s.st.pair ? this.g.world.structs.get(s.st.pair) : null; return o && !o.removed && o.st.exit ? o : null; }

  // ---------------------------------------------------------------- item transfer
  groupRecipes(group) {
    let l = this.groupCache.get(group);
    if (!l) { l = recipesFor(group); this.groupCache.set(group, l); }
    const un = this.g.unlocks;
    return l.filter((r) => !r.unlock || un.has(r.unlock) || this.g.difficulty.freeBuild);
  }
  machineAccepts(s, id) {
    const d = s.def;
    if (d.kind === 'machine') {
      if (d.recipeSelect) { const r = RECIPE[s.st.recipe]; return !!r && needOf(r, id) > 0 && s.ins.count(id) < Math.max(needOf(r, id) * 3, 4); }
      for (const r of this.groupRecipes(d.group)) if (needOf(r, id) > 0) return s.ins.count(id) < Math.max(needOf(r, id) * 4, 12);
      return false;
    }
    return false;
  }
  // True when a recipe this machine can run takes id: its chosen recipe for machines that pick one,
  // or any of its recipes while none is chosen yet.
  usesInput(s, id) {
    const d = s.def;
    if (d.kind !== 'machine') return false;
    const r = d.recipeSelect ? RECIPE[s.st.recipe] : null;
    return r ? needOf(r, id) > 0 : this.groupRecipes(d.group).some((g) => needOf(g, id) > 0);
  }
  // Where an item from the player's bag goes when shift-clicked in a structure's window: the same
  // rules as insertInto (fuel to fuel, recipe inputs to the input, ammo to turrets...) but without
  // the caps that stop belts flooding a machine. null when it does not belong there.
  slotFor(s, id) {
    if (!s || !ITEM[id]) return null;
    const d = s.def, k = d.kind;
    if (k === 'machine') return s.ins && this.usesInput(s, id) ? s.ins : s.fuel && isFuel(id) ? s.fuel : null;
    if (s.inv) return s.inv;
    if (k === 'turret') return d.ammo === id ? s.ins : null;
    if (k === 'lab') return ITEM[id].research ? s.ins : null;
    if (k === 'bloomer') return id === 'fertilizer' ? s.ins : null;
    if (k === 'terraformer') return id === 'bio_gel' ? s.ins : null;
    if (s.fuel && isFuel(id)) return s.fuel;
    return null;
  }
  // Put one item into a structure (machines, storage, fuel boxes, turrets, labs...). Returns true if it fit.
  insertInto(s, id) {
    if (!s || s.removed || !ITEM[id]) return false;
    const d = s.def, k = d.kind;
    if (k === 'belt') return this.beltInsert(s, id, s.rot, 0);
    if (k === 'machine') {
      if (s.ins && this.machineAccepts(s, id)) return s.ins.add(id, 1) === 0;
      if (s.fuel && isFuel(id) && s.fuel.count(id) < 20) return s.fuel.add(id, 1) === 0;
      return false;
    }
    if (s.inv) return s.inv.add(id, 1) === 0;                                                      // storage
    if (k === 'turret' && d.ammo === id && s.ins) return s.ins.count(id) < 200 && s.ins.add(id, 1) === 0;
    if (k === 'lab' && s.ins) return !!(ITEM[id].research) && s.ins.count(id) < 20 && s.ins.add(id, 1) === 0;
    if (k === 'bloomer' && id === 'fertilizer' && s.ins) return s.ins.count(id) < 20 && s.ins.add(id, 1) === 0;
    if (k === 'terraformer' && id === 'bio_gel' && s.ins) return s.ins.count(id) < 40 && s.ins.add(id, 1) === 0;
    if (s.fuel && isFuel(id)) return s.fuel.count(id) < 20 && s.fuel.add(id, 1) === 0;          // campfire, generator, burner drill
    return false;
  }
  // Take one item out of a structure for an arm. filter: item id or null.
  takeFrom(s, filter) {
    if (!s || s.removed) return null;
    if (s.def.kind === 'belt') {
      const it = s.st.items; if (!it || !it.length) return null;
      for (let i = 0; i < it.length; i++) if (it[i][1] >= 0.25 && (!filter || it[i][0] === filter)) { const id = it[i][0]; it.splice(i, 1); return id; }
      return null;
    }
    const src = s.outs || s.inv;
    if (!src) return null;
    for (let i = 0; i < src.size; i++) { const sl = src.slots[i]; if (sl && (!filter || sl.id === filter)) { src.removeAt(i, 1); this.g.world.touchStruct(s); return sl.id; } }
    return null;
  }
  // Hand an item to whatever is at (x,y), coming in moving `dir`.
  pushTo(x, y, dir, id, depth = 0) {
    const w = this.g.world, s = w.structAt(x, y);
    if (!s) return false;
    const k = s.def.kind;
    if (k === 'belt') return this.beltInsert(s, id, dir, -1);
    if (k === 'splitter') { if (s.rot !== dir) return false; s.st.buf = s.st.buf || []; if (s.st.buf.length >= 2) return false; s.st.buf.push(id); return true; }
    if (k === 'junction' && depth < 4) { const [dx, dy] = DIRS[dir]; return this.pushTo(x + dx, y + dy, dir, id, depth + 1); }
    if (k === 'tunnel' && depth < 4) {
      if (s.st.exit || s.rot !== dir) return false;
      const ex = this.tunnelExit(s); if (!ex) return false;
      const [dx, dy] = DIRS[dir]; return this.pushTo(ex.x + dx, ex.y + dy, dir, id, depth + 1);
    }
    if (k === 'arm' || k === 'pole') return false;
    const ok = this.insertInto(s, id);
    if (ok) w.touchStruct(s);
    return ok;
  }
  // at: -1 = decide from direction (straight = start, from the side = middle)
  beltInsert(b, id, dir, at = -1) {
    if (((dir + 2) & 3) === b.rot) return false;           // head-on
    const items = b.st.items || (b.st.items = []);
    if (items.length >= 3) return false;
    let pos = at >= 0 ? at : (dir === b.rot || (b.shape === 'r' && dir === leftOf(b.rot)) || (b.shape === 'l' && dir === rightOf(b.rot))) ? 0 : 0.5;
    for (const it of items) if (Math.abs(it[1] - pos) < SPACING * 0.9) return false;
    let i = 0; while (i < items.length && items[i][1] > pos) i++;
    items.splice(i, 0, [id, pos]);
    this.g.world.touchStruct(b);
    return true;
  }

  // ---------------------------------------------------------------- simulation (20 Hz)
  tick20(game, dt) {
    if (this.netDirty) { this.netDirty = false; this._buildNets(); }
    this._powerTick(dt);
    for (const s of this.belts) this._belt(s, dt);
    for (const s of this.splitters) this._splitter(s);
    for (const s of this.arms) this._arm(s, dt);
    for (const s of this.drills) this._drill(s, dt);
    for (const s of this.machines) this._machine(s, dt);
    for (const s of this.consumers) this._wants(s);
    this.noiseT -= dt;
    if (this.noiseT <= 0) {
      this.noiseT = 2;
      const mul = game.unlocks.has('noise_dampening') ? 0.5 : 1;
      for (const set of [this.machines, this.drills, this.power]) for (const s of set) if (s.working && s.def.noise) game.noise(s.x + s.w / 2, s.y + s.h / 2, s.def.noise * mul);
    }
  }
  _belt(s, dt) {
    const items = s.st.items; if (!items || !items.length) return;
    const sp = (s.def.speed || 1.875) * dt;
    for (let i = 0; i < items.length; i++) {
      const lim = i === 0 ? 1 : items[i - 1][1] - SPACING;
      items[i][1] = Math.min(lim, items[i][1] + sp);
    }
    const f = items[0];
    if (f[1] >= 1) {
      const [dx, dy] = DIRS[s.rot];
      if (this.pushTo(s.x + dx, s.y + dy, s.rot, f[0])) items.shift(); else f[1] = 1;
    }
  }
  _splitter(s) {
    const buf = s.st.buf; if (!buf || !buf.length) { s.working = false; return; }
    const id = buf[0], d = s.rot, outs = [d, leftOf(d), rightOf(d)];
    let order;
    if (s.def.filter && s.st.filter) {
      // sorter: the filtered item goes straight on; everything else alternates left / right
      if (id === s.st.filter) order = [d];
      else { s.st.rr = (s.st.rr || 0) ^ 1; order = s.st.rr ? [leftOf(d), rightOf(d)] : [rightOf(d), leftOf(d)]; }
    } else { const k = (s.st.rr = ((s.st.rr || 0) + 1) % 3); order = [outs[k], outs[(k + 1) % 3], outs[(k + 2) % 3]]; }
    for (const od of order) {
      const [ox, oy] = DIRS[od];
      if (this.pushTo(s.x + ox, s.y + oy, od, id)) { buf.shift(); s.working = true; return; }
    }
  }
  _arm(s, dt) {
    const d = s.def, st = s.st, w = this.g.world;
    const powered = !d.power || (s.powered && s.power > 0.25);
    if (!powered) { s.working = false; return; }
    const half = (d.period || 1.2) / 2 / (d.power ? Math.max(0.3, s.power) : 1);
    const [dx, dy] = DIRS[s.rot];
    if (!st.item) {
      if (st.t > 0) { st.t = Math.max(0, st.t - dt); s.frameOverride = Math.round((st.t / half) * 3); s.working = true; return; }
      const id = this.takeFrom(w.structAt(s.x - dx, s.y - dy), d.filter ? st.filter || null : null);
      if (!id) { s.working = false; s.frameOverride = 0; return; }
      st.item = id; st.t = 0;
    }
    st.t = Math.min(half, st.t + dt);
    s.frameOverride = Math.round((st.t / half) * 3); s.working = true;
    if (st.t >= half) {
      if (this.pushTo(s.x + dx, s.y + dy, s.rot, st.item)) { st.item = null; this.g.world.touchStruct(s); }
    }
  }
  _drill(s, dt) {
    const d = s.def, st = s.st, w = this.g.world;
    if (d.kind === 'pump') {
      if ((s._wt = (s._wt || 0) - dt) <= 0) { s._wt = 5; st.water = false; for (let y = s.y - 1; y <= s.y + s.h && !st.water; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) if (w.isWater(x, y)) { st.water = true; break; } }
      s.wantsPower = st.water && s.outs.canAdd('dirty_water', 1);
      const k = s.powered ? s.power : 0;
      s.working = s.wantsPower && k > 0;
      if (s.working) { st.acc = (st.acc || 0) + dt * (d.rate || 1) * k * 0.5; if (st.acc >= 1) { st.acc -= 1; s.outs.add('dirty_water', 1); } }
      this._pushOut(s);
      return;
    }
    // drills: list ore tiles under the footprint once in a while
    if (!s._ores || (s._ot = (s._ot || 0) - dt) <= 0) {
      s._ot = 10;
      s._ores = [];
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) {
        const o = ORE_BY_ID[w.ore(x, y)];
        if (o && w.get('oreAmt', x, y) > 0 && ((d.onOre === 'oil') === (o.key === 'oil'))) s._ores.push([x, y, o]);
      }
    }
    const room = s._ores.length > 0 && s.outs.canAdd(s._ores[0][2].item, 1);
    s.wantsPower = room;
    let k = 0;
    if (s.wantsPower) {
      if (d.power > 0) k = s.powered ? s.power : 0;
      else if (s.fuel) { if (!(st.burn > 0)) { const f = s.fuel.slots.find(Boolean); if (f) { st.burn = ITEM[f.id].fuel || 4; s.fuel.remove(f.id, 1); } } if (st.burn > 0) { st.burn -= dt; k = 1; } }
    }
    s.working = k > 0;
    if (s.working) {
      // take from the tiles under it in turn, one unit each
      const o = s._ores[(st.ri || 0) % s._ores.length];
      st.acc = (st.acc || 0) + dt * (d.rate || 0.25) * k / ((o && o[2].slow) || 1);
      if (st.acc >= 1 && o) {
        st.acc -= 1; st.ri = ((st.ri || 0) + 1) % s._ores.length;
        const [x, y, ore] = o, left = w.get('oreAmt', x, y) - 1;
        w.set('oreAmt', x, y, Math.max(0, left));
        if (left <= 0) { w.setOre(x, y, 0, 0); s._ores = null; }
        s.outs.add(ore.item, 1);
        w.touchStruct(s);
      }
    }
    this._pushOut(s);
  }
  _pushOut(s) {
    const sl = s.outs && s.outs.slots.find(Boolean); if (!sl) return;
    for (const [x, y] of s.frontTiles()) { if (this.pushTo(x, y, s.rot, sl.id)) { s.outs.remove(sl.id, 1); return; } }
  }
  _machine(s, dt) {
    const d = s.def, st = s.st;
    if (!st.cur) {
      const cands = d.recipeSelect ? (st.recipe && RECIPE[st.recipe] ? [RECIPE[st.recipe]] : []) : this.groupRecipes(d.group);
      for (const r of cands) {
        if (r.unlock && !this.g.unlocks.has(r.unlock) && !this.g.difficulty.freeBuild) continue;
        if (hasInputs(s.ins, r) && s.outs.canAdd(r.out, r.n)) { takeInputs(s.ins, r); st.cur = r.id; st.prog = 0; break; }
      }
    }
    s.wantsPower = !!st.cur;
    if (!st.cur) { s.working = false; s._why = d.recipeSelect && !st.recipe ? 'Choose a recipe' : 'Waiting for ingredients'; return; }
    const r = RECIPE[st.cur]; if (!r) { st.cur = null; return; }
    let k = 1;
    if (d.power > 0) { k = s.powered ? s.power : 0; if (!k) s._why = s.net ? 'Not enough power' : 'No power: build a power pole nearby'; }
    else if (s.fuel) {
      if (!(st.burn > 0)) { const f = s.fuel.slots.find(Boolean); if (f) { st.burn = ITEM[f.id].fuel || 4; st.burnMax = st.burn; s.fuel.remove(f.id, 1); } }
      if (st.burn > 0) st.burn -= dt; else { k = 0; s._why = 'Needs fuel'; }
    }
    if (st.prog >= r.time) {
      if (s.outs.add(r.out, r.n) === 0) { st.cur = null; st.prog = 0; this.g.stats.crafted = (this.g.stats.crafted || 0) + 1; this.g.events.emit('machineCrafted', s, r); this.g.world.touchStruct(s); }
      else { s.working = false; s._why = 'Output is full'; }
      return;
    }
    s.working = k > 0;
    if (k > 0) { st.prog += dt * (d.speed || 1) * k; s._why = ''; }
  }
  _wants(s) {
    const k = s.def.kind;
    if (k === 'machine' || k === 'drill' || k === 'pump' || k === 'lab') return; // decided by their own logic
    if (k === 'light') { const r = this.g.renderer; s.wantsPower = (r.darkness || 0) > 0.08 || this.g.world.isNight; return; }
    if (k === 'bloomer') { s.wantsPower = !!(s.st.fert > 0 || (s.ins && s.ins.count('fertilizer'))); return; }
    if (k === 'terraformer') { s.wantsPower = !!(s.st.gel > 0 || (s.ins && s.ins.count('bio_gel'))); return; }
    s.wantsPower = true;
  }

  // ---------------------------------------------------------------- power grid
  _buildNets() {
    const nodes = [...this.power].filter((s) => !s.removed);
    for (const s of this.consumers) s.net = null;
    for (const s of nodes) s.net = null;
    const reach = (s) => (s.def.kind === 'pole' ? s.def.reach || 7.5 : 0);
    const cx = (s) => s.x + s.w / 2, cy = (s) => s.y + s.h / 2;
    this.nets = [];
    for (const s of nodes) {
      if (s.net) continue;
      const net = { id: this.nets.length + 1, nodes: [], consumers: [], prod: 0, demand: 0, sat: 0, stored: 0, cap: 0 };
      this.nets.push(net);
      const q = [s]; s.net = net;
      while (q.length) {
        const a = q.pop(); net.nodes.push(a);
        for (const b of nodes) {
          if (b.net) continue;
          const R = Math.max(reach(a), reach(b));
          if (R <= 0) { if (Math.abs(cx(a) - cx(b)) <= (a.w + b.w) / 2 + 0.01 && Math.abs(cy(a) - cy(b)) <= (a.h + b.h) / 2 + 0.01) { b.net = net; q.push(b); } continue; }
          if (Math.hypot(cx(a) - cx(b), cy(a) - cy(b)) <= R) { b.net = net; q.push(b); }
        }
      }
    }
    // consumers join the grid of the nearest node whose supply area touches them
    const w = this.g.world, feed = new Map();
    for (const n of nodes) {
      const sup = supplyOf(n);
      for (const c of w.structsIn(n.x - sup, n.y - sup, n.x + n.w - 1 + sup, n.y + n.h - 1 + sup)) {
        if (c === n || POWER_KINDS.has(c.def.kind) || !(c.def.power > 0)) continue;
        const d = Math.hypot(cx(c) - cx(n), cy(c) - cy(n)), f = feed.get(c);
        if (!f || d < f.d) feed.set(c, { n, d });
      }
    }
    for (const [c, f] of feed) { c.net = f.n.net; f.n.net.consumers.push(c); }
    // wires: pole to pole, pole to the generators and batteries it links, pole to the machines it powers
    this.wires = [];
    const poles = nodes.filter((n) => n.def.kind === 'pole');
    for (const a of poles) for (const b of poles) if (b.id > a.id && a.net === b.net && Math.hypot(cx(a) - cx(b), cy(a) - cy(b)) <= Math.min(reach(a), reach(b))) this.wires.push([a, b]);
    for (const b of nodes) {
      if (b.def.kind === 'pole') continue;
      let best = null, bd = 1e9;
      for (const a of poles) { const d = Math.hypot(cx(a) - cx(b), cy(a) - cy(b)); if (a.net === b.net && d <= reach(a) && d < bd) { bd = d; best = a; } }
      if (best) this.wires.push([best, b]);
    }
    for (const [c, f] of feed) if (f.n.def.kind === 'pole') this.wires.push([f.n, c]);
  }
  // While placing a pole or generator: the area it powers, its wire reach and the machines it would
  // power. While placing a machine that needs power: the areas existing poles power.
  drawPlacing(r, t) {
    const info = t.info; if (!info || info.kind !== 'structure') return;
    const d = info.def, c = r.ctx, T = 16;
    const area = (x, y, w, h, sup, a = 1) => {
      c.fillStyle = `rgba(255,207,92,${0.09 * a})`; c.fillRect((x - sup) * T + r.ox, (y - sup) * T + r.oy, (w + sup * 2) * T, (h + sup * 2) * T);
      c.strokeStyle = `rgba(255,207,92,${0.5 * a})`; c.lineWidth = 1; c.strokeRect((x - sup) * T + r.ox + 0.5, (y - sup) * T + r.oy + 0.5, (w + sup * 2) * T - 1, (h + sup * 2) * T - 1);
    };
    if (POWER_KINDS.has(d.kind) && d.kind !== 'battery') {
      const sup = supplyOf({ def: d });
      area(t.x, t.y, t.w, t.h, sup);
      if (d.reach) { c.strokeStyle = 'rgba(72,216,200,0.45)'; c.beginPath(); c.arc((t.x + t.w / 2) * T + r.ox, (t.y + t.h / 2) * T + r.oy, d.reach * T, 0, Math.PI * 2); c.stroke(); }
      c.strokeStyle = '#8fd06a';
      for (const s of this.g.world.structsIn(t.x - sup, t.y - sup, t.x + t.w - 1 + sup, t.y + t.h - 1 + sup)) {
        if (s.def.power > 0 && !POWER_KINDS.has(s.def.kind)) c.strokeRect(s.x * T + r.ox + 0.5, s.y * T + r.oy + 0.5, s.w * T - 1, s.h * T - 1);
      }
    } else if (d.power > 0) {
      for (const n of this.power) if (!n.removed && n.def.kind !== 'battery' && Math.abs(n.x - t.x) < 28 && Math.abs(n.y - t.y) < 20) area(n.x, n.y, n.w, n.h, supplyOf(n), 0.8);
    }
  }
  sunFactor() {
    const w = this.g.world, hr = w.hour;
    const sun = Math.max(0, Math.sin(((hr - 6) / 13) * Math.PI));
    const wi = this.g.weatherInfo ? this.g.weatherInfo() : null;
    return sun * (1 - (wi ? wi.dark || 0 : 0) * 0.8);
  }
  windFactor(s) {
    const wi = this.g.weatherInfo ? this.g.weatherInfo() : null, w = this.g.world;
    const cold = w.gen && w.gen.baseTempAt && w.gen.baseTempAt(s.x, s.y) < 6 ? 1.3 : 1;
    return Math.min(1, (0.45 + 0.25 * Math.sin(w.t * 0.01 + s.id) + (wi ? wi.wind * 0.5 : 0)) * cold);
  }
  _powerTick(dt) {
    for (const s of this.consumers) if (!s.net) { s.powered = false; s.power = 0; }
    for (const net of this.nets) {
      let demand = 0, avail = 0, bAvail = 0, cap = 0, stored = 0;
      for (const c of net.consumers) if (!c.removed && c.wantsPower !== false) demand += c.def.power;
      for (const n of net.nodes) {
        if (n.removed) continue;
        const k = n.def.kind, out = -(n.def.power || 0);
        if (k === 'generator') { const has = n.st.burn > 0 || (n.fuel && !n.fuel.isEmpty()); n._avail = has ? out : 0; }
        else if (k === 'solar') n._avail = out * this.sunFactor();
        else if (k === 'wind') n._avail = out * this.windFactor(n);
        else n._avail = 0;
        avail += n._avail;
        if (k === 'battery') { const c = n.def.capacity || 10000; cap += c; stored += n.st.e || 0; bAvail += Math.min(n.def.rate || 300, (n.st.e || 0) / dt); }
      }
      let sat = demand > 0 ? 1 : 0, load = 0;
      if (demand <= avail) {
        load = avail > 0 ? demand / avail : 0;
        // charge batteries with the surplus
        let surplus = avail - demand;
        for (const n of net.nodes) if (n.def.kind === 'battery' && surplus > 0) { const c = n.def.capacity || 10000, add = Math.min(surplus, n.def.rate || 300, (c - (n.st.e || 0)) / dt); if (add > 0) { n.st.e = (n.st.e || 0) + add * dt; surplus -= add; load += avail > 0 ? add / avail : 0; } }
      } else {
        load = avail > 0 ? 1 : 0;
        const need = demand - avail, give = Math.min(need, bAvail);
        let left = give;
        for (const n of net.nodes) if (n.def.kind === 'battery' && left > 0) { const take = Math.min(left, n.def.rate || 300, (n.st.e || 0) / dt); n.st.e = Math.max(0, (n.st.e || 0) - take * dt); left -= take; }
        sat = demand > 0 ? (avail + give) / demand : 0;
      }
      // generators burn fuel by load; animation follows output
      for (const n of net.nodes) {
        const k = n.def.kind;
        if (k === 'generator') {
          if (load > 0.001) { if (!(n.st.burn > 0) && n.fuel) { const f = n.fuel.slots.find(Boolean); if (f) { n.st.burn = (ITEM[f.id].fuel || 4); n.fuel.remove(f.id, 1); } } if (n.st.burn > 0) n.st.burn -= dt * Math.max(0.1, load); }
          n.working = load > 0.001 && n.st.burn > 0;
        } else if (k === 'solar' || k === 'wind') n.working = n._avail > 0.5;
        else if (k === 'battery') { n.working = false; n._charge = (n.st.e || 0) / (n.def.capacity || 10000); n.frameOverride = 'c' + Math.max(0, Math.min(5, Math.round(n._charge * 5))); }
        n.powered = true; n.power = 1;
      }
      // with nothing drawing, machines still count as powered while the grid could give power (on
      // standby: a terminal waiting for disks keeps its screen lit), so waiting never looks like no power
      const live = avail + bAvail > 0.01;
      for (const c of net.consumers) {
        if (demand > 0) { c.powered = sat > 0.01; c.power = Math.min(1, sat); } else { c.powered = live; c.power = live ? 1 : 0; }
      }
      net.prod = avail; net.demand = demand; net.sat = sat; net.stored = stored; net.cap = cap;
    }
  }

  // ---------------------------------------------------------------- per frame: belts carry you
  update(game, dt) {
    const p = game.player; if (!p || p.dead || p.hidden || p.sleeping) return;
    const s = game.world.structAt(Math.floor(p.x), Math.floor(p.y));
    if (s && s.def.kind === 'belt' && !game.controller.path) { const [dx, dy] = DIRS[s.rot], sp = (s.def.speed || 1.875) * 0.85 * dt; game.world.moveEntity(p, dx * sp, dy * sp); }
  }

  // ---------------------------------------------------------------- drawing
  _beltPoint(s, pos) {
    const d = s.rot, F = DIRS[d], sh = s.shape || 's';
    let ex, ey; // entry edge midpoint (tile-local px)
    if (sh === 's') { ex = 8 - 8 * F[0]; ey = 8 - 8 * F[1]; }
    else { const R = DIRS[rightOf(d)], sg = sh === 'r' ? 1 : -1; ex = 8 + sg * 8 * R[0]; ey = 8 + sg * 8 * R[1]; }
    const ox = 8 + 8 * F[0], oy = 8 + 8 * F[1], t = Math.max(0, Math.min(1, pos)), u = 1 - t;
    if (sh === 's') return [ex + (ox - ex) * t, ey + (oy - ey) * t];
    return [u * u * ex + 2 * u * t * 8 + t * t * ox, u * u * ey + 2 * u * t * 8 + t * t * oy];
  }
  drawFlat(r) {
    const cam = this.g.camera, x0 = cam.left / 16 - 2, y0 = cam.top / 16 - 2, x1 = x0 + cam.vw / 16 + 4, y1 = y0 + cam.vh / 16 + 4;
    for (const s of this.belts) {
      const it = s.st.items; if (!it || !it.length) continue;
      if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue;
      for (const [id, pos] of it) {
        const [px, py] = this._beltPoint(s, pos);
        const key = S.has('im:' + id) ? 'im:' + id : null;
        if (key) r.spr(key, s.x * 16 + px - 4, s.y * 16 + py - 5);
        else { const c = r.ctx; c.fillStyle = '#d9b36a'; c.fillRect(Math.round(s.x * 16 + px + r.ox) - 2, Math.round(s.y * 16 + py + r.oy) - 3, 4, 4); }
      }
    }
  }
  _drawArmItem(r, s) {
    if (!s.st.item || !S.has('im:' + s.st.item)) return;
    const f = s.frameOverride || 0, claw = ARM_CLAW[`${s.key}:${s.rot}:${f}`], e = S.has(`s:${s.key}:${s.rot}:${f}`) ? S.get(`s:${s.key}:${s.rot}:${f}`) : null;
    const cx = claw ? claw[0] : 8, cy = claw ? claw[1] : 12;
    r.spr('im:' + s.st.item, s.x * 16 - (e ? e.ax : 0) + cx - 4, s.y * 16 - (e ? e.ay : 10) + cy - 4);
  }
  _wireAt(s) {
    const W = WIRE[s.key];
    if (!W) return [(s.x + s.w / 2) * 16, s.y * 16 - (s.def.art.top || 0) + 4];   // the top of anything else
    const key = `s:${s.key}:0:0`, e = S.has(key) ? S.get(key) : null, m = W.main;
    return [s.x * 16 - (e ? e.ax : 0) + m[0], s.y * 16 - (e ? e.ay : s.def.art.top || 0) + m[1]];
  }
  drawWorldTop(r) {
    if (!this.wires || !this.wires.length) return;
    const c = r.ctx; c.strokeStyle = 'rgba(30,22,28,0.85)'; c.lineWidth = 1;
    c.beginPath();
    for (const [a, b] of this.wires) {
      const [ax0, ay0] = this._wireAt(a), [bx0, by0] = this._wireAt(b);
      const ax = ax0 + r.ox, ay = ay0 + r.oy, bx = bx0 + r.ox, by = by0 + r.oy;
      const sag = Math.min(10, Math.hypot(bx - ax, by - ay) * 0.06);
      c.moveTo(Math.round(ax) + 0.5, Math.round(ay) + 0.5); c.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, Math.round(bx) + 0.5, Math.round(by) + 0.5);
    }
    c.stroke();
  }
  drawOverlay(r) {
    // small warning marks over machines that are stuck for want of power or fuel
    const t = r.t || 0; if (Math.floor(t * 2) % 2) return;
    const c = r.ctx;
    for (const set of [this.machines, this.drills, this.consumers]) for (const s of set) {
      if (s.removed || s.working) continue;
      const why = s.def.power > 0 && s.wantsPower && !s.powered ? 'power' : s._why === 'Needs fuel' ? 'fuel' : null;
      if (!why) continue;
      const x = Math.round((s.x + s.w / 2) * 16 + r.ox), y = Math.round(s.y * 16 - (s.def.art.top || 0) + r.oy) - 4;
      c.fillStyle = '#241a22'; c.fillRect(x - 4, y - 5, 9, 9); c.fillStyle = why === 'power' ? '#ffcf5c' : '#ff8a4a';
      c.fillRect(x, y - 3, 1, 4); c.fillRect(x, y + 2, 1, 1);
    }
  }

  // ---------------------------------------------------------------- UI
  structAction(s) {
    const k = s.def.kind;
    if (k === 'belt' || k === 'junction') return null;
    if (k === 'arm' || k === 'splitter' || k === 'tunnel' || POWER_KINDS.has(k) || k === 'machine' || k === 'drill' || k === 'pump') return { label: 'Open ' + s.def.name, icon: 'ui:settings', reach: 3 };
    return undefined;
  }
  openStruct(s) {
    const k = s.def.kind;
    if (k === 'arm' || k === 'splitter' || k === 'tunnel' || POWER_KINDS.has(k) || k === 'machine' || k === 'drill' || k === 'pump') return this.panel(s);
    // research terminals have their own window (research.js): what is being researched, which disks
    // are missing and how to make them; this generic one only showed the grid
    if (k !== 'lab' && s.def.power > 0 && (s.ins || s.outs)) return this.panel(s);
    return undefined;
  }
  powerLine(s) {
    const n = s.net;
    if (!n) return s.def.power > 0 || POWER_KINDS.has(s.def.kind) ? 'Not connected: place a power pole within 4 tiles (or a generator within 2), wired to a generator.' : '';
    const bat = n.cap > 0 ? ` · batteries ${Math.round((n.stored / n.cap) * 100)}%` : '';
    if (this.noPower(s)) return n.nodes.some((x) => x.def.kind === 'generator') ? 'Grid: no power right now. Add fuel to its generator.' : 'Grid: no power right now.' + bat;
    if (!(n.demand > 0)) return `Grid: connected, ${Math.round(n.prod)} kW ready. Nothing is using it right now${bat}.`;
    return `Grid: ${Math.round(n.prod)} kW available, ${Math.round(n.demand)} kW used · ${Math.round(Math.min(1, n.sat) * 100)}% satisfied${bat}`;
  }
  // not on a grid, or on one with nothing to give (no fuel, no sun or wind, empty batteries)
  noPower(s) { const n = s.net; return !n || (n.prod <= 0.01 && !(n.stored > 0)); }
  // what each machine on a power node's grid is doing, so a quiet generator explains itself
  gridLine(s) {
    const n = s.net; if (!n) return '';
    const cs = n.consumers.filter((c) => !c.removed);
    if (!cs.length) return 'No machines on this grid yet: place them within 4 tiles of a pole.';
    const what = (c) => (c.working ? 'working' : c._why ? c._why.charAt(0).toLowerCase() + c._why.slice(1) : 'idle');
    return 'On this grid: ' + cs.slice(0, 5).map((c) => `${c.name || c.def.name} (${what(c)})`).join(', ') + (cs.length > 5 ? `, and ${cs.length - 5} more` : '');
  }
  panel(s) {
    const g = this.g, ui = g.ui, p = g.player, d = s.def, self = this;
    const status = h('div', { class: 'dim' });
    const bar = h('div', { class: 'bar', style: { height: '6px', background: '#140e17', boxShadow: '0 0 0 2px #241a22' } }, h('div', { class: 'fill', style: { height: '100%', width: '0%', background: '#f0b45a' } }));
    const upd = () => {
      const st = s.st; let txt = '';
      const r = st.cur ? RECIPE[st.cur] : null;
      if (d.kind === 'machine') txt = r ? `${s.working ? 'Making' : 'Paused on'} ${itemName(r.out)}${r.n > 1 ? ' ×' + r.n : ''}${s._why ? ' · ' + s._why : ''}` : s._why || 'Idle';
      else if (d.kind === 'drill') txt = !s._ores || !s._ores.length ? (d.onOre === 'oil' ? 'Place it on an oil seep.' : 'No ore under it. Place it on a deposit.') : s.working ? `Mining ${ITEM[s._ores[0][2].item].name.toLowerCase()} · ${s._ores.reduce((a, o) => a + g.world.get('oreAmt', o[0], o[1]), 0)} left` : d.power > 0 ? 'Waiting for power or room' : 'Needs fuel or room';
      else if (d.kind === 'pump') txt = st.water ? (s.working ? 'Pumping dirty water' : 'Waiting for power') : 'Needs water next to it';
      else if (d.kind === 'generator') txt = s.working ? `Burning fuel · up to ${-d.power} kW` : st.burn > 0 || (s.fuel && !s.fuel.isEmpty()) ? 'Ready: it burns fuel only while a machine on its grid uses power' : 'Out of fuel: add coal, wood or planks';
      else if (d.kind === 'solar') txt = `Sunlight ${Math.round(self.sunFactor() * 100)}% · ${Math.round(-d.power * self.sunFactor())} kW`;
      else if (d.kind === 'wind') txt = `Wind ${Math.round(self.windFactor(s) * 100)}% · ${Math.round(-d.power * self.windFactor(s))} kW`;
      else if (d.kind === 'battery') txt = `Charge ${Math.round(((st.e || 0) / (d.capacity || 10000)) * 100)}% (${Math.round((st.e || 0) / 1000)} / ${Math.round((d.capacity || 10000) / 1000)} MJ)`;
      else if (d.kind === 'arm') txt = st.item ? `Moving ${itemName(st.item)}` : 'Waiting for items behind it';
      else if (d.kind === 'tunnel') txt = st.exit ? 'Tunnel exit' : st.pair ? 'Tunnel entrance (linked)' : `Tunnel entrance: place an exit up to ${d.range || 5} tiles ahead, same direction`;
      const pl = this.powerLine(s), gl = POWER_KINDS.has(d.kind) ? this.gridLine(s) : '';
      status.replaceChildren(h('div', null, txt), pl ? h('div', { style: { color: this.noPower(s) ? '#ffcf5c' : '#a99c8f' } }, pl) : '', gl ? h('div', null, gl) : '');
      const frac = r ? Math.min(1, (st.prog || 0) / r.time) : d.kind === 'battery' ? (st.e || 0) / (d.capacity || 10000) : 0;
      bar.firstChild.style.width = Math.round(frac * 100) + '%';
    };
    const body = () => {
      const parts = [h('p', { class: 'dim', style: { margin: '0 0 4px' } }, d.desc || ''), status, bar];
      if (d.recipeSelect) parts.push(h('h3', null, 'Recipe'), this._recipePicker(s, panel));
      if (d.filter) {
        const cur = s.st.filter;
        parts.push(h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, h('span', null, 'Filter:'), cur ? icon('i:' + cur, 2) : h('span', { class: 'dim' }, 'none'), h('span', null, cur ? itemName(cur) : ''),
          button('Use held item', () => { const hd = p.held; s.st.filter = hd ? hd.id : null; g.world.touchStruct(s); panel.refresh(); }, { cls: 'small' }),
          button('Clear', () => { s.st.filter = null; panel.refresh(); }, { cls: 'small' })));
      }
      const bag = quickMoveFactory(g);
      const into = s.ins || s.fuel || s.inv ? (id) => self.slotFor(s, id) : null;
      fuel = s.fuel ? fuelRow(g, s.fuel) : null;
      if (fuel) parts.push(h('h3', null, 'Fuel'), fuel.el);
      if (s.ins) parts.push(h('h3', null, 'Input'), ui.grid(s.ins, 0, s.ins.size, { quickMove: bag }, 6));
      if (s.outs) parts.push(h('h3', null, 'Output'), ui.grid(s.outs, 0, s.outs.size, { quickMove: bag }, 6));
      if (s.ins || s.fuel || s.outs) parts.push(h('div', { class: 'sep' }), h('h3', null, 'Your bag'), ui.grid(p.inv, 0, p.inv.size, { quickMove: into ? quickMoveFactory(g, into) : null }, 10));
      upd();
      return h('div', { class: 'col' }, ...parts);
    };
    let fuel = null;
    const panel = { id: 'machine', title: s.name || d.name, icon: 'ui:settings', wide: !!(s.ins || s.outs || s.fuel || d.recipeSelect), build: body, update: () => { upd(); if (fuel) fuel.refresh(); } };
    watch(ui, panel, [s.fuel, s.ins, s.outs, p.inv]);
    return panel;
  }
  _recipePicker(s, panel) {
    const g = this.g, list = this.groupRecipes(s.def.group);
    const box = h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '4px' } });
    for (const r of list) {
      const sel = s.st.recipe === r.id;
      const ins = Object.entries(r.inputs).map(([id, n]) => `${n} ${itemName(id)}`).join(', ');
      const b = h('button', { class: 'btn small' + (sel ? ' primary' : ''), title: `${itemName(r.out)}${r.n > 1 ? ' ×' + r.n : ''} ← ${ins} (${r.time}s)` }, icon('i:' + r.out, 1), itemName(r.out));
      b.addEventListener('click', () => {
        if (s.st.recipe === r.id) return;
        // return ingredients of the old recipe to the player
        s.st.recipe = r.id; s.st.cur = null; s.st.prog = 0;
        if (s.ins) for (let i = 0; i < s.ins.size; i++) { const sl = s.ins.slots[i]; if (sl && !needOf(r, sl.id)) { const left = g.player.inv.add(sl.id, sl.n, sl.d); s.ins.slots[i] = left > 0 ? { ...sl, n: left } : null; } }
        if (s.ins) s.ins.changed();
        g.world.touchStruct(s); g.sfx('ui_click'); panel.refresh();
      });
      box.append(b);
    }
    if (!list.length) box.append(h('span', { class: 'dim' }, 'No recipes unlocked yet. Research more.'));
    return box;
  }
}

registerSystem(() => new Factory(), 35);
