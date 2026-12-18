// Building: place structures, walls (blocks) and floors anywhere you like (freeform), drag to place
// lines (belts auto-rotate along the drag), rotate with R, remove with X (full refund), copy with Z.
// Placing an item you don't have crafts it from materials automatically (if a station for it has
// been built). Paint brush recolours paintable things. Plan mode (P): place plans instead, which
// the outpost's builders build from the crates (People.plans; Build.buildPlan puts one up).
import { STRUCT, footprint } from '../data/structures.js';
import { B, BLOCK_BY_ID } from '../data/blocks.js';
import { F, FLOOR_BY_ID } from '../data/floors.js';
import { ITEM } from '../data/items.js';
import { OBJ_BY_ID } from '../data/objects.js';
import { S } from '../art/core.js';
import { TILE } from '../config.js';
import { h, icon } from '../ui/ui.js';
import { handRecipesFor } from './crafting.js';

const REACH = 7.5;
export function placeInfo(id) {
  const d = ITEM[id];
  if (!d || !d.place) return null;
  const p = d.place;
  if (p.kind === 'structure' && STRUCT[p.key]) return { kind: 'structure', key: p.key, def: STRUCT[p.key] };
  if (p.kind === 'block' && B[p.key]) return { kind: 'block', key: p.key, id: B[p.key], def: BLOCK_BY_ID[B[p.key]] };
  if (p.kind === 'floor' && F[p.key]) return { kind: 'floor', key: p.key, id: F[p.key], def: FLOOR_BY_ID[F[p.key]] };
  return null;
}

// The sprite to show a ghost of something about to be placed (or planned) with rotation rot.
export function ghostKey(info, rot) {
  if (info.kind === 'structure') return info.def.kind === 'belt' ? `s:${info.key}:${rot}:s:0` : `s:${info.key}:${info.def.rotates || info.def.rotatesFree ? rot : 0}:0`;
  if (info.kind === 'block') return info.def.door ? `b:${info.key}:h:closed` : `b:${info.key}:0:0`;
  if (info.kind === 'floor') return `f:${info.key}:0`;
  return null;
}

export class Build {
  constructor(game) {
    this.game = game;
    this.cursor = null;      // item id chosen in the build menu / pipette
    this.rot = 0;
    this.remove = false;     // deconstruct mode
    this.hoverT = null;      // {x,y,ok,reason,info}
    this.dragLast = null;    // last tile placed during a drag
    this.paint = 1;          // paint index for the brush
    this.planning = false;   // plan mode: clicks leave plans for builders
  }
  togglePlan() {
    const g = this.game;
    this.planning = !this.planning; this.remove = false;
    g.sfx('ui_click');
    g.toast(this.planning ? 'Plan mode: click to plan things for your builders (they build inside the outpost, from the crates). P again to stop.' : 'Plan mode off', { time: this.planning ? 4 : 1.6 });
  }
  // The item being placed (cursor, or a placeable held in the hotbar)
  current() {
    if (this.remove) return null;
    if (this.cursor) return this.cursor;
    const s = this.game.player.held;
    return s && placeInfo(s.id) ? s.id : null;
  }
  active() { return this.remove || !!this.current(); }
  select(id) { this.cursor = id; this.remove = false; this.dragLast = null; if (id) this.game.sfx('ui_click'); }
  cancel() { const had = this.cursor || this.remove || this.planning; this.cursor = null; this.remove = false; this.planning = false; this.dragLast = null; return !!had; }
  rotate(dir = 1) { this.rot = (this.rot + dir + 4) & 3; this.game.sfx('rotate'); }
  toggleRemove() { this.remove = !this.remove; this.cursor = null; this.game.sfx('ui_click'); }
  count(id) { return this.game.crafting.count(id); }   // the bag plus nearby storage
  canAfford(id) {
    const g = this.game;
    if (g.difficulty.freeBuild || this.count(id) > 0) return true;
    const cr = g.crafting, stations = cr.knownStations();
    const r = handRecipesFor(id).find((x) => cr.usable(x, stations));
    return !!(r && cr.plan(r, 1, stations).ok);
  }
  // origin tile for a footprint centred on the pointer tile
  origin(info, tx, ty, rot) {
    if (info.kind !== 'structure') return [tx, ty, 1, 1];
    const [w, h] = footprint(info.def, rot);
    return [tx - Math.floor((w - 1) / 2), ty - Math.floor((h - 1) / 2), w, h];
  }
  // plan: a plan for builders (no reach or materials needed, but not on top of another plan)
  check(id, tx, ty, rot = this.rot, plan = this.planning) {
    const g = this.game, w = g.world, p = g.player, info = placeInfo(id);
    if (!info) return { ok: false, reason: 'Not placeable' };
    const [x, y, fw, fh] = this.origin(info, tx, ty, rot);
    const deny = g.ask('denyBuild', x, y, fw, fh);
    if (deny) return { ok: false, reason: deny, x, y, w: fw, h: fh, info };
    if (plan) {
      const P = g.sys.people;
      for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) if (P && P.planAt(x + i, y + j)) return { ok: false, reason: 'Already planned', x, y, w: fw, h: fh, info, same: true };
    } else {
      if (Math.hypot(x + fw / 2 - p.x, y + fh / 2 - p.y) > REACH + Math.max(fw, fh) / 2) return { ok: false, reason: 'Too far away', x, y, w: fw, h: fh, info };
      if (!this.canAfford(id)) return { ok: false, reason: 'Not enough materials', x, y, w: fw, h: fh, info, poor: true };
    }
    const standing = (cx, cy) => w.near(cx + 0.5, cy + 0.5, 1.2, (e) => !e.removed && e.kind !== 'drop' && e.r && Math.abs(e.x - (cx + 0.5)) < 0.5 + e.r && Math.abs(e.y - (cy + 0.5)) < 0.5 + e.r).length > 0;
    if (info.kind === 'structure') {
      const r = w.canPlace(info.key, x, y, rot, { clearSoft: true, entityCheck: standing });
      return { ...r, x, y, w: fw, h: fh, info };
    }
    if (info.kind === 'block') {
      if (w.block(x, y)) return { ok: false, reason: 'Already built here', x, y, w: 1, h: 1, info };
      const od = OBJ_BY_ID[w.obj(x, y)];
      if (od && (od.solid || od.crop)) return { ok: false, reason: 'Something is in the way', x, y, w: 1, h: 1, info };
      if (w.structAt(x, y)) return { ok: false, reason: 'A building is in the way', x, y, w: 1, h: 1, info };
      if (w.isWater(x, y)) return { ok: false, reason: 'Fill the water first (dirt)', x, y, w: 1, h: 1, info };
      if (!info.def.door && standing(x, y)) return { ok: false, reason: 'Someone is standing there', x, y, w: 1, h: 1, info };
      return { ok: true, x, y, w: 1, h: 1, info };
    }
    if (info.kind === 'floor') {
      if (w.isWater(x, y)) return { ok: false, reason: 'Fill the water first (dirt)', x, y, w: 1, h: 1, info };
      if (w.block(x, y)) return { ok: false, reason: 'A wall is in the way', x, y, w: 1, h: 1, info };
      if (w.floor(x, y) === info.id) return { ok: false, reason: 'Already this floor', x, y, w: 1, h: 1, info, same: true };
      return { ok: true, x, y, w: 1, h: 1, info };
    }
    return { ok: false, reason: '?' };
  }
  // Pay for one item: from the bag or nearby storage, else craft it from materials (which may come
  // from nearby storage too).
  _pay(id) {
    const g = this.game;
    if (g.difficulty.freeBuild) return true;
    if (g.crafting.takeFrom(id, 1) === 1) return true;
    return g.crafting.craftNow(id);
  }
  place(id, tx, ty, rot = this.rot, quiet = false) {
    const g = this.game, w = g.world;
    const c = this.check(id, tx, ty, rot);
    if (!c.ok) { if (!quiet) { g.toast(c.reason, { kind: 'bad' }); g.sfx('ui_deny'); } return null; }
    if (this.planning) {
      const P = g.sys.people; if (!P) return null;
      P.addPlan({ id, tx, ty, rot, x: c.x, y: c.y, w: c.w, h: c.h, paint: this.paint });
      g.sfxAt('ui_click', c.x + 0.5, c.y + 0.5);
      return { kind: 'plan', x: c.x, y: c.y };
    }
    if (!this._pay(id)) { if (!quiet) { g.toast('Not enough materials', { kind: 'bad' }); g.sfx('ui_deny'); } return null; }
    return this._put(c, id, rot, this.paint);
  }
  // A builder puts up a plan (already paid for). Returns what was made, or null when it no longer fits.
  buildPlan(pl) {
    const P = this.game.sys.people;
    P.removePlan(pl);                                   // (or it would block itself)
    const c = this.check(pl.id, pl.tx, pl.ty, pl.rot, true);
    if (!c.ok) { P.addPlan(pl); return null; }          // something is in the way: keep the plan
    return this._put(c, pl.id, pl.rot, pl.paint || 0, 'settler');
  }
  _put(c, id, rot, paint, by = 'player') {
    const g = this.game, w = g.world;
    const { info, x, y } = c;
    let made = null;
    if (info.kind === 'structure') {
      // clear soft objects (grass, flowers) under the footprint
      for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) { const od = OBJ_BY_ID[w.obj(x + i, y + j)]; if (od && !od.solid && !od.crop) w.setObj(x + i, y + j, 0); }
      made = w.addStructure(info.key, x, y, rot, { placedBy: by });
      if (info.def.station) g.knownStations.add(info.def.station);
      if (info.def.paint && paint > 1) made.paint = 0;
    } else if (info.kind === 'block') {
      const od = OBJ_BY_ID[w.obj(x, y)]; if (od) w.setObj(x, y, 0);
      w.setBlock(x, y, info.id, 0);
      made = { kind: 'block', x, y };
    } else if (info.kind === 'floor') {
      const old = w.floor(x, y);
      if (old && FLOOR_BY_ID[old]) g.giveItem(FLOOR_BY_ID[old].key, 1, null, { silent: true });
      const od = OBJ_BY_ID[w.obj(x, y)]; if (od && !od.solid && !od.crop) w.setObj(x, y, 0);
      w.setFloor(x, y, info.id, 0);
      made = { kind: 'floor', x, y };
    }
    g.stats.built++;
    g.sfxAt(info.kind === 'floor' ? 'place_soft' : 'place', x + 0.5, y + 0.5);
    g.fx.burst(x + c.w / 2, y + c.h / 2 + 0.3, '#c8b8a0', 5, { speed: 1.2, z: 1 });
    g.events.emit('built', info, x, y, made);
    return made;
  }
  // What X/hammer would remove at a tile: { kind, label, run() } or null
  removable(tx, ty) {
    const g = this.game, w = g.world;
    const deny = g.ask('denyRemove', tx, ty);
    if (deny) return { kind: 'deny', label: deny, deny: true, s: w.structAt(tx, ty) };
    const pl = g.sys.people && g.sys.people.planAt(tx, ty);
    if (pl) return { kind: 'plan', pl, s: pl, label: `Cancel the plan (${ITEM[pl.id] ? ITEM[pl.id].name : pl.id})` };
    const s = w.structAt(tx, ty);
    if (s) return { kind: 'structure', s, label: `Pick up ${s.def.name}` };
    const b = w.block(tx, ty);
    if (b && BLOCK_BY_ID[b] && BLOCK_BY_ID[b].built) return { kind: 'block', label: `Pick up ${BLOCK_BY_ID[b].name}`, id: b };
    const f = w.floor(tx, ty);
    if (f && FLOOR_BY_ID[f]) return { kind: 'floor', label: `Pick up ${FLOOR_BY_ID[f].name}`, id: f };
    return null;
  }
  removeAt(tx, ty) {
    const g = this.game, w = g.world, r = this.removable(tx, ty);
    if (!r || r.deny) return false;
    if (r.kind === 'plan') { g.sys.people.removePlan(r.pl); g.sfx('ui_click'); return true; }
    if (r.kind === 'structure') {
      const s = r.s;
      if (g.ask('beforeRemoveStruct', s) === false) return false;
      for (const inv of s.allInvs()) for (const sl of inv.slots) if (sl) g.giveItem(sl.id, sl.n, sl.d, { silent: true });
      w.removeStructure(s, { picked: true });
      const back = s.def.item || s.key;   // a torch stand gives back a torch
      if (ITEM[back]) g.giveItem(back, 1);
      g.fx.burst(s.cx, s.cy, '#c8b8a0', 8);
    } else if (r.kind === 'block') {
      const d = BLOCK_BY_ID[r.id];
      w.setBlock(tx, ty, 0);
      g.giveItem(d.key, 1);
      g.fx.burst(tx + 0.5, ty + 0.6, d.color || '#a08060', 8);
    } else if (r.kind === 'floor') {
      const d = FLOOR_BY_ID[r.id];
      w.setFloor(tx, ty, 0, 0);
      g.giveItem(d.key, 1);
    }
    g.sfxAt('pickup_build', tx + 0.5, ty + 0.5);
    g.events.emit('removed', r.kind, tx, ty);
    return true;
  }
  // Paint the thing at a tile with the current paint index.
  paintAt(tx, ty) {
    const g = this.game, w = g.world;
    const s = w.structAt(tx, ty);
    if (s && s.def.paint) { s.paint = this.paint; w.touchStruct(s); g.sfxAt('paint', tx + 0.5, ty + 0.5); return true; }
    const b = w.block(tx, ty);
    if (b && BLOCK_BY_ID[b] && BLOCK_BY_ID[b].paint) { w.set('bdata', tx, ty, (w.bdata(tx, ty) & ~31) | (this.paint & 31)); w.chunkOf(tx, ty).rev++; g.sfxAt('paint', tx + 0.5, ty + 0.5); return true; }
    const f = w.floor(tx, ty);
    if (f && FLOOR_BY_ID[f] && FLOOR_BY_ID[f].paint) { w.set('fpaint', tx, ty, this.paint); g.sfxAt('paint', tx + 0.5, ty + 0.5); return true; }
    return false;
  }
  pipette(tx, ty) {
    const w = this.game.world;
    const s = w.structAt(tx, ty);
    let id = null;
    if (s && ITEM[s.def.item || s.key]) { id = s.def.item || s.key; this.rot = s.rot; }
    else { const b = w.block(tx, ty); if (b && BLOCK_BY_ID[b] && BLOCK_BY_ID[b].built) id = BLOCK_BY_ID[b].key; else { const f = w.floor(tx, ty); if (f) id = FLOOR_BY_ID[f].key; } }
    if (id) { this.select(id); this.game.toast(`Copied: ${ITEM[id].name}`); }
    return !!id;
  }

  // ---- pointer handling (called by the controller) ----
  pointer(tx, ty, input) {
    const id = this.current();
    if (this.remove) {
      const r = this.removable(tx, ty);
      this.hoverT = { x: tx, y: ty, w: r && r.s ? r.s.w : 1, h: r && r.s ? r.s.h : 1, ox: r && r.s ? r.s.x : tx, oy: r && r.s ? r.s.y : ty, ok: !!r && !r.deny, reason: r ? r.label : 'Nothing to pick up', remove: true };
      if (input.clicked || (input.mouseDown && this.dragLast && (this.dragLast[0] !== tx || this.dragLast[1] !== ty))) {
        if (r && (r.kind === 'plan' || this.withinReach(tx, ty))) this.removeAt(tx, ty);
        this.dragLast = [tx, ty];
      }
      if (input.mouseReleased) this.dragLast = null;
      return true;
    }
    if (!id) { this.hoverT = null; return false; }
    const info = placeInfo(id);
    let rot = this.rot;
    // drag lines
    if (input.mouseDown && this.dragLast && (this.dragLast[0] !== tx || this.dragLast[1] !== ty)) {
      const [lx, ly] = this.dragLast;
      const dx = Math.sign(tx - lx), dy = Math.sign(ty - ly);
      // step one tile at a time towards the pointer (straight lines, no gaps)
      const nx = lx + (Math.abs(tx - lx) >= Math.abs(ty - ly) ? dx : 0), ny = ly + (Math.abs(tx - lx) >= Math.abs(ty - ly) ? 0 : dy);
      if (info.def && info.def.kind === 'belt') {
        const dir = nx > lx ? 0 : nx < lx ? 2 : ny > ly ? 1 : 3;
        this.rot = dir; rot = dir;
        const prev = this.game.world.structAt(lx, ly);
        if (prev && prev.def.kind === 'belt' && prev.rot !== dir) { this.game.world.removeStructure(prev, { replaced: true }); this.game.world.addStructure(prev.key, lx, ly, dir, { placedBy: 'player' }); }
      }
      if (info.kind !== 'structure' || (info.def.w === 1 && info.def.h === 1)) this.place(id, nx, ny, rot, true);
      this.dragLast = [nx, ny];
    }
    const c = this.check(id, tx, ty, rot);
    this.hoverT = { ...c, tx, ty, id, rot };
    if (input.clicked) {
      if (c.ok) { this.place(id, tx, ty, rot); this.dragLast = [tx, ty]; }
      else if (!c.same) { this.game.toast(c.reason, { kind: 'bad' }); this.game.sfx('ui_deny'); this.dragLast = [tx, ty]; }
      else this.dragLast = [tx, ty];
    }
    if (input.mouseReleased) this.dragLast = null;
    return true;
  }
  withinReach(tx, ty) { const p = this.game.player; return Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) <= REACH; }

  // ghost preview (drawn after lighting so it is visible at night)
  drawOverlay(r) {
    const t = this.hoverT;
    if (!t || t.x === undefined) return;
    const ctx = r.ctx;
    if (t.remove) {
      ctx.strokeStyle = t.ok ? '#ff6a5a' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(t.ox * TILE + r.ox + 0.5, t.oy * TILE + r.oy + 0.5, t.w * TILE - 1, t.h * TILE - 1);
      return;
    }
    const info = t.info;
    if (!info) return;
    if (this.game.sys.factory && this.game.sys.factory.drawPlacing) this.game.sys.factory.drawPlacing(r, t);   // power areas
    ctx.globalAlpha = t.ok ? 0.72 : 0.42;
    const key = ghostKey(info, t.rot);
    if (key && S.has(key)) S.draw(ctx, key, t.x * TILE + r.ox, t.y * TILE + r.oy);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = t.ok ? (this.planning ? '#48d8c8' : '#8fd06a') : '#ff6a5a';
    ctx.lineWidth = 1;
    ctx.strokeRect(t.x * TILE + r.ox + 0.5, t.y * TILE + r.oy + 0.5, t.w * TILE - 1, t.h * TILE - 1);
    // direction arrow for rotatable things
    if (info.kind === 'structure' && (info.def.rotates || info.def.kind === 'belt')) {
      const cx = (t.x + t.w / 2) * TILE + r.ox, cy = (t.y + t.h / 2) * TILE + r.oy;
      const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][t.rot];
      ctx.fillStyle = '#fff4dc';
      for (let k = 2; k < 7; k++) ctx.fillRect(Math.round(cx + d[0] * k - (d[1] ? 0 : 0)), Math.round(cy + d[1] * k), 1, 1);
      ctx.fillRect(Math.round(cx + d[0] * 6 - d[1]), Math.round(cy + d[1] * 6 - d[0]), 1, 1);
      ctx.fillRect(Math.round(cx + d[0] * 6 + d[1]), Math.round(cy + d[1] * 6 + d[0]), 1, 1);
    }
  }
  bannerInfo() {
    const id = this.current();
    if (this.remove) return { key: 'remove', parts: [icon('ui:deconstruct', 2), h('span', null, 'Pick-up mode: click what you built to take it back, or a plan to cancel it'), h('kbd', null, 'X'), h('span', { class: 'dim' }, 'exit')] };
    if (!id) return this.planning ? { key: 'plan-none', parts: [icon('ui:build', 2), h('span', null, 'Plan mode: pick something in the build menu (B)'), h('kbd', null, 'P'), h('span', { class: 'dim' }, 'stop planning')] } : null;
    if (this.planning) return { key: 'plan:' + id + ':' + this.rot, parts: [icon(S.has('i:' + id) ? 'i:' + id : null, 2), h('span', null, 'Planning ' + ITEM[id].name), h('span', { class: 'dim' }, 'builders build it from the crates'), h('kbd', null, 'P'), h('span', { class: 'dim' }, 'stop'), h('kbd', null, 'Esc'), h('span', { class: 'dim' }, 'done')] };
    const info = placeInfo(id);
    const n = this.count(id);
    const rotHint = info && info.kind === 'structure' && (info.def.rotates || info.def.rotatesFree);
    const key = `${id}:${n}:${rotHint ? this.rot : ''}`;
    return {
      key,
      parts: [icon(S.has('i:' + id) ? 'i:' + id : null, 2), h('span', null, ITEM[id].name), h('span', { class: 'dim' }, n > 0 ? `×${n}` : this.game.difficulty.freeBuild ? 'free' : 'crafts from materials'),
        rotHint ? h('span', null, h('kbd', null, 'R'), ' rotate') : null, h('span', null, h('kbd', null, 'Esc'), ' done')],
    };
  }
}
