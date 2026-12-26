// People: survivors who join your outpost and work (farm, haul, guard), Kettlewick's trader caravan,
// Moth Radio, the journal (goals, notes, radio log, tips), the colony panel, the goal chain that
// leads to the Melimos Terraformer, and the ending.
import { registerSystem } from '../game/game.js';
import { registerEntity } from '../entities/registry.js';
import { Entity, dirFromVec } from '../entities/entity.js';
import { MOBS } from '../data/mobs.js';
import { ITEM, ITEMS } from '../data/items.js';
import { OBJ_BY_ID } from '../data/objects.js';
import { G } from '../data/ground.js';
import { BIOMES } from '../data/biomes.js';
import { NOTES, NOTE, RADIO, SETTLER_NAMES, SETTLER_TRAITS, SETTLER_TRAIT, SETTLER_LINES, TRADER_NAME, TRADER_LINES, TIPS, ENDING } from '../data/lore.js';
import { characterSprite, settlerSpec, TRADER_SPEC } from '../art/characters.js';
import { findPath, walkCost } from '../world/path.js';
import { JOB_LIST, JOB_NAME, defaultJobFor, jobFind, jobDone, preyFor, stockMap, COOKED } from './jobs.js';
import { RESEARCH } from '../data/research.js';
import { shoot } from './creatures.js';
import { placeInfo, ghostKey } from '../game/build.js';
import { HOUR_SECONDS, CHUNK, CHUNK_SHIFT } from '../config.js';
import { START_HOUR } from '../world/world.js';
import { S } from '../art/core.js';
import { h, icon, button, itemName, esc } from '../ui/ui.js';
import { bondOf, addAff, Talks } from '../game/bonds.js';
import { SOCIAL } from '../data/bonds.js';
import { bondBlock, giftBlock } from '../ui/bond_ui.js';

const pick = (a, r = Math.random) => a[Math.floor(r() * a.length) % a.length];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const roll = (a, r = Math.random) => (a ? a[0] + Math.floor(r() * (a[1] - a[0] + 1)) : 0);
const HUNGER_PER_SEC = 100 / (HOUR_SECONDS * 30);      // a full belly lasts about a day and a bit
const JOBS = JOB_LIST;   // jobs.js: what each job does
const CATCH = new Set(['raw_meat', 'leather', 'bone', 'feather']);
// what a hunter's last kill dropped, near them or where it fell
export const catchLeft = (w, st) => w.near(st.x, st.y, 9, (e) => e.kind === 'drop' && !e.removed && CATCH.has(e.item.id)).length > 0
  || (st.catchAt && w.near(st.catchAt.x, st.catchAt.y, 4, (e) => e.kind === 'drop' && !e.removed && CATCH.has(e.item.id)).length > 0);
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const WEATHER_WORDS = { clear: 'clear skies', cloudy: 'grey skies', rain: 'rain', storm: 'a thunderstorm', snow: 'heavy snow', dust: 'a dust storm', fog: 'thick fog' };

const defaultJob = defaultJobFor;
function shadow(r, x, y, w = 5) {
  const c = r.ctx; c.fillStyle = 'rgba(20,12,24,0.3)';
  c.beginPath(); c.ellipse(Math.round(x * 16 + r.ox), Math.round(y * 16 + r.oy), w, 2, 0, 0, Math.PI * 2); c.fill();
}
function hpBar(r, e) {
  if (e.hp >= e.maxHp - 0.5) return;
  const c = r.ctx, x = Math.round(e.x * 16 + r.ox) - 6, y = Math.round(e.y * 16 + r.oy) - 29;
  c.fillStyle = '#140e17'; c.fillRect(x - 1, y - 1, 14, 4); c.fillStyle = '#7fe07a'; c.fillRect(x, y, Math.max(1, Math.round(12 * e.hp / e.maxHp)), 2);
}
// Visit every object tile in a square around (cx,cy) in loaded chunks; fn returns true to stop.
function forObjects(w, cx, cy, R, fn) {
  const x0 = Math.floor(cx - R), x1 = Math.floor(cx + R), y0 = Math.floor(cy - R), y1 = Math.floor(cy + R);
  for (let ky = y0 >> CHUNK_SHIFT; ky <= y1 >> CHUNK_SHIFT; ky++) for (let kx = x0 >> CHUNK_SHIFT; kx <= x1 >> CHUNK_SHIFT; kx++) {
    const c = w.peekChunk(kx, ky); if (!c) continue;
    const ax = Math.max(x0, c.x0), bx = Math.min(x1, c.x0 + CHUNK - 1), ay = Math.max(y0, c.y0), by = Math.min(y1, c.y0 + CHUNK - 1);
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const i = ((y - c.y0) << CHUNK_SHIFT) | (x - c.x0), o = c.obj[i];
      if (o && fn(x, y, o, c.odata[i])) return;
    }
  }
}
// Walk toward (gx,gy); path-find around obstacles. Returns true when within `stop`.
export function walkTo(e, game, gx, gy, dt, speed, stop = 0.45) {
  const w = game.world, d = Math.hypot(gx - e.x, gy - e.y);
  if (d <= stop) { e.path = null; e.moving = false; e.stuckT = 0; return true; }
  if (e.bumped && (e.pathT = (e.pathT || 0) - dt) <= 0) {
    e.pathT = 0.8;
    e.path = findPath(Math.floor(e.x), Math.floor(e.y), Math.floor(gx), Math.floor(gy), walkCost(w, e), { radius: 30, maxNodes: 2500, partial: true }) || null;
  }
  let tx = gx, ty = gy;
  if (e.path && e.path.length) {
    const [nx, ny] = e.path[0];
    if (Math.hypot(nx + 0.5 - e.x, ny + 0.5 - e.y) < 0.35) e.path.shift();
    if (e.path.length) { tx = e.path[0][0] + 0.5; ty = e.path[0][1] + 0.5; }
  }
  const dx = tx - e.x, dy = ty - e.y, dd = Math.hypot(dx, dy) || 1;
  if (e.opensDoors && game.controller) game.controller.openDoor(Math.floor(e.x + (dx / dd) * 0.62), Math.floor(e.y + (dy / dd) * 0.62));
  const sp = Math.min(dd, speed * dt * Math.max(0.5, w.speedAt ? w.speedAt(Math.floor(e.x), Math.floor(e.y)) : 1));
  const ox = e.x, oy = e.y;
  w.moveEntity(e, (dx / dd) * sp, (dy / dd) * sp);
  e.dir = dirFromVec(dx, dy, e.dir); e.moving = true;
  // truly stuck (walled in, door shut): after a while, people simply find their own way
  if (Math.hypot(e.x - ox, e.y - oy) < sp * 0.2) { e.stuckT = (e.stuckT || 0) + dt; if (e.stuckT > 6) { e.stuckT = 0; e.x = gx; e.y = gy; e.path = null; } } else e.stuckT = 0;
  return false;
}

// ================================================================== settlers
export class Settler extends Entity {
  constructor(o = {}) {
    super('settler', o.x ?? 0, o.y ?? 0);
    const d = MOBS.settler, data = o.data || {};
    this.kind = 'settler'; this.team = 'ally'; this.def = d; this.r = 0.3; this.opensDoors = true;
    this.maxHp = d.hp; this.hp = o.hp ?? d.hp;
    this.name = typeof o.name === 'string' && o.name ? o.name.slice(0, 20) : pick(SETTLER_NAMES);
    this.trait = o.trait && SETTLER_TRAIT[o.trait] ? o.trait : pick(SETTLER_TRAITS).key;
    this.spec = o.spec && typeof o.spec === 'object' ? o.spec : settlerSpec(Math.random);
    this.joined = !!o.joined; this.job = JOB_NAME[o.job] ? o.job : defaultJob(this.trait);
    this.hunger = o.hunger ?? 80; this.met = !!o.met; this.bedId = o.bedId || 0;
    this.homeX = o.homeX ?? (data.home ? data.home.x + 0.5 : this.x); this.homeY = o.homeY ?? (data.home ? data.home.y + 0.5 : this.y);
    this.carry = o.carry && ITEM[o.carry.id] ? o.carry : null;
    this.xp = o.xp && typeof o.xp === 'object' ? { ...o.xp } : {};   // work done per job: skill grows with it
    this.ate = Array.isArray(o.ate) ? o.ate.filter((id) => ITEM[id]).slice(-6) : [];
    this.persistent = true; this.global = this.joined; this.alwaysActive = this.joined;
    this.down = 0; this.say = ''; this.sayT = 0; this.lastSay = -999; this.task = null; this.taskAge = 0; this.actT = 0;
    this.target = null; this.atkCd = 0; this.atkT = 0; this.path = null; this.workT = 1 + Math.random() * 2; this.scanT = 0; this.eatT = 0;
    this.inBed = false; this.sitting = false; this.using = false; this.moving = false; this.wanderT = 0; this.goal = null; this.doing = '';
    // who they are: a lasting id, the seed of their story (game/bonds.js), and how well you know them
    this.uid = Number.isFinite(o.uid) && o.uid > 0 ? o.uid : 1 + Math.floor(Math.random() * 2147483646);
    this.seed = Number.isFinite(o.seed) ? o.seed : this.uid;
    this.b = o.b && typeof o.b === 'object' ? o.b : { a: o.joined ? 12 : 0 };   // settlers from older saves have lived with you a while
    this.from = typeof o.from === 'string' ? o.from.slice(0, 40) : '';
    this.socialParts = null;
  }
  get traitDef() { return SETTLER_TRAIT[this.trait]; }
  // skill in a job: 0..5 from the work done in it (40, 160, 360, 640, 1000 tasks: about a week of steady
  // work for the top); each level works 8% faster
  level(job = this.job) { return Math.min(5, Math.floor(Math.sqrt((this.xp[job] || 0) / 40))); }
  gainXp(game, job) {
    if (!job || job === 'rest') return;
    const before = this.level(job);
    this.xp[job] = (this.xp[job] || 0) + 1;
    const now = this.level(job);
    if (now > before) game.toast(`${esc(this.name)} is getting good at the work: ${esc(JOB_NAME[job] || job)} level ${now}.`, { kind: 'good', icon: 'ui:person', time: 3.5 });
  }
  fx(k) { const t = this.traitDef; return (t && t.effect[k]) || 1; }
  get mood() { return Math.max(0, Math.min(10, 6 + this.moodParts().reduce((a, [v]) => a + v, 0))); }
  // what lifts or sinks their mood: [points, why]
  moodParts() {
    const t = this.traitDef, out = [];
    if (t && t.effect.mood) out.push([t.effect.mood, t.effect.mood > 0 ? 'a sunny nature' : 'a grumpy nature']);
    if (this.hunger < 20) out.push([-3, 'hungry']); else if (this.hunger > 60) out.push([1, 'well fed']);
    out.push(this.bedId ? [1, 'has a bed'] : [-1, 'no bed']);
    if (this.homeParts) for (const p of this.homeParts) out.push(p);
    const ate = this.ate || [], cooked = new Set(ate.filter((id) => COOKED.has(id)));
    if (cooked.size >= 3) out.push([1, 'varied cooked meals']);
    else if (ate.length >= 4 && !cooked.size) out.push([-1, 'nothing but raw food']);
    if (this.b && this.b.rom === 2) out.push([2, 'in love with you']);
    else if (this.b && this.b.rom === 1) out.push([1, 'seeing you']);
    else if (this.b && this.b.a >= 60) out.push([1, 'a good friend of yours']);
    if (this.socialParts) for (const p of this.socialParts) out.push(p);
    return out;
  }
  // a cosy bed: a proper bed, a floor under it, and decor and furniture near it (checked now and then)
  rateHome(game) {
    const w = game.world, b = this.bedId && w.structs.get(this.bedId);
    if (!b) { this.homeParts = null; return; }
    const out = [];
    if ((b.def.comfort || 1) >= 2) out.push([1, 'a proper bed']);
    let decor = 0;
    for (const s of w.structsIn(b.x - 4, b.y - 4, b.x + b.w + 3, b.y + b.h + 3)) if (s !== b && !s.removed && (s.def.cat === 'decor' || s.def.cat === 'furniture') && s.def.kind !== 'bed' && !s.inv) decor++;
    if (decor >= 6) out.push([2, 'a lovely room']); else if (decor >= 3) out.push([1, 'a cosy corner']);
    if (w.floor(b.x, b.y)) out.push([1, 'a real floor']);
    this.homeParts = out;
  }
  speak(game, kind, force = false) {
    const lines = SETTLER_LINES[kind]; if (!lines || !lines.length) return;
    if (!force && game.world.t - this.lastSay < 45) return;
    this.lastSay = game.world.t; this.say = pick(lines); this.sayT = 5.5;
  }
  update(game, dt) {
    super.update(game, dt);
    this.animT = (this.animT || 0) + dt;
    if (this.sayT > 0) this.sayT -= dt;
    this.using = false; this.sitting = false;
    if (this.down > 0) { this.down -= dt; this.moving = false; if (this.down <= 0) { this.hp = this.maxHp * 0.4; this.speak(game, 'scared', true); } return; }
    if (this.atkCd > 0) this.atkCd -= dt;
    if (this.atkT > 0) {
      this.atkT -= dt;
      if (this.atkT <= 0.12 && !this._struck && this.target) { this._struck = true; if (dist(this, this.target) < 1.6) game.hurt(this.target, this.def.dmg * this.fx('combat') * (this.job === 'guard' ? 1.2 : 1), this); }
    }
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 0.5);
    if (this.joined) this._outpost(game, dt); else this._camp(game, dt);
  }
  _fight(game, dt, R) {
    const w = game.world;
    if (this.target && (this.target.dead || this.target.removed || dist(this, this.target) > R * 1.6)) this.target = null;
    if (!this.target && (this.scanT -= dt) <= 0) { this.scanT = 0.5; this.target = w.nearest(this.x, this.y, R, (e) => e.kind === 'mob' && !e.dead && (e.team === 'hostile' || e.team === 'raider')); if (this.target) this.speak(game, 'scared'); }
    if (!this.target) return false;
    const t = this.target;
    if (this.hp < this.maxHp * 0.3 && this.job !== 'guard') {  // run for it
      const a = Math.atan2(this.y - t.y, this.x - t.x);
      walkTo(this, game, this.x + Math.cos(a) * 4, this.y + Math.sin(a) * 4, dt, this.def.speed * 1.1, 0.3);
      this.doing = 'Running from danger'; return true;
    }
    this.doing = 'Fighting';
    if (walkTo(this, game, t.x, t.y, dt, this.def.speed * 1.05, 1.1) && this.atkCd <= 0) {
      this.atkCd = this.def.cd; this.atkT = 0.3; this._struck = false; this.dir = dirFromVec(t.x - this.x, t.y - this.y, this.dir);
      game.sfxAt('swing', this.x, this.y, { vol: 0.5 });
    }
    return true;
  }
  _camp(game, dt) {
    const p = game.player, w = game.world;
    if (this._fight(game, dt, 5)) return;
    const pd = dist(this, p);
    if (pd < 6 && !p.hidden) {
      if (!this.met) { this.met = true; this.speak(game, 'greet', true); }
      this.dir = dirFromVec(p.x - this.x, p.y - this.y, this.dir); this.moving = false; this.doing = 'Watching you';
      return;
    }
    if (w.isNight) { if (walkTo(this, game, this.homeX + 0.8, this.homeY + 0.6, dt, 2, 0.6)) this.sitting = true; return; }
    this._wander(game, dt, this.homeX, this.homeY, 4, 1.6);
  }
  _wander(game, dt, cx, cy, R, speed) {
    this.wanderT -= dt;
    if (this.wanderT <= 0) { this.wanderT = 3 + Math.random() * 6; this.goal = Math.random() < 0.35 ? null : [cx + (Math.random() - 0.5) * R * 2, cy + (Math.random() - 0.5) * R * 2]; }
    if (this.goal) { if (walkTo(this, game, this.goal[0], this.goal[1], dt, speed, 0.5)) this.goal = null; } else this.moving = false;
    this.doing = this.doing || 'Taking it easy';
  }
  _outpost(game, dt) {
    const w = game.world, sys = game.sys.people, base = sys && sys.base();
    this.hunger = Math.max(0, this.hunger - dt * HUNGER_PER_SEC * this.fx('hunger') * (game.timeScale > 1 ? 0.5 : 1));
    this.doing = '';
    if (!base) { this._wander(game, dt, this.homeX, this.homeY, 4, 1.8); this.doing = 'Waiting for an outpost flag'; return; }
    this.homeX = base.x; this.homeY = base.y;
    if (this._fight(game, dt, this.job === 'guard' ? 11 : 4.5)) return;
    if (this.job === 'hunt' && !this.carry && !this.task && !w.isNight && this._hunt(game, dt, base, sys)) return;
    // far away (left behind, or the flag moved): walk back, or just turn up if it is far
    const bd = Math.hypot(this.x - base.x, this.y - base.y);
    if (bd > base.r + 40) { this.x = base.x + (Math.random() - 0.5) * 3; this.y = base.y + 1.5; this.path = null; }
    if ((this.homeT = (this.homeT || 0) - dt) <= 0) { this.homeT = 12; this.rateHome(game); }
    // eat from the outpost's crates
    if (this.hunger < 35 && (this.eatT -= dt) <= 0) {
      this.eatT = 25;
      const got = sys.takeFood(this);
      if (got) { this.hunger = Math.min(100, this.hunger + got); if (Math.random() < 0.4) this.speak(game, 'happy'); }
      else this.speak(game, 'hungry');
    }
    // night: bed (guards keep watch at night, when raids come, and sleep at midday)
    const hr = w.hour, night = this.job === 'guard' ? hr >= 11 && hr < 16 : hr >= 21.5 || hr < 6;
    this.inBed = false;
    if (night) {
      this.task = null;
      const bed = sys.bedFor(this);
      if (bed) {
        this.doing = 'Sleeping';
        if (walkTo(this, game, bed.x + bed.w / 2, bed.y + bed.h - 0.4, dt, this.def.speed, 0.7)) this.inBed = true;
      } else {
        this.doing = 'Sleeping rough (no free bed)';
        if (walkTo(this, game, base.x + 1.2, base.y + 1.4, dt, this.def.speed, 1.2)) this.sitting = true;
      }
      return;
    }
    // work
    if (this.carry && !this.task) this.task = sys.storeTask(this);
    this.workT -= dt;
    if (!this.task && this.workT <= 0) { this.workT = 1.2 + Math.random() * 1.5; this.task = sys.findTask(this, base); this.taskAge = 0; }
    if (this.task) {
      const t = this.task;
      this.doing = t.label || 'Working';
      this.taskAge += dt;
      if (walkTo(this, game, t.x, t.y, dt, this.def.speed * (this.hunger < 15 ? 0.75 : 1), t.stop || 1.0)) {
        this.using = t.kind !== 'patrol'; this.moving = false;
        if (t.kind !== 'patrol') this.dir = dirFromVec(t.x - this.x, t.y - this.y, this.dir);
        this.actT += dt * this.fx(t.skill || 'work') * (this.mood >= 7 ? 1.1 : this.mood <= 3 ? 0.85 : 1) * (1 + 0.08 * this.level());
        if (this.actT >= (t.time || 1.2)) { this.actT = 0; this.task = null; sys.doTask(this, t); if (t.kind !== 'patrol' && t.kind !== 'store') this.gainXp(game, this.job); }
      } else if (this.taskAge > 30) { sys.release(t); this.task = null; }
      return;
    }
    if (game.player && dist(this, game.player) < 7 && Math.random() < dt * 0.02) this.speak(game, this.mood >= 7 ? 'happy' : this.hunger < 25 ? 'hungry' : 'idle');
    this._wander(game, dt, base.x, base.y + 2, 6, 1.6);
    this.doing = this.why && this.job !== 'rest' ? 'Idle: ' + this.why : 'Taking a break';
  }
  // Hunters shoot game with a bow from up to 6 tiles: hares and deer outrun anyone on foot.
  _hunt(game, dt, base, sys) {
    const p = this.prey;
    const pl = game.player, asleep = (e) => pl && Math.abs(e.x - pl.x) + Math.abs(e.y - pl.y) > 52;   // frozen far from the player
    if (p && (p.dead || p.removed || asleep(p) || Math.hypot(p.x - base.x, p.y - base.y) > base.r + 26)) this.prey = null;
    // the last catch first: leave it to the task (pick it up) while any lies close by
    if (!this.prey && catchLeft(game.world, this)) return false;
    if (!this.prey && this.huntRest > game.world.t) { this.why = 'Resting after the hunt'; return false; }
    if (!this.prey && (this.huntT = (this.huntT || 0) - dt) <= 0) { this.huntT = 2.5; this.prey = preyFor(sys, this, base); }
    const t = this.prey; if (!t) return false;
    this.doing = 'Hunting ' + ((t.def && t.def.name) || 'game').toLowerCase();
    const d = dist(this, t), sees = d < 6.5 && (!game.world.los || game.world.los(this.x, this.y - 0.3, t.x, t.y - 0.3));
    if (sees) {
      this.moving = false; this.dir = dirFromVec(t.x - this.x, t.y - this.y, this.dir);
      if (this.atkCd <= 0) {
        this.atkCd = 1.1; this.atkT = 0.25; this._struck = true;
        // team 'player': the bolt may hit any animal (an ally's bolt only hits angry ones), never people
        shoot(game, this, t.x, t.y - 0.3, { dmg: 13 * this.fx('combat'), team: 'player', owner: this, style: 'bolt', speed: 15, range: 8 });
        game.sfxAt('bow', this.x, this.y, { vol: 0.45 });
      }
    } else walkTo(this, game, t.x, t.y, dt, this.def.speed * 1.15, 1.2);
    return true;
  }
  onHurt(game, dmg, source) { if (source && source.kind === 'mob' && !this.target) this.target = source; }
  onDeath(game) {
    // people at your outpost are never lost: they get knocked out and recover
    this.dead = false; this.hp = 1; this.down = 30; this.target = null; this.task = null;
    game.toast(`${esc(this.name)} is knocked out and needs a moment…`, { kind: 'bad' });
  }
  get keepOnDeath() { return true; }
  draw(r) {
    if (this.inBed) return;
    shadow(r, this.x, this.y, 5);
    const an = this.down > 0 ? 'dead' : this.atkT > 0 || this.using ? 'use' : this.moving ? 'walk' : this.sitting ? 'sit' : 'idle';
    const t = this.animT || 0, f = an === 'walk' ? Math.floor(t * 8) % 4 : an === 'use' ? Math.floor(t * 6) % 3 : Math.floor(t * 2) % 2;
    r.spr(characterSprite(this.spec, this.dir, an, f), this.x * 16, this.y * 16);
    if (this.carry && S.has('im:' + this.carry.id)) r.spr('im:' + this.carry.id, this.x * 16 - 4, this.y * 16 - 33);
    hpBar(r, this);
  }
  toJSON() {
    return { t: 'settler', x: +this.x.toFixed(2), y: +this.y.toFixed(2), hp: Math.round(this.hp), name: this.name, trait: this.trait, spec: this.spec, joined: this.joined,
      job: this.job, hunger: Math.round(this.hunger), met: this.met, bedId: this.bedId, homeX: +this.homeX.toFixed(1), homeY: +this.homeY.toFixed(1), carry: this.carry, xp: this.xp, ate: this.ate || [],
      uid: this.uid, seed: this.seed, b: this.b, from: this.from || undefined };
  }
}

// ================================================================== the trader
export class Trader extends Entity {
  constructor(o = {}) {
    super('trader', o.x ?? 0, o.y ?? 0);
    this.kind = 'trader'; this.team = 'ally'; this.def = MOBS.trader; this.r = 0.3; this.invulnerable = true;
    this.maxHp = this.hp = this.def.hp; this.global = true; this.alwaysActive = true; this.persistent = false;
    this.name = TRADER_NAME; this.spot = o.spot || null; this.leaving = false; this.say = ''; this.sayT = 0; this.greeted = false;
    this.light = { r: 3, color: '#ffcf7a' };
  }
  update(game, dt) {
    super.update(game, dt);
    this.animT = (this.animT || 0) + dt; if (this.sayT > 0) this.sayT -= dt;
    const p = game.player;
    if (this.leaving) {
      this.leaveT = (this.leaveT || 0) + dt;
      const a = this.leaveA ?? (this.leaveA = Math.random() * Math.PI * 2);
      walkTo(this, game, this.spot.x + Math.cos(a) * 40, this.spot.y + Math.sin(a) * 40, dt, this.def.speed, 1);
      if ((dist(this, p) > 24 && this.leaveT > 4) || this.leaveT > 40) this.removed = true;
      return;
    }
    this.moving = false;
    if (this.spot && !walkTo(this, game, this.spot.x, this.spot.y, dt, this.def.speed, 0.4)) return;
    const pd = dist(this, p);
    if (pd < 4.5) {
      this.dir = dirFromVec(p.x - this.x, p.y - this.y, this.dir);
      if (!this.greeted) { this.greeted = true; this.say = pick(TRADER_LINES.greet); this.sayT = 6; }
    } else if (pd > 12) this.greeted = false;
  }
  draw(r) {
    shadow(r, this.x, this.y, 6);
    const t = this.animT || 0, an = this.moving ? 'walk' : 'idle', f = this.moving ? Math.floor(t * 7) % 4 : Math.floor(t * 1.5) % 2;
    r.spr(characterSprite(TRADER_SPEC, this.dir, an, f), this.x * 16, this.y * 16);
  }
  toJSON() { return null; }
}

registerEntity('settler', (o) => new Settler(o));
registerEntity('trader', () => null);   // caravans are recreated by the people system, never loaded from chunks

// ================================================================== goals (the story spine)
const has = (g, id, n = 1) => g.player && g.player.inv.count(id) >= n;
const GOALS = [
  { id: 'gather', title: 'Gather wood and stone', hint: 'Click trees and rocks. Get 8 wood and 5 stone.', test: (g) => has(g, 'wood', 8) && has(g, 'stone', 5) },
  { id: 'campfire', title: 'Light a campfire before dark', hint: 'Craft a campfire (C), then place it from your hotbar.', test: (g, P) => P.built.has('campfire') },
  { id: 'workbench', title: 'Build a workbench', hint: 'A workbench unlocks most recipes when you stand near it.', test: (g, P) => P.built.has('workbench') },
  { id: 'sleep', title: 'Sleep through a night', hint: 'Build a bed or a tent and click it after dusk.', test: (g, P) => P.seen.has('sleepEnd') },
  { id: 'plant', title: 'Grow some food', hint: 'Till soil with a hoe, plant seeds, water them every day.', test: (g, P) => P.seen.has('planted') },
  { id: 'flag', title: 'Claim your outpost', hint: 'Place an outpost flag. Settlers, traders and raiders will find it.', test: (g, P) => P.built.has('outpost_flag') },
  { id: 'smelt', title: 'Smelt iron plates', hint: 'Build a stone smelter, give it iron ore and fuel.', test: (g) => has(g, 'iron_plate') || g.stats.smelted > 0 },
  { id: 'terminal', title: 'Build a research terminal', hint: 'Feed it Salvage data from the workbench.', test: (g, P) => P.built.has('research_terminal') },
  { id: 'mech', title: 'Research Mechanization', hint: 'Press T to choose research.', test: (g) => g.unlocks.has('mechanization') },
  { id: 'drill', title: 'Put a drill on an ore deposit', hint: 'Drills mine the deposit under them on their own.', test: (g, P) => P.built.has('burner_drill') || P.built.has('electric_drill') },
  { id: 'power', title: 'Make electricity', hint: 'Research Electricity, then build a burner generator and a power pole.', test: (g) => !!(g.sys.factory && g.sys.factory.nets.some((n) => n.prod > 0)) },
  { id: 'settler', title: 'Invite a survivor to your outpost', hint: 'Find a camp (tents and a fire) and talk to them. They need a free bed.', test: (g, P) => P.seen.has('settlerJoined') },
  { id: 'trade', title: 'Trade with Kettlewick', hint: 'Build a trade post. The caravan visits every few days.', test: (g, P) => P.seen.has('traded') },
  { id: 'tier2', title: 'Finish a tier 2 research', hint: 'Tier 2 uses Salvage data and Circuit data. Make Circuit data at a workbench: 1 circuit + 1 grabber arm.', test: (g) => RESEARCH.some((n) => n.tier === 2 && g.unlocks.has(n.key)) },
  { id: 'bio', title: 'Research Bio-engineering', hint: 'Tier 3 also needs Core data disks: research Core data (tier 2) to make them.', test: (g) => g.unlocks.has('bio_engineering') },
  { id: 'tf_research', title: 'Research the Melimos Terraformer', hint: 'The old world\'s garden engine. Needs Bloom data.', test: (g) => g.unlocks.has('terraformer') },
  { id: 'tf_build', title: 'Build the Terraformer', hint: 'A huge build: relic cores, circuits, motors, steel, glass, bio-gel and concrete.', test: (g, P) => P.built.has('terraformer') },
  { id: 'tf_wake', title: 'Wake the Terraformer', hint: 'Give it 500 kW of power and bio-gel.', test: (g, P) => P.healed > 0 },
];

// ================================================================== the system
class People {
  constructor() { this.name = 'people'; }
  start(game, data) {
    const d = data || {};
    this.g = game;
    this.kinds = { flag: new Set(), bed: new Set(), storage: new Set(), trade: new Set(), radio: new Set() };
    this.built = new Set(d.built || []); this.seen = new Set(d.seen || []); this.done = new Set(d.done || []);
    this.notes = (d.notes || []).filter((id) => NOTE[id]); this.heard = new Set(d.heard || []); this.log = d.log || [];
    this.healed = d.healed || 0; this.claimed = new Map();
    this.trader = { next: d.trader ? d.trader.next : 2, visit: d.trader ? d.trader.visit : null };
    this.radioT = HOUR_SECONDS * 0.5; this.wanderDay = d.wanderDay || 4; this.goalT = 0.5; this.bubbles = new Map(); this.ended = !!(game.flags && game.flags.ending);
    this.settlers = []; this.rebuild = (d.rebuild || []).filter((r) => r && Number.isFinite(r.x) && r.key);
    // settlers' friendships with each other: 'uidA|uidB' (smaller first) -> 0..100; couples: keys
    this.social = d.social && typeof d.social === 'object' ? { ...d.social } : {};
    this.couples = new Set(Array.isArray(d.couples) ? d.couples : []);
    this.talks = new Talks(); this.socialT = 3;
    this.plans = (d.plans || []).filter((p) => p && ITEM[p.id] && placeInfo(p.id) && Number.isFinite(p.x) && Number.isFinite(p.tx));
    for (const s of game.world.structs.values()) this._track(s);
    for (const sj of d.settlers || []) {
      const s = new Settler({ ...sj, joined: true });
      if (game.player && !sj.x && !sj.y) { s.x = game.player.x + 1; s.y = game.player.y; }
      this.settlers.push(s); game.world.addEntity(s);
    }
    // from an older save: settlers who already live together start out on friendly terms
    if (d.settlers && !d.social) for (let i = 0; i < this.settlers.length; i++) for (let j = i + 1; j < this.settlers.length; j++) this.social[this.pairKey(this.settlers[i], this.settlers[j])] = 15;
    if (this.trader.visit) this._spawnTrader(this.trader.visit);
    const ev = game.events;
    const track = (s) => this._track(s);
    this._un = [
      ev.on('structAdded', (s, o) => { this._track(s); if (!(o && o.natural)) this._built(s.key); }),
      ev.on('structLoaded', track),
      ev.on('structRemoved', (s) => { for (const set of Object.values(this.kinds)) set.delete(s); }),
      ev.on('chunkUnloaded', () => { const W = game.world.structs; for (const set of Object.values(this.kinds)) for (const s of set) if (!W.has(s.id)) set.delete(s); }),
      ev.on('loreFound', (info) => this.onLore(info)),
      ev.on('terraformed', () => { this.healed++; if (!this.ended && this.healed >= 1) { this.ended = true; game.flags.ending = true; setTimeout(() => this.showEnding(), 2500); } }),
      ev.on('raidWarning', () => { if (this.radioOn()) this.radioT = 0; this._raidSoon = true; }),
      ev.on('raidEnd', () => { this._raidSoon = false; }),
      // walls enemies break inside the outpost go on the builders' list
      ev.on('blockBroken', (x, y, def, src, data) => {
        const b = this.base();
        if (!def || !def.built || !src || src === game.player || !(src.team === 'hostile' || src.team === 'raider' || src.team === 'wild') || !b) return;
        if (Math.abs(x + 0.5 - b.x) > b.r || Math.abs(y + 0.5 - b.y) > b.r || this.rebuild.some((r) => r.x === x && r.y === y)) return;
        this.rebuild.push({ x, y, id: def.id, key: def.key, data: data || 0 });
        if (this.rebuild.length > 200) this.rebuild.shift();
      }),
      // a hunter fetches the catch from where it fell, then rests a while (however the kill came)
      ev.on('mobKilled', (m, src) => {
        if (!src || src.kind !== 'settler') return;
        if (src.job === 'hunt' && m.team === 'wild') { src.catchAt = { x: m.x, y: m.y }; src.huntRest = game.world.t + HOUR_SECONDS * 2; src.prey = null; for (let i = 0; i < 3; i++) src.gainXp(game, 'hunt'); }
        else if (src.job === 'guard' && (m.team === 'hostile' || m.team === 'raider')) for (let i = 0; i < 3; i++) src.gainXp(game, 'guard');
      }),
      ev.on('machineCrafted', (s, r) => { if (r && r.out === 'iron_plate') game.stats.smelted = (game.stats.smelted || 0) + 1; }),
    ];
    for (const e of ['sleepEnd', 'planted', 'settlerJoined', 'traded']) this._un.push(ev.on(e, () => this.seen.add(e)));
    this._register(game);
    this._dom(game);
  }
  stop() {
    for (const u of this._un || []) u(); this._un = null;
    for (const el of this.bubbles.values()) el.remove(); this.bubbles.clear();
    if (this.goalEl) this.goalEl.remove(); if (this.radioEl) this.radioEl.remove(); if (this.bubbleBox) this.bubbleBox.remove();
    this.goalEl = this.radioEl = this.bubbleBox = null;
  }
  save() {
    const v = this.trader.visit;
    return {
      settlers: this.settlers.filter((s) => !s.removed && s.joined).map((s) => s.toJSON()),
      trader: { next: this.trader.next, visit: v ? { spot: v.spot, until: v.until, stock: v.stock } : null },
      built: [...this.built], seen: [...this.seen], done: [...this.done], notes: this.notes, heard: [...this.heard], log: this.log.slice(-40),
      healed: this.healed, wanderDay: this.wanderDay, rebuild: this.rebuild, plans: this.plans,
      social: this._socialSaved(), couples: [...this.couples],
    };
  }
  _track(s) { const k = s.def.kind; if (!s.st.town && this.kinds[k]) this.kinds[k].add(s); }
  _built(key) { this.built.add(key); }

  // ---------------------------------------------------------------- plans (for builders)
  addPlan(p) { this.plans.push({ id: p.id, tx: p.tx, ty: p.ty, rot: p.rot || 0, x: p.x, y: p.y, w: p.w || 1, h: p.h || 1, paint: p.paint || 0 }); if (this.plans.length > 600) this.plans.shift(); }
  planAt(x, y) { for (const p of this.plans) if (x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h) return p; return null; }
  removePlan(p) { this.plans = this.plans.filter((q) => q !== p); }

  // ---------------------------------------------------------------- base helpers
  base() {
    let f = null; for (const s of this.kinds.flag) if (!f || s.id < f.id) f = s;
    return f ? { x: f.x + 0.5, y: f.y + 1.2, r: f.def.baseR || 24, s: f } : null;
  }
  inBase(s, b = this.base()) { return !!b && Math.abs(s.x + s.w / 2 - b.x) <= b.r && Math.abs(s.y + s.h / 2 - b.y) <= b.r; }
  bedsInBase() { const b = this.base(); return b ? [...this.kinds.bed].filter((s) => this.inBase(s, b)) : []; }
  playerBed() { const pb = this.g.player && this.g.player.bed; return pb ? this.g.world.structAt(pb.x, pb.y) : null; }
  bedCapacity() { const pb = this.playerBed(); return this.bedsInBase().reduce((a, s) => a + (s.def.sleepers || 1) - (s === pb ? 1 : 0), 0); }
  bedFor(st) {
    const w = this.g.world;
    if (st.bedId) { const b = w.structs.get(st.bedId); if (b && b.def.kind === 'bed') return b; st.bedId = 0; }
    const pb = this.playerBed();
    for (const b of this.bedsInBase()) {
      const used = this.settlers.filter((o) => o !== st && o.bedId === b.id).length + (b === pb ? 1 : 0);
      if (used < (b.def.sleepers || 1)) { st.bedId = b.id; return b; }
    }
    return null;
  }
  storages() { const b = this.base(); return b ? [...this.kinds.storage].filter((s) => s.inv && this.inBase(s, b)) : []; }
  // put items into the outpost's crates (ones that already hold that item first); returns what did not fit
  store(id, n, d = null, near = null) {
    const dd = (s) => (near ? Math.abs(s.x - near.x) + Math.abs(s.y - near.y) : 0);
    const list = this.storages().sort((a, b) => (b.inv.count(id) > 0) - (a.inv.count(id) > 0) || dd(a) - dd(b));
    for (const s of list) { if (n <= 0) break; n = s.inv.add(id, n, d); this.g.world.touchStruct(s); }
    return n;
  }
  // eats the most filling thing in the crates (cooked meals before raw food; raw meat and fish last)
  takeFood(st) {
    let best = null, bv = 0;
    for (const s of this.storages()) for (let i = 0; i < s.inv.size; i++) {
      const sl = s.inv.slots[i], f = sl && ITEM[sl.id] && ITEM[sl.id].food;
      if (!f || (f.hunger || 0) <= 4) continue;
      const v = f.hunger + (f.health || 0) * 2;
      if (v > bv) { bv = v; best = [s, i, f]; }
    }
    if (!best) return 0;
    const [s, i, f] = best, id = s.inv.slots[i].id; s.inv.removeAt(i, 1); this.g.world.touchStruct(s);
    st.ate = [...(st.ate || []).slice(-5), id];
    return Math.min(70, f.hunger * 2.2);
  }
  claim(x, y) { this.claimed.set(x + ',' + y, this.g.world.t + 40); }
  isClaimed(x, y) { const t = this.claimed.get(x + ',' + y); return t !== undefined && t > this.g.world.t; }
  release(t) { if (t && t.x !== undefined) this.claimed.delete((t.tx ?? Math.floor(t.x)) + ',' + (t.ty ?? Math.floor(t.y))); }

  // ---------------------------------------------------------------- settler jobs
  findTask(st, base) {
    const w = this.g.world;
    st.why = '';
    if (st.job === 'haul') { const h = this.haulTask(st, base); if (!h) st.why = this.storages().length ? 'Nothing lying about' : 'Needs a crate at the outpost'; return h; }
    if (st.job === 'guard') {
      const a = Math.random() * Math.PI * 2, R = 3 + Math.random() * Math.min(9, base.r * 0.4);
      return { kind: 'patrol', x: base.x + Math.cos(a) * R, y: base.y + Math.sin(a) * R, time: 2 + Math.random() * 3, stop: 0.8, label: 'On patrol' };
    }
    // farm, cook, wood, mine, hunt, craft, machines, study; with nothing to do there, help haul
    const t = jobFind(this, st, base);
    if (t || st.job === 'rest' || st.job === 'hunt') return t;
    const why = st.why, h = this.haulTask(st, base);
    if (h) h.label = 'Helping out: ' + h.label.toLowerCase();
    st.why = why;
    return h;
  }
  haulTask(st, base) {
    const w = this.g.world;
    if (!this.storages().length) return null;
    const drops = w.near(base.x, base.y, base.r, (e) => e.kind === 'drop' && !e.removed && !e.bag && !e.noHaul && (e.pickDelay || 0) <= 0 && !this.isClaimed(Math.floor(e.x), Math.floor(e.y)));
    let best = null, bd = 1e9; for (const e of drops) { const dd = dist(st, e); if (dd < bd) { bd = dd; best = e; } }
    if (!best) return null;
    this.claim(Math.floor(best.x), Math.floor(best.y));
    return { kind: 'pickup', ent: best, x: best.x, y: best.y, time: 0.4, stop: 0.6, skill: 'haul', label: 'Hauling ' + itemName(best.item.id).toLowerCase() };
  }
  storeTask(st) {
    const list = this.storages(); if (!list.length) return null;
    let best = null, bd = 1e9; for (const s of list) { if (!s.inv.canAdd(st.carry.id, 1)) continue; const dd = Math.hypot(s.x + 0.5 - st.x, s.y + 0.5 - st.y); if (dd < bd) { bd = dd; best = s; } }
    if (!best) return null;
    return { kind: 'store', s: best, x: best.x + best.w / 2, y: best.y + best.h + 0.3, time: 0.4, stop: 1.0, skill: 'haul', label: 'Putting things away' };
  }
  doTask(st, t) {
    const g = this.g, w = g.world;
    this.release(t);
    if (jobDone(this, st, t)) return;
    if (t.kind === 'pickup') {
      const e = t.ent; if (!e || e.removed || st.carry) return;
      st.carry = { ...e.item }; e.removed = true;
      g.sfxAt('pickup', e.x, e.y, { vol: 0.4 });
      return;
    }
    if (t.kind === 'store' && st.carry) {
      const c = st.carry, left = t.s.removed ? c.n : t.s.inv.add(c.id, c.n, c.d || null);
      if (!t.s.removed) w.touchStruct(t.s);
      if (left > 0) {
        st.carry = { ...c, n: left };
        if (!this.storages().some((s) => s.inv.canAdd(c.id, 1))) { const dr = g.spawnDrop(st.x, st.y, c.id, left, c.d || null, { noScatter: true }); if (dr) dr.noHaul = true; st.carry = null; }
      } else st.carry = null;
    }
  }

  // ---------------------------------------------------------------- recruiting
  invite(st, adopting = false) {
    const g = this.g, base = this.base();
    if (!base) return 'Place an outpost flag first, so they know where home is.';
    const free = this.bedCapacity() - this.settlers.filter((s) => s.joined && !s.removed).length;
    if (free <= 0) return 'Your outpost needs a free bed for them (beds and bunk beds inside the flag\'s area).';
    if (!adopting) g.world.markModifiedAt(st.x, st.y);   // re-save their old chunk without them (they are saved with the outpost now)
    st.joined = true; st.global = true; st.alwaysActive = true; st.home = null; st.persistent = true; st.job = defaultJob(st.trait);
    if (st.b && st.b.a < 10) st.b.a = 10;      // living together, you are acquaintances at least
    this.settlers.push(st);
    st.speak(g, 'join', true);
    g.events.emit('settlerJoined', st);
    g.sfx('objective_done');
    g.toast(`<b>${esc(st.name)}</b> joined your outpost (${esc(st.traitDef.name)}).`, { kind: 'good', icon: 'ui:person' });
    if (Math.hypot(st.x - base.x, st.y - base.y) > base.r + 10) g.toast(`${esc(st.name)} packs up and heads for your outpost.`);
    return null;
  }
  dismiss(st) {
    st.joined = false; st.global = false; st.alwaysActive = false; st.removed = true;
    if (this.g.flags.rom === 's' + st.uid) this.g.flags.rom = null;
    for (const k of [...this.couples]) if (k.split('|').map(Number).includes(st.uid)) this.couples.delete(k);
    this.g.world.markModifiedAt(st.x, st.y);
    this.settlers = this.settlers.filter((s) => s !== st);
    if (st.carry) this.g.spawnDrop(st.x, st.y, st.carry.id, st.carry.n, st.carry.d || null);
    this.g.toast(`${esc(st.name)} waves goodbye and heads off down the road.`);
  }

  // ---------------------------------------------------------------- per frame
  update(game, dt) {
    const w = game.world;
    this.settlers = this.settlers.filter((s) => !s.removed);
    // goals
    if ((this.goalT -= dt) <= 0) { this.goalT = 1.5; this._goals(game); }
    // trader schedule
    this._traderTick(game);
    // radio
    if (this.radioOn() && !game.player.sleeping && game.timeScale <= 1) { this.radioT -= dt; if (this.radioT <= 0) { this.radioT = HOUR_SECONDS * (1.6 + Math.random() * 1.6); this._broadcast(game); } }
    if (this.radioEl && this.radioHide && w.t > this.radioHide) { this.radioEl.classList.add('hidden'); this.radioHide = 0; }
    // a wanderer turns up at the gate now and then
    if (w.day >= this.wanderDay && w.hour > 9 && w.hour < 15) {
      this.wanderDay = w.day + 2 + Math.floor(Math.random() * 3);
      const b = this.base();
      if (b && this.bedCapacity() > this.settlers.length) {
        const a = Math.random() * Math.PI * 2, s = new Settler({ x: b.x + Math.cos(a) * 9, y: b.y + Math.sin(a) * 9 });
        s.homeX = s.x; s.homeY = s.y; s.persistent = false;
        w.addEntity(s);
        game.toast(`A traveller called <b>${esc(s.name)}</b> is at the edge of your outpost.`, { icon: 'ui:person' });
        game.sfx('notify');
      }
    }
    // out exploring: now and then a traveller is camped a little way off
    if (!game.player.sleeping && (this.roamT = (this.roamT ?? HOUR_SECONDS * 2) - dt) <= 0) {
      this.roamT = HOUR_SECONDS * (3 + Math.random() * 4);
      this._traveller(game);
    }
    // claims expire
    if ((this._ct = (this._ct || 0) + 1) % 600 === 0) for (const [k, t] of this.claimed) if (t < w.t) this.claimed.delete(k);
    // settlers' social life: friendships grow when they spend time near each other
    this.talks.tick(game);
    if ((this.socialT -= dt) <= 0) { this.socialT = 4; this._social(game, 4); }
  }

  // ---------------------------------------------------------------- settlers' social life
  pairKey(a, b) { return a.uid < b.uid ? a.uid + '|' + b.uid : b.uid + '|' + a.uid; }
  _socialSaved() {
    const live = new Set(this.settlers.filter((s) => !s.removed && s.joined).map((s) => s.uid)), out = {};
    for (const [k, v] of Object.entries(this.social)) { const [a, b] = k.split('|').map(Number); if (live.has(a) && live.has(b) && v >= 1) out[k] = Math.round(v * 10) / 10; }
    return out;
  }
  partnerOf(st) {
    for (const k of this.couples) { const [a, b] = k.split('|').map(Number); if (a === st.uid || b === st.uid) return this.settlers.find((s) => !s.removed && s.uid === (a === st.uid ? b : a)) || null; }
    return null;
  }
  _social(game, dt) {
    const w = game.world, hr = w.hour, list = this.settlers.filter((s) => s.joined && !s.removed);
    const rate = dt / HOUR_SECONDS;      // in-game hours that passed (dt is game time already)
    const free = (s) => s.down <= 0 && !s.inBed;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (!free(a) || !free(b) || dist(a, b) > 4.5) continue;
      const k = this.pairKey(a, b), v0 = this.social[k] || 0;
      const cosy = a.sitting || b.sitting || hr >= 18 || (hr >= 12 && hr < 13.5);
      const kind = (a.traitDef.effect.mood || 0) + (b.traitDef.effect.mood || 0);       // cheerful folk make friends faster
      const v = Math.min(100, v0 + rate * (cosy ? 3 : 1.2) * (1 + Math.max(-0.4, kind * 0.15)));
      this.social[k] = v;
      if (v0 < SOCIAL.friendAt && v >= SOCIAL.friendAt) {
        game.toast(pick(SOCIAL.friends).replace('{a}', esc(a.name)).replace('{b}', esc(b.name)), { icon: 'ui:heart', time: 4 });
      }
      // a couple: both free of other romance, and a spark (two in three pairs have one)
      if (v0 < SOCIAL.coupleAt && v >= SOCIAL.coupleAt && !a.b.rom && !b.b.rom && !this.partnerOf(a) && !this.partnerOf(b) && (a.uid + b.uid) % 3 !== 0) {
        this.couples.add(k);
        game.toast(pick(SOCIAL.couple).replace('{a}', esc(a.name)).replace('{b}', esc(b.name)), { kind: 'good', icon: 'ui:heart', time: 5 });
        if (game.fx) game.fx.burst((a.x + b.x) / 2, (a.y + b.y) / 2 - 1, '#ff8aa8', 12, { speed: 1.2 });
      }
      // a little talk, now and then, when they are at ease
      if (cosy && a.sayT <= 0 && b.sayT <= 0 && Math.random() < 0.035 * dt) this.talks.start(game, a, b);
    }
    // what that does for their mood
    for (const s of list) {
      const parts = [], mate = this.partnerOf(s);
      if (mate) parts.push([2, 'in love with ' + mate.name]);
      let best = null, bv = 0;
      for (const o of list) { if (o === s || o === mate) continue; const v = this.social[this.pairKey(s, o)] || 0; if (v > bv) { bv = v; best = o; } }
      if (best && bv >= SOCIAL.friendAt) parts.push([1, 'friends with ' + best.name]);
      s.socialParts = parts;
    }
  }
  // someone from elsewhere (a town) comes to live here: a Settler, if there is a flag and a bed
  adopt(o) {
    const s = new Settler({ x: o.x, y: o.y, name: o.name, spec: o.spec, trait: o.trait, b: o.b, seed: o.seed, from: o.from, met: true });
    s.homeX = s.x; s.homeY = s.y;
    const why = this.invite(s, true);
    if (why) return why;
    this.g.world.addEntity(s);
    return s;
  }

  // A traveller resting 18-26 tiles from the player, away from the outpost, by day; a toast says
  // which way their smoke is. They wander off (are not saved) unless invited.
  _traveller(game) {
    const w = game.world, p = game.player, b = this.base();
    if (w.hour < 8 || w.hour > 17 || (b && Math.hypot(p.x - b.x, p.y - b.y) < b.r + 12)) return false;
    if (w.near(p.x, p.y, 45, (e) => e.kind === 'settler' && !e.joined && !e.removed).length) return false;   // someone is already about
    for (let t = 0; t < 12; t++) {
      const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 8;
      const x = Math.floor(p.x + Math.cos(a) * d), y = Math.floor(p.y + Math.sin(a) * d);
      if (!w.isLoaded(x, y) || w.isSolid(x, y) || w.isWater(x, y) || w.structAt(x, y) || w.block(x, y)) continue;
      const s = new Settler({ x: x + 0.5, y: y + 0.5 });
      s.homeX = s.x; s.homeY = s.y; s.persistent = false; s.traveller = true;
      w.addEntity(s);
      const dir = COMPASS[Math.round((Math.atan2(y - p.y, x - p.x) / (Math.PI * 2)) * 8 + 8) % 8];
      game.toast(`Woodsmoke to the ${dir}: someone is resting out there.`, { icon: 'ui:person', time: 5 });
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- goals
  currentGoal() { return GOALS.find((x) => !this.done.has(x.id)) || null; }
  _goals(game) {
    let changed = false;
    for (const gl of GOALS) {
      if (this.done.has(gl.id)) continue;
      let ok = false; try { ok = gl.test(game, this); } catch (e) { ok = false; }
      if (ok) {
        this.done.add(gl.id); changed = true;
        const next = this.currentGoal();
        game.sfx('objective_done');
        game.toast(`<b>Done:</b> ${gl.title}` + (next ? `<br><span class="dim">Next: ${next.title}</span>` : ''), { kind: 'good', icon: 'ui:check', time: 5 });
        game.events.emit('goalDone', gl.id);
      }
    }
    if (changed || !this._goalShown) this._renderGoal();
  }
  _renderGoal() {
    if (!this.goalEl) return;
    this._goalShown = true;
    const gl = this.currentGoal();
    this.goalEl.replaceChildren(...(gl ? [h('div', null, icon('ui:star', 1), ' ', h('b', null, gl.title)), h('div', { class: 'dim' }, gl.hint)] : [h('div', { class: 'good' }, 'The land is waking. Keep tending it.')]));
  }

  // ---------------------------------------------------------------- notes
  onLore(info) {
    const g = this.g, w = g.world, unread = NOTES.filter((n) => !this.notes.includes(n.id));
    if (!unread.length) { g.toast('Another old record. You have read them all.', { icon: 'ui:journal' }); return; }
    const bio = BIOMES[w.biome(info.x, info.y)], bk = bio ? bio.key : '';
    const fits = (n) => n.where === 'any' || n.where === bk || (info.kind === 'terminal' ? n.where === 'terminal' : n.where === 'ruin' || n.where === 'camp');
    const n = unread.find(fits) || unread[0];
    this.notes.push(n.id);
    g.toast(`<b>Found:</b> “${n.title}” · read it in your journal (J)`, { kind: 'lore', icon: 'ui:journal', time: 5 });
  }

  // ---------------------------------------------------------------- radio
  radioOn() { for (const s of this.kinds.radio) if (s.powered) return s; return null; }
  _broadcast(game) {
    const w = game.world, day = w.day, r = Math.random();
    const pool = (kind) => RADIO.filter((b) => b.kind === kind && (b.minDay || 0) <= day);
    const fresh = (list) => { const f = list.filter((b) => !this.heard.has(b.id)); return f.length ? f : list; };
    let b = null, text = '';
    if (this._raidSoon && pool('raid').length) b = pick(pool('raid'));
    else if (this.trader.visit === null && this.trader.next - day <= 2 && this.trader.next > day && this._hasTradeSpot() && r < 0.35 && pool('trader').length) {
      b = pick(pool('trader')); text = b.text.replace(/\{days\}/g, String(this.trader.next - day));
    } else if (r < 0.25 && pool('weather').length) {
      const wi = game.weatherInfo ? game.weatherInfo() : { kind: 'clear' }, hr = w.hour;
      b = pick(pool('weather'));
      text = b.text.replace(/\{weather\}/g, WEATHER_WORDS[wi.kind] || 'odd weather').replace(/\{when\}/g, hr < 12 ? 'this afternoon' : hr < 18 ? 'tonight' : 'tomorrow morning');
    } else if (r < 0.45 && pool('distress').length) {
      const camp = this._campHint(game);
      if (camp) { b = pick(fresh(pool('distress'))); text = b.text.replace(/\{dir\}/g, camp); }
    }
    // news from the towns you know (towns.js), when there is any
    if (!b && r >= 0.45 && r < 0.75) { const tn = game.ask('townNews'); if (tn) { this.showRadio(tn); return; } }
    if (!b) {
      const k = r < 0.7 ? 'lore' : r < 0.8 ? 'tip' : r < 0.9 ? 'music' : 'station';
      const list = fresh(pool(k).length ? pool(k) : pool('station'));
      b = list.length ? (k === 'lore' ? list[0] : pick(list)) : null;
    }
    if (!b) return;
    this.heard.add(b.id);
    this.showRadio(text || b.text);
  }
  _campHint(game) {
    const p = game.player; let best = null, bd = 1e9;
    for (const poi of game.world.pois.values()) {
      if (poi.kind !== 'camp' || poi.found) continue;
      const d = Math.hypot(poi.x - p.x, poi.y - p.y); if (d < bd && d > 20) { bd = d; best = poi; }
    }
    if (!best) return null;
    const a = Math.atan2(best.y - p.y, best.x - p.x);
    return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }
  showRadio(text) {
    const w = this.g.world;
    this.log.push({ day: w.day, hour: Math.floor(w.hour), text }); if (this.log.length > 60) this.log.splice(0, this.log.length - 60);
    if (!this.radioEl) return;
    this.radioEl.replaceChildren(icon('ui:radio', 2), h('span', null, h('b', null, 'Moth Radio: '), text));
    this.radioEl.classList.remove('hidden');
    this.radioHide = w.t + 14 * (this.g.timeScale || 1);
    this.g.sfx('notify', { vol: 0.35 });
  }

  // ---------------------------------------------------------------- trader caravan
  _hasTradeSpot() { return this.kinds.trade.size > 0 || this.kinds.flag.size > 0; }
  _traderTick(game) {
    const w = game.world, tr = this.trader;
    if (tr.visit) {
      if (w.t >= tr.visit.until) {
        tr.visit = null; tr.next = w.day + (this.kinds.trade.size ? 3 + Math.floor(Math.random() * 2) : 5 + Math.floor(Math.random() * 3));
        if (this.traderEnt && !this.traderEnt.removed) { this.traderEnt.leaving = true; this.traderEnt.say = pick(TRADER_LINES.bye); this.traderEnt.sayT = 5; }
        if (game.ui && game.ui.isOpen('trade')) game.ui.close('trade');
      } else if ((!this.traderEnt || this.traderEnt.removed) && !this._spawnTrader(tr.visit)) { /* waits for a spot */ }
      return;
    }
    if (w.day < tr.next || w.hour < 8 || w.hour > 13) return;
    const post = [...this.kinds.trade][0], b = this.base();
    if (!post && !b) { tr.next = w.day + 1; return; }
    const spot = post ? { x: post.x + post.w / 2, y: post.y + post.h + 0.8 } : { x: b.x + 2.5, y: b.y + 1.5 };
    const hoursNow = w.t / HOUR_SECONDS + START_HOUR, until = (Math.floor(hoursNow / 24) * 24 + 18 - START_HOUR) * HOUR_SECONDS;   // today 18:00
    tr.visit = { spot, until: Math.max(until, w.t + HOUR_SECONDS * 4), stock: this.genStock(game) };
    this._spawnTrader(tr.visit, true);
    game.toast(`<b>${TRADER_NAME}</b>'s caravan has arrived${post ? ' at your trade post' : ' at your outpost'}.`, { icon: 'ui:trade', kind: 'good', time: 5 });
    game.sfx('notify');
  }
  _spawnTrader(v, walkIn = false) {
    const g = this.g; if (!g.world || !v || !v.spot) return false;
    const a = Math.random() * Math.PI * 2, t = new Trader({ x: v.spot.x + (walkIn ? Math.cos(a) * 12 : 0), y: v.spot.y + (walkIn ? Math.sin(a) * 12 : 0), spot: v.spot });
    g.world.addEntity(t); this.traderEnt = t;
    return true;
  }
  genStock(game) {
    const day = game.world.day, rnd = mulberry(((game.world.seed | 0) || 1) ^ (day * 7919));
    const unl = game.unlocks, out = [], used = new Set();
    const add = (id, n, priceMul = 1) => { const it = ITEM[id]; if (!it || used.has(id) || !(it.value > 0)) return; used.add(id); out.push({ id, n, price: Math.max(1, Math.ceil(it.value * 1.3 * priceMul)) }); };
    const from = (f, k, n) => { const l = ITEMS.filter(f); for (let i = 0; i < k && l.length; i++) { const it = l.splice(Math.floor(rnd() * l.length), 1)[0]; add(it.id, n(it)); } };
    from((it) => it.cat === 'seed', 4, () => 3 + Math.floor(rnd() * 6));
    from((it) => !!it.sapling, 1, () => 2 + Math.floor(rnd() * 3));
    from((it) => it.cat === 'food' && it.value <= 25, 2, () => 2 + Math.floor(rnd() * 4));
    from((it) => (it.cat === 'res' || it.cat === 'inter') && it.value <= 40 && it.id !== 'scrip', 3, (it) => Math.max(2, Math.round(30 / Math.max(1, it.value))) + Math.floor(rnd() * 4));
    from((it) => it.cat === 'ammo' || it.cat === 'med', 2, () => 2 + Math.floor(rnd() * 5));
    add(unl.has('fabrication') && rnd() < 0.5 ? 'data_green' : 'data_red', 3 + Math.floor(rnd() * 4));
    if (unl.has('core_data') && rnd() < 0.5) add('data_blue', 2 + Math.floor(rnd() * 2));
    from((it) => (it.tool || it.weapon || it.wear) && it.value >= 10 && it.value <= 140, 1, () => 1);
    if (rnd() < 0.3) add('blueprint', 1, 1.2);
    if (rnd() < 0.35) add('relic_scrap', 2 + Math.floor(rnd() * 3));
    return out;
  }
  sellPrice(id) { const it = ITEM[id]; return it && it.value > 0 && id !== 'scrip' ? Math.max(1, Math.floor(it.value * 0.45)) : 0; }
  buy(entry, n = 1) {
    const g = this.g, p = g.player;
    n = Math.min(n, entry.n); if (n <= 0) return false;
    const cost = entry.price * n;
    if (p.inv.count('scrip') < cost) { this._traderSay('poor'); g.sfx('ui_error'); return false; }
    p.inv.remove('scrip', cost); g.giveItem(entry.id, n); entry.n -= n;
    g.sfx('coins'); g.events.emit('traded', { buy: entry.id, n }); this._traderSay('buy', 0.4);
    return true;
  }
  sell(id, n = 1) {
    const g = this.g, p = g.player, price = this.sellPrice(id);
    if (!price) return false;
    n = Math.min(n, p.inv.count(id)); if (n <= 0) return false;
    if (!p.inv.take(id, n)) return false;
    g.giveItem('scrip', price * n);
    g.sfx('coins'); g.events.emit('traded', { sell: id, n }); this._traderSay('sell', 0.4);
    return true;
  }
  _traderSay(kind, chance = 1) { const t = this.traderEnt; if (t && !t.removed && Math.random() < chance && TRADER_LINES[kind]) { t.say = pick(TRADER_LINES[kind]); t.sayT = 4.5; } }

  // ---------------------------------------------------------------- click actions
  _register(game) {
    const self = this;
    game.actions.register({
      id: 'talk', prio: 86,
      test(g, t) {
        const e = t.ent; if (!e || e.removed || (e.kind !== 'settler' && e.kind !== 'trader')) return null;
        if (e.kind === 'trader') return e.leaving ? null : { label: `Trade with ${TRADER_NAME}`, icon: 'ui:trade', reach: 3.2, kind: 'interact', entity: true };
        const lv = e.joined && e.level ? e.level() : 0;
        return { label: e.joined ? `${e.name} (${JOB_NAME[e.job] || e.job}${lv ? ' ' + '★'.repeat(lv) : ''}): ${(e.doing || 'taking a break').replace(/^./, (c) => c.toLowerCase())}` : `Talk to ${e.name} (survivor)`, icon: 'ui:person', reach: 3.2, kind: 'interact', entity: true };
      },
      run(g, t) {
        const e = t.ent;
        if (e.kind === 'trader') g.ui.open(self.tradePanel());
        else g.ui.open(self.settlerPanel(e));
        return false;
      },
    });
  }

  // ---------------------------------------------------------------- DOM bits: goal tracker, radio line, speech bubbles
  _dom(game) {
    const hud = game.ui && game.ui.hud; if (!hud || !hud.el) return;
    const box = hud.el.querySelector('.hud-stats');
    this.goalEl = h('div', { class: 'goal interactive', title: 'Journal (J)', onclick: (e) => { e.stopPropagation(); game.openMenu('journal'); } });
    if (box) box.append(this.goalEl); else hud.el.append(this.goalEl);
    this.radioEl = h('div', { class: 'radio-line hidden' });
    this.bubbleBox = h('div', { class: 'bubbles' });
    // the radio line heads the toast column, so toasts stack under it instead of covering it
    const toasts = game.ui.toastBox;
    if (toasts) toasts.prepend(this.radioEl); else hud.el.append(this.radioEl);
    hud.el.append(this.bubbleBox);
    this._goalShown = false; this._renderGoal();
  }
  drawOverlay(r) {
    const g = this.g, cam = g.camera; if (!this.bubbleBox || !cam) return;
    // plans: faint ghosts with a teal outline (drawn after lighting: visible at night)
    if (this.plans.length) {
      const c = r.ctx, x0 = cam.left / 16 - 3, y0 = cam.top / 16 - 3, x1 = x0 + cam.vw / 16 + 6, y1 = y0 + cam.vh / 16 + 8;
      c.lineWidth = 1; c.strokeStyle = 'rgba(72,216,200,0.85)';
      for (const p of this.plans) {
        if (p.x > x1 || p.y > y1 || p.x + p.w < x0 || p.y + p.h < y0) continue;
        const info = placeInfo(p.id), key = info && ghostKey(info, p.rot);
        c.globalAlpha = 0.38; if (key && S.has(key)) S.draw(c, key, p.x * 16 + r.ox, p.y * 16 + r.oy); c.globalAlpha = 1;
        c.strokeRect(p.x * 16 + r.ox + 0.5, p.y * 16 + r.oy + 0.5, p.w * 16 - 1, p.h * 16 - 1);
      }
    }
    const live = new Set();
    for (const e of g.world.entities) {
      if (!(e.sayT > 0) || !e.say || e.removed || e.inBed) continue;
      const sx = ((e.x * 16 - cam.left) * cam.scale) / cam.dpr, sy = ((e.y * 16 - 30 - cam.top) * cam.scale) / cam.dpr;
      if (sx < -100 || sy < -60 || sx > innerWidth + 100 || sy > innerHeight + 60) continue;
      let el = this.bubbles.get(e);
      if (!el) { el = h('div', { class: 'bubble' }); this.bubbles.set(e, el); this.bubbleBox.append(el); }
      if (el._t !== e.say) { el._t = e.say; el.textContent = e.say; }
      el.style.left = Math.round(sx) + 'px'; el.style.top = Math.round(sy) + 'px';
      el.style.opacity = Math.min(1, e.sayT * 2);
      live.add(e);
    }
    for (const [e, el] of this.bubbles) if (!live.has(e)) { el.remove(); this.bubbles.delete(e); }
    // little z's over beds with someone in them
    if (Math.floor((r.t || 0) * 1.5) % 2) for (const s of this.settlers) if (s.inBed && s.bedId) {
      const b = g.world.structs.get(s.bedId); if (!b) continue;
      const c = r.ctx, x = Math.round((b.x + b.w / 2) * 16 + r.ox) + 4, y = Math.round(b.y * 16 + r.oy) - 4;
      c.fillStyle = '#e9dcc4'; c.fillRect(x, y, 3, 1); c.fillRect(x + 1, y + 1, 1, 1); c.fillRect(x, y + 2, 3, 1);
    }
  }

  // ---------------------------------------------------------------- panels
  menuPanel(name) {
    if (name === 'journal') return this.journalPanel();
    if (name === 'colony') return this.colonyPanel();
    return undefined;
  }
  structAction(s) {
    if (s.def.kind === 'trade') return { label: this.trader.visit ? `Trade with ${TRADER_NAME}` : 'Trade post', icon: 'ui:trade', reach: 3 };
    if (s.def.kind === 'radio') return { label: 'Listen to Moth Radio', icon: 'ui:radio', reach: 3 };
    if (s.def.kind === 'flag') return { label: 'Your outpost', icon: 'ui:flag', reach: 3 };
    return undefined;
  }
  openStruct(s) {
    const g = this.g;
    if (s.def.kind === 'trade') {
      if (this.trader.visit) return this.tradePanel();
      g.toast(`${TRADER_NAME}'s caravan comes by in about ${Math.max(1, this.trader.next - g.world.day)} day${this.trader.next - g.world.day > 1 ? 's' : ''}.`, { icon: 'ui:trade' });
      return true;
    }
    if (s.def.kind === 'radio') {
      if (!s.powered) { g.toast('The radio needs power.', { kind: 'bad', icon: 'ui:power' }); return true; }
      this.radioT = 0; return true;
    }
    if (s.def.kind === 'flag') return this.colonyPanel();
    return undefined;
  }
  portrait(spec, scale = 3) {
    const c = h('canvas', { class: 'char-preview', width: 32, height: 34 });
    c.style.width = 32 * scale + 'px'; c.style.height = 34 * scale + 'px';
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    S.draw(g, characterSprite(spec, 'down', 'idle', 0), 16, 30);
    return c;
  }
  settlerPanel(st, tab0) {
    const g = this.g, self = this;
    let said = '', narr = false, mode = 'talk', gain = 0, tab = tab0 || (st.joined ? 'work' : 'talk');
    const panel = {
      id: 'settler', title: st.name, icon: 'ui:person', wide: false,
      build() {
        const t = st.traitDef;
        const head = h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } }, self.portrait(st.spec, 3),
          h('div', { class: 'col', style: { gap: '2px' } }, h('b', null, st.name), h('div', null, t.name), h('div', { class: 'desc' }, t.desc),
            st.from ? h('div', { class: 'dim' }, 'Came from ' + st.from) : null));
        const parts = [head];
        const who = { key: 's' + st.uid, name: st.name, seed: st.seed, b: bondOf(st), entity: st };
        const say = (text, n = false, gn = 0) => { if (text) { said = text; narr = n; if (!n) { st.say = text; st.sayT = 4.5; st.lastSay = g.world.t; } } gain = gn; mode = 'talk'; panel.refresh(); };
        if (st.joined) {
          const tabs = h('div', { class: 'tabs' });
          for (const [k, n] of [['work', 'Work'], ['talk', 'Talk']]) {
            const b = h('button', { class: 'tab' + (tab === k ? ' sel' : '') }, n);
            b.addEventListener('click', () => { tab = k; panel.refresh(); });
            tabs.append(b);
          }
          parts.push(tabs);
        }
        if (tab === 'talk') {
          parts.push(h('div', { class: 'quote' + (narr ? ' dim' : '') }, narr ? said : '\u201c' + (said || st.say || pick(SETTLER_LINES.greet)) + '\u201d'));
          if (mode === 'gifts') { parts.push(giftBlock(g, who, { done: (x, gn) => say(x, false, gn) })); return h('div', { class: 'col' }, ...parts); }
          parts.push(bondBlock(g, who, { say, gain, refresh: () => panel.refresh(), gifts: () => { mode = 'gifts'; panel.refresh(); } }));
          if (st.joined) {
            const mate = self.partnerOf(st), others = self.friendsOf(st).filter(([o]) => o !== mate);
            const names = (list) => list.slice(0, 3).map(([o]) => o.name).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
            const friends = others.filter(([, v]) => v >= SOCIAL.friendAt), knowing = others.filter(([, v]) => v < SOCIAL.friendAt);
            const line = [mate ? 'Partner: ' + mate.name : '', friends.length ? 'Friends: ' + names(friends) : '', knowing.length ? 'Getting to know: ' + names(knowing) : ''].filter(Boolean);
            if (line.length) parts.push(h('div', { class: 'dim' }, line.join(' · ')));
          }
        }
        if (!st.joined) {
          const msg = h('div', { class: 'dim' });
          parts.push(h('div', { class: 'row' }, button('Invite to your outpost', () => { const why = self.invite(st); if (why) { msg.textContent = why; g.sfx('ui_error'); } else g.ui.close('settler'); }, { cls: 'primary' })), msg);
          const b = self.base();
          parts.push(h('div', { class: 'dim' }, b ? `Free beds at your outpost: ${Math.max(0, self.bedCapacity() - self.settlers.length)}` : 'You have no outpost flag yet.'));
        } else if (tab === 'work') {
          st.rateHome(g);
          const why = st.moodParts().map(([v, x]) => (v > 0 ? '+ ' : '\u2212 ') + x).join(', ');
          parts.push(h('div', { class: 'kv' }, h('span', null, 'Doing'), h('span', null, st.doing || 'Taking a break'), h('span', null, 'Food'), h('span', null, st.hunger > 60 ? 'Well fed' : st.hunger > 30 ? 'Peckish' : 'Hungry'),
            h('span', null, 'Mood'), h('span', null, (st.mood >= 7 ? 'Happy' : st.mood >= 4 ? 'Fine' : 'Unhappy') + (st.mood >= 7 ? ' (works 10% faster)' : st.mood <= 3 ? ' (works slower)' : '')), h('span', null, 'Bed'), h('span', null, st.bedId ? 'Has a bed' : 'No bed')));
          parts.push(h('div', { class: 'desc' }, why));
          parts.push(h('h3', null, 'Job'), self.jobPicker(st, panel), h('div', { class: 'desc' }, (JOBS.find((j) => j[0] === st.job) || [])[2] || ''));
          const skills = JOBS.filter(([k]) => st.level(k) > 0).map(([k, n]) => `${n} ${'\u2605'.repeat(st.level(k))}`);
          parts.push(h('div', { class: 'dim' }, skills.length ? 'Skills: ' + skills.join(' \u00b7 ') : 'Skills grow with the work they do: up to 5 stars, each 8% faster.'));
          parts.push(h('div', { class: 'row', style: { marginTop: '8px' } }, button('Rename', async () => { const n = await g.ui.prompt('Rename', 'Name', st.name, 20); if (n) { st.name = n.slice(0, 20); panel.title = st.name; panel.refresh(); } }, { cls: 'small' }),
            button('Ask them to leave', async () => { if (await g.ui.confirm('Ask them to leave?', `${st.name} will pack up and leave your outpost for good.`)) { self.dismiss(st); g.ui.close('settler'); } }, { cls: 'small' })));
        }
        return h('div', { class: 'col' }, ...parts);
      },
    };
    return panel;
  }
  // a settler's friendships with the others, closest first: [[settler, value]]
  friendsOf(st) {
    return this.settlers.filter((o) => o !== st && !o.removed && o.joined).map((o) => [o, this.social[this.pairKey(st, o)] || 0]).filter(([, v]) => v >= 5).sort((a, b) => b[1] - a[1]);
  }
  jobPicker(st, panel) {
    const row = h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '4px' } });
    for (const [k, n, desc] of JOBS) {
      const b = h('button', { class: 'btn small' + (st.job === k ? ' primary' : ''), title: desc }, n);
      b.addEventListener('click', (e) => { e.stopPropagation(); st.job = k; st.task && this.release(st.task); st.task = null; this.g.sfx('ui_click'); panel.refresh(); });
      row.append(b);
    }
    return row;
  }
  // a job menu (the colony list); picking one sets it at once
  jobSelect(st, panel) {
    const sel = h('select', { class: 'text', style: { width: 'auto', padding: '2px 6px' }, title: 'Job' }, ...JOBS.map(([k, n, desc]) => h('option', { value: k, title: desc }, n + (st.level(k) ? ' ' + '★'.repeat(st.level(k)) : ''))));
    sel.value = st.job;
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('change', () => { st.job = sel.value; if (st.task) this.release(st.task); st.task = null; st.why = ''; this.g.sfx('ui_click'); panel.refresh(); });
    return sel;
  }
  // who does what, what the crates hold, and what a job is missing
  workSummary(people) {
    const g = this.g, m = stockMap(this), n = (id) => m.get(id) || 0, count = {};
    for (const st of people) count[st.job] = (count[st.job] || 0) + 1;
    let meals = 0, raw = 0, seeds = 0;
    for (const [id, k] of m) { const d = ITEM[id]; if (!d) continue; if (d.food && (d.food.hunger || 0) >= 20) meals += k; else if (d.food && (d.food.hunger || 0) > 4) raw += k; if (/^seed_/.test(id)) seeds += k; }
    const near = this.base() ? g.world.structsIn(Math.floor(this.base().x - 24), Math.floor(this.base().y - 24), Math.floor(this.base().x + 24), Math.floor(this.base().y + 24)) : [];
    const has = (station) => near.some((s) => s.def.station === station);
    const hints = [];
    if (!this.storages().length) hints.push('Build a crate inside the outpost: everyone works from the crates.');
    if (count.farm && !seeds) hints.push('Farmers need seeds in a crate.');
    if (count.cook && !has('fire') && !has('kitchen')) hints.push('Cooks need a campfire or kitchen stove at the outpost.');
    if (count.craft && !has('workbench') && !has('loom')) hints.push('Crafters work faster with a workbench or loom at the outpost.');
    if (this.plans.length && !count.build) hints.push(`${this.plans.length} plan${this.plans.length > 1 ? 's' : ''} waiting: give someone the Builder job.`);
    if (people.length > 1 && !count.farm && !count.hunt && meals + raw < people.length * 4) hints.push('Food is low: give someone the Farmer or Hunter job.');
    const jobs = JOBS.filter(([k]) => count[k]).map(([k, nm]) => `${nm} ${count[k]}`).join(' · ');
    return h('div', { class: 'col', style: { gap: '2px' } },
      h('div', null, h('span', { class: 'dim' }, 'Jobs: '), jobs || 'none'),
      h('div', null, h('span', { class: 'dim' }, 'In the crates: '), `${meals} meals, ${raw} raw food, ${seeds} seeds, ${n('wood')} wood, ${n('stone')} stone`),
      this.plans.length ? h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('span', null, h('span', { class: 'dim' }, 'Plans waiting: '), String(this.plans.length)),
        button('Clear all plans', () => { this.plans = []; g.sfx('ui_click'); g.ui.close('colony'); g.ui.open(this.colonyPanel()); }, { cls: 'small' })) : null,
      ...hints.map((t) => h('div', { class: 'bad' }, t)));
  }
  colonyPanel() {
    const g = this.g, self = this;
    const panel = {
      id: 'colony', title: 'Colony', icon: 'ui:person', wide: true,
      build() {
        const b = self.base(), list = h('div', { class: 'list' });
        const people = self.settlers.filter((s) => !s.removed && s.joined);
        for (const st of people) {
          const card = h('div', { class: 'card' }, self.portrait(st.spec, 1.5),
            h('div', { class: 'col grow', style: { gap: '2px' } },
              h('div', { class: 'row', style: { gap: '6px', alignItems: 'center' } }, h('b', null, st.name), h('span', { class: 'dim' }, st.traitDef.name), h('span', { class: 'grow' }), self.jobSelect(st, panel)),
              h('div', { class: 'dim' }, st.doing || 'Taking a break')));
          card.addEventListener('click', () => g.ui.open(self.settlerPanel(st)));
          list.append(card);
        }
        const pets = g.sys.creatures ? g.sys.creatures.pets.filter((p) => !p.removed) : [];
        const summary = people.length ? self.workSummary(people) : null;
        return h('div', { class: 'col' },
          h('div', { class: 'kv' }, h('span', null, 'Outpost'), h('span', null, b ? 'Flag placed' : 'No flag yet: craft an outpost flag (C) and place it'),
            h('span', null, 'Settlers'), h('span', null, String(people.length)), h('span', null, 'Beds for settlers'), h('span', null, `${self.bedCapacity()} (${Math.max(0, self.bedCapacity() - people.length)} free)`),
            h('span', null, 'Pets'), h('span', null, pets.length ? pets.map((p) => p.name).join(', ') : 'none yet'),
            h('span', null, 'Trader'), h('span', null, self.trader.visit ? `${TRADER_NAME} is here today` : `${TRADER_NAME} in about ${Math.max(1, self.trader.next - g.world.day)} day(s)`)),
          summary, h('div', { class: 'sep' }),
          people.length ? list : h('p', { class: 'dim' }, 'No settlers yet. Look for survivor camps (tents and a campfire), or wait for travellers. Each settler needs a bed inside your outpost flag\'s area. Settlers eat food from your crates.'));
      },
    };
    return panel;
  }
  tradePanel() {
    const g = this.g, self = this, p = g.player;
    const v = this.trader.visit;
    const panel = {
      id: 'trade', title: `${TRADER_NAME}'s Wandering Wares`, icon: 'ui:trade', wide: true,
      build() {
        if (!self.trader.visit) return h('p', null, 'The caravan has moved on.');
        const scrip = p.inv.count('scrip');
        const buy = h('div', { class: 'list' }), sell = h('div', { class: 'list' });
        for (const e of v.stock) {
          if (e.n <= 0) continue;
          const afford = scrip >= e.price;
          buy.append(h('div', { class: 'card' + (afford ? '' : ' off'), title: ITEM[e.id].desc || '' }, icon('i:' + e.id, 2), h('div', { class: 'grow' }, h('div', null, itemName(e.id)), h('div', { class: 'dim' }, `${e.n} left`)),
            h('span', { class: 'cost' }, icon('i:scrip', 1), String(e.price)),
            button('Buy', () => { if (self.buy(e, 1)) panel.refresh(); }, { cls: 'small', disabled: !afford }),
            e.n > 1 ? button('×5', () => { if (self.buy(e, Math.min(5, e.n, Math.floor(p.inv.count('scrip') / e.price)) || 1)) panel.refresh(); }, { cls: 'small', disabled: !afford }) : null));
        }
        const mine = [...p.inv.totals()].filter(([id]) => self.sellPrice(id) > 0).sort((a, b) => itemName(a[0]).localeCompare(itemName(b[0])));
        for (const [id, n] of mine) {
          const pr = self.sellPrice(id);
          sell.append(h('div', { class: 'card' }, icon('i:' + id, 2), h('div', { class: 'grow' }, h('div', null, itemName(id)), h('div', { class: 'dim' }, `you have ${n}`)),
            h('span', { class: 'cost' }, icon('i:scrip', 1), String(pr)),
            button('Sell', () => { if (self.sell(id, 1)) panel.refresh(); }, { cls: 'small' }),
            n > 1 ? button('All', () => { if (self.sell(id, n)) panel.refresh(); }, { cls: 'small' }) : null));
        }
        return h('div', { class: 'col' },
          h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, icon('i:scrip', 2), h('b', null, `${scrip} scrip`), h('span', { class: 'grow' }), h('span', { class: 'dim' }, `Leaves at 18:00`)),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' } },
            h('div', { class: 'col' }, h('h3', null, 'Buy'), h('div', { class: 'scroll', style: { maxHeight: '52vh' } }, buy.childElementCount ? buy : h('p', { class: 'dim' }, 'Sold out!'))),
            h('div', { class: 'col' }, h('h3', null, 'Sell'), h('div', { class: 'scroll', style: { maxHeight: '52vh' } }, sell.childElementCount ? sell : h('p', { class: 'dim' }, 'Nothing he wants.')))));
      },
    };
    return panel;
  }
  journalPanel() {
    const g = this.g, self = this;
    let tab = 'goals';
    const panel = {
      id: 'journal', title: 'Journal', icon: 'ui:journal', wide: true,
      build() {
        const tabs = h('div', { class: 'tabs' });
        const towns = g.sys.towns && g.sys.towns.journalTab ? g.sys.towns : null;
        for (const [k, n] of [['goals', 'Goals'], ['notes', `Notes (${self.notes.length})`], ['radio', `Radio (${self.log.length})`], ...(towns ? [['towns', 'Towns']] : []), ['tips', 'Tips']]) {
          const b = h('button', { class: 'tab' + (tab === k ? ' sel' : '') }, n);
          b.addEventListener('click', () => { tab = k; panel.refresh(); });
          tabs.append(b);
        }
        let body;
        if (tab === 'goals') {
          const cur = self.currentGoal();
          body = h('div', { class: 'list' }, ...GOALS.map((gl) => {
            const done = self.done.has(gl.id), now = cur && cur.id === gl.id;
            if (!done && !now && GOALS.indexOf(gl) > GOALS.indexOf(cur) + 2) return h('div', { class: 'card off' }, icon('ui:lock', 1), h('span', { class: 'dim' }, '???'));
            return h('div', { class: 'card' + (now ? ' sel' : '') + (done ? ' off' : '') }, icon(done ? 'ui:check' : now ? 'ui:star' : 'ui:info', 1),
              h('div', { class: 'col grow', style: { gap: '1px' } }, h('b', null, gl.title), now ? h('div', { class: 'desc' }, gl.hint) : null));
          }));
        } else if (tab === 'notes') {
          const list = h('div', { class: 'list' });
          const order = [...self.notes].map((id) => NOTE[id]).filter(Boolean).sort((a, b) => a.order - b.order);
          for (const n of order) {
            const text = h('div', { class: 'note-text hidden' }, n.text);
            const c = h('div', { class: 'card', style: { flexDirection: 'column', alignItems: 'stretch' } }, h('div', { class: 'row', style: { gap: '6px', alignItems: 'center' } }, icon('ui:notes', 1), h('b', null, n.title)), text);
            c.addEventListener('click', () => text.classList.toggle('hidden'));
            list.append(c);
          }
          body = order.length ? list : h('p', { class: 'dim' }, 'Old records hide in ruins, camps and glowing terminals. Click them to read.');
        } else if (tab === 'radio') {
          body = self.log.length ? h('div', { class: 'list' }, ...self.log.slice().reverse().map((l) => h('div', { class: 'card', style: { cursor: 'default' } }, h('span', { class: 'dim', style: { whiteSpace: 'nowrap' } }, `Day ${l.day}`), h('span', { class: 'desc' }, l.text))))
            : h('p', { class: 'dim' }, 'Build a radio station (research Radio) and power it to hear Moth Radio: news, weather, distress calls and raid warnings.');
        } else if (tab === 'towns' && towns) body = towns.journalTab();
        else body = h('div', { class: 'list' }, ...TIPS.map((t) => h('div', { class: 'card', style: { cursor: 'default' } }, icon('ui:info', 1), h('span', { class: 'desc' }, t))));
        return h('div', { class: 'col' }, tabs, h('div', { class: 'scroll', style: { maxHeight: '60vh' } }, body));
      },
    };
    return panel;
  }
  showEnding() {
    const g = this.g; if (!g.ui || !g.world) return;
    const st = g.stats || {};
    g.sfx('level_up');
    g.ui.open({
      id: 'ending', title: 'Melimos', icon: 'ui:leaf', wide: true,
      build: () => h('div', { class: 'col ending' },
        ...ENDING.map((line, i) => { const p = h('p', null, line); p.style.animationDelay = (0.4 + i * 1.6) + 's'; return p; }),
        h('div', { class: 'kv', style: { margin: '10px auto 0' } }, h('span', null, 'Days'), h('span', null, String(g.world.day)), h('span', null, 'Settlers'), h('span', null, String(this.settlers.length)),
          h('span', null, 'Research'), h('span', null, String(g.unlocks.size)), h('span', null, 'Things built'), h('span', null, String(st.built || 0))),
        h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '10px' } }, button('Keep tending the garden', () => g.ui.close('ending'), { cls: 'primary' }))),
    });
  }
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

registerSystem(() => new People(), 45);
