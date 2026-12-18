// Player control. Keyboard moves; one click does the obvious thing for what is under the pointer
// (walking there first if it is out of reach); repeating jobs (chopping, mining) keep going on
// their own until done. Space attacks the nearest enemy (no aiming). E interacts with the nearest
// thing. F eats. G drops. Q/wheel/digits pick hotbar slots. Doors open as you walk into them.
import { makeTarget } from './actions.js';
import { findPath, walkCost } from '../world/path.js';
import { dirFromVec } from '../entities/entity.js';
import { ITEM } from '../data/items.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { TILE } from '../config.js';

const SPRINT_MUL = 1.55, SPRINT_COST = 16, STAMINA_REGEN = 22;

export class Controller {
  constructor(game) {
    this.game = game;
    this.path = null;        // [[x,y]...] walking route (click-to-walk)
    this.goal = null;        // { h, info, t } action to start on arrival
    this.task = null;        // running action { h, info, t, cd }
    this.hover = null;       // { t, res }
    this.doors = new Map();  // "x,y" -> seconds since nobody was near (auto-opened doors)
    this.hoverTile = null;
    this.stuckT = 0;
  }
  reset() { this.path = null; this.goal = null; this.task = null; this.doors.clear(); }

  update(dt) {
    const g = this.game, inp = g.input, p = g.player, w = g.world;
    if (!p || p.dead) { inp.clicked = false; return; }
    if (p.sleeping) { this._closeDoors(dt); return; } // the survival system wakes you on any key or click
    const typing = inp.textFocused();
    // ---- hotbar & zoom
    for (let i = 1; i <= 10; i++) if (inp.hit('hot' + i)) this.selectHot(i - 1);
    if (inp.wheelSteps) this.selectHot((p.hot + inp.wheelSteps + 10) % 10);
    if (inp.hit('prev')) this.selectHot((p.hot + 9) % 10);
    if (inp.zoomDelta) g.camera.zoomBy(inp.zoomDelta);
    if (inp.hit('zoomIn')) g.camera.zoomBy(1);
    if (inp.hit('zoomOut')) g.camera.zoomBy(-1);
    if (inp.hit('rotate')) g.build.rotate(inp.held('sprint') ? -1 : 1);
    if (inp.hit('deconstruct')) g.build.toggleRemove();
    if (inp.hit('plan')) g.build.togglePlan();

    // ---- pointer -> hovered tile
    let tx = null, ty = null, px = 0, py = 0;
    if (inp.pointerIn && !g.ui.modal) {
      [px, py] = g.camera.screenToTile(inp.mx, inp.my);
      tx = Math.floor(px); ty = Math.floor(py);
    }
    this.hoverTile = tx === null ? null : [tx, ty];
    if (inp.hit('pipette') && tx !== null) g.build.pipette(tx, ty);

    // ---- movement
    let mx = 0, my = 0;
    if (!typing) {
      if (inp.held('left')) mx -= 1; if (inp.held('right')) mx += 1;
      if (inp.held('up')) my -= 1; if (inp.held('down')) my += 1;
    }
    if (mx || my) { this.path = null; this.goal = null; if (this.task && !this.task.info.whileMoving) this.task = null; if (p.sitting) p.sitting = null; }
    else if (this.path) [mx, my] = this._followPath(dt);
    const len = Math.hypot(mx, my);
    p.sprinting = false;
    if (len > 0) {
      mx /= len; my /= len;
      let sp = p.baseSpeed * p.speedMul * w.speedAt(Math.floor(p.x), Math.floor(p.y));
      const needsMul = g.ask('playerSpeedMul');
      if (needsMul !== undefined) sp *= needsMul;
      if (inp.held('sprint') && p.stats.stamina > 1 && !this.path) { sp *= SPRINT_MUL; p.sprinting = true; p.stats.stamina = Math.max(0, p.stats.stamina - SPRINT_COST * dt); }
      if (p.stats.stamina < 5 && !p.sprinting) sp *= 0.85;
      this._openDoorAhead(mx, my);
      const before = [p.x, p.y];
      w.moveEntity(p, mx * sp * dt, my * sp * dt);
      p.moving = Math.abs(p.x - before[0]) + Math.abs(p.y - before[1]) > 0.0005;
      p.dir = dirFromVec(mx, my, p.dir);
      if (p.moving) this._steps(dt, sp);
    } else p.moving = false;
    if (!p.sprinting) p.stats.stamina = Math.min(100, p.stats.stamina + STAMINA_REGEN * dt * (p.moving ? 0.5 : 1));
    this._closeDoors(dt);

    // ---- build mode takes the pointer
    let used = false;
    if (tx !== null && g.build.active()) used = g.build.pointer(tx, ty, inp);
    else g.build.hoverT = null;

    // ---- hover hint + click (walking can arrive and open a window earlier in this same update)
    if (!used && tx !== null && !g.ui.modal) {
      const ent = this._entityAt(px, py);
      const t = makeTarget(g, tx, ty, px, py, ent);
      t.shift = inp.held('sprint');
      const res = g.actions.resolve(t);
      this.hover = { t, res };
      this._hint(res, t);
      if (inp.clicked) this.click(t, res);
    } else {
      this.hover = null;
      if (!used) g.ui.setHint(null);
      else this._buildHint();
    }
    // ---- keys
    if (!typing && !g.ui.modal) {
      if (inp.hit('interact')) this.interactNearest();
      if (inp.held('attack')) this.attackNearest();
      if (inp.hit('eat')) g.eatBest();
      if (inp.hit('drop')) this.dropHeld(inp.held('sprint'));
    }
    // ---- running task
    this._runTask(dt);
    g.canvas.classList.toggle('act', !!(this.hover && this.hover.res && !this.hover.res.info.disabled));
  }

  selectHot(i) { const p = this.game.player; if (p.hot !== i) { p.hot = i; this.game.build.cursor = null; this.game.events.emit('hotbar', i); } }

  _hint(res, t) {
    const ui = this.game.ui;
    if (!res) { ui.setHint(null); return; }
    const i = res.info;
    let html = i.icon ? `<img class="icon" width="16" height="16" src="${this.game.iconUrl(i.icon)}">` : '';
    // the label and its note share a line when they fit; a long label gets the note on the line below
    let note = '';
    if (i.disabled) note = `<span class="bad">${i.disabled}</span>`;
    else if (t.dist > (i.reach || 2.2) + (t.ent ? 0.5 : 0) && i.kind !== 'self') note = '<span class="dim">(walks there)</span>';
    html += `<span class="hint-text"><span>${i.label || ''}</span>${note}</span>`;
    ui.setHint(html);
  }
  _buildHint() {
    const b = this.game.build.hoverT;
    if (b && !b.ok && b.reason) this.game.ui.setHint(`<span class="bad">${b.reason}</span>`);
    else if (b && b.remove && b.ok) this.game.ui.setHint(`<span>${b.reason}</span>`);
    else this.game.ui.setHint(null);
  }

  // Entity whose body is under the pointer (tile coords)
  _entityAt(px, py) {
    const w = this.game.world, p = this.game.player;
    let best = null, bd = 0.75;
    for (const e of w.near(px, py + 0.5, 1.6)) {
      if (e === p || e.removed || e.hidden) continue;
      const d = Math.hypot(e.x - px, (e.y - (e.kind === 'drop' ? 0.2 : 0.55)) - py);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  click(t, res) {
    const g = this.game;
    this.task = null; this.goal = null; this.path = null;
    if (!res) { this.walkTo(t.x, t.y, 0); return; }
    if (res.info.disabled) { g.toast(res.info.disabled, { kind: 'bad' }); g.sfx('ui_deny'); return; }
    const reach = res.info.reach ?? 2.2;
    const dist = t.ent ? Math.hypot(t.ent.x - g.player.x, t.ent.y - g.player.y) : t.dist;
    if (dist <= reach || res.info.kind === 'self') this.startTask(res, t);
    else {
      this.goal = { ...res, t };
      const gx = t.ent ? Math.floor(t.ent.x) : t.x, gy = t.ent ? Math.floor(t.ent.y) : t.y;
      if (!this.walkTo(gx, gy, Math.max(0.6, reach - 0.6))) { this.goal = null; g.toast("Can't find a way there"); }
    }
  }
  startTask(res, t) {
    this.task = { h: res.h, info: res.info, t, cd: 0 };
    this._runTask(0);
  }
  _runTask(dt) {
    const g = this.game, k = this.task;
    if (!k) return;
    k.cd -= dt;
    if (k.cd > 0) return;
    // re-validate (the tree may be gone, the enemy dead)
    const t = k.t;
    if (k.started) {
      const fresh = makeTarget(g, t.x, t.y, t.px, t.py, t.ent && !t.ent.removed && !t.ent.dead ? t.ent : null);
      if (t.ent && !fresh.ent) { this.task = null; return; }
      const info = k.h.test(g, fresh);
      if (!info || info.disabled) { this.task = null; return; }
      k.t = fresh; k.info = info;
      const reach = (info.reach ?? 2.2) + 0.4;
      const dist = fresh.ent ? Math.hypot(fresh.ent.x - g.player.x, fresh.ent.y - g.player.y) : fresh.dist;
      if (dist > reach && info.kind !== 'self') {
        if (fresh.ent && info.repeat) { this.goal = { h: k.h, info, t: fresh }; this.task = null; this.walkTo(Math.floor(fresh.ent.x), Math.floor(fresh.ent.y), Math.max(0.6, (info.reach ?? 2.2) - 0.6)); }
        else this.task = null;
        return;
      }
    }
    k.started = true;
    const tt = k.t;
    const fx = tt.ent ? tt.ent.x : tt.x + 0.5, fy = tt.ent ? tt.ent.y : tt.y + 0.5;
    const p = g.player, dx = fx - p.x, dy = fy - p.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.05) p.dir = dirFromVec(dx, dy, p.dir);
    let again = false;
    try { again = !!k.h.run(g, tt, k.info); } catch (e) { console.error('[action] run', k.h.id, e); }
    if (again && k.info.repeat) k.cd = k.info.cd ?? 0.45;
    else this.task = null;
  }

  // ---- walking
  walkTo(x, y, near = 0) {
    const g = this.game, p = g.player;
    const path = findPath(p.x, p.y, x, y, walkCost(g.world, p), { radius: 48, maxNodes: 5000, near, partial: near === 0 });
    if (!path) return false;
    this.path = path.length ? path : null;
    this.stuckT = 0;
    if (!this.path) this._arrive();
    return true;
  }
  _followPath(dt) {
    const p = this.game.player;
    if (!this.path || !this.path.length) { this.path = null; this._arrive(); return [0, 0]; }
    const [nx, ny] = this.path[0];
    const tx = nx + 0.5, ty = ny + 0.5;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 0.18 || (this.path.length > 1 && d < 0.45)) {
      this.path.shift();
      if (!this.path.length) { this.path = null; this._arrive(); return [0, 0]; }
      return this._followPath(dt);
    }
    if (p.bumped) { this.stuckT += dt; if (this.stuckT > 1.2) { this.path = null; this.goal = null; return [0, 0]; } } else this.stuckT = 0;
    return [dx / d, dy / d];
  }
  _arrive() {
    const g = this.game;
    if (!this.goal) return;
    const gl = this.goal; this.goal = null;
    this.startTask({ h: gl.h, info: gl.info }, gl.t);
  }

  // ---- doors
  _openDoorAhead(mx, my) {
    const p = this.game.player;
    this.openDoor(Math.floor(p.x + mx * 0.62), Math.floor(p.y + my * 0.62));
  }
  // Opens a closed door at (x,y), which closes again once nobody is in it (settlers use this too).
  openDoor(x, y) {
    const g = this.game, w = g.world;
    if (!w.isDoor(x, y) || w.doorOpen(x, y)) return false;
    w.set('bdata', x, y, w.bdata(x, y) | 128); w.chunkOf(x, y).rev++;
    this.doors.set(x + ',' + y, 0);
    g.sfxAt('door_open', x + 0.5, y + 0.5);
    return true;
  }
  _closeDoors(dt) {
    if (!this.doors.size) return;
    const g = this.game, w = g.world;
    for (const [k, t] of this.doors) {
      const [x, y] = k.split(',').map(Number);
      const d = BLOCK_BY_ID[w.block(x, y)];
      if (!d || !d.door || !w.doorOpen(x, y)) { this.doors.delete(k); continue; }
      const busy = w.near(x + 0.5, y + 0.5, 1.5, (e) => !e.removed && (e.team === 'player' || e.team === 'ally')).length > 0;
      if (busy) { this.doors.set(k, 0); continue; }
      const nt = t + dt;
      if (nt > 0.6 && !w.near(x + 0.5, y + 0.5, 0.9, (e) => !e.removed && e.kind !== 'drop').length) {
        w.set('bdata', x, y, w.bdata(x, y) & ~128); w.chunkOf(x, y).rev++;
        this.doors.delete(k);
        g.sfxAt('door_close', x + 0.5, y + 0.5);
      } else this.doors.set(k, nt);
    }
  }
  _steps(dt, sp) {
    const p = this.game.player;
    this._stepT = (this._stepT || 0) + dt * sp;
    if (this._stepT > 1.15) {
      this._stepT = 0;
      const w = this.game.world, x = Math.floor(p.x), y = Math.floor(p.y);
      const gd = w.groundDef(x, y);
      const name = w.isWater(x, y) ? 'step_water' : w.floor(x, y) || (gd && (gd.hard || gd.key === 'gravel')) ? 'step_hard' : gd && gd.key === 'snow' ? 'step_snow' : 'step_grass';
      this.game.sfx(name, { vol: 0.35 });
      if (w.isWater(x, y)) this.game.fx.splash(p.x, p.y);
    }
  }

  // ---- keyboard actions
  interactNearest() {
    const g = this.game, p = g.player, w = g.world;
    let best = null, bd = Infinity;
    const fdx = [1, 0, -1, 0][p.dir], fdy = [0, 1, 0, -1][p.dir];
    const consider = (t) => {
      const res = g.actions.resolve(t, (h) => h.id !== 'attack' && h.id !== 'gather' && h.id !== 'mineBlock' && h.id !== 'eatHeld');
      if (!res || res.info.disabled) return;
      const ex = t.ent ? t.ent.x : t.x + 0.5, ey = t.ent ? t.ent.y : t.y + 0.5;
      const dx = ex - p.x, dy = ey - p.y, d = Math.hypot(dx, dy);
      if (d > (res.info.reach ?? 2.2) + 0.2) return;
      const score = d - (dx * fdx + dy * fdy) * 0.35;
      if (score < bd) { bd = score; best = { res, t }; }
    };
    for (const e of w.near(p.x, p.y, 2.6)) if (e !== p && !e.removed) consider(makeTarget(g, Math.floor(e.x), Math.floor(e.y), e.x, e.y - 0.5, e));
    for (let y = Math.floor(p.y) - 2; y <= Math.floor(p.y) + 2; y++) for (let x = Math.floor(p.x) - 2; x <= Math.floor(p.x) + 2; x++) consider(makeTarget(g, x, y));
    if (best) { best.t.viaKey = true; this.startTask(best.res, best.t); }
    else g.toast('Nothing to use nearby', { time: 1.4 });
  }
  attackNearest() {
    const g = this.game, p = g.player;
    if (this.task && this.task.h.id === 'attack') return;
    const target = g.world.nearest(p.x, p.y, 7, (e) => !e.dead && !e.removed && (e.team === 'hostile' || e.team === 'raider' || (e.team === 'wild' && e.aggro)));
    const h = g.actions.list.find((x) => x.id === 'attack');
    if (target && h) {
      const t = makeTarget(g, Math.floor(target.x), Math.floor(target.y), target.x, target.y - 0.5, target);
      const info = h.test(g, t);
      if (info) { if (Math.hypot(target.x - p.x, target.y - p.y) <= info.reach) this.startTask({ h, info }, t); else { this.goal = { h, info, t }; this.walkTo(Math.floor(target.x), Math.floor(target.y), Math.max(0.6, info.reach - 0.6)); } return; }
    }
    if (!this._swingCd || g.world.t > this._swingCd) { this._swingCd = g.world.t + 0.4; p.swing(0.25); g.sfx('swing', { vol: 0.5 }); }
  }
  dropHeld(all) {
    const g = this.game, p = g.player, s = p.held;
    if (!s) return;
    const n = all ? s.n : 1;
    const d = s.d;
    p.inv.removeAt(p.hot, n);
    const fx = [0.9, 0, -0.9, 0][p.dir], fy = [0, 0.9, 0, -0.9][p.dir];
    const drop = g.spawnDrop(p.x + fx * 0.5, p.y + fy * 0.5, s.id, n, d, { noScatter: true, pickDelay: 1.5 });
    if (drop) { drop.vx = fx * 3; drop.vy = fy * 3; drop.vz = 8; }
    g.sfx('swing', { vol: 0.4 });
  }
}
export { ITEM, TILE };
