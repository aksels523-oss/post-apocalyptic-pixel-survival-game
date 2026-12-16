// Base entity. Positions are in tile units (x=3.5 is the centre of tile 3), feet at (x,y).
import { DIR_NAMES } from '../config.js';

export const dirFromVec = (dx, dy, cur = 1) => {
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return cur;
  return Math.abs(dx) > Math.abs(dy) * 1.05 ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3);
};

export class Entity {
  constructor(type, x, y) {
    this.id = 0; this.type = type; this.kind = 'entity';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.kx = 0; this.ky = 0;      // knockback velocity
    this.r = 0.3;                  // collision radius (tiles)
    this.dir = 1;                  // 0=E 1=S 2=W 3=N
    this.hp = 10; this.maxHp = 10; this.armor = 0;
    this.team = 'neutral';
    this.dead = false; this.removed = false;
    this.anim = 'idle'; this.animT = 0; this.frame = 0;
    this.flash = 0;                // hurt flash timer
    this.z = 0;                    // visual height offset (px)
    this.persistent = false;       // saved with its home chunk
    this.home = null;              // home chunk key (worldgen entities)
    this.solidToOthers = false;
    this.light = null;             // { r, color } light carried
    this.age = 0;
  }
  get dirName() { return DIR_NAMES[this.dir]; }
  sortY() { return this.y; }
  // Generic physics step for knockback.
  applyKnock(world, dt) {
    if (this.kx || this.ky) {
      world.moveEntity(this, this.kx * dt, this.ky * dt);
      const f = Math.exp(-dt * 9);
      this.kx *= f; this.ky *= f;
      if (Math.abs(this.kx) < 0.05) this.kx = 0;
      if (Math.abs(this.ky) < 0.05) this.ky = 0;
    }
  }
  update(game, dt) { this.age += dt; if (this.flash > 0) this.flash -= dt; }
  draw(r) { /* overridden */ }
  toJSON() { return { t: this.type, x: +this.x.toFixed(2), y: +this.y.toFixed(2), hp: Math.round(this.hp) }; }
}

// An item stack lying on the ground. Picked up by walking over it (with a short delay after dropping).
export class Drop extends Entity {
  constructor(x, y, id, n = 1, d = null) {
    super('drop', x, y);
    this.kind = 'drop';
    this.item = { id, n, ...(d ? { d } : {}) };
    this.r = 0.2; this.pickDelay = 0.6; this.bob = Math.random() * 6.28;
    this.vz = 0; this.z = 0; this.persistent = true;
    this.bag = null; // death backpack: array of slots
  }
  update(game, dt) {
    super.update(game, dt);
    if (this.pickDelay > 0) this.pickDelay -= dt;
    if (this.vx || this.vy) {
      game.world.moveEntity(this, this.vx * dt, this.vy * dt);
      const f = Math.exp(-dt * 6); this.vx *= f; this.vy *= f;
      if (Math.abs(this.vx) + Math.abs(this.vy) < 0.05) { this.vx = 0; this.vy = 0; }
    }
    if (this.vz || this.z > 0) { this.vz -= 60 * dt; this.z = Math.max(0, this.z + this.vz * dt); if (this.z === 0) this.vz = 0; }
    this.bob += dt * 3;
  }
  toJSON() { const o = { t: 'drop', x: +this.x.toFixed(2), y: +this.y.toFixed(2), it: this.item }; if (this.bag) o.bag = this.bag; return o; }
}
