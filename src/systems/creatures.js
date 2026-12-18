// Creatures & combat: wildlife (hunt, flee, defend), ghouls (night, noise, burn in daylight, fear
// light, break walls), raiders (camps, ranged shots, night raids on your base), the pet dog (tame a
// stray with meat), projectiles for bows and guns, turrets and traps.
import { registerSystem } from '../game/game.js';
import { registerEntity } from '../entities/registry.js';
import { esc } from '../ui/ui.js';
import { Entity, dirFromVec } from '../entities/entity.js';
import { MOBS } from '../data/mobs.js';
import { BIOMES } from '../data/biomes.js';
import { ITEM } from '../data/items.js';
import { DOG_NAMES } from '../data/lore.js';
import { mobSprite, dogSprite, MOB_ART } from '../art/characters.js';
import { findPath, walkCost } from '../world/path.js';
import { HOUR_SECONDS } from '../config.js';

const TAU = Math.PI * 2;
const rnd = Math.random;
const DIRWORD = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north'));

// who attacks whom
function enemies(a, b) {
  if (!b || b.dead || b.removed || a === b) return false;
  const ta = a.team, tb = b.team;
  if (ta === 'hostile' || ta === 'raider') return tb === 'player' || tb === 'ally';
  if (ta === 'ally' || ta === 'player') return tb === 'hostile' || tb === 'raider' || (tb === 'wild' && (b.angry > 0 || b.def && b.def.temper === 'hostile' && b.huntsPlayer));
  if (ta === 'wild') return (a.angry > 0 && b === a.angryAt) || (a.huntsPlayer && (tb === 'player' || tb === 'ally'));
  return false;
}
function shadow(r, x, y, w) {
  const c = r.ctx;
  c.fillStyle = 'rgba(20,12,24,0.3)';
  c.beginPath(); c.ellipse(Math.round(x * 16 + r.ox), Math.round(y * 16 + r.oy) - 1, w, Math.max(1.5, w * 0.38), 0, 0, TAU); c.fill();
}
function hpBar(r, e, yOff) {
  if (e.hp >= e.maxHp || e.dead) return;
  const c = r.ctx, x = Math.round(e.x * 16 + r.ox) - 6, y = Math.round(e.y * 16 + r.oy) - yOff;
  c.fillStyle = 'rgba(20,12,24,0.8)'; c.fillRect(x - 1, y - 1, 14, 4);
  c.fillStyle = e.team === 'ally' ? '#8fd06a' : '#ff6a5a'; c.fillRect(x, y, Math.max(1, Math.round(12 * e.hp / e.maxHp)), 2);
}

// ------------------------------------------------------------------ projectiles
export class Projectile extends Entity {
  constructor(x, y, vx, vy, o) {
    super('proj', x, y);
    this.kind = 'proj'; this.vx = vx; this.vy = vy; this.dmg = o.dmg; this.team = o.team; this.owner = o.owner || null;
    this.life = o.life || 1.2; this.style = o.style || 'bolt'; this.r = 0.1; this.z = 8; this.chain = o.chain || 0; this.hitSet = null; this.overWalls = !!o.overWalls;
  }
  update(game, dt) {
    this.age += dt; this.life -= dt;
    if (this.life <= 0) { this.removed = true; return; }
    const w = game.world, steps = 3;
    for (let k = 0; k < steps; k++) {
      this.x += this.vx * dt / steps; this.y += this.vy * dt / steps;
      if (w.blocksShot(Math.floor(this.x), Math.floor(this.y), this.overWalls)) { this.removed = true; game.fx.burst(this.x, this.y, '#c8b89a', 3, { speed: 1 }); return; }
      const me = this.owner || this, byPlayer = this.team === 'player';
      const hit = w.nearest(this.x, this.y, 0.55, (e) => e !== this.owner && !e.dead && (e.kind === 'mob' || e.kind === 'player' || e.kind === 'pet' || e.kind === 'settler' || e.kind === 'townsfolk') && (byPlayer ? e.kind === 'mob' && e.team !== 'ally' : enemies(me.team ? me : this, e)));
      if (hit) {
        game.hurt(hit, this.dmg, this.owner || this, { knock: 3, color: this.style === 'arc' ? '#9fe8ff' : undefined });
        if (this.style === 'arc' && this.chain > 0) this._chain(game, hit);
        this.removed = true; return;
      }
    }
  }
  _chain(game, first) {
    let cur = first; const done = new Set([first]);
    for (let n = 0; n < this.chain; n++) {
      const nx = game.world.nearest(cur.x, cur.y, 3.5, (e) => !done.has(e) && enemies(this.owner || this, e));
      if (!nx) break;
      done.add(nx); game.hurt(nx, this.dmg * 0.6, this.owner || this, { color: '#9fe8ff' });
      game.sys.creatures && game.sys.creatures.zap(cur.x, cur.y - 0.5, nx.x, nx.y - 0.5);
      cur = nx;
    }
  }
  draw(r) {
    const c = r.ctx, x = this.x * 16 + r.ox, y = this.y * 16 + r.oy - this.z;
    const sp = Math.hypot(this.vx, this.vy) || 1, ux = this.vx / sp, uy = this.vy / sp;
    if (this.style === 'bullet') { c.strokeStyle = '#ffe9a8'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x - ux * 5, y - uy * 5); c.stroke(); }
    else if (this.style === 'arc') { c.fillStyle = '#bff4ff'; c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); r.addLight(this.x, this.y, 1.5, '#7fd8ff', 0.8); }
    else if (this.style === 'stone') { c.fillStyle = '#b3a8a2'; c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); }
    else { c.strokeStyle = '#8a5630'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x - ux * 6, y - uy * 6); c.stroke(); c.fillStyle = '#e9f0f7'; c.fillRect(Math.round(x - ux * 6), Math.round(y - uy * 6), 1, 1); }
  }
  toJSON() { return null; }
}
export function shoot(game, from, tx, ty, o) {
  const dx = tx - from.x, dy = ty - (from.y - 0.1), d = Math.hypot(dx, dy) || 1;
  const sp = o.speed || 16;
  const pr = new Projectile(from.x + dx / d * 0.4, from.y - 0.1 + dy / d * 0.4, dx / d * sp, dy / d * sp, { life: (o.range || 8) / sp + 0.15, ...o });
  game.world.addEntity(pr);
  return pr;
}

// ------------------------------------------------------------------ mobs
export class Mob extends Entity {
  constructor(type, x, y, o = {}) {
    super(type, x, y);
    const def = MOBS[type];
    this.def = def; this.kind = 'mob'; this.team = def.team;
    this.maxHp = def.hp; this.hp = o.hp ?? def.hp; this.r = def.size || 0.3;
    this.variant = o.v ?? Math.floor(rnd() * ((MOB_ART[type] && MOB_ART[type].variants) || (type === 'stray_dog' ? 6 : 1)));
    this.homeX = o.homeX ?? x; this.homeY = o.homeY ?? y; this.campR = o.campR || 0;
    this.persistent = !!o.persistent; this.state = 'idle'; this.goal = null; this.path = null; this.pathT = 0;
    this.think = rnd() * 0.3; this.atkCd = 0; this.atkT = 0; this.target = null; this.angry = 0; this.angryAt = null;
    this.stuckT = 0; this.wanderT = rnd() * 3; this.tame = o.tame || 0; this.raid = o.raid || null; this.bark = 2 + rnd() * 8;
    this.huntsPlayer = false; this.slowT = 0; this.burnT = 0; this.flyZ = 0;
  }
  sortY() { return this.y; }
  get speed() { return this.def.speed * (this.slowT > 0 ? 0.55 : 1) * (this.state === 'wander' ? 0.4 : this.state === 'patrol' ? 0.5 : 1); }
  update(game, dt) {
    super.update(game, dt);
    if (this.dead) return;
    if (this.atkCd > 0) this.atkCd -= dt;
    if (this.atkT > 0) { this.atkT -= dt; if (this.atkT <= 0.15 && !this._struck) { this._struck = true; this._strike(game); } }
    if (this.slowT > 0) this.slowT -= dt;
    if (this.angry > 0) this.angry -= dt;
    this.think -= dt;
    if (this.think <= 0) { this.think = 0.22 + rnd() * 0.18; this._think(game); }
    this._move(game, dt);
    this._special(game, dt);
    this.animT += dt;
  }
  // ---------------------------------------------------------------- brain
  _think(game) {
    const w = game.world, p = game.player, d = this.def, sys = game.sys.creatures;
    const pd = Math.hypot(p.x - this.x, p.y - this.y);
    // keep/drop target
    if (this.target && (this.target.dead || this.target.removed || Math.hypot(this.target.x - this.x, this.target.y - this.y) > (d.aggro || 8) * 1.8)) this.target = null;
    if (this.team === 'hostile' || this.team === 'raider' || this.huntsPlayer || this.angry > 0) {
      if (!this.target) {
        const aggro = (d.aggro || 8) * (this.team === 'hostile' && w.isNight ? 1.25 : 1) * (p.sprinting ? 1.2 : 1) * (p.effects && p.effects.sneak ? 0.6 : 1);
        const t = this.angry > 0 && this.angryAt && !this.angryAt.dead ? this.angryAt : w.nearest(this.x, this.y, aggro, (e) => enemies(this, e) && (e.kind !== 'player' || !p.dead) && w.los(this.x, this.y - 0.4, e.x, e.y - 0.4));
        if (t) {
          this.target = t;
          if (this.team === 'raider' && rnd() < 0.7) game.sfxAt('raider_shout', this.x, this.y);
          else if (this.team === 'hostile' && rnd() < 0.6) game.sfxAt('ghoul_growl', this.x, this.y, { pitch: this.type === 'ghoul_brute' ? 0.7 : 1 });
          else if (this.type === 'boar') game.sfxAt('boar_grunt', this.x, this.y);
          else if (this.type === 'wolf') game.sfxAt('wolf_howl', this.x, this.y, { vol: 0.6 });
        }
      }
    }
    if (this.target) {
      const t = this.target, td = Math.hypot(t.x - this.x, t.y - this.y);
      this.state = 'chase';
      if (d.ranged && td < (d.keepAway || 4)) { const a = Math.atan2(this.y - t.y, this.x - t.x); this.goal = [this.x + Math.cos(a) * 3, this.y + Math.sin(a) * 3]; }
      else this.goal = [t.x, t.y];
      const reach = (d.range || 1) + (t.r || 0.3) + this.r * 0.5;
      if (td <= reach && this.atkCd <= 0 && (!d.ranged || w.los(this.x, this.y - 0.6, t.x, t.y - 0.6))) this._startAttack(game, t);
      return;
    }
    // no target
    if (this.raid) { this.state = 'raid'; this.goal = [this.raid.x, this.raid.y]; return; }
    if (this.investigate && game.world.t < this.investigate.until) { this.state = 'chase'; this.goal = [this.investigate.x, this.investigate.y]; if (Math.hypot(this.investigate.x - this.x, this.investigate.y - this.y) < 1.5) this.investigate = null; return; }
    if (d.team === 'wild' && d.temper === 'skittish' && pd < (p.sprinting ? 7 : 4.5) && !p.hidden) {
      this.state = 'flee'; const a = Math.atan2(this.y - p.y, this.x - p.x) + (rnd() - 0.5) * 0.6;
      this.goal = [this.x + Math.cos(a) * 6, this.y + Math.sin(a) * 6];
      if (this.type === 'crow' && rnd() < 0.3) game.sfxAt('crow_caw', this.x, this.y);
      return;
    }
    if (this.type === 'crow' && !w.isNight && sys) { const crop = sys.cropNear(this); if (crop) { this.state = 'eat'; this.goal = crop; return; } }
    this.wanderT -= 0.3;
    if (this.wanderT <= 0) {
      this.wanderT = 2 + rnd() * 5;
      const R = this.campR || (this.team === 'hostile' ? 9 : 6);
      const cx = this.team === 'hostile' && w.isNight && pd < 40 ? this.x + (p.x - this.x) * 0.3 : this.homeX;
      const cy = this.team === 'hostile' && w.isNight && pd < 40 ? this.y + (p.y - this.y) * 0.3 : this.homeY;
      if (rnd() < 0.3) { this.state = 'idle'; this.goal = null; }
      else { this.state = this.campR ? 'patrol' : 'wander'; this.goal = [cx + (rnd() - 0.5) * R * 2, cy + (rnd() - 0.5) * R * 2]; }
    }
  }
  _startAttack(game, t) {
    this.atkCd = this.def.cd || 1; this.atkT = 0.35; this._struck = false; this.atkTarget = t;
    this.dir = dirFromVec(t.x - this.x, t.y - this.y, this.dir);
  }
  _strike(game) {
    const t = this.atkTarget, d = this.def; if (!t || t.dead) return;
    const mul = game.difficulty.enemyDmg || 1;
    if (d.ranged) {
      const lead = 0.18;
      shoot(game, this, t.x + (t.vx || 0) * lead, t.y - 0.3 + (t.vy || 0) * lead, { dmg: d.dmg * mul, team: this.team, owner: this, style: d.ranged === 'bullet' ? 'bullet' : 'bolt', speed: d.ranged === 'bullet' ? 22 : 14, range: d.range + 2 });
      game.sfxAt(d.ranged === 'bullet' ? 'gun' : 'bow', this.x, this.y);
      game.noise(this.x, this.y, d.ranged === 'bullet' ? 5 : 2);
      return;
    }
    const reach = (d.range || 1) + (t.r || 0.3) + this.r + 0.25;
    if (Math.hypot(t.x - this.x, t.y - this.y) <= reach) {
      game.hurt(t, (d.dmg || 5) * mul, this, { knock: 4 });
      game.sfxAt('hit', t.x, t.y, { pitch: 0.8 });
    }
  }
  // ---------------------------------------------------------------- movement
  _move(game, dt) {
    const w = game.world;
    this.moving = false;
    if (this.atkT > 0 || !this.goal) { this.vx = this.vy = 0; return; }
    let [gx, gy] = this.goal;
    const dist = Math.hypot(gx - this.x, gy - this.y);
    const stopAt = this.state === 'chase' && this.target ? Math.max(0.2, (this.def.range || 1) * 0.8) : 0.3;
    if (dist < stopAt) { this.vx = this.vy = 0; if (this.state !== 'chase') this.goal = null; return; }
    // path around obstacles when the straight line is blocked
    const flying = this.def.flying;
    if (!flying && this.bumped) {
      this.pathT -= dt;
      if (this.pathT <= 0) {
        this.pathT = 0.8 + rnd() * 0.4;
        const pth = findPath(Math.floor(this.x), Math.floor(this.y), Math.floor(gx), Math.floor(gy), walkCost(w, this), { radius: 24, maxNodes: 900, partial: true, diag: true });
        this.path = pth && pth.length ? pth : null;
      }
    }
    if (this.path && this.path.length) {
      const [nx, ny] = this.path[0];
      if (Math.hypot(nx + 0.5 - this.x, ny + 0.5 - this.y) < 0.35) this.path.shift();
      if (this.path.length) { gx = this.path[0][0] + 0.5; gy = this.path[0][1] + 0.5; }
      if (dist < 1.5) this.path = null;
    }
    let dx = gx - this.x, dy = gy - this.y; const dd = Math.hypot(dx, dy) || 1;
    const sp = this.speed * (w.speedAt ? Math.max(0.4, w.speedAt(Math.floor(this.x), Math.floor(this.y))) : 1);
    dx = dx / dd * sp * dt; dy = dy / dd * sp * dt;
    // ghouls won't step into bright light (unless already in it, then they back out)
    const sys = game.sys.creatures;
    if (this.def.fearLight && sys) {
      const inNow = sys.inLight(this.x, this.y), inNext = sys.inLight(this.x + dx * 6, this.y + dy * 6);
      if (inNow) { const l = inNow; const a = Math.atan2(this.y - l.y, this.x - l.x); dx = Math.cos(a) * sp * dt; dy = Math.sin(a) * sp * dt; }
      else if (inNext) { dx = 0; dy = 0; }
    }
    this.dir = dirFromVec(dx, dy, this.dir);
    if (flying) { this.x += dx; this.y += dy; this.bumped = false; }
    else {
      const [mx, my] = w.moveEntity(this, dx, dy);
      const want = Math.hypot(dx, dy), got = Math.hypot(mx, my);
      if (want > 0 && got < want * 0.25) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
      if (this.stuckT > 0.9 && this.def.breaksWalls && (this.target || this.raid)) { this.stuckT = 0.3; this._breakAhead(game, dx, dy); }
    }
    this.vx = dx / dt; this.vy = dy / dt;
    this.moving = Math.abs(dx) + Math.abs(dy) > 0;
  }
  _breakAhead(game, dx, dy) {
    const w = game.world, d = Math.hypot(dx, dy) || 1;
    const tx = Math.floor(this.x + dx / d * 0.8), ty = Math.floor(this.y - 0.1 + dy / d * 0.8);
    const s = w.structAt(tx, ty);
    const dmg = (this.def.wallDmg || 10) * (game.difficulty.enemyDmg || 1);
    if (s && s.def.solid !== false) { game.damageStruct(s, dmg, this); this._swingAt(game, tx, ty); return; }
    if (w.block(tx, ty)) { game.damageBlock(tx, ty, dmg, this); this._swingAt(game, tx, ty); }
  }
  _swingAt(game, tx, ty) { this.atkT = 0.3; this._struck = true; this.atkCd = this.def.cd || 1; this.dir = dirFromVec(tx + 0.5 - this.x, ty + 0.5 - this.y, this.dir); game.sfxAt('hit', tx + 0.5, ty + 0.5, { pitch: 0.7 }); game.noise(tx, ty, 3); }
  _special(game, dt) {
    const w = game.world, d = this.def;
    // ghouls burn in daylight
    if (d.burnsInDay && !w.isNight && w.hour > 5.6 && w.hour < 20.4 && !w.floor(Math.floor(this.x), Math.floor(this.y))) {
      this.burnT -= dt;
      if (this.burnT <= 0) { this.burnT = 0.5; game.hurt(this, this.maxHp * 0.07, null, { noKnock: true, showNumber: false, pierce: true }); game.fx.puff(this.x, this.y - 0.6, 'rgba(90,80,80,0.6)', 2, 14); }
    }
    // crows eat ripe-ish crops
    if (this.state === 'eat' && this.goal && Math.hypot(this.goal[0] - this.x, this.goal[1] - this.y) < 0.6) {
      const x = Math.floor(this.goal[0]), y = Math.floor(this.goal[1]);
      const od = w.objDef(x, y);
      if (od && od.crop) { const st = w.odata(x, y) & 7; if (st > 0) w.setOdata(x, y, (w.odata(x, y) & ~7) | (st - 1)); else w.setObj(x, y, 0); game.fx.burst(x + 0.5, y + 0.6, '#7fb04a', 4); }
      this.goal = null; this.state = 'flee'; this.wanderT = 4;
    }
    if (this.type === 'crow') this.flyZ = this.moving ? 6 + Math.sin(this.age * 9) * 2 : 0;
    if (this.type === 'stray_dog' && (this.bark -= dt) <= 0) { this.bark = 8 + rnd() * 14; if (Math.hypot(game.player.x - this.x, game.player.y - this.y) < 14) game.sfxAt('dog_bark', this.x, this.y, { vol: 0.5 }); }
  }
  onHurt(game, dmg, source) {
    if (this.def.team === 'wild' && source && source.team) {
      if (this.def.temper === 'defensive' || this.def.temper === 'neutral' || this.def.temper === 'hostile') { this.angry = 9; this.angryAt = source; this.target = source; }
      else { this.state = 'flee'; const a = Math.atan2(this.y - source.y, this.x - source.x); this.goal = [this.x + Math.cos(a) * 8, this.y + Math.sin(a) * 8]; this.think = 1.2; }
    } else if (source && source.team && !this.target && enemies(this, source)) this.target = source;
    game.sfxAt(this.def.team === 'wild' ? (this.type === 'boar' ? 'boar_grunt' : 'enemy_hurt') : 'enemy_hurt', this.x, this.y, { pitch: 0.9 + rnd() * 0.2 });
  }
  onDeath(game, source) {
    game.rollDrops(this.x, this.y, this.def.drops);
    // only what you, your pets, settlers, turrets and traps bring down counts as yours
    if (source && (source.team === 'player' || source.team === 'ally')) game.stats.killed = (game.stats.killed || 0) + 1;
    game.fx.burst(this.x, this.y - 0.4, this.team === 'hostile' ? '#6b5a6e' : '#8a3a2a', 12, { speed: 2 });
    game.sfxAt('enemy_die', this.x, this.y, { pitch: this.r > 0.4 ? 0.7 : 1 });
    if (this.persistent) game.world.markModifiedAt(this.x, this.y);
    game.events.emit('mobKilled', this, source);
  }
  animState() {
    if (this.dead) return ['dead', 0];
    if (this.atkT > 0) return ['attack', Math.min(2, Math.floor((0.35 - this.atkT) / 0.12))];
    if (this.flash > 0.05) return ['hurt', 0];
    if (this.type === 'crow' && this.moving) return ['fly', Math.floor(this.animT * 10) % 2];
    if (this.moving) return ['walk', Math.floor(this.animT * (this.state === 'wander' || this.state === 'patrol' ? 6 : 10)) % 4];
    return ['idle', Math.floor(this.animT * 2) % 2];
  }
  draw(r) {
    const art = MOB_ART[this.type];
    shadow(r, this.x, this.y, art ? Math.max(3, Math.round(art.w * 0.3)) : 5);
    const [an, f] = this.animState();
    const key = this.type === 'stray_dog' ? dogSprite(this.variant % 6, 0, this.dir, an === 'hurt' || an === 'dead' ? 'idle' : an, f) : mobSprite(this.type, this.dir, an, f, this.variant);
    r.spr(key, this.x * 16, this.y * 16 - this.z - this.flyZ);
    hpBar(r, this, (art ? art.h : 20) + 3);
    if (this.type === 'stray_dog' && this.tame > 0) { const c = r.ctx; c.fillStyle = '#ff7a9a'; for (let i = 0; i < this.tame; i++) c.fillRect(Math.round(this.x * 16 + r.ox) - 4 + i * 3, Math.round(this.y * 16 + r.oy) - 20, 2, 2); }
  }
  toJSON() {
    if (!this.persistent) return null;
    return { t: this.type, x: +this.x.toFixed(2), y: +this.y.toFixed(2), hp: Math.round(this.hp), v: this.variant, homeX: Math.round(this.homeX), homeY: Math.round(this.homeY), campR: this.campR || undefined, tame: this.tame || undefined };
  }
}

// ------------------------------------------------------------------ pet dog
export class Pet extends Entity {
  constructor(o = {}) {
    super('pet_dog', o.x ?? 0, o.y ?? 0);
    const d = MOBS.pet_dog;
    this.kind = 'pet'; this.team = 'ally'; this.def = d;
    this.maxHp = d.hp; this.hp = o.hp ?? d.hp; this.r = 0.3;
    this.name = o.name || 'Dog'; this.fur = o.fur ?? Math.floor(rnd() * 6); this.collar = o.collar ?? 1 + Math.floor(rnd() * 14);
    this.global = true; this.alwaysActive = true; this.target = null; this.atkCd = 0; this.atkT = 0; this.findT = HOUR_SECONDS * (2 + rnd() * 2);
    this.sitT = 0; this.love = o.love || 0; this.path = null; this.pathT = 0; this.down = 0;
  }
  update(game, dt) {
    super.update(game, dt);
    const p = game.player, w = game.world;
    this.animT += dt;
    if (this.dead) return;
    if (this.down > 0) { this.down -= dt; if (this.down <= 0) { this.hp = this.maxHp * 0.5; game.toast(`${esc(this.name)} is back on their paws.`); } this.moving = false; return; }
    if (this.atkCd > 0) this.atkCd -= dt;
    if (this.atkT > 0) { this.atkT -= dt; if (this.atkT <= 0.1 && this.target && !this._struck) { this._struck = true; if (Math.hypot(this.target.x - this.x, this.target.y - this.y) < 1.4) game.hurt(this.target, this.def.dmg, this, { knock: 3 }); } }
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 0.6);
    const pd = Math.hypot(p.x - this.x, p.y - this.y);
    if (pd > 26 || (pd > 12 && !w.isLoaded(Math.floor(this.x), Math.floor(this.y)))) { this.x = p.x + 0.8; this.y = p.y + 0.6; if (w.collides(this.x, this.y, this.r, this)) { this.x = p.x; this.y = p.y; } this.target = null; }
    // defend: attack enemies near you or the dog
    if (this.target && (this.target.dead || this.target.removed || Math.hypot(this.target.x - p.x, this.target.y - p.y) > 9)) this.target = null;
    if (!this.target && (this._tt = (this._tt || 0) - dt) <= 0) { this._tt = 0.4; this.target = w.nearest(p.x, p.y, 6.5, (e) => enemies(this, e) && e.kind === 'mob'); if (this.target) game.sfxAt('dog_bark', this.x, this.y); }
    let gx = null, gy = null, stop = 0;
    if (this.target && this.hp > this.maxHp * 0.2) {
      gx = this.target.x; gy = this.target.y; stop = 0.9;
      if (Math.hypot(gx - this.x, gy - this.y) < 1.2 && this.atkCd <= 0) { this.atkCd = this.def.cd; this.atkT = 0.3; this._struck = false; this.dir = dirFromVec(gx - this.x, gy - this.y, this.dir); }
    } else if (p.sleeping) {
      const home = game.sys.creatures && game.sys.creatures.petHome();
      if (home) { gx = home.x + 0.5; gy = home.y + home.h + 0.4; stop = 0.4; } else { gx = p.x + 0.9; gy = p.y + 0.2; stop = 0.4; }
    } else if (pd > 2.6) { gx = p.x - Math.cos(p.dir * Math.PI / 2) * 1.2; gy = p.y - Math.sin(p.dir * Math.PI / 2) * 1.2; stop = 0.5; }
    this.moving = false;
    if (gx !== null && this.atkT <= 0) {
      const dist = Math.hypot(gx - this.x, gy - this.y);
      if (dist > stop) {
        if (this.bumped) { this.pathT -= dt; if (this.pathT <= 0) { this.pathT = 0.7; const pt = findPath(Math.floor(this.x), Math.floor(this.y), Math.floor(gx), Math.floor(gy), walkCost(w, this), { radius: 20, maxNodes: 700, partial: true, diag: true }); this.path = pt && pt.length ? pt : null; } }
        if (this.path && this.path.length) { const [nx, ny] = this.path[0]; if (Math.hypot(nx + 0.5 - this.x, ny + 0.5 - this.y) < 0.35) this.path.shift(); if (this.path.length) { gx = this.path[0][0] + 0.5; gy = this.path[0][1] + 0.5; } }
        const sp = this.def.speed * (pd > 6 ? 1.25 : 1) * dt, dx = gx - this.x, dy = gy - this.y, dd = Math.hypot(dx, dy) || 1;
        w.moveEntity(this, dx / dd * sp, dy / dd * sp);
        this.dir = dirFromVec(dx, dy, this.dir); this.moving = true; this.sitT = 0;
      } else this.path = null;
    }
    if (!this.moving) this.sitT += dt;
    // sometimes the dog finds something
    this.findT -= dt * (game.timeScale > 1 ? 0 : 1);
    if (this.findT <= 0) {
      this.findT = HOUR_SECONDS * (3 + rnd() * 3);
      const loot = ['bone', 'scrap', 'berries', 'fiber', 'stone', 'seed_carrot', 'seed_potato', 'cloth', 'wire'].filter((id) => ITEM[id]);
      const id = loot[Math.floor(rnd() * loot.length)];
      game.spawnDrop(this.x, this.y, id, 1 + (rnd() < 0.3 ? 1 : 0));
      game.toast(`${esc(this.name)} found something!`, { kind: 'good' });
      game.sfxAt('dog_bark', this.x, this.y);
    }
  }
  onHurt(game, dmg, source) { if (source && !this.target && enemies(this, source)) this.target = source; }
  onDeath(game) {
    // pets never die for good: they get knocked out and recover
    this.dead = false; this.hp = 1; this.down = 20; this.target = null;
    game.toast(`${esc(this.name)} is hurt and lies down for a while…`, { kind: 'bad' });
  }
  get keepOnDeath() { return true; }
  animState() {
    if (this.down > 0) return ['sleep', 0];
    if (this.atkT > 0) return ['attack', Math.min(2, Math.floor((0.3 - this.atkT) / 0.1))];
    if (this.moving) return ['walk', Math.floor(this.animT * 11) % 4];
    if (this.game_sleep) return ['sleep', 0];
    if (this.sitT > 2.5) return ['sit', 0];
    return ['idle', Math.floor(this.animT * 2) % 2];
  }
  draw(r) {
    shadow(r, this.x, this.y, 5);
    const [an, f] = this.animState();
    r.spr(dogSprite(this.fur, this.collar, this.dir, an, f), this.x * 16, this.y * 16);
    hpBar(r, this, 19);
  }
  toJSON() { return { t: 'pet_dog', x: +this.x.toFixed(2), y: +this.y.toFixed(2), hp: Math.round(this.hp), name: this.name, fur: this.fur, collar: this.collar, love: this.love }; }
}

for (const type of Object.keys(MOBS)) {
  if (type === 'pet_dog' || type === 'settler' || type === 'trader') continue;
  registerEntity(type, (o) => {
    const data = o.data || {};
    const home = data.home || null;
    const persistent = o.fresh ? true : o.persistent !== false;
    return new Mob(type, o.x, o.y, { ...o, persistent, homeX: home ? home.x + 0.5 : o.homeX, homeY: home ? home.y + 0.5 : o.homeY, campR: data.campR || o.campR });
  });
}
registerEntity('pet_dog', (o) => new Pet(o));

// ------------------------------------------------------------------ system
class Creatures {
  constructor() { this.name = 'creatures'; this.spawnT = 2; this.lights = []; this.lightT = 0; this.pets = []; this.defense = new Set(); this.zaps = []; this.raid = null; }
  start(game, data) {
    this.g = game; this.pets = []; this.defense.clear(); this.zaps = []; this.lights = [];
    this.raid = data && data.raid ? data.raid : { next: 4 + Math.floor(game.rng() * 3), warned: false, active: false };
    for (const pj of (data && data.pets) || []) { const pet = new Pet(pj); if (game.player) { if (!pj.x && !pj.y) { pet.x = game.player.x + 1; pet.y = game.player.y; } } this.pets.push(pet); game.world.addEntity(pet); }
    for (const s of game.world.structs.values()) this._track(s);
    const tr = (s) => this._track(s);
    this._un = [
      game.events.on('structAdded', tr), game.events.on('structLoaded', tr), game.events.on('structRemoved', (s) => this.defense.delete(s)),
      game.events.on('noise', (x, y, amt) => this._noise(x, y, amt)),
      game.events.on('hurt', (t, dmg, src) => { if (t === game.player && src && src.kind === 'mob' && src.def.team === 'wild') src.angry = Math.max(src.angry, 6); }),
    ];
    this._actions(game);   // replaces handlers by id: closures must point at this (live) instance
  }
  stop() { for (const u of this._un || []) u(); this.pets = []; }
  save() { return { pets: this.pets.filter((p) => !p.removed).map((p) => p.toJSON()), raid: this.raid }; }
  _track(s) { const k = s.def.kind; if (!s.st.town && (k === 'turret' || k === 'trap')) this.defense.add(s); }
  petHome() { for (const s of this.g.world.structs.values()) if (s.def.kind === 'pethome') return s; return null; }

  // ---------------------------------------------------------------- actions: taming, petting, ranged
  _actions(game) {
    const A = game.actions, self = this;
    A.register({
      // before attack (90): a click on a stray dog with meat in hand feeds it, and without meat says how;
      // a dog that is angry with you can still be fought off with a click (or Space)
      id: 'tame', prio: 91,
      test(g, t) {
        const e = t.ent; if (!e || e.kind !== 'mob' || e.type !== 'stray_dog' || e.dead) return null;
        const tm = e.def.tame, held = t.slot && t.slot.id;
        if (!held || !tm.items.includes(held)) {
          if (e.angry > 0) return null;
          return { label: `Stray dog: hold raw meat, grilled meat or jerky and click to make friends (${e.tame || 0}/${tm.count})`, icon: 'ui:heart', reach: 2.4, kind: 'interact', disabled: 'needs meat in your hand', entity: true };
        }
        return { label: `Offer ${ITEM[held].name.toLowerCase()} (${e.tame || 0}/${tm.count})`, icon: 'i:' + held, reach: 2.4, kind: 'interact', entity: true };
      },
      run(g, t) {
        const e = t.ent, p = g.player, held = p.held; if (!held || e.dead) return false;
        p.inv.remove(held.id, 1); e.tame = (e.tame || 0) + 1; e.angry = 0; e.target = null; e.state = 'idle'; e.goal = null;
        g.fx.text(e.x, e.y - 1.4, '♥', '#ff7a9a'); g.sfxAt('eat', e.x, e.y);
        if (e.tame >= e.def.tame.count) self.adopt(e);
        return false;
      },
    });
    A.register({
      id: 'petdog', prio: 87,
      test(g, t) { const e = t.ent; if (!e || e.kind !== 'pet') return null; return { label: `Pet ${e.name}` + (t.slot && ['raw_meat', 'cooked_meat', 'jerky', 'bone'].includes(t.slot.id) ? ' (and share a treat)' : ''), icon: 'ui:heart', reach: 2.2, kind: 'interact', entity: true }; },
      run(g, t) {
        const e = t.ent, p = g.player;
        if (p.held && ['raw_meat', 'cooked_meat', 'jerky', 'bone'].includes(p.held.id)) { p.inv.remove(p.held.id, 1); e.hp = e.maxHp; }
        e.love = Math.min(100, (e.love || 0) + 5); e.sitT = 3;
        g.fx.text(e.x, e.y - 1.3, '♥', '#ff7a9a'); g.sfxAt('dog_bark', e.x, e.y, { pitch: 1.2, vol: 0.6 });
        g.events.emit('pettedDog', e);
        return false;
      },
    });
  }
  adopt(stray) {
    const g = this.g;
    if (this.pets.length >= 3) { g.toast('Your pack is full (3 dogs).'); return; }
    const name = DOG_NAMES && DOG_NAMES.length ? DOG_NAMES[Math.floor(g.rng() * DOG_NAMES.length)] : 'Dog';
    const pet = new Pet({ x: stray.x, y: stray.y, name, fur: stray.variant % 6 });
    stray.removed = true; g.world.markModifiedAt(stray.x, stray.y);
    g.world.addEntity(pet); this.pets.push(pet);
    g.toast(`${esc(name)} wants to come with you!`, { kind: 'good', time: 4 });
    g.sfx('level_up');
    g.events.emit('petAdopted', pet);
    if (g.ui) g.ui.prompt('Name your dog', 'Name', name, 16).then((n) => { if (n && n.trim()) pet.name = n.trim().slice(0, 16); });
    g.saveSoon(1);
  }

  // Ranged weapons: shoot the target instead of hitting it (auto-aim: trackpad friendly).
  playerAttack(target) {
    const g = this.g, p = g.player, held = p.held, wdef = held && ITEM[held.id] && ITEM[held.id].weapon;
    if (!wdef || !wdef.ranged) return undefined;
    const ammo = wdef.ammo;
    let ok = true;
    if (ammo === 'power_cell') {
      const d = held.d || {}; let shots = d.shots || 0;
      if (shots <= 0) { if (p.inv.take('power_cell')) shots = wdef.shotsPerAmmo || 20; else ok = false; }
      if (ok) { held.d = { ...d, shots: shots - 1 }; p.inv.changed(); }
    } else if (ammo) { if (!p.inv.take(ammo)) ok = false; }
    p.dir = dirFromVec(target.x - p.x, target.y - p.y, p.dir);
    if (!ok) { g.toast(`Out of ${ITEM[ammo] ? ITEM[ammo].name.toLowerCase() : 'ammo'}`, { kind: 'bad' }); p.swing(0.25); return true; }
    p.swing(0.25);
    const style = ammo === 'bullet' ? 'bullet' : ammo === 'power_cell' ? 'arc' : ammo === 'stone' ? 'stone' : 'bolt';
    const mod = p.effects.well_fed ? 1.1 : 1;
    shoot(g, p, target.x, target.y - 0.35, { dmg: wdef.dmg * mod, team: 'player', owner: p, style, speed: style === 'bullet' ? 24 : style === 'arc' ? 18 : 15, range: wdef.range + 1.5, chain: wdef.chain || 0 });
    g.sfxAt(style === 'bullet' ? 'gun' : style === 'arc' ? 'arc_zap' : 'bow', p.x, p.y);
    g.noise(p.x, p.y, style === 'bullet' ? 6 : 2);
    return true;
  }

  // ---------------------------------------------------------------- helpers used by mobs
  inLight(x, y) {
    for (const l of this.lights) { const dx = x - l.x, dy = y - l.y; if (dx * dx + dy * dy < l.r2) return l; }
    return null;
  }
  cropNear(m) {
    const w = this.g.world, x0 = Math.floor(m.x), y0 = Math.floor(m.y);
    for (let k = 0; k < 6; k++) {
      const x = x0 + Math.floor((rnd() - 0.5) * 14), y = y0 + Math.floor((rnd() - 0.5) * 14);
      const od = w.objDef(x, y);
      if (od && od.crop && !od.crop.decor && (w.odata(x, y) & 7) >= 2 && !this._scared(x, y)) return [x + 0.5, y + 0.5];
    }
    return null;
  }
  _scared(x, y) { for (const s of this.g.world.structs.values()) if (s.def.kind === 'scarecrow' && Math.hypot(s.x - x, s.y - y) < (s.def.range || 7)) return true; return false; }
  _noise(x, y, amt) {
    const w = this.g.world, R = Math.min(24, amt * 4);
    for (const e of w.near(x, y, R, (e) => e.kind === 'mob' && e.def.noiseDrawn && !e.target)) e.investigate = { x, y, until: w.t + 25 };
  }
  zap(x0, y0, x1, y1) { this.zaps.push({ x0, y0, x1, y1, t: 0.16 }); }

  // ---------------------------------------------------------------- per frame
  update(game, dt) {
    const p = game.player; if (!p) return;
    this.lightT -= dt;
    if (this.lightT <= 0) { this.lightT = 1; this._collectLights(game); }
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1.6; this._spawn(game); this._despawn(game); }
    this._raids(game, dt);
    for (const z of this.zaps) z.t -= dt;
    this.zaps = this.zaps.filter((z) => z.t > 0);
  }
  tick20(game, dt) {
    for (const s of this.defense) if (!s.removed) this._defend(game, s, dt);
  }
  _collectLights(game) {
    const L = this.lights; L.length = 0;
    for (const s of game.world.structs.values()) {
      const l = s.def.light; if (!l) continue;
      if (l.power && !s.powered) continue;
      if ((l.working || s.def.kind === 'campfire') && !s.working) continue;
      const r = l.r * (s.def.repel ? 0.95 : 0.6);
      L.push({ x: s.x + s.w / 2, y: s.y + s.h / 2, r2: r * r });
    }
    const pl = game.player.light && game.player.light.r; if (pl) L.push({ x: game.player.x, y: game.player.y, r2: (pl * 0.3) ** 2 });
  }
  _countNear(game, R, filter) { let n = 0; for (const e of game.world.entities) if (!e.removed && e.kind === 'mob' && filter(e) && Math.abs(e.x - game.player.x) + Math.abs(e.y - game.player.y) < R) n++; return n; }
  _spawn(game) {
    const w = game.world, p = game.player, diff = game.difficulty, rng = game.rng;
    if (game.timeScale > 1 && !w.isNight) return;
    const night = w.isNight || w.hour >= 20.5;
    const wild = this._countNear(game, 50, (e) => e.def.team === 'wild' && !e.persistent);
    // night spawns include wolves (wild but hostile): count them too, or the north fills with packs
    const hostile = this._countNear(game, 50, (e) => e.def.team === 'hostile' || (!e.persistent && e.def.temper === 'hostile'));
    let listKey = null;
    if (night && diff.hostiles !== false && hostile < Math.round(7 * (diff.enemyRate || 1))) listKey = 'night';
    else if (!night && wild < 7) listKey = 'wild';
    if (!listKey || rng() > (listKey === 'night' ? 0.55 : 0.35)) return;
    for (let tries = 0; tries < 8; tries++) {
      const a = rng() * TAU, d = 22 + rng() * 10;
      const x = Math.floor(p.x + Math.cos(a) * d), y = Math.floor(p.y + Math.sin(a) * d);
      if (!w.isLoaded(x, y) || w.isSolid(x, y) || w.isWater(x, y) || w.floor(x, y)) continue;
      const biome = BIOMES[w.biome(x, y)]; if (!biome) continue;
      const list = biome[listKey]; if (!list || !list.length) continue;
      if (listKey === 'night' && this.inLight(x, y)) continue;
      if (game.ask('noSpawn', x, y, listKey)) continue;   // e.g. inside a living town (towns.js)
      let tot = 0; for (const o of list) tot += o.w;
      let r = rng() * tot, pick = list[0];
      for (const o of list) { r -= o.w; if (r <= 0) { pick = o; break; } }
      if (!MOBS[pick.mob]) continue;
      if (pick.mob === 'stray_dog' && this.pets.length >= 3) continue;
      const n = pick.group[0] + Math.floor(rng() * (pick.group[1] - pick.group[0] + 1));
      for (let i = 0; i < n; i++) {
        const sx = x + 0.5 + (rng() - 0.5) * 2.5, sy = y + 0.5 + (rng() - 0.5) * 2.5;
        if (w.collides(sx, sy, MOBS[pick.mob].size || 0.3)) continue;
        const m = new Mob(pick.mob, sx, sy, { persistent: false });
        if (m.def.temper === 'hostile' && diff.wildlifeHostile !== false) m.huntsPlayer = true;
        w.addEntity(m);
      }
      return;
    }
  }
  _despawn(game) {
    const p = game.player, w = game.world, day = !w.isNight && w.hour > 6 && w.hour < 20;
    for (const e of w.entities) {
      if (e.kind !== 'mob' || e.removed || e.persistent || e.raid) continue;
      const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
      if (d > 64 || (day && e.def.team === 'hostile' && d > 30 && !e.target)) e.removed = true;
    }
  }
  // ---------------------------------------------------------------- raids on your base
  _raids(game, dt) {
    const R = this.raid, w = game.world, diff = game.difficulty;
    if (!diff.raids || diff.hostiles === false) return;
    const flag = this._flag(); if (!flag) return;
    if (w.day < R.next) return;
    const hr = w.hour;
    if (!R.warned && hr >= 17 && hr < 21) {
      R.warned = true; R.dir = Math.floor(game.rng() * 4);
      const dirName = ['east', 'south', 'west', 'north'][R.dir];
      game.toast(`Raiders were seen to the ${dirName}. They will come tonight.`, { kind: 'bad', time: 6 });
      game.events.emit('raidWarning', dirName);
      game.sfx('alarm');
    }
    if (R.warned && !R.active && (hr >= 21.5 || hr < 4)) {
      R.active = true;
      const n = Math.min(8, 2 + Math.floor(w.day / 5) + (diff.key === 'tough' ? 2 : 0));
      const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][R.dir || 0];
      const cx = flag.x + dx * 26, cy = flag.y + dy * 26;
      let made = 0;
      for (let i = 0; i < n * 3 && made < n; i++) {
        const x = cx + (game.rng() - 0.5) * 8, y = cy + (game.rng() - 0.5) * 8;
        if (!w.isLoaded(Math.floor(x), Math.floor(y)) || w.collides(x, y, 0.3)) continue;
        const r = game.rng(), type = w.day > 8 && r < 0.25 ? 'raider_gunner' : r < 0.5 ? 'raider_archer' : 'raider';
        const m = new Mob(type, x, y, { persistent: false, raid: { x: flag.x + 0.5, y: flag.y + 0.5 } });
        w.addEntity(m); made++;
      }
      if (!made) {
        // you are far from the outpost and its land is not loaded: nobody to fight, so they turn back
        R.active = false; R.warned = false; R.next = w.day + 3 + Math.floor(game.rng() * 3);
        game.toast('The raiders turned back before they reached your outpost.');
        return;
      }
      game.toast('Raiders are attacking your outpost!', { kind: 'bad', time: 5 });
      game.events.emit('raidStart', made);
      game.sfx('alarm');
    }
    if (R.active && hr >= 5 && hr < 12) {
      const left = w.entities.filter((e) => e.kind === 'mob' && e.raid && !e.removed);
      for (const e of left) { e.raid = null; e.removed = true; }
      R.active = false; R.warned = false; R.next = w.day + 3 + Math.floor(game.rng() * 3);
      game.events.emit('raidEnd');
      game.toast('The raiders are gone. You held the outpost.', { kind: 'good' });
    }
  }
  // music (game.ask): tense while raiders are at the outpost or something hunts you, for a few seconds after
  musicMood() {
    const g = this.g, p = g && g.player; if (!p) return undefined;
    let threat = !!(this.raid && this.raid.active);
    if (!threat) for (const e of g.world.entities) if (e.kind === 'mob' && !e.dead && !e.removed && e.target === p && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) < 18) { threat = true; break; }
    const now = g.world.t;
    if (threat) this._dangerT = now;
    return this._dangerT != null && now - this._dangerT < 8 && now >= this._dangerT ? 'danger' : undefined;
  }
  // the outpost raids go for: the same flag settlers and traders call home (the oldest one)
  _flag() {
    const P = this.g.sys.people, b = P && P.base && P.base();
    if (b && b.s && !b.s.removed) return b.s;
    for (const s of this.g.world.structs.values()) if (s.def.kind === 'flag') return s;
    return null;
  }

  // ---------------------------------------------------------------- turrets & traps
  _defend(game, s, dt) {
    const w = game.world, d = s.def, st = s.st;
    s._cd = (s._cd || 0) - dt;
    if (d.kind === 'trap') {
      if (s._cd > 0) return;
      const hits = w.near(s.x + 0.5, s.y + 0.5, 0.7, (e) => e.kind === 'mob' && (e.team === 'hostile' || e.team === 'raider' || e.huntsPlayer));
      if (!hits.length) { s.working = false; return; }
      const src = { x: s.x + 0.5, y: s.y + 0.5, team: 'ally' };
      for (const e of hits) { game.hurt(e, d.damage || 5, src, { noKnock: true }); if (d.slow) e.slowT = 1; }
      s._cd = d.cooldown || 1; s.working = true; s.frameOverride = 1; setTimeout(() => { s.frameOverride = undefined; }, 250);
      game.damageStruct(s, 2);
      return;
    }
    // turret
    if (d.power && (!s.powered || s.power < 0.5)) { s.working = false; return; }
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    // only shoot what it can see: trees and rock would eat the ammo (your own walls do not block it)
    const sees = (e) => { const tx = e.x, ty = e.y - 0.3, n = Math.ceil(Math.hypot(tx - cx, ty - cy) / 0.5); for (let i = 1; i < n; i++) if (w.blocksShot(Math.floor(cx + (tx - cx) * i / n), Math.floor(cy + (ty - cy) * i / n), true)) return false; return true; };
    s._scan = (s._scan || 0) - dt;
    const rescan = s._scan <= 0; if (rescan) s._scan = 0.25;
    if (!s._tgt || s._tgt.dead || s._tgt.removed || Math.hypot(s._tgt.x - cx, s._tgt.y - cy) > d.range || (rescan && !sees(s._tgt))) {
      s._tgt = null;
      if (rescan) { s._tgt = w.nearest(cx, cy, d.range, (e) => e.kind === 'mob' && sees(e) && (e.team === 'hostile' || e.team === 'raider' || e.huntsPlayer || e.angry > 0 && e.angryAt === game.player)) || null; }
    }
    const t = s._tgt;
    if (!t) { s.working = false; s._lt = null; return; }
    // track the target's speed so shots lead a running raider instead of trailing it
    if (s._lt === t && dt > 0) { const k = Math.min(1, dt * 6); s._vx += ((t.x - s._lx) / dt - s._vx) * k; s._vy += ((t.y - s._ly) / dt - s._vy) * k; }
    else { s._lt = t; s._vx = 0; s._vy = 0; }
    s._lx = t.x; s._ly = t.y;
    const ang = Math.atan2(t.y - cy, t.x - cx);
    const frames = d.art.frames || 1;
    s.frameOverride = ((Math.round(ang / TAU * frames) % frames) + frames) % frames;
    s.working = true;
    if (s._cd > 0) return;
    if (d.ammo) {
      st.acc = (st.acc || 0);
      if (st.acc <= 0) { if (!s.ins || !s.ins.take(d.ammo)) { s.working = false; st.noAmmo = true; return; } st.acc = 2; st.noAmmo = false; w.touchStruct(s); }
      st.acc--;
      const lead = Math.min(0.6, Math.hypot(t.x - cx, t.y - cy) / 26);
      shoot(game, { x: cx, y: cy, team: 'ally' }, t.x + s._vx * lead, t.y - 0.3 + s._vy * lead, { dmg: d.damage, team: 'ally', owner: { x: cx, y: cy, team: 'ally', kind: 'turret' }, style: 'bullet', speed: 26, range: d.range + 1, overWalls: true });
      game.sfxAt('turret', cx, cy);
    } else {
      // arc turret: chain zaps
      let cur = { x: cx, y: cy - 0.6 }; const done = new Set();
      let tg = t;
      for (let n = 0; n <= (d.chain || 0) && tg; n++) {
        done.add(tg); this.zap(cur.x, cur.y, tg.x, tg.y - 0.5);
        game.hurt(tg, d.damage * (n ? 0.7 : 1), { x: cur.x, y: cur.y, team: 'ally' }, { color: '#9fe8ff' });
        cur = { x: tg.x, y: tg.y - 0.5 };
        tg = w.nearest(tg.x, tg.y, 3.5, (e) => !done.has(e) && e.kind === 'mob' && (e.team === 'hostile' || e.team === 'raider'));
      }
      game.sfxAt('arc_zap', cx, cy);
    }
    s._cd = 1 / (d.rate || 1);
    game.noise(cx, cy, (d.noise || 3) * (game.ask('noiseMul') ?? 1));
  }
  drawWorldTop(r) {
    if (!this.zaps.length) return;
    const c = r.ctx;
    c.strokeStyle = '#bff4ff'; c.lineWidth = 1;
    for (const z of this.zaps) {
      c.beginPath();
      const x0 = z.x0 * 16 + r.ox, y0 = z.y0 * 16 + r.oy, x1 = z.x1 * 16 + r.ox, y1 = z.y1 * 16 + r.oy;
      c.moveTo(x0, y0);
      for (let i = 1; i < 5; i++) { const t = i / 5; c.lineTo(x0 + (x1 - x0) * t + (rnd() - 0.5) * 6, y0 + (y1 - y0) * t + (rnd() - 0.5) * 6); }
      c.lineTo(x1, y1); c.stroke();
      r.addLight((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, 3, '#7fd8ff', 0.9);
    }
  }
}

registerSystem(() => new Creatures(), 40);
export { enemies, DIRWORD };
