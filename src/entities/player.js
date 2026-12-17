// The player character. Movement input is applied by the controller; survival needs are drained by
// the nature system; this class holds the state, gear effects, animation and save format.
import { Entity } from './entity.js';
import { registerEntity } from './registry.js';
import { Inventory } from '../game/inventory.js';
import { ITEM, EQUIP_SLOTS } from '../data/items.js';
import { TILE, DIR_NAMES } from '../config.js';
import * as Chars from '../art/characters.js';
import { S } from '../art/core.js';

export const HOTBAR = 10;
export const BASE_SLOTS = 30; // 10 hotbar + 20 bag; back items add more

// Sprite key for a human with look spec (adapter around the character art module).
export function humanKey(look, dir, anim, frame) {
  if (Chars.characterSprite) {
    try { return Chars.characterSprite(look || Chars.DEFAULT_SPEC || {}, dir, anim, frame); } catch (e) { /* fall through */ }
  }
  return null;
}
// Fallback figure when character art is unavailable.
function drawFallback(r, x, y, color) {
  const c = r.ctx;
  c.fillStyle = '#241a22'; c.fillRect(x - 4, y - 18, 8, 18);
  c.fillStyle = color; c.fillRect(x - 3, y - 11, 6, 8);
  c.fillStyle = '#e0b48a'; c.fillRect(x - 3, y - 17, 6, 5);
}

export function drawShadow(r, x, y, w = 5, h = 2, a = 0.3) {
  const c = r.ctx;
  c.fillStyle = `rgba(20,12,24,${a})`;
  c.beginPath(); c.ellipse(Math.round(x * TILE + r.ox), Math.round(y * TILE + r.oy) - 1, w, h, 0, 0, Math.PI * 2); c.fill();
}

export class Player extends Entity {
  constructor(o = {}) {
    super('player', o.x ?? 0.5, o.y ?? 0.5);
    this.kind = 'player'; this.team = 'player'; this.opensDoors = true;
    this.global = true; this.alwaysActive = true; this.persistent = false;
    this.r = 0.28;
    this.maxHp = 100; this.hp = o.hp ?? 100;
    this.name = o.name || 'Wanderer';
    this.look = o.look || (Chars.DEFAULT_SPEC ? { ...Chars.DEFAULT_SPEC } : {});
    // needs 0..100 (100 = fine). warmth: body comfort 0 (freezing) .. 50 (fine) .. 100 (overheated)
    this.stats = { hunger: 100, thirst: 100, energy: 100, stamina: 100, warmth: 50, ...(o.stats || {}) };
    this.inv = new Inventory(BASE_SLOTS);
    this.gear = new Inventory(EQUIP_SLOTS.length, { filter: (id) => !!(ITEM[id] && ITEM[id].wear), slotMax: 1 });
    this.hot = o.hot || 0;
    this.spawnX = o.spawnX ?? this.x; this.spawnY = o.spawnY ?? this.y;
    this.bed = o.bed || null;       // {x,y} of the bed that sets respawn
    this.baseSpeed = 4.2;
    this.speedMul = 1;              // from gear
    this.armor = 0; this.warmthGear = 0; this.coolGear = 0;
    this.moving = false; this.sprinting = false;
    this.useT = 0;                  // use animation timer
    this.walkT = 0;
    this.sitting = null;            // structure being sat on
    this.sleeping = false;
    this.effects = o.effects || {}; // name -> seconds left (well-fed, wet, ...)
    this.invulnerable = false;
    if (o.inv) this.inv.load(o.inv);
    if (o.gear) this.gear.load(o.gear);
    this.gear.onChange = () => this.recalcGear();
    this.recalcGear();
    if (o.inv) this.inv.load(o.inv); // reload after resize so extra bag slots keep their items
  }
  get held() { return this.inv.slots[this.hot] || null; }
  get heldDef() { const s = this.held; return s ? ITEM[s.id] : null; }
  gearIn(slot) { const i = EQUIP_SLOTS.indexOf(slot); return i >= 0 ? this.gear.slots[i] : null; }

  recalcGear() {
    let armor = 0, warmth = 0, cool = 0, speed = 0, light = 0, slots = 0, lightItem = null;
    for (const s of this.gear.slots) {
      if (!s) continue;
      const w = ITEM[s.id] && ITEM[s.id].wear; if (!w) continue;
      armor += w.armor || 0; warmth += w.warmth || 0; cool += w.cool || 0; speed += w.speed || 0; slots += w.slots || 0;
      if ((w.light || 0) > light) { light = w.light; lightItem = s.id; }
    }
    this.armor = armor; this.warmthGear = warmth; this.coolGear = cool; this.speedMul = 1 + speed;
    this.light = light ? { r: light, color: lightItem === 'headlamp' ? '#fff3d6' : lightItem === 'lantern' ? '#ffd08a' : '#ffb35c', k: 1, flicker: lightItem === 'torch' } : null;
    const want = BASE_SLOTS + slots;
    if (this.inv.size !== want) {
      const spill = this.inv.resize(want);
      if (spill.length && this.onSpill) this.onSpill(spill);
    }
  }

  // Start the "use" animation (tool swing etc.)
  swing(dur = 0.3) { this.useT = dur; this.useDur = dur; }

  update(game, dt) {
    super.update(game, dt);
    if (this.useT > 0) this.useT -= dt;
    if (this.moving) this.walkT += dt * (this.sprinting ? 1.5 : 1); else this.walkT = 0;
    for (const k in this.effects) { this.effects[k] -= dt; if (this.effects[k] <= 0) delete this.effects[k]; }
    if (this.light && this.light.flicker) this.light.k = 0.92 + Math.sin(this.age * 12) * 0.05 + Math.sin(this.age * 27) * 0.03;
  }

  animState() {
    if (this.sleeping) return ['sit', 0];
    if (this.flash > 0.05) return ['hurt', 0];
    if (this.useT > 0) return ['use', Math.min(2, Math.floor((1 - this.useT / (this.useDur || 0.3)) * 3))];
    if (this.sitting) return ['sit', 0];
    if (this.moving) return ['walk', Math.floor(this.walkT * 8) & 3];
    return ['idle', Math.floor(this.age * 2) & 1];
  }
  draw(r, ghost = false) {
    if (this.hidden || this.inVehicle) return;   // inVehicle: the rover draws instead
    if (!ghost) drawShadow(r, this.x, this.y);
    const [anim, frame] = this.animState();
    const key = humanKey(this.look, this.dir, anim, frame);
    const x = this.x * TILE, y = this.y * TILE - this.z;
    if (key) r.spr(key, x, y);
    else drawFallback(r, Math.round(x + r.ox), Math.round(y + r.oy), '#3a6fb0');
    if (!ghost && this.useT > 0 && this.held) this._drawHeld(r, x, y);
  }
  // Held tool/weapon icon swinging in front of the character during "use".
  _drawHeld(r, x, y) {
    const key = 'i:' + this.held.id;
    if (!S.has(key)) return;
    const t = 1 - this.useT / (this.useDur || 0.3);
    const ang = (-0.9 + t * 1.8);
    const d = this.dir;
    const dx = d === 0 ? 6 : d === 2 ? -6 : 3, dy = d === 3 ? -16 : d === 1 ? -6 : -10;
    const e = S.get(key), c = r.ctx;
    c.save();
    c.translate(Math.round(x + r.ox + dx), Math.round(y + r.oy + dy));
    c.rotate(d === 2 ? -ang : ang);
    if (d === 2) c.scale(-1, 1);
    c.drawImage(e.img, e.sx, e.sy, e.w, e.h, -4, -12, 12, 12);
    c.restore();
  }

  toJSON() {
    return {
      t: 'player', x: +this.x.toFixed(2), y: +this.y.toFixed(2), hp: Math.round(this.hp), name: this.name, look: this.look,
      stats: Object.fromEntries(Object.entries(this.stats).map(([k, v]) => [k, Math.round(v * 10) / 10])),
      inv: this.inv.toJSON(), gear: this.gear.toJSON(), hot: this.hot,
      spawnX: this.spawnX, spawnY: this.spawnY, bed: this.bed, effects: this.effects,
    };
  }
}

registerEntity('player', (o) => new Player(o));
export { DIR_NAMES };
