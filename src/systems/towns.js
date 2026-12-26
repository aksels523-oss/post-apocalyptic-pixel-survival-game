// Towns: the living settlements of the four factions. gen_towns.js picks where they stand,
// town_plan.js lays out everything they will ever build, and town_sim.js runs their days. This
// system keeps their records, draws each town as far as its people have built it, fills it with
// townsfolk who keep a daily round (work, lunch, the fire in the evening, bed), plays raids out
// when you are there to see them, keeps your standing (trust) with each faction, and answers what
// you can do in a town: talk, trade at the stalls, take work from the board, rent a bed at the
// inn, ride a caravan, drink at the well.
//
// Town land is never saved as tiles (world.js does not mark town chunks modified): whenever a
// town chunk loads it is drawn afresh from the plan and the record.
import { registerSystem } from '../game/game.js';
import { Entity, dirFromVec } from '../entities/entity.js';
import { MOBS } from '../data/mobs.js';
import { ITEM } from '../data/items.js';
import { STRUCT } from '../data/structures.js';
import { O } from '../data/objects.js';
import { FACTIONS, ROLES, SIM, FESTIVALS, trustLevel } from '../data/towns.js';
import { TOWN_GREET, ROLE_LINES, EVENING_LINES, NIGHT_LINES, MORNING_LINES, RAID_LINES, THANKS_LINES, STEAL_LINES, TOWN_TALK } from '../data/townlore.js';
import { makeTownPlan, cropStage, TOWN_SIZE } from '../world/town_plan.js';
import { newTown, catchUp, simDay, spendWork, resolveRaid, isActive, townStats, festivalOn, chronicle } from './town_sim.js';
import { Chunk } from '../world/chunk.js';
import { ckey, START_HOUR } from '../world/world.js';
import { characterSprite, settlerSpec } from '../art/characters.js';
import { walkTo } from './people.js';
import { Mob } from './creatures.js';
import { HOUR_SECONDS, CHUNK_SHIFT } from '../config.js';
import { hash2, RNG } from '../util/rng.js';
import { esc } from '../ui/ui.js';
import { talkPanel, townPanel, marketPanel, caravanPanel, journalTowns } from '../ui/town_ui.js';
import { craftPanel } from '../ui/panels.js';
import { bondOf, addAff, Talks } from '../game/bonds.js';
import { MOVE_LINES, ROLE_TRAIT } from '../data/bonds.js';

const LIVE_R = 150;       // towns this close (to their centre) build in real time and are watched closely
const FOLK_R = 80;        // townsfolk come out when you are this close to the centre...
const FOLK_OFF = 104;     // ...and go back (out of sight) beyond this
const FIND_R = 46;        // you have found a town this close to its centre
const PLACE_R = 12;       // and any other place this close
const MAX_FOLK = 18;
const REQ_DAYS = 5;       // a request on the board stays up this long
const SLEEPERS = { bed: 1, bed_straw: 1, bunk_bed: 2, tent: 1 };
// what you cannot do to a town's things (click actions below townDeny's priority)
const DENIED = new Set(['loot', 'harvest', 'gather', 'mineBlock', 'mineOre', 'plant', 'fertilize', 'fill', 'till', 'dig']);
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const pick = (a) => a[Math.floor(Math.random() * a.length) % a.length];
const compass = (dx, dy) => COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];

// ================================================================== townsfolk
export class Townsfolk extends Entity {
  constructor(rec, person, spec, x, y) {
    super('townsfolk', x, y);
    this.kind = 'townsfolk'; this.team = 'ally'; this.def = MOBS.settler; this.r = 0.3; this.opensDoors = true;
    this.maxHp = this.hp = this.def.hp; this.persistent = false; this.alwaysActive = true;
    this.town = rec.id; this.pid = person.id; this.name = person.n; this.role = person.r; this.spec = spec;
    this.say = ''; this.sayT = 0; this.lastSay = -999; this.goal = null; this.phase = ''; this.thinkT = 0;
    this.inBed = false; this.sitting = false; this.using = false; this.moving = false; this.down = 0; this.path = null;
    this.target = null; this.atkCd = 0; this.atkT = 0; this.animT = Math.random() * 3;
    this.j = (person.s % 997) / 997;        // the person's own rhythm: who gets up first, who stays up late
  }
  get keepOnDeath() { return true; }
  onDeath() { this.dead = false; this.hp = 1; this.down = 25; this.target = null; this.goal = null; }
  onHurt(game, dmg, source) { if (source && source.kind === 'mob' && !this.target) this.target = source; }
  speak(game, line, force = false) {
    if (!line || (!force && game.world.t - this.lastSay < 40)) return;
    this.lastSay = game.world.t; this.say = line; this.sayT = 5;
  }
  update(game, dt) {
    super.update(game, dt);
    this.animT += dt;
    if (this.sayT > 0) this.sayT -= dt;
    if (this.down > 0) {
      this.down -= dt; this.moving = this.using = this.sitting = this.inBed = false;
      if (this.down <= 0) this.hp = this.maxHp * 0.5;
      return;
    }
    if (this.atkCd > 0) this.atkCd -= dt;
    if (this.atkT > 0) {
      this.atkT -= dt;
      if (this.atkT <= 0.12 && !this._struck && this.target) {
        this._struck = true;
        if (Math.hypot(this.target.x - this.x, this.target.y - this.y) < 1.6) game.hurt(this.target, this.def.dmg * (this.role === 'guard' ? 1.5 : 1), this);
      }
    }
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 0.6);
    const sys = game.sys.towns;
    if (sys) sys.think(this, dt);
  }
  draw(r) {
    if (this.inBed) return;
    const c = r.ctx;
    c.fillStyle = 'rgba(20,12,24,0.3)';
    c.beginPath(); c.ellipse(Math.round(this.x * 16 + r.ox), Math.round(this.y * 16 + r.oy), 5, 2, 0, 0, Math.PI * 2); c.fill();
    const an = this.down > 0 ? 'dead' : this.atkT > 0 || this.using ? 'use' : this.moving ? 'walk' : this.sitting ? 'sit' : 'idle';
    const t = this.animT || 0, f = an === 'walk' ? Math.floor(t * 8) % 4 : an === 'use' ? Math.floor(t * 5) % 3 : Math.floor(t * 2) % 2;
    r.spr(characterSprite(this.spec, this.dir, an, f), this.x * 16, this.y * 16);
    if (this.hp < this.maxHp - 0.5 && this.down <= 0) {
      const x = Math.round(this.x * 16 + r.ox) - 6, y = Math.round(this.y * 16 + r.oy) - 29;
      c.fillStyle = '#140e17'; c.fillRect(x - 1, y - 1, 14, 4); c.fillStyle = '#7fe07a'; c.fillRect(x, y, Math.max(1, Math.round(12 * this.hp / this.maxHp)), 2);
    }
  }
}

// ================================================================== the system
class Towns {
  constructor() { this.name = 'towns'; }

  start(game, data) {
    const d = data || {}, w = game.world;
    this.g = game;
    this.recs = new Map();
    for (const r of d.recs || []) if (r && r.id && Array.isArray(r.people) && FACTIONS[r.faction]) this.recs.set(r.id, r);
    this.trust = { green: 0, rootline: 0, lamp: 0, caravan: 0 };
    for (const k of Object.keys(this.trust)) if (d.trust && Number.isFinite(d.trust[k])) this.trust[k] = Math.max(-100, Math.min(100, d.trust[k]));
    this.news = Array.isArray(d.news) ? d.news.slice(-30) : [];        // [{ day, town, text, heard }]
    this.rumour = d.rumour || null;                                   // the first town's rumour: given?
    this.sold = d.sold || {};                                         // trust from trading today: { day, n }
    this.plans = new Map(); this.D = new Map(); this.ix = new Map(); this.painted = new Map();
    this.base = new Map(); this.folk = new Map(); this.raids = new Map();
    this.checkT = 0.5; this.liveT = 0; this.inTown = null; this.lastDawn = null; this.hello = new Set(); this.talks = new Talks();
    const ev = game.events;
    this._un = [
      ev.on('chunkLoaded', (c) => { if (c.town) this._chunkIn(c); }),
      ev.on('chunkUnloaded', (k) => this.base.delete(k)),
      ev.on('blockBroken', (x, y, def, src) => { if (src && src.kind === 'mob') this._damaged(x, y); }),
      ev.on('structRemoved', (s, o) => { if (s.st.town && o && o.destroyed) this._damaged(s.x, s.y); }),
      ev.on('mobKilled', (m, src) => this._raiderDown(m, src)),
    ];
    this._register(game);
    for (const c of [...w.chunks.values()]) if (c.town) this._chunkIn(c);
  }
  stop() {
    for (const u of this._un || []) u(); this._un = null;
    for (const list of (this.folk || new Map()).values()) for (const e of list) e.removed = true;
  }
  save() {
    // a town you never set foot in is not worth saving: it comes back the same from its seed
    const recs = [...this.recs.values()].filter((r) => r.known || r.raid);
    return { recs, trust: this.trust, news: this.news.slice(-30), rumour: this.rumour, sold: this.sold };
  }

  // ---------------------------------------------------------------- records and plans
  get gen() { return this.g.world.gen && this.g.world.gen.towns; }
  today() { const w = this.g.world; return w.hour >= 6 ? w.day : w.day - 1; }   // a town's day starts at dawn
  hours() { return this.g.world.t / HOUR_SECONDS + START_HOUR; }
  plan(rec) {
    let p = this.plans.get(rec.id);
    if (!p) { p = makeTownPlan({ id: rec.id, x0: rec.x0, y0: rec.y0, seed: rec.seed, faction: rec.faction }); this.plans.set(rec.id, p); }
    return p;
  }
  camps(rec) {
    const g = this.g.world.gen; if (!g || !g.sitesNear) return [];
    if (!rec._camps) rec._camps = g.sitesNear(rec.x0 + 32, rec.y0 + 32, SIM.raidRange, 'raider');
    return rec._camps;
  }
  live(rec) { const p = this.g.player; return !!p && Math.hypot(p.x - (rec.x0 + 32), p.y - (rec.y0 + 32)) < LIVE_R; }
  // the record of a site (from gen_towns), made and brought up to date on first sight
  recFor(site) {
    let rec = this.recs.get(site.id);
    if (!rec) {
      rec = newTown(site, makeTownPlan(site), this.today());
      Object.defineProperty(rec, '_camps', { value: null, writable: true, enumerable: false });
      this.recs.set(site.id, rec);
    }
    if (!Object.getOwnPropertyDescriptor(rec, '_camps')) Object.defineProperty(rec, '_camps', { value: null, writable: true, enumerable: false });
    this._catchUp(rec);
    return rec;
  }
  _catchUp(rec) {
    const today = this.today();
    if (rec.day >= today) return;
    const plan = this.plan(rec), ev = catchUp(rec, plan, today, { camps: this.camps(rec), live: this.live(rec) });
    this._newsFrom(rec, ev);
  }
  townAt(x, y, pad = 0) {
    const g = this.gen; if (!g) return null;
    if (!pad) return g.townAt(x, y);
    return g.townsIn(Math.floor(x - pad), Math.floor(y - pad), Math.floor(x + pad), Math.floor(y + pad))[0] || null;
  }
  recAt(x, y) { const s = this.townAt(x, y); return s ? this.recFor(s) : null; }

  // ---------------------------------------------------------------- what is standing (a town's index)
  // The town as built: tiles to draw and where its people sleep, work and gather. Rebuilt only when
  // the record changes in a way you can see.
  sig(rec) {
    const p = this.plan(rec).pieces[rec.built], started = rec.paid || rec.prog > 0;
    const step = p && started ? Math.floor((rec.prog / Math.max(1, p.work)) * 12) : -1;
    return rec.built + ':' + step + ':' + rec.broken.join('.');
  }
  index(rec) {
    const sig = this.sig(rec);
    let ix = this.ix.get(rec.id);
    if (ix && ix.sig === sig) return ix;
    const plan = this.plan(rec), N = TOWN_SIZE * TOWN_SIZE, x0 = rec.x0, y0 = rec.y0;
    const D = { ground: new Uint8Array(N), floor: new Uint8Array(N), block: new Uint8Array(N), bdata: new Uint8Array(N), obj: new Uint8Array(N), odata: new Uint8Array(N), crop: new Int16Array(N), structs: [] };
    ix = { sig, D, beds: [], guest: [], fields: [], posts: [], stalls: [], lamps: [], inside: {}, building: null, broken: [], board: false, post: false, fire: false, well: false };
    const built = rec.built, started = rec.paid || rec.prog > 0, broken = new Set(rec.broken);
    for (const p of plan.pieces) {
      if (p.id > built) break;
      let n = p.ops.length;
      if (p.id === built) {
        if (!started) break;
        n = Math.floor(p.ops.length * Math.min(1, rec.prog / Math.max(1, p.work)));
        ix.building = p;
      } else if (!isActive(p, built, started)) continue;
      const br = broken.has(p.id);
      if (br) ix.broken.push(p);
      const done = p.id < built;
      for (let k = 0; k < n; k++) {
        const o = p.ops[k], ti = (o[2] - y0) * TOWN_SIZE + (o[1] - x0);
        if (ti < 0 || ti >= N) continue;
        switch (o[0]) {
          case 0: D.ground[ti] = o[3]; break;
          case 1: D.floor[ti] = o[3]; break;
          case 2:
            if (br && k % 3 === 1) { D.block[ti] = 0; D.obj[ti] = O.rubble || 0; D.odata[ti] = 0; break; }
            D.block[ti] = o[3]; D.bdata[ti] = o[4] || 0; break;
          case 3:
            if (br && k % 3 === 0) { D.obj[ti] = 0; D.crop[ti] = 0; break; }
            D.obj[ti] = o[3]; D.odata[ti] = o[4] >= 0 ? o[4] : 0; D.crop[ti] = o[4] === -1 ? p.id + 1 : 0; break;
          case 4: {
            if (br && k % 3 === 2) break;
            D.structs.push([o[3], o[1], o[2], o[4] || 0, p.id]);
            if (!done) break;
            const def = STRUCT[o[3]];
            if (SLEEPERS[o[3]]) {
              const spot = o[3] === 'tent' ? { x: o[1] + def.w / 2, y: o[2] + def.h + 0.35, stop: 0.9 } : { x: o[1] + 0.5, y: o[2] + 1.6, stop: 0.6 };
              const bed = { ...spot, key: o[3], sx: o[1], sy: o[2], n: SLEEPERS[o[3]], piece: p.id };
              (p.key === 'inn' ? ix.guest : p.kind === 'house' ? ix.beds : []).push(bed);
            }
            if (def.kind === 'light') ix.lamps.push([o[1] + 0.5, o[2] + 1.4]);
            if (o[3] === 'notice_board') ix.board = true;
            if (o[3] === 'trade_post') ix.post = true;
            if (o[3] === 'campfire') ix.fire = true;
            if (o[3] === 'well' || o[3] === 'fountain') ix.well = true;
            break;
          }
        }
      }
      if (!done || br) continue;
      if (p.tiles) ix.fields.push(p.tiles);
      if (p.post) ix.posts.push(p.post);
      if (p.key === 'stall') ix.stalls.push(p.stall);
      if (p.key === 'special' && p.sub === 'markethall') ix.stalls.push(3, 4, 5);
      if (p.inside) (ix.inside[p.key] = ix.inside[p.key] || []).push(p);
    }
    ix.stalls.sort((a, b) => a - b);
    this.ix.set(rec.id, ix);
    return ix;
  }

  // ---------------------------------------------------------------- drawing a town onto its chunks
  _chunkIn(c) {
    const site = this.townAt(c.x0, c.y0) || this.townAt(c.x0 + 31, c.y0 + 31);
    if (!site) return;
    const rec = this.recFor(site);
    this._baseOf(c);
    this._paint(c, rec, true);
  }
  // the ground as generated (to draw the town's own ground over, and to put back)
  _baseOf(c) {
    const k = ckey(c.cx, c.cy);
    let b = this.base.get(k);
    if (b) return b;
    if (!c.modified) b = { ground: c.ground.slice(), life: c.life.slice() };
    else {
      const t = new Chunk(c.cx, c.cy);
      try { this.g.world.gen.generateChunk(t); } catch (e) { console.error('[towns] base', e); }
      b = { ground: t.ground.slice(), life: t.life.slice() };
    }
    this.base.set(k, b);
    return b;
  }
  _paint(c, rec, first = false) {
    const w = this.g.world, ix = this.index(rec), D = ix.D, b = this._baseOf(c);
    const hours = Math.floor(this.hours());
    const ax = Math.max(c.x0, rec.x0), bx = Math.min(c.x0 + 31, rec.x0 + TOWN_SIZE - 1);
    const ay = Math.max(c.y0, rec.y0), by = Math.min(c.y0 + 31, rec.y0 + TOWN_SIZE - 1);
    if (ax > bx || ay > by) return;
    let chg = false, gchg = false;
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const i = ((y - c.y0) << CHUNK_SHIFT) | (x - c.x0), ti = (y - rec.y0) * TOWN_SIZE + (x - rec.x0);
      const g = D.ground[ti] || b.ground[i], lf = D.ground[ti] || D.floor[ti] ? 0 : b.life[i];
      if (c.ground[i] !== g) { c.ground[i] = g; gchg = true; }
      if (c.life[i] !== lf) { c.life[i] = lf; gchg = true; }
      if (c.floor[i] !== D.floor[ti] || c.fpaint[i]) { c.floor[i] = D.floor[ti]; c.fpaint[i] = 0; gchg = true; }
      if (c.ore[i]) { c.ore[i] = 0; c.oreAmt[i] = 0; gchg = true; }
      if (c.block[i] !== D.block[ti]) { c.block[i] = D.block[ti]; c.bdata[i] = D.bdata[ti]; c.bhp[i] = 0; chg = true; }
      const cp = D.crop[ti], od = cp ? cropStage(rec.seed, cp - 1, x, y, hours) : D.odata[ti];
      if (c.obj[i] !== D.obj[ti]) { c.obj[i] = D.obj[ti]; c.odata[i] = od; chg = true; }
      else if (cp && (c.odata[i] & 7) !== od) { c.odata[i] = od; chg = true; }
    }
    // buildings: match by (key, x, y); take away what is not in the plan any more, add what is new
    const ck = ckey(c.cx, c.cy), have = new Map();
    for (const s of [...(w.structsByChunk.get(ck) || [])]) if (s.st.town === rec.id) have.set(s.key + ',' + s.x + ',' + s.y, s);
    for (const [key, x, y, rot, pid] of D.structs) {
      if ((x >> CHUNK_SHIFT) !== c.cx || (y >> CHUNK_SHIFT) !== c.cy) continue;
      const k = key + ',' + x + ',' + y;
      const s0 = have.get(k);
      if (s0) { have.delete(k); continue; }
      const s = w.addStructure(key, x, y, rot, { natural: true, st: { town: rec.id, piece: pid } });
      this._setup(s, rec);
      chg = true;
    }
    for (const s of have.values()) { w.removeStructure(s, { town: true }); chg = true; }
    if (chg || gchg) c.rev++;
    if (gchg) {
      c.grev++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const n = w.chunks.get(ckey(c.cx + dx, c.cy + dy)); if (n) n.grev++; }
    }
    this._lightsFor(rec, [c]);
  }
  _setup(s, rec) {
    if (s.def.light && s.def.light.power) s.powered = true;    // the town keeps its own lamps going
    if (s.def.kind === 'campfire') s.working = this._fireLit(rec);
  }
  _fireLit(rec) {
    const hr = this.g.world.hour;
    return hr >= 17 || hr < 0.5 || (hr >= 11.5 && hr < 13.5) || this.festNow(rec);
  }
  // lamps and the town fire by the hour; gates shut at night and open in the morning
  _lightsFor(rec, chunks) {
    const w = this.g.world, lit = this._fireLit(rec);
    for (const c of chunks) {
      const set = w.structsByChunk.get(ckey(c.cx, c.cy)); if (!set) continue;
      for (const s of set) if (s.st.town === rec.id && s.def.kind === 'campfire' && s.working !== lit) { s.working = lit; c.rev++; }
    }
  }
  _gates(rec, open) {
    const w = this.g.world, plan = this.plan(rec);
    const gp = plan.pieces.filter((p) => /^gates\d$/.test(p.key) && isActive(p, rec.built, rec.paid))[0];
    if (!gp) return;
    for (const o of gp.ops) {
      if (o[0] !== 2 || !w.isLoaded(o[1], o[2])) continue;
      const x = o[1], y = o[2];
      if (w.block(x, y) !== o[3]) continue;
      const isOpen = (w.bdata(x, y) & 128) !== 0;
      if (isOpen === open) continue;
      if (!open && w.near(x + 0.5, y + 0.5, 0.8, (e) => !e.removed && e.kind !== 'drop').length) continue;
      w.set('bdata', x, y, w.bdata(x, y) ^ 128);
      w.chunkOf(x, y).rev++;
    }
  }
  _chunksOf(rec) {
    const w = this.g.world, out = [];
    for (let cy = rec.y0 >> CHUNK_SHIFT; cy <= (rec.y0 + TOWN_SIZE - 1) >> CHUNK_SHIFT; cy++) for (let cx = rec.x0 >> CHUNK_SHIFT; cx <= (rec.x0 + TOWN_SIZE - 1) >> CHUNK_SHIFT; cx++) {
      const c = w.peekChunk(cx, cy); if (c) out.push(c);
    }
    return out;
  }
  repaint(rec) {
    const cs = this._chunksOf(rec);
    for (const c of cs) this._paint(c, rec);
    this.painted.set(rec.id, this.sig(rec) + '@' + Math.floor(this.hours()));
  }
  // a raider broke something: the piece it belonged to is damaged until the builders mend it
  _damaged(x, y) {
    const site = this.townAt(x, y); if (!site) return;
    const rec = this.recs.get(site.id); if (!rec) return;
    const plan = this.plan(rec);
    for (let i = Math.min(rec.built, plan.pieces.length) - 1; i >= 0; i--) {
      const p = plan.pieces[i];
      if (!isActive(p, rec.built, rec.paid)) continue;
      const [rx, ry, rw, rh] = p.rect;
      if (x < rx || y < ry || x >= rx + rw || y >= ry + rh) continue;
      if (!p.ops.some((o) => o[1] === x && o[2] === y && (o[0] === 2 || o[0] === 4))) continue;
      if (!rec.broken.includes(p.id)) { rec.broken.push(p.id); rec.hitDay = this.today(); }
      return;
    }
  }

  // ---------------------------------------------------------------- the clock
  update(game, dt) {
    const w = game.world, p = game.player; if (!p) return;
    // dawn: a new day for every town on record
    const today = this.today();
    if (this.lastDawn === null) this.lastDawn = today;
    if (today !== this.lastDawn) {
      this.lastDawn = today;
      for (const rec of this.recs.values()) this._catchUp(rec);
      this._requests();
      for (const k of Object.keys(this.trust)) if (this.trust[k] < -30) this.trust[k] = Math.min(-30, this.trust[k] + 1);   // grudges fade, slowly
    }
    // towns nearby: builders at work, lamps, gates, people about
    if ((this.liveT -= dt) <= 0) {
      this.liveT = 0.5;
      this._liveTowns(game);
    }
    this.talks.tick(game);
    if ((this.checkT -= dt) <= 0) {
      this.checkT = 1;
      this._discover(game);
      this._folkTick(game);
      this._raidTick(game);
      this._rumourTick(game);
    }
  }
  _liveTowns(game) {
    const w = game.world, p = game.player, hr = w.hour;
    const near = this.gen ? this.gen.townsNear(p.x, p.y, LIVE_R) : [];
    const hourKey = Math.floor(this.hours());
    let inTown = null;
    for (const site of near) {
      const rec = this.recFor(site);
      // the builders spend the day's work between 7:00 and 18:00, a little at a time
      if (hr >= 7 && hr < 18 && rec.budget > 0 && rec.work > 0) {
        const ev = spendWork(rec, this.plan(rec), rec.work * (0.5 / HOUR_SECONDS) / 11, this.today());   // every half a game second
        this._newsFrom(rec, ev);
      }
      const key = this.sig(rec) + '@' + hourKey;
      if (this.painted.get(rec.id) !== key) {
        const hourOnly = (this.painted.get(rec.id) || '').split('@')[0] === key.split('@')[0];
        this.repaint(rec);
        if (hourOnly) this._gates(rec, !(hr >= 21 || hr < 6));
      }
      if (p.x >= rec.x0 && p.y >= rec.y0 && p.x < rec.x0 + TOWN_SIZE && p.y < rec.y0 + TOWN_SIZE) inTown = rec;
    }
    if (inTown !== this.inTown) {
      this.inTown = inTown;
      if (inTown && inTown.known) this._welcome(inTown);
    }
  }
  _welcome(rec) {
    const g = this.g, lv = trustLevel(this.trust[rec.faction]), f = FACTIONS[rec.faction];
    if (lv.key === 'hostile') { g.toast(`The people of <b>${esc(rec.name)}</b> watch you with cold eyes. (${f.name}: hostile)`, { kind: 'bad', icon: 'ui:mk_town' }); return; }
    if (this.hello.has(rec.id)) return;
    this.hello.add(rec.id);
    const fest = this.festNow(rec) ? ` It is ${FESTIVALS[f.festival].name} today!` : '';
    g.toast(`<b>${esc(rec.name)}</b> · ${f.name} · ${rec.people.length} people${fest}`, { icon: 'ui:mk_town', time: 4 });
  }

  // ---------------------------------------------------------------- finding places
  _discover(game) {
    const w = game.world, p = game.player;
    // towns: find them when you come close
    if (this.gen) for (const site of this.gen.townsNear(p.x, p.y, FIND_R)) {
      const rec = this.recFor(site);
      const poi = this._poi(rec);
      if (rec.known && poi.found && !poi.rumour) continue;
      const first = !rec.known;
      rec.known = true; poi.found = true; poi.keep = true; poi.rumour = false;
      if (first) {
        this.hello.add(rec.id);       // the welcome would only say it again
        const f = FACTIONS[rec.faction];
        game.toast(`You found <b>${esc(rec.name)}</b>, a ${f.name} town of ${rec.people.length} people.<br><span class="dim">Talk to its people, trade at the stalls, and read the board on the square.</span>`, { kind: 'good', icon: 'ui:mk_town', time: 7 });
        game.sfx('objective_done');
        game.events.emit('townFound', rec.id);
      }
    }
    // everything else: when you come within sight
    for (const poi of w.pois.values()) {
      if (poi.found || poi.kind === 'town') continue;
      if (Math.abs(poi.x - p.x) > PLACE_R || Math.abs(poi.y - p.y) > PLACE_R) continue;
      poi.found = true;
      if (poi.kind === 'raider') game.toast(`A raider camp: <b>${esc(poi.name || 'raiders')}</b>. Keep your distance, or clear it out.`, { kind: 'bad', icon: 'ui:mk_raider', time: 5 });
    }
  }
  _poi(rec) {
    const w = this.g.world, x = rec.x0 + 32, y = rec.y0 + 32, k = x + ',' + y;
    let poi = w.pois.get(k);
    if (!poi) { poi = { kind: 'town', x, y, name: rec.name, town: rec.id, faction: rec.faction, found: false }; w.pois.set(k, poi); }
    if (!poi.town) { poi.town = rec.id; poi.faction = rec.faction; }
    return poi;
  }
  // Before you have found any town, travellers' talk points you at the first one.
  _rumourTick(game) {
    if (this.rumour || !this.gen || game.playTime < 90) return;
    const site = this.gen.firstTown(); if (!site) { this.rumour = 'none'; return; }
    const rec = this.recFor(site);
    this.rumour = site.id;
    if (rec.known) return;
    const p = game.player, poi = this._poi(rec);
    poi.found = true; poi.rumour = true; poi.keep = true;
    const d = Math.round(Math.hypot(poi.x - p.x, poi.y - p.y) / 10) * 10;
    game.toast(`Word on the road: <b>${esc(rec.name)}</b>, a market town of the Caravan Clans, lies about ${d} m to the ${compass(poi.x - p.x, poi.y - p.y)}. It is marked on your map (M).`, { icon: 'ui:mk_town', time: 9 });
    game.sfx('notify');
    this.addNews(rec, `Travellers speak of ${rec.name}, a market town to the ${compass(poi.x - p.x, poi.y - p.y)}.`, true);
  }

  // ---------------------------------------------------------------- news (radio, journal)
  addNews(rec, text, heard = false) {
    this.news.push({ day: this.g.world.day, town: rec.id, text, heard });
    if (this.news.length > 30) this.news.splice(0, this.news.length - 30);
  }
  _newsFrom(rec, events) {
    if (!rec.known || !events || !events.length) return;
    const good = events.filter((e) => e && e.text && e.k !== 'piece' && e.k !== 'repaired');
    if (!good.length) return;
    // the radio only carries the big things
    const big = good.find((e) => /^raid|^festival|^arrive|^leave|^hungry|^blight/.test(e.k)) || good[good.length - 1];
    this.addNews(rec, big.text);
  }
  // Moth Radio asks for town news (people.js): a line not yet heard, or nothing
  townNews() {
    const n = this.news.slice().reverse().find((x) => !x.heard && this.g.world.day - x.day <= 3);
    if (!n) return undefined;
    n.heard = true;
    return 'News from the towns: ' + n.text;
  }

  // ---------------------------------------------------------------- townsfolk: who is about
  _folkTick(game) {
    const p = game.player, w = game.world;
    const near = this.gen ? this.gen.townsNear(p.x, p.y, FOLK_R) : [];
    const keep = new Set(near.map((s) => s.id));
    for (const [id, list] of this.folk) {
      const rec = this.recs.get(id);
      const far = !rec || Math.hypot(p.x - (rec.x0 + 32), p.y - (rec.y0 + 32)) > FOLK_OFF;
      if (far && !keep.has(id)) { for (const e of list) e.removed = true; this.folk.delete(id); }
    }
    for (const site of near) {
      const rec = this.recFor(site);
      let list = this.folk.get(rec.id);
      if (!list) { list = []; this.folk.set(rec.id, list); }
      // gone (left the town) or knocked out of the world: tidy the list
      for (const e of list) if (!rec.people.some((q) => q.id === e.pid)) { e.leaving = true; }
      list = list.filter((e) => !e.removed);
      this.folk.set(rec.id, list);
      const have = new Set(list.map((e) => e.pid));
      let n = list.length;
      for (const person of rec.people) {
        if (n >= MAX_FOLK) break;
        if (have.has(person.id)) continue;
        const spot = this._spawnSpot(rec, person);
        if (!spot || !w.isLoaded(Math.floor(spot.x), Math.floor(spot.y))) continue;
        const e = new Townsfolk(rec, person, this.specOf(rec, person), spot.x, spot.y);
        if (w.collides(e.x, e.y, e.r, e)) { const c = this.plan(rec).center; e.x = c.x + 0.5; e.y = c.y + 2.5; }
        w.addEntity(e); list.push(e); n++;
      }
    }
  }
  // what a person looks like: their own seed, dressed in their faction's colours
  specOf(rec, person) {
    if (person._spec) return person._spec;
    const r = new RNG(person.s), f = FACTIONS[rec.faction], look = f.look;
    const s = settlerSpec(() => r.next());
    s.top = look.tops[r.int(0, look.tops.length - 1)];
    s.topColor = look.colors[r.int(0, look.colors.length - 1)];
    s.hat = look.hats[r.int(0, look.hats.length - 1)];
    s.hatColor = look.colors[r.int(0, look.colors.length - 1)];
    if (person.r === 'lamplighter' || person.r === 'guard') s.light = 'lantern';
    if (person.r === 'elder' && r.next() < 0.5) s.hairColor = 9;
    Object.defineProperty(person, '_spec', { value: s, enumerable: false, writable: true });
    return s;
  }
  _spawnSpot(rec, person) {
    const fake = { town: rec.id, pid: person.id, role: person.r, j: (person.s % 997) / 997, x: 0, y: 0 };
    const ph = this._phase(fake, rec, this.g.world.hour);
    const gl = this._goalFor(fake, rec, ph);
    if (!gl) return null;
    if (gl.kind === 'bed') return { x: gl.x, y: gl.y };
    return { x: gl.x + (Math.random() - 0.5) * 0.4, y: gl.y + (Math.random() - 0.5) * 0.4 };
  }
  folkOf(rec) { return (this.folk.get(rec.id) || []).filter((e) => !e.removed); }
  person(e) { const rec = this.recs.get(e.town); return rec ? rec.people.find((p) => p.id === e.pid) || null : null; }

  // ---------------------------------------------------------------- a townsperson's day
  festNow(rec) {
    const f = FESTIVALS[FACTIONS[rec.faction].festival], w = this.g.world, hr = w.hour;
    const d = this.today();
    return rec.fest === d && hr >= f.from && hr < f.to;
  }
  _phase(e, rec, hr) {
    const j = e.j || 0, raid = this.raids.get(rec.id);
    if (raid && raid.active) return e.role === 'guard' || e.role === 'scout' ? 'defend' : 'hide';
    const watch = e.role === 'guard' && (e.pid % 2 === 1);
    if (watch) {
      if (hr >= 9 + j * 2 && hr < 15 + j * 2) return 'sleep';
      if (hr >= 20.5 || hr < 6) return 'watch';
    } else if (hr >= 21.5 + j * 1.2 || hr < 5.5 + j * 1.2) return 'sleep';
    if (this.festNow(rec)) return 'festival';
    if (hr < 7 + j * 0.6) return 'morning';
    if (hr >= 12 && hr < 12.8 + j * 0.5) return 'lunch';
    if (hr >= 18 + j * 0.8) return 'evening';
    if (e.role === 'lamplighter' && hr >= 17 && hr < 19) return 'lamps';
    return 'work';
  }
  _bedOf(e, rec, ix) {
    // beds go to people in the order they came; a bunk bed takes two
    let k = rec.people.findIndex((q) => q.id === e.pid);
    if (k < 0) return null;
    for (const b of ix.beds) { if (k < b.n) return b; k -= b.n; }
    return null;
  }
  _goalFor(e, rec, ph) {
    const plan = this.plan(rec), ix = this.index(rec), S = plan.spots, w = this.g.world;
    const r = Math.random, jitter = (v, a = 0.6) => v + (r() - 0.5) * a;
    const plaza = () => {
      // somewhere on the square, not on top of the fire or a bench
      let x = 0, y = 0;
      for (let k = 0; k < 5; k++) { x = rec.x0 + 24 + r() * 16; y = rec.y0 + 24 + r() * 16; if (!w.structAt(Math.floor(x), Math.floor(y)) && !w.isSolid(Math.floor(x), Math.floor(y))) break; }
      return { x, y, act: r() < 0.5 ? 'idle' : 'look', stay: 15 + r() * 25 };
    };
    const seat = (k) => { const s = S.seats[k % S.seats.length]; return { x: s.x, y: s.y, act: 'sit', stay: 40 + r() * 60, stop: 0.3 }; };
    const inside = (key) => { const list = ix.inside[key]; if (!list || !list.length) return null; const p = list[(e.pid + 1) % list.length]; return { x: p.inside[0] + 0.5, y: p.inside[1] + 0.5, act: 'use', stay: 20 + r() * 30, face: [p.inside[0] + 0.5, p.inside[1] + (p.inside[1] < p.door[1] ? -1 : 2)] }; };
    const k = rec.people.findIndex((q) => q.id === e.pid);
    switch (ph) {
      case 'sleep': case 'hide': {
        const b = this._bedOf(e, rec, ix);
        if (b) return { kind: 'bed', x: b.x, y: b.y, stop: b.stop };
        if (ph === 'hide') return inside('store') || inside('inn') || plaza();
        // no bed yet: they doze by the fire
        return { ...seat(k + 3), stay: 120 };
      }
      case 'watch': {
        const post = ix.posts.length ? ix.posts[e.pid % ix.posts.length] : null;
        const g = S.gates[e.pid % 4];
        return post ? { x: post[0] + 0.5, y: post[1] + 0.5, act: 'look', stay: 60 + r() * 60 } : { x: g.x, y: g.y + (g.y > rec.y0 + 32 ? -1.5 : 1.5), act: 'look', stay: 60 };
      }
      case 'defend': {
        const raid = this.raids.get(rec.id), g = S.gates[raid ? raid.side : e.pid % 4];
        return { x: jitter(g.x, 3), y: jitter(g.y, 1.5), act: 'look', stay: 8 };
      }
      case 'festival':
        if (e.role === 'trader' && ix.stalls.length) break;     // the stalls stay open
        return r() < 0.35 ? seat(k) : plaza();
      case 'morning':
        if (ix.well && r() < 0.6) return { x: jitter(S.well.x, 1.2), y: S.well.y + 0.2, act: 'use', stay: 6 + r() * 6, face: [S.well.x, S.well.y - 1] };
        return plaza();
      case 'lunch': case 'evening': {
        if (e.role === 'cook' && ix.inside.inn) return inside('inn');
        if (ix.fire && r() < 0.85) return seat(k);
        return plaza();
      }
      case 'lamps': {
        if (!ix.lamps.length) return plaza();
        const l = ix.lamps[Math.floor(r() * ix.lamps.length)];
        return { x: l[0], y: l[1], act: 'use', stay: 3 + r() * 2, face: [l[0], l[1] - 1] };
      }
    }
    // work, by job
    const role = e.role;
    if (role === 'elder') return ix.board && r() < 0.6 ? { x: jitter(S.board.x, 1.5), y: S.board.y, act: 'look', stay: 20 + r() * 30 } : plaza();
    if (role === 'farmer' && ix.fields.length) {
      const f = ix.fields[Math.floor(r() * ix.fields.length)];
      const x = f[0] + Math.floor(r() * (f[2] - f[0] + 1)), y = f[1] + Math.floor(r() * (f[3] - f[1] + 1));
      return { x: x + 0.5, y: y + 1.1, act: 'use', stay: 6 + r() * 8, face: [x + 0.5, y + 0.4] };
    }
    if (role === 'builder' || (role === 'gatherer' && r() < 0.3)) {
      const p = ix.building || ix.broken[0];
      if (p) {
        const [rx, ry, rw, rh] = p.rect, side = Math.floor(r() * 4);
        const x = side === 0 ? rx - 0.5 : side === 1 ? rx + rw + 0.5 : rx + r() * rw, y = side === 2 ? ry - 0.2 : side === 3 ? ry + rh + 0.7 : ry + r() * rh;
        return { x, y, act: 'use', stay: 8 + r() * 10, face: [rx + rw / 2, ry + rh / 2] };
      }
    }
    if (role === 'guard' || role === 'scout') {
      if (ix.posts.length && r() < 0.5) { const p = ix.posts[(e.pid + Math.floor(r() * 2)) % ix.posts.length]; return { x: p[0] + 0.5, y: p[1] + 0.5, act: 'look', stay: 30 + r() * 40 }; }
      const g = S.gates[Math.floor(r() * 4)], out = role === 'scout' && r() < 0.5 ? 8 : 0;
      const ox = g.x < rec.x0 + 10 ? -out : g.x > rec.x0 + 54 ? out : 0, oy = g.y < rec.y0 + 10 ? -out : g.y > rec.y0 + 54 ? out : 0;
      return { x: jitter(g.x + ox, 2), y: jitter(g.y + oy, 1), act: 'look', stay: 25 + r() * 30 };
    }
    if (role === 'trader' && ix.stalls.length) {
      const traders = rec.people.filter((q) => q.r === 'trader'), n = Math.max(0, traders.findIndex((q) => q.id === e.pid));
      const st = S.stalls[ix.stalls[n % ix.stalls.length]];
      if (st) return { x: st.x, y: st.y, act: 'idle', stay: 60 + r() * 60, stop: 0.25, face: [st.x, st.y + 2], stall: true };
    }
    if (role === 'crafter') return inside('workshop') || plaza();
    if (role === 'cook') return inside('inn') || (ix.fire ? seat(k) : plaza());
    if (role === 'healer' || role === 'mechanic') return inside('special') || inside('workshop') || plaza();
    if (role === 'gatherer') {
      if (r() < 0.5) return inside('store') || plaza();
      const g = S.gates[Math.floor(r() * 4)];
      const ox = g.x < rec.x0 + 10 ? -9 : g.x > rec.x0 + 54 ? 9 : (r() - 0.5) * 8, oy = g.y < rec.y0 + 10 ? -9 : g.y > rec.y0 + 54 ? 9 : (r() - 0.5) * 8;
      return { x: g.x + ox, y: g.y + oy, act: 'use', stay: 10 + r() * 10 };
    }
    return plaza();
  }
  think(e, dt) {
    const g = this.g, w = g.world, rec = this.recs.get(e.town);
    if (!rec) { e.removed = true; return; }
    e.using = false; e.sitting = false;
    if (e.leaving) {
      // moved away: walk out of the nearest gate and vanish
      const S = this.plan(rec).spots, gt = S.gates.reduce((a, b) => (Math.hypot(b.x - e.x, b.y - e.y) < Math.hypot(a.x - e.x, a.y - e.y) ? b : a));
      e.inBed = false;
      if (walkTo(e, g, gt.x, gt.y, dt, e.def.speed * 0.7, 1.2)) e.removed = true;
      return;
    }
    if (this._fight(e, dt, rec)) { e.inBed = false; return; }
    const hr = w.hour;
    if ((e.thinkT -= dt) <= 0) {
      e.thinkT = 1 + Math.random();
      const ph = this._phase(e, rec, hr);
      if (ph !== e.phase || !e.goal || (e.goal.until && w.t > e.goal.until)) {
        const was = e.phase;
        e.phase = ph; e.goal = this._goalFor(e, rec, ph);
        if (ph !== was) this._chat(e, rec, ph, true);
      }
    }
    const gl = e.goal; if (!gl) return;
    const speed = e.def.speed * (gl.kind === 'bed' || e.phase === 'defend' || e.phase === 'hide' ? 0.85 : 0.62);
    if (gl.kind === 'bed') {
      if (e.inBed) return;
      if (walkTo(e, g, gl.x, gl.y, dt, speed, gl.stop || 0.6)) { e.inBed = true; e.moving = false; }
      return;
    }
    e.inBed = false;
    if (walkTo(e, g, gl.x, gl.y, dt, speed, gl.stop || 0.5)) {
      e.moving = false;
      if (!gl.until) gl.until = w.t + (gl.stay || 20) * (g.timeScale > 1 ? 0.3 : 1);
      if (gl.act === 'use') e.using = true;
      else if (gl.act === 'sit') e.sitting = true;
      if (gl.face) e.dir = dirFromVec(gl.face[0] - e.x, gl.face[1] - e.y, e.dir);
      if (Math.random() < dt * 0.012) this._chat(e, rec, e.phase, false);
    }
  }
  // guards (and anyone cornered) fight raiders and anything else that attacks the town
  _fight(e, dt, rec) {
    const w = this.g.world;
    const fighter = e.role === 'guard' || e.role === 'scout' || e.role === 'builder';
    if (e.target && (e.target.dead || e.target.removed || Math.hypot(e.target.x - e.x, e.target.y - e.y) > 14)) e.target = null;
    if (!e.target && fighter && (e._scanT = (e._scanT || 0) - dt) <= 0) {
      e._scanT = 0.6;
      e.target = w.nearest(e.x, e.y, e.role === 'guard' ? 11 : 6, (m) => m.kind === 'mob' && !m.dead && (m.team === 'raider' || m.team === 'hostile' || (m.huntsPlayer && m.target === this.g.player)));
      if (e.target && Math.random() < 0.6) e.speak(this.g, pick(RAID_LINES), true);
    }
    const t = e.target; if (!t) return false;
    if (!fighter && e.hp > e.maxHp * 0.5) { e.target = null; return false; }    // the others run for home
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    e.dir = dirFromVec(t.x - e.x, t.y - e.y, e.dir);
    if (d < 1.3) { e.moving = false; if (e.atkCd <= 0) { e.atkCd = e.def.cd || 0.8; e.atkT = 0.3; e._struck = false; } }
    else walkTo(e, this.g, t.x, t.y, dt, e.def.speed, 1.1);
    return true;
  }
  _chat(e, rec, ph, change) {
    const g = this.g, p = g.player; if (!p || e.sayT > 0) return;
    const close = Math.hypot(p.x - e.x, p.y - e.y) < 9;
    if (!close && !(ph === 'evening' && Math.random() < 0.3)) return;
    let line = null;
    if ((ph === 'evening' || ph === 'lunch' || ph === 'festival') && Math.random() < 0.55) {
      // two people near each other have a little talk
      const other = this.folkOf(rec).find((q) => q !== e && !q.inBed && q.down <= 0 && q.sayT <= 0 && Math.hypot(q.x - e.x, q.y - e.y) < 3.2);
      if (other && this.talks.start(g, e, other)) return;
    }
    if (ph === 'evening' || ph === 'lunch' || ph === 'festival') line = pick(EVENING_LINES);
    else if (ph === 'morning') line = pick(MORNING_LINES);
    else if (ph === 'work' && !change) line = pick(ROLE_LINES[e.role] || ROLE_LINES.gatherer);
    else if (ph === 'sleep' && change && close) line = 'Goodnight.';
    if (line) e.speak(g, line);
  }
  // say something when you talk to them
  greeting(e) {
    const rec = this.recs.get(e.town), w = this.g.world, hr = w.hour, lv = trustLevel(this.trust[rec.faction]);
    if (lv.key === 'hostile') return pick(['We have nothing to say to you.', 'You are not welcome here.', 'Keep walking.']);
    if (e.inBed || e.phase === 'sleep') return pick(NIGHT_LINES);
    if (e.phase === 'morning') return pick(MORNING_LINES);
    if (e.phase === 'evening' || e.phase === 'festival') return pick(EVENING_LINES);
    return pick(TOWN_GREET[rec.faction]);
  }
  // "Tell me about the town": its story so far, in their words
  aboutTown(rec) {
    const plan = this.plan(rec), f = FACTIONS[rec.faction], fest = FESTIVALS[f.festival];
    const age = this.today() - rec.founded, n = rec.people.length, now = plan.pieces[rec.built];
    const out = [];
    out.push(age < 1 ? 'We only got here this morning.' : age < 2 ? 'We only got here yesterday.' : age < 25 ? `We came here ${age} days ago.` : `${rec.name} has stood for ${age} days now.`);
    out.push(n <= 4 ? `There are just ${n} of us so far.` : `There are ${n} of us now.`);
    if (rec.broken.length) out.push('The raiders left us a mess. The builders are mending it.');
    else if (now) out.push(rec.paid || rec.prog > 0 ? `The builders are working on ${now.name}.` : `Next we want ${now.name}, once we have the materials.`);
    else out.push('Everything we planned is standing. Can you believe it?');
    if (rec.hungry > 0) out.push('Food is short. If you have any to sell, we will pay well.');
    const fd = this.nextFestival(rec), t = this.today();
    if (fd === t) out.push(`And today is ${fest.name}!`);
    else if (fd !== null && fd - t <= 3) out.push(`${fest.name} is in ${fd - t} day${fd - t > 1 ? 's' : ''}. You should come.`);
    if (Math.random() < 0.4) out.push(pick(TOWN_TALK[rec.faction]));
    return out.join(' ');
  }
  // "Heard any news?": a town you have not heard of (marked on your map), the raiders nearby, or the road's news
  rumourFor(rec, e) {
    const g = this.g, cx = rec.x0 + 32, cy = rec.y0 + 32, gen = this.gen;
    const dist = (s) => Math.hypot(s.x0 + 32 - cx, s.y0 + 32 - cy);
    // everyone knows of one town you have not heard of (the nearest), and tells you once
    const who = this.person(e);
    if (gen && who && !who.told) {
      const s = gen.townsNear(cx, cy, 900).filter((q) => q.id !== rec.id && !this._poi(q).found).sort((a, b) => dist(a) - dist(b))[0];
      if (s) {
        who.told = 1;
        const poi = this._poi(s), f = FACTIONS[s.faction], d = Math.round(dist(s) / 10) * 10, dir = compass(poi.x - cx, poi.y - cy);
        poi.found = true; poi.rumour = true; poi.keep = true;
        this.addNews(s, `${e.name} of ${rec.name} told you of ${s.name}, a town of the ${f.name} about ${d} m to the ${dir}.`, true);
        g.toast(`<b>${esc(s.name)}</b> is marked on your map (M).`, { icon: 'ui:mk_town', time: 4 });
        g.sfx('notify');
        return `There is a town of the ${f.name} called ${s.name}, about ${d} m to the ${dir}. ${pick(['Tell them we said hello.', 'Good people, mostly.', 'Mind the road on the way.', 'Their caravans come through now and then.'])}`;
      }
    }
    const camp = this.camps(rec).slice().sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
    if (camp && Math.random() < 0.5) {
      const d = Math.round(Math.hypot(camp.x - cx, camp.y - cy) / 10) * 10, dir = compass(camp.x - cx, camp.y - cy);
      const poi = [...g.world.pois.values()].find((q) => q.kind === 'raider' && Math.abs(q.x - camp.x) < 12 && Math.abs(q.y - camp.y) < 12);
      if (poi && !poi.found) { poi.found = true; poi.keep = true; g.toast(`The raider camp is marked on your map (M).`, { icon: 'ui:mk_raider', time: 4 }); }
      return `Raiders camp ${d} m to the ${dir}${camp.name ? ', at ' + camp.name : ''}. They come for our stores when the nights are dark. ${pick(['If you are going that way, go armed.', 'If you clear them out, the whole town will thank you.', 'The guards could use a hand when they come.'])}`;
    }
    const n = this.news.slice().reverse().find((x) => x.town !== rec.id && g.world.day - x.day <= 6);
    if (n) return `Word from the road: ${n.text}`;
    return pick(TOWN_TALK[rec.faction]);
  }
  // a townsperson as the bond code sees them (game/bonds.js)
  whoOf(rec, person, e = null) { return { key: 't' + rec.id + ':' + person.id, name: person.n, seed: person.s, b: bondOf(person), entity: e }; }
  canAskMoveIn(rec, person) {
    const b = bondOf(person);
    return !!this.g.sys.people && (b.rom === 2 || (this.level(rec.faction).min >= 50 && b.a >= 40));
  }
  // they come to live at your outpost (people.js takes them in, if there is a bed)
  moveIn(rec, e) {
    const g = this.g, person = this.person(e), people = g.sys.people;
    if (!person || !people) return 'Not today.';
    if (person.r === 'elder') return pick(MOVE_LINES.elder);
    if (rec.people.length <= 4) return pick(MOVE_LINES.few);
    if (!this.canAskMoveIn(rec, person)) return pick(MOVE_LINES.no);
    const key = 't' + rec.id + ':' + person.id;
    const st = people.adopt({ name: person.n, spec: { ...this.specOf(rec, person) }, trait: ROLE_TRAIT[person.r], b: bondOf(person), seed: person.s, x: e.x, y: e.y, from: rec.name });
    if (typeof st === 'string') return people.base() ? 'I would love to, but there is no free bed for me at your outpost. Make some room and ask me again.'
      : 'I would love to, but where? You have not claimed an outpost yet. Plant an outpost flag and ask me again.';
    if (g.flags.rom === key) g.flags.rom = 's' + st.uid;
    rec.people = rec.people.filter((q) => q !== person);
    const ev = chronicle(rec, this.today(), 'moved', { name: person.n });
    if (ev) this._newsFrom(rec, [ev]);
    e.removed = true;
    this.folk.set(rec.id, this.folkOf(rec));
    return pick(MOVE_LINES.yes);
  }
  // joining in a festival (once per festival): each faction celebrates its own way
  joinFestival(rec, e) {
    const g = this.g, p = g.player, f = FACTIONS[rec.faction], fest = FESTIVALS[f.festival], day = this.today();
    if (!this.festNow(rec) || rec.fj === day) return 'The festival is over for you. What a day it was.';
    let text = '', trust = 3;
    if (fest.key === 'supper') {
      if (g.difficulty.needs && p.stats) { p.stats.hunger = Math.min(100, p.stats.hunger + 45); p.stats.thirst = Math.min(100, p.stats.thirst + 25); }
      text = 'You squeeze in at the long table. Somebody insists you try everything, and you do. The best carrots win a ribbon.';
    } else if (fest.key === 'sparks') {
      const id = ['circuit', 'gear', 'wire'].find((q) => p.inv.count(q) > 0);
      if (!id) return 'The fix-it contest wants something clever: bring a gear, some wire or a circuit, and enter.';
      p.inv.remove(id, 1); g.giveItem('battery', 1); g.giveItem('scrip', 15); trust = 4;
      text = `You enter the fix-it contest with your ${ITEM[id].name.toLowerCase()} and a lot of nerve. Second prize: a battery and 15 scrip!`;
    } else if (fest.key === 'lanterns') {
      const id = ['lantern', 'oil_lamp', 'torch'].find((q) => p.inv.count(q) > 0);
      if (!id) return 'Everyone lights a light tonight for someone still out on the roads. Bring a torch or a lantern.';
      p.inv.remove(id, 1); trust = 4;
      text = 'You light a lantern for someone still out on the roads. The square goes quiet, and then someone starts to sing.';
    } else {
      g.giveItem(pick(['rope', 'jerky', 'cloth']), 2);
      text = 'You dance between the stalls to a squeezebox and a pot lid. A stallkeeper presses a little gift into your hands.';
    }
    rec.fj = day;
    this.addTrust(rec.faction, trust, `for joining the ${fest.name}`);
    for (const q of this.folkOf(rec)) { const pr = this.person(q); if (pr && Math.hypot(q.x - p.x, q.y - p.y) < 14) addAff(bondOf(pr), 2); }
    g.sfx('level_up');
    if (g.fx) g.fx.burst(p.x, p.y - 1, '#f0b45a', 14, { speed: 1.6 });
    return text;
  }
  healPrice(rec) { return this.level(rec.faction).min >= 50 ? 0 : 5; }
  heal(rec) {
    const g = this.g, p = g.player, price = this.healPrice(rec);
    if (p.hp >= p.maxHp - 1) return 'You look well enough to me.';
    if (price && p.inv.count('scrip') < price) return `It is ${price} scrip for the bandages, I am afraid. Supplies are thin.`;
    if (price) p.inv.remove('scrip', price);
    p.hp = p.maxHp;
    g.sfx('eat'); g.toast('All patched up.', { kind: 'good', icon: 'ui:health' });
    return price ? 'There. Good as new, or near enough.' : 'For a friend of ours, no charge. There, all better.';
  }
  // the next day this town holds its festival (null while it is too small for one)
  nextFestival(rec) {
    if (rec.people.length < 5) return null;
    const t = this.today(), f = FESTIVALS[FACTIONS[rec.faction].festival], hr = this.g.world.hour;
    for (let d = t; d < t + 12; d++) {
      if (!festivalOn(rec, d)) continue;
      if (d === t && hr >= 6 && hr >= f.to) continue;
      return d;
    }
    return null;
  }

  // ---------------------------------------------------------------- raids you can see
  _raidTick(game) {
    const w = game.world, hr = w.hour, p = game.player;
    for (const rec of this.recs.values()) {
      const R = rec.raid; if (!R) continue;
      const live = this.raids.get(rec.id);
      const near = Math.hypot(p.x - (rec.x0 + 32), p.y - (rec.y0 + 32)) < FOLK_R;
      // the warning (if you are about)
      if (!R.warned && hr >= 17 && hr < 23) {
        R.warned = true;
        if (near) {
          game.toast(`Scouts at <b>${esc(rec.name)}</b> saw raiders from ${esc(R.camp)}. They will come tonight. Help the guards hold the gates!`, { kind: 'bad', time: 7, icon: 'ui:mk_raider' });
          game.sfx('alarm');
        }
      }
      // they come at 23:00, if you are there to see it; otherwise it is settled without you
      if (!live && (hr >= 23 || hr < 4) && near && R.d === this.today()) this._raidStart(game, rec);
      const done = live ? (live.mobs.every((m) => m.removed || m.dead) || (hr >= 4.5 && hr < 12)) : ((hr >= 4.5 && hr < 12 && R.d === this.today() - 0) || R.d < this.today());
      if (!done) continue;
      if (!live && R.d === this.today() && hr >= 12) continue;   // a raid planned for tonight
      this._raidEnd(game, rec);
    }
  }
  _raidStart(game, rec) {
    const w = game.world, R = rec.raid, plan = this.plan(rec);
    const side = Math.floor(hash2(rec.seed, R.d, 0x5d) % 4), g = plan.spots.gates[side];
    const [dx, dy] = [[0, -1], [0, 1], [-1, 0], [1, 0]][side];
    const n = Math.max(2, Math.min(8, Math.round(R.str / 1.6)));
    const mobs = [];
    for (let i = 0; i < n * 3 && mobs.length < n; i++) {
      const x = g.x + dx * (16 + Math.random() * 4) + (Math.random() - 0.5) * 8, y = g.y + dy * (16 + Math.random() * 4) + (Math.random() - 0.5) * 8;
      if (!w.isLoaded(Math.floor(x), Math.floor(y)) || w.collides(x, y, 0.3)) continue;
      const q = Math.random(), type = R.str > 9 && q < 0.25 ? 'raider_gunner' : q < 0.45 ? 'raider_archer' : 'raider';
      const m = new Mob(type, x, y, { persistent: false, raid: { x: plan.center.x + 0.5, y: plan.center.y + 0.5 } });
      m.townRaid = rec.id;
      w.addEntity(m); mobs.push(m);
    }
    if (!mobs.length) return;
    this.raids.set(rec.id, { active: true, mobs, side, killed: 0, mine: 0 });
    game.toast(`Raiders are attacking <b>${esc(rec.name)}</b>!`, { kind: 'bad', time: 5, icon: 'ui:mk_raider' });
    game.sfx('alarm');
    for (const e of this.folkOf(rec)) { e.phase = ''; e.thinkT = 0; }
  }
  _raiderDown(m, src) {
    if (!m || !m.townRaid) return;
    const live = this.raids.get(m.townRaid); if (!live) return;
    live.killed++;
    if (src === this.g.player || (src && src.owner === this.g.player)) live.mine++;
  }
  _raidEnd(game, rec) {
    const R = rec.raid, live = this.raids.get(rec.id), plan = this.plan(rec), d = R.d;
    rec.raid = null;
    this.raids.delete(rec.id);
    let ev;
    if (live) {
      const left = live.mobs.filter((m) => !m.removed && !m.dead);
      for (const m of left) { m.raid = null; m.removed = true; }
      const all = live.mobs.length, share = left.length / Math.max(1, all);
      ev = left.length === 0
        ? [chronicle(rec, d, live.mine ? 'raid_helped' : 'raid_held', { camp: R.camp })].filter(Boolean).map((e) => ({ ...e, held: true }))
        : resolveRaid(rec, plan, d, R.camp, R.str * share, live.mine * 2);
      const held = ev.some((e) => e.held);
      if (live.mine) {
        const gain = Math.min(15, 5 + live.mine * 2);
        this.addTrust(rec.faction, gain, `for helping ${rec.name}`);
      }
      game.toast(held ? `The raiders are beaten. ${esc(rec.name)} is safe${live.mine ? ', thanks to you' : ''}.` : `The raiders broke into ${esc(rec.name)} before they fled.`, { kind: held ? 'good' : 'bad', icon: 'ui:mk_town', time: 5 });
      if (held && live.mine) { const e = this.folkOf(rec)[0]; if (e) e.speak(game, pick(THANKS_LINES), true); }
    } else ev = resolveRaid(rec, plan, d, R.camp, R.str, 0);
    this._newsFrom(rec, ev);
    this.repaint(rec);
  }

  // ---------------------------------------------------------------- trust
  addTrust(faction, n, why = '') {
    const before = trustLevel(this.trust[faction]);
    this.trust[faction] = Math.max(-100, Math.min(100, Math.round((this.trust[faction] + n) * 10) / 10));
    const after = trustLevel(this.trust[faction]);
    if (after.key !== before.key) {
      const f = FACTIONS[faction], up = after.min > before.min;
      this.g.toast(`${f.name}: you are now <b>${after.name}</b>${why ? ' ' + esc(why) : ''}.<br><span class="dim">${after.desc}</span>`, { kind: up ? 'good' : 'bad', icon: 'ui:heart', time: 6 });
      if (up) this.g.sfx('level_up');
    }
  }
  level(faction) { return trustLevel(this.trust[faction] || 0); }

  // ---------------------------------------------------------------- requests on the board
  _requests() {
    for (const rec of this.recs.values()) if (rec.known) this.requestsFor(rec);
  }
  requestsFor(rec) {
    const day = this.g.world.day;
    rec.req = (rec.req || []).filter((q) => q.until >= day && !q.done);
    const f = FACTIONS[rec.faction];
    // what the builders are waiting for comes first
    const now = this.plan(rec).pieces[rec.built];
    if (now && !rec.paid) for (const [res, id] of [['wood', 'wood'], ['stone', 'stone'], ['metal', 'iron_plate']]) {
      const need = Math.ceil((now.cost[res] || 0) - rec.stock[res]), it = ITEM[id];
      if (need <= 0 || !it || rec.req.length >= 3 || rec.req.some((q) => q.id === id)) continue;
      const n = res === 'metal' ? Math.max(1, Math.min(10, Math.ceil((need * 4) / Math.max(1, it.value)))) : Math.max(5, Math.min(40, need));
      rec.req.unshift({ k: hash2(rec.seed, day, 0x51 + n) % 100000, id, n, pay: Math.max(4, Math.round(it.value * n * 1.7)), trust: 3 + Math.min(4, Math.round((it.value * n) / 25)), until: day + REQ_DAYS, for: now.name });
    }
    let tries = 0;
    while (rec.req.length < 3 && tries++ < 12) {
      const r = new RNG(hash2(rec.seed, day * 7 + tries, rec.req.length + 0x7e9));
      const pool = [...f.wants, 'wood', 'stone', 'plank', 'cloth', 'clean_water', 'bread', 'potato', 'iron_plate', 'rope', 'leather'].filter((id) => ITEM[id] && ITEM[id].value > 0);
      const id = pool[r.int(0, pool.length - 1)];
      if (rec.req.some((q) => q.id === id)) continue;
      const v = ITEM[id].value, n = Math.max(1, Math.min(40, Math.round((r.int(14, 30)) / Math.max(1, v))));
      const pay = Math.max(4, Math.round(v * n * (1.5 + r.next() * 0.5)));
      rec.req.push({ k: hash2(rec.seed, day, tries) % 100000, id, n, pay, trust: 3 + Math.min(4, Math.round(v * n / 25)), until: day + REQ_DAYS });
    }
    return rec.req;
  }
  turnIn(rec, q) {
    const g = this.g, p = g.player;
    if (!q || q.done || p.inv.count(q.id) < q.n) return false;
    if (!p.inv.take(q.id, q.n)) return false;
    q.done = true;
    g.giveItem('scrip', q.pay);
    this._toStock(rec, q.id, q.n);
    this.addTrust(rec.faction, q.trust, `for your help at ${rec.name}`);
    g.sfx('coins');
    g.toast(`Delivered ${q.n} ${esc(ITEM[q.id].name)} to ${esc(rec.name)}: +${q.pay} scrip.`, { kind: 'good', icon: 'i:scrip' });
    rec.req = rec.req.filter((x) => x !== q);
    return true;
  }
  // what you sell or deliver goes into the town's stores, and helps it grow
  _toStock(rec, id, n) {
    const it = ITEM[id]; if (!it) return;
    const S = rec.stock, v = (it.value || 1) * n;
    if (id === 'wood' || id === 'plank' || id === 'log') S.wood = Math.min(SIM.stockCap.wood, S.wood + n * (id === 'plank' ? 0.6 : 1));
    else if (id === 'stone' || id === 'brick' || id === 'gravel' || id === 'clay') S.stone = Math.min(SIM.stockCap.stone, S.stone + n * (id === 'brick' ? 1.5 : 1));
    else if (/ore$|plate$|^gear$|^wire$|relic_scrap|scrap/.test(id)) S.metal = Math.min(SIM.stockCap.metal, S.metal + v / 4);
    else if (it.food && (it.food.hunger || 0) > 0) S.food = Math.min(SIM.stockCap.food, S.food + n * Math.max(0.5, (it.food.hunger || 0) / 25));
  }

  // ---------------------------------------------------------------- the market
  // what a town's stalls sell today: by the faction's taste, fresh every day
  stock(rec) {
    const day = this.g.world.day;
    if (rec.mkt && rec.mkt.day === day) return rec.mkt.items;
    const f = FACTIONS[rec.faction], r = new RNG(hash2(rec.seed, day, 0x3a7));
    const out = [], used = new Set();
    const all = Object.values(ITEM);
    const add = (it, n) => { if (!it || used.has(it.id) || !(it.value > 0) || it.id === 'scrip') return; used.add(it.id); out.push({ id: it.id, n }); };
    const from = (test, k) => { const l = all.filter(test); for (let i = 0; i < k && l.length; i++) { const it = l.splice(r.int(0, l.length - 1), 1)[0]; add(it, Math.max(1, Math.round(r.int(8, 30) / Math.max(1, it.value)))); } };
    for (const [cat, k] of Object.entries(f.sells)) {
      if (cat === 'extra') continue;
      if (cat === 'any') from((it) => it.value <= 60 && it.cat !== 'place' && it.cat !== 'misc', k);
      else if (cat === 'sapling') from((it) => !!it.sapling, k);
      else if (cat === 'honey') add(ITEM.honey, 2 + r.int(0, 4));
      else if (cat === 'light') from((it) => /lamp|lantern|torch|candle/.test(it.id) && it.value <= 60, k);
      else from((it) => it.cat === cat && it.value <= 80, k);
    }
    for (const id of f.sells.extra || []) if (ITEM[id] && r.next() < 0.7) add(ITEM[id], Math.max(1, Math.round(r.int(6, 20) / Math.max(1, ITEM[id].value))));
    if (this.festNow(rec) || festivalOn(rec, this.today())) for (const e of out) e.n += Math.ceil(e.n / 2);
    rec.mkt = { day, items: out };
    Object.defineProperty(rec, 'mkt', { value: rec.mkt, enumerable: false, writable: true, configurable: true });
    return out;
  }
  buyPrice(rec, id) {
    const it = ITEM[id], lv = this.level(rec.faction), fest = FACTIONS[rec.faction].festival === 'market' && this.festNow(rec) ? 0.85 : 1;
    return Math.max(1, Math.ceil(it.value * 1.3 * (lv.price || 1) * fest));
  }
  sellPrice(rec, id) {
    const it = ITEM[id]; if (!it || !(it.value > 0) || id === 'scrip') return 0;
    const f = FACTIONS[rec.faction], lv = this.level(rec.faction);
    const want = f.wants.includes(id) ? 1.5 : 1, bonus = lv.key === 'kin' ? 1.15 : lv.key === 'trusted' ? 1.08 : 1;
    return Math.max(1, Math.floor(it.value * 0.45 * want * bonus));
  }
  canTrade(rec) { return this.level(rec.faction).key !== 'hostile'; }
  buy(rec, entry, n = 1) {
    const g = this.g, p = g.player;
    n = Math.min(n, entry.n); if (n <= 0 || !this.canTrade(rec)) return false;
    const cost = this.buyPrice(rec, entry.id) * n;
    if (p.inv.count('scrip') < cost) { g.sfx('ui_error'); g.toast('Not enough scrip.', { kind: 'bad' }); return false; }
    p.inv.remove('scrip', cost); g.giveItem(entry.id, n); entry.n -= n;
    g.sfx('coins'); g.events.emit('townTraded', { buy: entry.id, n, town: rec.id });
    this._tradeTrust(rec, cost);
    return true;
  }
  sell(rec, id, n = 1) {
    const g = this.g, p = g.player, price = this.sellPrice(rec, id);
    if (!price || !this.canTrade(rec)) return false;
    n = Math.min(n, p.inv.count(id)); if (n <= 0) return false;
    if (!p.inv.take(id, n)) return false;
    g.giveItem('scrip', price * n);
    this._toStock(rec, id, n);
    g.sfx('coins'); g.events.emit('townTraded', { sell: id, n, town: rec.id });
    this._tradeTrust(rec, price * n);
    return true;
  }
  // trading builds trust a little (at most 3 a day with each faction)
  _tradeTrust(rec, scrip) {
    const day = this.g.world.day, f = rec.faction;
    const s = this.sold[f] && this.sold[f].day === day ? this.sold[f] : (this.sold[f] = { day, scrip: 0, got: 0 });
    s.scrip += scrip;
    const due = Math.min(3, Math.floor(s.scrip / 30));
    if (due > s.got) { this.addTrust(f, due - s.got, 'for trading'); s.got = due; }
  }
  // someone tending a stall right now (a trader near it, awake and working)
  stallKeeper(rec, s) {
    return this.folkOf(rec).find((e) => (e.role === 'trader' || (this.festNow(rec) && e.goal && e.goal.stall)) && !e.inBed && e.down <= 0
      && Math.abs(e.x - (s.x + 1)) < 2.6 && Math.abs(e.y - (s.y + 0.5)) < 2.6) || null;
  }

  // ---------------------------------------------------------------- caravans and the inn
  rideCost(from, to) {
    const d = Math.hypot(to.x0 - from.x0, to.y0 - from.y0);
    const lv = this.level(from.faction);
    return Math.max(5, Math.ceil(d / 18 * (lv.key === 'kin' ? 0.6 : lv.key === 'trusted' ? 0.8 : 1)));
  }
  rideHours(from, to) { return Math.max(1, Math.round(Math.hypot(to.x0 - from.x0, to.y0 - from.y0) / 70)); }
  ride(from, to) {
    const g = this.g, p = g.player, w = g.world;
    const cost = this.rideCost(from, to), hrs = this.rideHours(from, to);
    if (this.level(from.faction).min < 20) { g.toast(`The ${FACTIONS[from.faction].name} only carry friends.`, { kind: 'bad' }); return false; }
    if (p.inv.count('scrip') < cost) { g.toast('Not enough scrip for the ride.', { kind: 'bad' }); g.sfx('ui_error'); return false; }
    p.inv.remove('scrip', cost);
    g.ui.closeAll();
    // the road takes its time; the caravan shares its food and water
    w.t += hrs * HOUR_SECONDS;
    if (g.difficulty.needs && p.stats) {
      p.stats.hunger = Math.max(10, p.stats.hunger - 1.3 * hrs);
      p.stats.thirst = Math.max(10, p.stats.thirst - 1.8 * hrs);
      p.stats.energy = Math.max(10, p.stats.energy - 1.2 * hrs);
    }
    const S = this.plan(to).spots, spot = S.post;
    this.hello.add(to.id);
    p.x = spot.x; p.y = spot.y + 0.6; p.vx = p.vy = 0;
    if (g.controller && g.controller.reset) g.controller.reset();
    const pets = g.sys.creatures ? g.sys.creatures.pets.filter((d) => !d.removed && !d.stay) : [];
    for (const d of pets) { d.x = p.x + 1; d.y = p.y + 0.5; }
    g.camera.follow(p.x, p.y, 0, true);
    g.renderer.invalidate();
    g.toast(`After ${hrs} hour${hrs > 1 ? 's' : ''} on the road, the caravan rolls into <b>${esc(to.name)}</b>.`, { kind: 'good', icon: 'ui:mk_town', time: 5 });
    g.sfx('engine_start', { vol: 0.3 });
    g.saveSoon(2);
    return true;
  }
  rentBed(rec, s) {
    const g = this.g, p = g.player, lv = this.level(rec.faction), price = lv.key === 'kin' ? 0 : 6;
    if (!this.canTrade(rec)) { g.toast('The innkeeper will not have you.', { kind: 'bad' }); return; }
    if (price && p.inv.count('scrip') < price) { g.toast(`A bed is ${price} scrip a night.`, { kind: 'bad' }); g.sfx('ui_error'); return; }
    if (price) p.inv.remove('scrip', price);
    if (g.sys.survival && g.sys.survival.trySleep) g.sys.survival.trySleep(s);
  }

  // ---------------------------------------------------------------- click actions
  _register(game) {
    const self = this;
    game.actions.register({
      id: 'townTalk', prio: 86.5,
      test(g, t) {
        const e = t.ent; if (!e || e.removed || e.kind !== 'townsfolk') return null;
        if (e.down > 0) return { label: `${e.name} is knocked out`, icon: 'ui:person', reach: 3, disabled: 'They need a moment.', entity: true };
        const role = ROLES[e.role] ? ROLES[e.role].name : 'Townsperson';
        return { label: `Talk to ${e.name} (${role})`, icon: 'ui:person', reach: 3.2, kind: 'interact', entity: true };
      },
      run(g, t) {
        const e = t.ent;
        e.dir = dirFromVec(g.player.x - e.x, g.player.y - e.y, e.dir);
        e.speak(g, self.greeting(e), true);
        g.ui.open(talkPanel(self, e));
        return false;
      },
    });
    // a town's fields, trees and walls are not yours to take
    game.actions.register({
      id: 'townDeny', prio: 56,
      test(g, t) {
        if (t.ent) return null;
        const site = self.townAt(t.x, t.y); if (!site) return null;
        const res = g.actions.resolve(t, (h) => h.prio < 56 && DENIED.has(h.id));
        if (!res) return null;
        return { label: res.info.label, icon: res.info.icon, reach: res.info.reach || 2.4, kind: 'interact', disabled: `That belongs to ${site.name}.` };
      },
      run() { return false; },
    });
  }
  denyBuild(x, y, w, h) {
    const g = this.gen; if (!g) return undefined;
    const t = g.townsIn(x, y, x + w - 1, y + h - 1)[0];
    return t ? `This land belongs to ${t.name}.` : undefined;
  }
  denyRemove(x, y) { const t = this.townAt(x, y); return t ? `That belongs to ${t.name}.` : undefined; }
  noSpawn(x, y) { return this.townAt(x, y, 8) ? true : undefined; }
  musicMood() {
    const c = this.g.sys.creatures, m = c && c.musicMood ? c.musicMood() : undefined;
    if (m) return m;
    return this.inTown ? 'calm' : undefined;
  }

  // ---------------------------------------------------------------- buildings in town
  structAction(s) {
    if (s.def.kind === 'board' && !s.st.town) return { label: 'Read your journal', icon: 'ui:journal', reach: 2.6 };
    if (!s.st.town) return undefined;
    const rec = this.recs.get(s.st.town); if (!rec) return null;
    const k = s.def.kind, piece = this.plan(rec).pieces[s.st.piece];
    if (k === 'station' || k === 'wardrobe' || k === 'well') return undefined;    // the town lets you use them
    if (k === 'campfire') return { label: 'Cook at the town fire', icon: 'ui:craft', reach: 2.6 };
    if (k === 'board') return { label: `${rec.name}: the town board`, icon: 'ui:notes', reach: 2.8 };
    if (k === 'trade') return { label: 'Caravan post: ride to another town', icon: 'ui:trade', reach: 3 };
    if (k === 'stall') {
      const keeper = this.stallKeeper(rec, s);
      if (!this.canTrade(rec)) return { label: 'Market stall', icon: 'ui:trade', disabled: `The ${FACTIONS[rec.faction].name} will not trade with you.` };
      return keeper ? { label: `Trade with ${keeper.name}`, icon: 'ui:trade', reach: 3 } : { label: 'Market stall', icon: 'ui:trade', disabled: 'Nobody is at the stall right now (they open in the morning).' };
    }
    if (k === 'bed') {
      if (piece && piece.key === 'inn') return { label: this.level(rec.faction).key === 'kin' ? 'Sleep at the inn (free for kin)' : 'Rent a bed at the inn (6 scrip)', icon: 'ui:moon', reach: 2.4 };
      return { label: 'Someone\'s bed', icon: 'ui:moon', disabled: 'This bed belongs to someone in town. The inn has beds for travellers.' };
    }
    if (k === 'storage') return { label: `${rec.name}'s stores`, icon: 'ui:bag', disabled: 'The town\'s stores are not yours to open.' };
    return null;
  }
  openStruct(s) {
    if (s.def.kind === 'board' && !s.st.town) { this.g.openMenu('journal'); return true; }
    if (!s.st.town) return undefined;
    const rec = this.recs.get(s.st.town); if (!rec) return true;
    const k = s.def.kind, piece = this.plan(rec).pieces[s.st.piece];
    if (k === 'station' || k === 'wardrobe' || k === 'well') return undefined;
    if (k === 'campfire') return craftPanel(this.g, { station: 'fire', struct: s });
    if (k === 'board') return townPanel(this, rec);
    if (k === 'trade') return caravanPanel(this, rec);
    if (k === 'stall') { const keeper = this.stallKeeper(rec, s); return keeper ? marketPanel(this, rec, keeper) : true; }
    if (k === 'bed' && piece && piece.key === 'inn') { this.rentBed(rec, s); return true; }
    return true;
  }
  menuPanel() { return undefined; }
  openTown(id) { const rec = this.recs.get(id); if (rec && rec.known) this.g.ui.open(townPanel(this, rec)); }
  journalTab() { return journalTowns(this); }

  // ---------------------------------------------------------------- drawing
  drawOverlay(r) {
    const c = r.ctx;
    if (this.inTown && this.festNow(this.inTown)) this._bunting(r, this.inTown);
    if (Math.floor((r.t || 0) * 1.5) % 2 === 0) return;
    for (const list of this.folk.values()) for (const e of list) {
      if (!e.inBed || e.removed) continue;
      const x = Math.round(e.x * 16 + r.ox) + 4, y = Math.round(e.y * 16 + r.oy) - 20;
      c.fillStyle = '#e9dcc4'; c.fillRect(x, y, 3, 1); c.fillRect(x + 1, y + 1, 1, 1); c.fillRect(x, y + 2, 3, 1);
    }
  }
  // strings of little flags over the square on a festival day
  _bunting(r, rec) {
    const c = r.ctx, X = (x) => Math.round(x * 16 + r.ox), Y = (y) => Math.round(y * 16 + r.oy);
    const cols = { market: ['#d66a9a', '#f0b45a', '#48c8b0', '#fff4dc'], supper: ['#7fb04a', '#f0b45a', '#d8453a', '#fff4dc'], sparks: ['#48c8b0', '#f7c94a', '#8a5ac9', '#fff4dc'], lanterns: ['#f7c94a', '#f0b45a', '#ffe9a8', '#c9822f'] }[FESTIVALS[FACTIONS[rec.faction].festival].key];
    const x0 = rec.x0 + 23.5, x1 = rec.x0 + 40.5, y0 = rec.y0 + 22.5, y1 = rec.y0 + 40;
    const lines = [[x0, y0, x1, y0], [x0, y0 + 6, x1, y0 + 6], [x0, y0 + 12, x1, y0 + 12], [x0, y0, x1, y1 - 4], [x1, y0, x0, y1 - 4]];
    const t = r.t || 0;
    for (const [ax, ay, bx, by] of lines) {
      const sx = X(ax), sy = Y(ay) - 28, ex = X(bx), ey = Y(by) - 28, len = Math.hypot(ex - sx, ey - sy), n = Math.floor(len / 10);
      c.strokeStyle = 'rgba(36,26,34,0.8)'; c.lineWidth = 1; c.beginPath();
      for (let k = 0; k <= n; k++) { const u = k / n, x = sx + (ex - sx) * u, y = sy + (ey - sy) * u + Math.sin(Math.PI * u) * 10; if (k) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
      for (let k = 1; k < n; k++) {
        const u = k / n, x = Math.round(sx + (ex - sx) * u), y = Math.round(sy + (ey - sy) * u + Math.sin(Math.PI * u) * 10), sw = Math.round(Math.sin(t * 2 + k) * 0.8);
        c.fillStyle = cols[k % cols.length];
        if (FESTIVALS[FACTIONS[rec.faction].festival].key === 'lanterns') { c.fillRect(x - 1, y + 1, 3, 4); c.fillStyle = 'rgba(255,220,140,0.25)'; c.fillRect(x - 3, y - 1, 7, 8); }
        else { c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + 3, y); c.lineTo(x + sw, y + 6); c.closePath(); c.fill(); }
      }
    }
  }
  // stealing lines when a town sees you take what is theirs (used by the market and stores)
  scold(rec) { const e = this.folkOf(rec)[0]; if (e) e.speak(this.g, pick(STEAL_LINES), true); }
}

registerSystem(() => new Towns(), 5);
