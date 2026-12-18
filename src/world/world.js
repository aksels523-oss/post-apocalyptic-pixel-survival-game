// The world: chunked tile layers, structures, entities, time. Infinite & lazily generated.
// Tile coordinates passed to tile functions must be integers.
import { CHUNK, CHUNK_SHIFT, CHUNK_MASK, HOUR_SECONDS, DAY_SECONDS, NIGHT_START, NIGHT_END } from '../config.js';
import { Chunk, LAYERS } from './chunk.js';
import { Structure } from './structure.js';
import { STRUCT, footprint } from '../data/structures.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { OBJ_BY_ID } from '../data/objects.js';
import { GROUND_BY_ID } from '../data/ground.js';
import { FLOOR_BY_ID } from '../data/floors.js';
import { ORE } from '../data/ores.js';

export const ckey = (cx, cy) => (cx + 32768) * 65536 + (cy + 32768);
export const ckeyX = (k) => Math.floor(k / 65536) - 32768;
export const ckeyY = (k) => (k % 65536) - 32768;
const GROUND_CACHE_LAYERS = new Set(['ground', 'life', 'floor', 'fpaint', 'ore']);
export const START_HOUR = 7;

export class World {
  constructor({ seed, worldgen, events }) {
    this.seed = seed;
    this.gen = worldgen;
    this.events = events;
    this.chunks = new Map();
    this.saved = new Map();          // ckey -> decoded saved record (instantiated lazily)
    this.structs = new Map();        // id -> Structure
    this.structsByChunk = new Map(); // origin ckey -> Set<Structure>
    this.entities = [];
    this.entById = new Map();
    this.nextId = 1;
    this.t = 0;                      // world clock in seconds since creation
    this.pois = new Map();           // "x,y" -> { kind, x, y, name, found }
    this.explored = new Set();       // ckeys the player has seen
    this.dirty = new Set();          // ckeys to write on next save
    this.grid = new Map();           // entity spatial hash (8x8 tile cells)
    this.entityFactory = null;       // (json, homeKey) => Entity  (set by game)
    this._lk = -1; this._lc = null;
    this.activating = false;
  }

  // ------------------------------------------------------------------ time
  get hour() { return ((this.t / HOUR_SECONDS) + START_HOUR) % 24; }
  get day() { return Math.floor((this.t / HOUR_SECONDS + START_HOUR) / 24) + 1; }
  get isNight() { const h = this.hour; return h >= NIGHT_START || h < NIGHT_END; }
  // 0 at midnight .. 1 at next midnight
  get dayFrac() { return this.hour / 24; }
  // seconds until a given hour (0..24) comes round
  secondsUntil(hour) { let d = hour - this.hour; if (d <= 0) d += 24; return d * HOUR_SECONDS; }

  // ------------------------------------------------------------------ chunks
  peekChunk(cx, cy) { return this.chunks.get(ckey(cx, cy)) || null; }
  isLoaded(x, y) { return this.chunks.has(ckey(x >> CHUNK_SHIFT, y >> CHUNK_SHIFT)); }
  getChunk(cx, cy) {
    const k = ckey(cx, cy);
    let c = this.chunks.get(k);
    if (c) return c;
    c = new Chunk(cx, cy);
    // town land (gen_towns.js): drawn by the towns system from the town's plan, so tile and
    // building changes there never need saving
    const town = this.gen && this.gen.towns && this.gen.towns.townAt(cx << CHUNK_SHIFT, cy << CHUNK_SHIFT);
    if (town) c.town = town.id;
    const sv = this.saved.get(k);
    let res = null;
    if (sv) {
      for (const [name] of LAYERS) if (sv.layers[name]) c[name].set(sv.layers[name]);
      c.modified = true; c.gen = true; c.activated = true; c.lastTick = sv.t || 0;
      this.saved.delete(k);
    } else {
      if (this.gen) res = this.gen.generateChunk(c);
      c.gen = true;
    }
    this.chunks.set(k, c);
    this._lk = -1;
    this._stampStructsInto(c);
    if (sv) this._loadContents(c, sv);
    else if (res) this._activate(c, res);
    c.activated = true;
    // the ground caches of neighbours read this chunk's border tiles
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const n = this.chunks.get(ckey(cx + dx, cy + dy)); if (n) n.grev++;
    }
    this.events.emit('chunkLoaded', c);
    return c;
  }
  _ch(x, y) {
    const cx = x >> CHUNK_SHIFT, cy = y >> CHUNK_SHIFT, k = (cx + 32768) * 65536 + (cy + 32768);
    if (k === this._lk) return this._lc;
    const c = this.chunks.get(k) || this.getChunk(cx, cy);
    this._lk = k; this._lc = c;
    return c;
  }
  chunkOf(x, y) { return this._ch(x, y); }
  // Unload a pristine (never modified) chunk: it can be regenerated identically later.
  unloadChunk(k) {
    const c = this.chunks.get(k);
    if (!c || c.modified || c.pinned) return false;
    const set = this.structsByChunk.get(k);
    if (set) for (const s of [...set]) this._removeStructObj(s);
    for (const e of this.entities) if (e.home === k && !e.dead) e.removeQuietly = true;
    this.entities = this.entities.filter((e) => { if (e.removeQuietly) { this.entById.delete(e.id); return false; } return true; });
    this.chunks.delete(k);
    this._lk = -1;
    const cx = ckeyX(k), cy = ckeyY(k);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const n = this.chunks.get(ckey(cx + dx, cy + dy)); if (n) n.grev++; }
    this.events.emit('chunkUnloaded', k);
    return true;
  }
  markModified(c) {
    if (!c) return;
    c.modified = true; c.dirty = true;
    this.dirty.add(ckey(c.cx, c.cy));
  }
  markModifiedAt(x, y) { this.markModified(this._ch(Math.floor(x), Math.floor(y))); }

  // ------------------------------------------------------------------ tiles
  get(layer, x, y) { return this._ch(x, y)[layer][((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK)]; }
  set(layer, x, y, v) {
    const c = this._ch(x, y), i = ((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK);
    const arr = c[layer];
    if (arr[i] === v) return false;
    arr[i] = v;
    if (!c.town) this.markModified(c);   // a town chunk is redrawn from its plan whenever it loads
    c.rev++;
    if (GROUND_CACHE_LAYERS.has(layer)) {
      c.grev++;
      const lx = x & CHUNK_MASK, ly = y & CHUNK_MASK;
      if (lx === 0 || ly === 0 || lx === CHUNK - 1 || ly === CHUNK - 1) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const n = this.chunks.get(ckey(c.cx + dx, c.cy + dy)); if (n) n.grev++;
        }
      }
    }
    this.events.emit('tile', x, y, layer, v);
    return true;
  }
  ground(x, y) { return this.get('ground', x, y); }
  life(x, y) { return this.get('life', x, y); }
  block(x, y) { return this.get('block', x, y); }
  bdata(x, y) { return this.get('bdata', x, y); }
  obj(x, y) { return this.get('obj', x, y); }
  odata(x, y) { return this.get('odata', x, y); }
  floor(x, y) { return this.get('floor', x, y); }
  ore(x, y) { return this.get('ore', x, y); }
  biome(x, y) { return this.get('biome', x, y); }
  groundDef(x, y) { return GROUND_BY_ID[this.ground(x, y)]; }
  blockDef(x, y) { return BLOCK_BY_ID[this.block(x, y)]; }
  objDef(x, y) { return OBJ_BY_ID[this.obj(x, y)]; }
  setGround(x, y, id) { return this.set('ground', x, y, id); }
  setLife(x, y, v) { return this.set('life', x, y, Math.max(0, Math.min(3, v))); }
  setBlock(x, y, id, data = 0) {
    const ch = this.set('block', x, y, id);
    this.set('bdata', x, y, data); this.set('bhp', x, y, 0);
    return ch;
  }
  setObj(x, y, id, data = 0) { const a = this.set('obj', x, y, id); const b = this.set('odata', x, y, data); return a || b; }
  setOdata(x, y, v) { return this.set('odata', x, y, v & 255); }
  setFloor(x, y, id, paint = 0) { const a = this.set('floor', x, y, id); const b = this.set('fpaint', x, y, paint); return a || b; }
  setOre(x, y, id, amt) { this.set('ore', x, y, id); return this.set('oreAmt', x, y, Math.max(0, Math.min(65535, amt | 0))); }
  isWater(x, y) { const g = GROUND_BY_ID[this.ground(x, y)]; return !!(g && g.water); }
  isDeepWater(x, y) { const g = GROUND_BY_ID[this.ground(x, y)]; return !!(g && g.deep); }
  doorOpen(x, y) { return (this.bdata(x, y) & 128) !== 0; }
  isDoor(x, y) { const d = BLOCK_BY_ID[this.block(x, y)]; return !!(d && d.door); }

  // Does this tile block walking? who: entity (doors may open for it) or null.
  isSolid(x, y, who = null) {
    const c = this._ch(x, y), i = ((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK);
    const b = c.block[i];
    if (b) {
      const d = BLOCK_BY_ID[b];
      if (d && d.door) { if (!(c.bdata[i] & 128)) return true; }
      else return true;
    }
    const o = c.obj[i];
    if (o) { const d = OBJ_BY_ID[o]; if (d && d.solid) return true; }
    const sid = c.sid[i];
    if (sid) { const s = this.structs.get(sid); if (s && s.def.solid) return true; }
    const g = GROUND_BY_ID[c.ground[i]];
    if (g && g.deep && !(who && who.swims)) return true;
    return false;
  }
  // Blocks projectiles? (walls & solid objects, not low sandbags/fences/water)
  // overWalls: your turrets fire over the walls you built (natural rock and trees still stop them)
  blocksShot(x, y, overWalls = false) {
    const b = this.block(x, y);
    if (b) { const d = BLOCK_BY_ID[b]; if (d && !d.low && !d.fence && !(overWalls && d.built) && !(d.door && this.doorOpen(x, y))) return true; }
    const o = this.obj(x, y);
    if (o) { const d = OBJ_BY_ID[o]; if (d && d.solid && d.tall) return true; }
    return false;
  }
  // Movement speed multiplier of the tile (ground, floor).
  speedAt(x, y) {
    const f = this.floor(x, y);
    if (f) return FLOOR_SPEED[f] || 1;
    const g = GROUND_BY_ID[this.ground(x, y)];
    return g ? g.speed || 1 : 1;
  }

  // ------------------------------------------------------------------ structures
  structAt(x, y) { const sid = this.get('sid', x, y); return sid ? this.structs.get(sid) || null : null; }
  // Can def be placed with its origin at x,y? Returns { ok, reason }.
  canPlace(key, x, y, rot = 0, opts = {}) {
    const def = STRUCT[key];
    if (!def) return { ok: false, reason: 'Unknown' };
    const [w, h] = footprint(def, rot);
    let onOre = 0, nearWater = false;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const tx = x + i, ty = y + j;
      if (this.block(tx, ty)) return { ok: false, reason: 'Blocked by a wall or rock' };
      if (this.obj(tx, ty)) {
        const od = OBJ_BY_ID[this.obj(tx, ty)];
        if (!(opts.clearSoft && od && !od.solid && !od.crop)) return { ok: false, reason: 'Something is in the way' };
      }
      if (this.get('sid', tx, ty)) return { ok: false, reason: 'Another building is there' };
      if (this.isWater(tx, ty)) return { ok: false, reason: 'Cannot build on water' };
      if (this.ore(tx, ty)) onOre++;
      if (opts.entityCheck && def.solid && opts.entityCheck(tx, ty)) return { ok: false, reason: 'Someone is standing there' };
    }
    if (def.onOre) {
      if (!onOre) return { ok: false, reason: def.onOre === 'oil' ? 'Must be placed on an oil seep' : 'Must be placed on an ore deposit' };
      if (def.onOre === 'oil') { let oil = false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.ore(x + i, y + j) === ORE_OIL) oil = true; if (!oil) return { ok: false, reason: 'Must be placed on an oil seep' }; }
    }
    if (def.needsWater) {
      for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (this.isWater(x + i, y + j)) nearWater = true;
      if (!nearWater) return { ok: false, reason: 'Must be next to water' };
    }
    return { ok: true, reason: '' };
  }
  // Create and register a structure (no validity checks). Returns it.
  addStructure(key, x, y, rot = 0, opts = {}) {
    const s = new Structure(opts.id || this.nextId++, key, x, y, rot);
    if (opts.id && opts.id >= this.nextId) this.nextId = opts.id + 1;
    if (opts.paint) s.paint = opts.paint;
    if (opts.st) Object.assign(s.st, opts.st);
    this._addStructObj(s);
    if (!this.activating && !this._ch(x, y).town) this.markModified(this._ch(x, y));
    this.events.emit('structAdded', s, opts);
    return s;
  }
  _addStructObj(s) {
    this.structs.set(s.id, s);
    const k = ckey(s.x >> CHUNK_SHIFT, s.y >> CHUNK_SHIFT);
    let set = this.structsByChunk.get(k);
    if (!set) { set = new Set(); this.structsByChunk.set(k, set); }
    set.add(s);
    const hook = () => this.touchStruct(s);
    for (const inv of s.allInvs()) inv.onChange = hook;
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const c = this.chunks.get(ckey((s.x + i) >> CHUNK_SHIFT, (s.y + j) >> CHUNK_SHIFT));
      if (c) { c.sid[(((s.y + j) & CHUNK_MASK) << CHUNK_SHIFT) | ((s.x + i) & CHUNK_MASK)] = s.id; c.rev++; }
    }
    if (s.def.flat || s.def.kind === 'belt') this._flatRev = (this._flatRev || 0) + 1;
  }
  removeStructure(s, opts = {}) {
    if (!this.structs.has(s.id)) return;
    if (!this._ch(s.x, s.y).town) this.markModified(this._ch(s.x, s.y));
    this._removeStructObj(s);
    s.removed = true;
    this.events.emit('structRemoved', s, opts);
  }
  _removeStructObj(s) {
    this.structs.delete(s.id);
    const k = ckey(s.x >> CHUNK_SHIFT, s.y >> CHUNK_SHIFT);
    const set = this.structsByChunk.get(k);
    if (set) { set.delete(s); if (!set.size) this.structsByChunk.delete(k); }
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const c = this.chunks.get(ckey((s.x + i) >> CHUNK_SHIFT, (s.y + j) >> CHUNK_SHIFT));
      if (c) { const idx = (((s.y + j) & CHUNK_MASK) << CHUNK_SHIFT) | ((s.x + i) & CHUNK_MASK); if (c.sid[idx] === s.id) c.sid[idx] = 0; c.rev++; }
    }
  }
  // A structure's state changed in a way that must be saved.
  touchStruct(s) { if (!this.activating && this.structs.has(s.id) && !this._ch(s.x, s.y).town) this.markModified(this._ch(s.x, s.y)); }
  _stampStructsInto(c) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const set = this.structsByChunk.get(ckey(c.cx + dx, c.cy + dy));
      if (!set) continue;
      for (const s of set) for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
        const tx = s.x + i, ty = s.y + j;
        if ((tx >> CHUNK_SHIFT) === c.cx && (ty >> CHUNK_SHIFT) === c.cy) c.sid[((ty & CHUNK_MASK) << CHUNK_SHIFT) | (tx & CHUNK_MASK)] = s.id;
      }
    }
  }
  structsIn(x0, y0, x1, y1) {
    const out = [];
    const cx0 = (x0 >> CHUNK_SHIFT) - 1, cy0 = (y0 >> CHUNK_SHIFT) - 1, cx1 = x1 >> CHUNK_SHIFT, cy1 = y1 >> CHUNK_SHIFT;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const set = this.structsByChunk.get(ckey(cx, cy)); if (!set) continue;
      for (const s of set) if (s.x + s.w > x0 && s.y + s.h > y0 && s.x <= x1 && s.y <= y1) out.push(s);
    }
    return out;
  }

  // ------------------------------------------------------------------ worldgen activation / loading
  _activate(c, res) {
    this.activating = true;
    try {
      for (const st of res.structures || []) {
        if (!STRUCT[st.type]) continue;
        const s = this.addStructure(st.type, st.x, st.y, st.rot || 0, { natural: true, data: st.data || null });
        this.events.emit('worldgenStructure', s, st.data || null, c);
      }
      for (const en of res.entities || []) {
        if (this.entityFactory) {
          const e = this.entityFactory({ t: en.type, x: en.x + 0.5, y: en.y + 0.5, data: en.data || null, fresh: true }, ckey(c.cx, c.cy));
          if (e) this.addEntity(e);
        }
      }
      for (const p of res.pois || []) {
        const k = p.x + ',' + p.y;
        if (!this.pois.has(k)) this.pois.set(k, { kind: p.kind, x: p.x, y: p.y, name: p.name || '', found: false, ...(p.town ? { town: p.town, faction: p.faction } : {}) });
      }
    } finally { this.activating = false; }
  }
  _loadContents(c, sv) {
    this.activating = true;
    try {
      for (const o of sv.structs || []) {
        const s = Structure.fromJSON(o);
        if (!s) continue;
        if (s.id >= this.nextId) this.nextId = s.id + 1;
        this._addStructObj(s);
        this.events.emit('structLoaded', s);
      }
      for (const o of sv.ents || []) {
        if (!this.entityFactory) break;
        const e = this.entityFactory(o, ckey(c.cx, c.cy));
        if (e) this.addEntity(e);
      }
    } finally { this.activating = false; }
  }

  // ------------------------------------------------------------------ entities
  addEntity(e) {
    if (!e.id) e.id = this.nextId++;
    else if (e.id >= this.nextId) this.nextId = e.id + 1;
    this.entities.push(e); this.entById.set(e.id, e);
    this.events.emit('entityAdded', e);
    return e;
  }
  removeEntity(e) {
    e.dead = true; e.removed = true;
    if (e.home != null && e.persistent) {
      const c = this.chunks.get(e.home); if (c) this.markModified(c);
    }
  }
  // Drop removed entities from the list (called once per tick by the game).
  sweepEntities() {
    let w = 0;
    for (let r = 0; r < this.entities.length; r++) {
      const e = this.entities[r];
      if (e.removed) { this.entById.delete(e.id); this.events.emit('entityRemoved', e); continue; }
      this.entities[w++] = e;
    }
    this.entities.length = w;
  }
  rebuildGrid() {
    this.grid.clear();
    for (const e of this.entities) {
      if (e.removed) continue;
      const k = ((Math.floor(e.x) >> 3) + 32768) * 65536 + ((Math.floor(e.y) >> 3) + 32768);
      let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); }
      a.push(e);
    }
  }
  // Entities within radius r of (x,y) (tile units) matching filter.
  near(x, y, r, filter = null, out = []) {
    out.length = 0;
    const r2 = r * r;
    const gx0 = Math.floor(x - r) >> 3, gx1 = Math.floor(x + r) >> 3, gy0 = Math.floor(y - r) >> 3, gy1 = Math.floor(y + r) >> 3;
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const a = this.grid.get((gx + 32768) * 65536 + (gy + 32768)); if (!a) continue;
      for (const e of a) {
        if (e.removed) continue;
        const dx = e.x - x, dy = e.y - y;
        if (dx * dx + dy * dy <= r2 && (!filter || filter(e))) out.push(e);
      }
    }
    return out;
  }
  nearest(x, y, r, filter = null) {
    let best = null, bd = r * r;
    const gx0 = Math.floor(x - r) >> 3, gx1 = Math.floor(x + r) >> 3, gy0 = Math.floor(y - r) >> 3, gy1 = Math.floor(y + r) >> 3;
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const a = this.grid.get((gx + 32768) * 65536 + (gy + 32768)); if (!a) continue;
      for (const e of a) {
        if (e.removed) continue;
        const dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy;
        if (d <= bd && (!filter || filter(e))) { bd = d; best = e; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ movement & collision
  // Does a circle at (x,y) radius r overlap any solid tile for entity e?
  collides(x, y, r, e = null) {
    const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!this.isSolid(tx, ty, e)) continue;
      if (e && e.passTile && e.passTile(tx, ty)) continue;
      const cx = x < tx ? tx : x > tx + 1 ? tx + 1 : x, cy = y < ty ? ty : y > ty + 1 ? ty + 1 : y;
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r - 1e-6) return true;
    }
    return false;
  }
  // Move e by (dx,dy) with sliding collision. Returns [movedX, movedY] and sets e.bumped.
  moveEntity(e, dx, dy) {
    const r = e.r || 0.3;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    const n = Math.max(1, Math.ceil(dist / 0.2));
    const sx = dx / n, sy = dy / n;
    let mx = 0, my = 0; e.bumped = false;
    for (let k = 0; k < n; k++) {
      if (sx) {
        if (!this.collides(e.x + sx, e.y, r, e)) { e.x += sx; mx += sx; }
        else {
          e.bumped = true;
          // corner assist: slide around a corner if a small perpendicular nudge frees the way
          if (!sy) for (const ny of [0.12, -0.12]) { if (!this.collides(e.x, e.y + ny, r, e) && !this.collides(e.x + sx, e.y + ny, r, e)) { e.y += ny * 0.5; break; } }
        }
      }
      if (sy) {
        if (!this.collides(e.x, e.y + sy, r, e)) { e.y += sy; my += sy; }
        else {
          e.bumped = true;
          if (!sx) for (const nx of [0.12, -0.12]) { if (!this.collides(e.x + nx, e.y, r, e) && !this.collides(e.x + nx, e.y + sy, r, e)) { e.x += nx * 0.5; break; } }
        }
      }
    }
    return [mx, my];
  }
  // Line of sight between two points (tile units) for shots/vision.
  los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d * 3);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = Math.floor(x0 + (x1 - x0) * t), y = Math.floor(y0 + (y1 - y0) * t);
      if (this.blocksShot(x, y)) return false;
    }
    return true;
  }
}

const FLOOR_SPEED = FLOOR_BY_ID.map((f) => (f ? f.speed : 1));
const ORE_OIL = ORE.oil;
