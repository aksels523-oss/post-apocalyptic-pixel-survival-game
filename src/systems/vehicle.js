// The rover: park it from the hotbar, click it to open (drive, fuel, trunk, pack up), drive with the
// normal movement keys or click-to-walk (much faster), click yourself to get out. Burns coal, wood or
// fuel cells, and is loud: ghouls hear it.
import { registerSystem } from '../game/game.js';
import { registerEntity } from '../entities/registry.js';
import { Entity } from '../entities/entity.js';
import { Inventory } from '../game/inventory.js';
import { ITEM, isFuel } from '../data/items.js';
import { h, button } from '../ui/ui.js';
import { watch, quickMoveFactory, fuelRow } from '../ui/panels.js';

const DIRN = ['right', 'down', 'left', 'up'];
const FAST = 2.6;          // speed multiplier while driving with fuel
const FUEL_PER_TILE = 0.25;

export class Rover extends Entity {
  constructor(o = {}) {
    super('rover', o.x ?? 0, o.y ?? 0);
    this.kind = 'vehicle'; this.team = 'neutral'; this.r = 0.45; this.invulnerable = true;
    this.maxHp = this.hp = 400; this.dir = o.dir ?? 0; this.paint = o.paint || 0;
    this.trunk = new Inventory(24); if (o.trunk) this.trunk.load(o.trunk);
    this.fuel = new Inventory(2, { filter: (id) => isFuel(id) }); if (o.fu) this.fuel.load(o.fu);
    this.burn = o.burn || 0; this.persistent = true; this.global = true; this.alwaysActive = true;
    this.driving = false; this.moveT = 0; this.wheel = 0;
  }
  hasFuel() { return this.burn > 0 || !this.fuel.isEmpty(); }
  useFuel(amount) {
    this.burn -= amount;
    while (this.burn <= 0) {
      const sl = this.fuel.slots.find(Boolean); if (!sl) { this.burn = 0; return false; }
      this.fuel.remove(sl.id, 1); this.burn += ITEM[sl.id].fuel || 10;
    }
    return true;
  }
  draw(r) {
    const c = r.ctx, x = Math.round(this.x * 16 + r.ox), y = Math.round(this.y * 16 + r.oy);
    c.fillStyle = 'rgba(20,12,24,0.32)'; c.beginPath(); c.ellipse(x, y - 1, this.dir & 1 ? 9 : 13, 3, 0, 0, Math.PI * 2); c.fill();
    r.spr(`v:rover:${DIRN[this.dir]}:${this.wheel & 1}`, this.x * 16, this.y * 16, false, this.paint);
  }
  toJSON() { return { t: 'rover', x: +this.x.toFixed(2), y: +this.y.toFixed(2), dir: this.dir, paint: this.paint, burn: +this.burn.toFixed(1), trunk: this.trunk.toJSON(), fu: this.fuel.toJSON() }; }
}
registerEntity('rover', (o) => new Rover(o));

class Vehicles {
  constructor() { this.name = 'vehicles'; this.rovers = []; this.riding = null; }
  start(game, data) {
    this.g = game; this.rovers = []; this.riding = null;
    for (const o of (data && data.rovers) || []) { const v = new Rover(o); this.rovers.push(v); game.world.addEntity(v); }
    this._un = [
      game.events.on('sleepStart', () => this.getOut(true)),
      game.events.on('playerDied', () => this.getOut(true)),
    ];
    this._register(game);
  }
  stop() { for (const u of this._un || []) u(); this._un = null; this.riding = null; }
  save() { return { rovers: this.rovers.filter((v) => !v.removed).map((v) => v.toJSON()) }; }

  playerSpeedMul() { const v = this.riding; if (!v) return undefined; return v.hasFuel() ? FAST : 0.55; }
  getIn(v) {
    const g = this.g, p = g.player;
    if (this.riding || !v || v.removed) return;
    this.riding = v; v.driving = true; p.inVehicle = v;
    p.x = v.x; p.y = v.y; p.dir = v.dir; this._last = [p.x, p.y];
    v.light = { r: 4.5, color: '#ffe8b0' };
    g.sfxAt('engine_start', v.x, v.y);
    if (!v.hasFuel()) g.toast('The rover has no fuel: you can only push it. Put coal or fuel cells in it.', { kind: 'bad' });
    else g.toast('Driving. Click yourself to get out.', { time: 2.5 });
  }
  getOut(quiet = false) {
    const g = this.g, v = this.riding; if (!v) return;
    const p = g.player, w = g.world;
    this.riding = null; v.driving = false; v.light = null; p.inVehicle = null;
    // step out beside the rover, wherever there is room
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) {
      if (!w.collides(v.x + dx * 0.9, v.y + dy * 0.9, p.r, p)) { p.x = v.x + dx * 0.9; p.y = v.y + dy * 0.9; break; }
    }
    if (!quiet) g.sfx('door_close', { vol: 0.5 });
  }
  update(game, dt) {
    this.rovers = this.rovers.filter((v) => !v.removed);
    const v = this.riding; if (!v) return;
    const p = game.player;
    if (p.dead || v.removed) { this.getOut(true); return; }
    const [lx, ly] = this._last || [p.x, p.y], moved = Math.hypot(p.x - lx, p.y - ly);
    this._last = [p.x, p.y];
    v.x = p.x; v.y = p.y; v.dir = p.dir;
    if (moved > 0.001) {
      v.moveT += moved; v.wheel = Math.floor(v.moveT * 3);
      if (v.hasFuel() && !v.useFuel(moved * FUEL_PER_TILE)) game.toast('The rover is out of fuel.', { kind: 'bad' });
      if ((this._nt = (this._nt || 0) - dt) <= 0) { this._nt = 2; game.noise(v.x, v.y, 3); }
    }
  }

  _register(game) {
    const self = this;
    game.actions.register({
      id: 'roverOut', prio: 99,
      test(g, t) { if (!self.riding || t.dist > 1.4) return null; return { label: 'Get out of the rover', icon: 'i:rover', reach: 99, kind: 'self' }; },
      run() { self.getOut(); return false; },
    });
    game.actions.register({
      id: 'rover', prio: 89,
      test(g, t) { const e = t.ent; if (!e || e.kind !== 'vehicle' || e.removed || self.riding) return null; return { label: 'Rover: drive, fuel, trunk', icon: 'i:rover', reach: 2.6, kind: 'interact', entity: true }; },
      run(g, t) { g.ui.open(self.panel(t.ent)); return false; },
    });
    game.actions.register({
      id: 'roverPark', prio: 80,
      test(g, t) {
        const s = t.slot; if (!s || s.id !== 'rover' || self.riding) return null;
        const w = g.world;
        if (t.struct || t.block || w.isWater(t.x, t.y) || w.collides(t.x + 0.5, t.y + 0.5, 0.45, null)) return { label: 'No room to park here', icon: 'i:rover', reach: 4, disabled: true };
        return { label: 'Park the rover here', icon: 'i:rover', reach: 4, kind: 'interact' };
      },
      run(g, t) {
        const p = g.player; if (!p.inv.take('rover')) return false;
        const v = new Rover({ x: t.x + 0.5, y: t.y + 0.5, dir: p.dir });
        g.world.addEntity(v); self.rovers.push(v);
        g.sfxAt('place', v.x, v.y);
        return false;
      },
    });
  }
  panel(v) {
    const g = this.g, ui = g.ui, p = g.player, self = this;
    const panel = {
      id: 'rover', title: 'Rover', icon: 'i:rover', wide: true,
      build() {
        const fuelTxt = v.hasFuel() ? `Fuel: about ${Math.round((v.burn + v.fuel.slots.reduce((a, s) => a + (s ? (ITEM[s.id].fuel || 0) * s.n : 0), 0)) / FUEL_PER_TILE)} tiles of driving` : 'No fuel. Coal, wood or fuel cells.';
        return h('div', { class: 'col' },
          h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } },
            button('Drive', () => { ui.close('rover'); self.getIn(v); }, { cls: 'primary' }),
            button('Pack it up', () => {
              if (!v.trunk.isEmpty() || !v.fuel.isEmpty()) { g.toast('Empty the trunk and the fuel first.', { kind: 'bad' }); return; }
              v.removed = true; g.giveItem('rover', 1); ui.close('rover');
            }, { cls: 'small' }),
            h('span', { class: 'dim' }, fuelTxt)),
          h('h3', null, 'Fuel'), (fuel = fuelRow(g, v.fuel, { after: () => panel.refresh() })).el,
          h('h3', null, 'Trunk'), ui.grid(v.trunk, 0, v.trunk.size, { quickMove: quickMoveFactory(g) }, 12),
          h('div', { class: 'sep' }), h('h3', null, 'Your bag'), ui.grid(p.inv, 0, p.inv.size, { quickMove: quickMoveFactory(g, v.trunk) }, 10));
      },
    };
    let fuel = null;
    panel.update = () => { if (fuel) fuel.refresh(); };
    watch(ui, panel, [v.fuel, v.trunk, p.inv]);
    return panel;
  }
}

registerSystem(() => new Vehicles(), 15);
