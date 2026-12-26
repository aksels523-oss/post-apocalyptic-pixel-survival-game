// Heads-up display: needs, clock & weather, minimap, hotbar, build banner, crafting queue,
// save indicator and clickable menu buttons (everything is reachable without keys).
import { h, icon, itemIconKey, itemName, fmtTime } from './ui.js';
import { ITEM } from '../data/items.js';
import { GROUND_BY_ID } from '../data/ground.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { OBJ_BY_ID } from '../data/objects.js';
import { FLOOR_BY_ID } from '../data/floors.js';
import { CHUNK_SHIFT, CHUNK_MASK } from '../config.js';
import { HOTBAR } from '../entities/player.js';

const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const GROUND_RGB = GROUND_BY_ID.map((g) => (g ? hex(g.color) : [0, 0, 0]));
const BLOCK_RGB = BLOCK_BY_ID.map((b) => (b ? hex(b.color) : null));
const OBJ_RGB = OBJ_BY_ID.map((o) => (o && (o.solid || o.tall) ? hex(o.color) : null));
const FLOOR_RGB = FLOOR_BY_ID.map((f) => (f ? hex(f.color) : null));
const LIFE_TINT = [[-18, -8, -14], [-8, -2, -6], [0, 0, 0], [6, 14, 4]];

const STATS = [
  ['hp', 'ui:health', 'Health'], ['hunger', 'ui:hunger', 'Food'], ['thirst', 'ui:thirst', 'Water'],
  ['energy', 'ui:energy', 'Rest'], ['stamina', 'ui:stamina', 'Stamina'],
];

export class Hud {
  constructor(ui, game) {
    this.ui = ui; this.game = game;
    this.el = h('div', { class: 'hud' });
    // needs
    this.stats = {};
    const box = h('div', { class: 'hud-stats interactive' });
    for (const [k, ic, label] of STATS) {
      const fill = h('div', { class: 'fill ' + k });
      const row = h('div', { class: 'stat', title: label }, icon(ic, 1), h('div', { class: 'bar' }, fill));
      this.stats[k] = { row, fill, last: -1 };
      box.append(row);
    }
    this.temp = h('div', { class: 'hud-temp' });
    this.status = h('div', { class: 'status-fx' });
    box.append(this.temp, this.status);
    // top right
    this.mini = h('canvas', { class: 'minimap', width: 132, height: 132, title: 'Map (M)' });
    this.mini.addEventListener('click', () => game.openMenu && game.openMenu('map'));
    this.clockText = h('span');
    this.clockIcon = h('span');
    this.weatherIcon = h('span');
    const clock = h('div', { class: 'clock' }, this.clockIcon, this.clockText, this.weatherIcon);
    this.buttons = h('div', { class: 'hud-buttons interactive' });
    const btn = (ic, title, fn) => { const b = h('button', { class: 'btn icon-btn', title, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(ic, 2)); this.buttons.append(b); return b; };
    btn('ui:bag', 'Inventory (Tab or I)', () => game.openMenu('inventory'));
    btn('ui:build', 'Build (B)', () => game.openMenu('build'));
    btn('ui:craft', 'Craft (C)', () => game.openMenu('craft'));
    btn('ui:research', 'Research (T)', () => game.openMenu('research'));
    btn('ui:journal', 'Journal (J)', () => game.openMenu('journal'));
    btn('ui:person', 'Colony (K)', () => game.openMenu('colony'));
    btn('ui:map', 'Map (M)', () => game.openMenu('map'));
    this.muteBtn = btn('ui:sound_off', 'Sound on/off (N)', () => game.toggleMute());
    btn('ui:eye', 'Low brightness (L)', () => game.toggleDim());
    btn('ui:notes', 'Notes page (`)', () => game.panic());
    btn('ui:settings', 'Menu (Esc)', () => game.openMenu('pause'));
    const tr = h('div', { class: 'hud-topright' }, this.mini, clock, this.buttons);
    // hotbar
    this.hotbar = h('div', { class: 'hotbar interactive' });
    this.hotSlots = [];
    this.heldName = h('div', { class: 'hotbar-name' });
    // build banner & queue & saving
    this.banner = h('div', { class: 'banner hidden interactive' });
    this.queue = h('div', { class: 'queue interactive' });
    this.saving = h('div', { class: 'saving' }, icon('ui:save', 1), h('span', null, 'Saved'));
    this.pausedTag = h('div', { class: 'paused-tag hidden' }, 'Paused');
    this.el.append(box, tr, this.hotbar, this.heldName, this.banner, this.queue, this.saving, this.pausedTag);
    ui.layer.append(this.el);
    this._miniT = 0; this._hotRev = -1; this._hotSel = -1; this._invRef = null;
    this._nameT = 0;
  }

  buildHotbar() {
    const p = this.game.player;
    this.hotbar.replaceChildren();
    this.hotSlots = [];
    for (let i = 0; i < HOTBAR; i++) {
      const el = this.ui.slot(p.inv, i, { label: String((i + 1) % 10), onClick: () => { p.hot = i; this.game.events.emit('hotbar', i); this.update(true); } });
      this.hotSlots.push(el);
      this.hotbar.append(el);
    }
    this._invRef = p.inv;
  }
  savingState(state, info) {
    const t = this.saving.querySelector('span');
    if (state === 'saving') { t.textContent = 'Saving'; this.saving.classList.add('on'); }
    else if (state === 'saved') { t.textContent = 'Saved'; this.saving.classList.add('on'); clearTimeout(this._st); this._st = setTimeout(() => this.saving.classList.remove('on'), 1200); }
    else if (state === 'error') { t.textContent = info === 'quota_exceeded' ? 'Cloud save is full' : 'Save failed: will retry'; this.saving.classList.add('on'); }
  }

  update(force = false) {
    const g = this.game, p = g.player;
    if (!p || !g.world) return;
    this.pausedTag.classList.toggle('hidden', !(g.paused && g.pauseReasons.has('blur')));
    if (this._invRef !== p.inv) this.buildHotbar();
    // needs
    const vals = { hp: (p.hp / p.maxHp) * 100, hunger: p.stats.hunger, thirst: p.stats.thirst, energy: p.stats.energy, stamina: p.stats.stamina };
    const needsOn = g.difficulty.needs > 0;
    for (const [k] of STATS) {
      const s = this.stats[k], v = Math.max(0, Math.min(100, vals[k]));
      if (k !== 'hp' && k !== 'stamina') s.row.classList.toggle('hidden', !needsOn);
      if (Math.abs(v - s.last) > 0.4 || force) { s.fill.style.width = v + '%'; s.last = v; s.row.classList.toggle('low', v < 22); }
    }
    const wInfo = g.weatherInfo ? g.weatherInfo() : null;
    const temp = g.ask('playerTemperature');
    if (temp !== undefined) {
      const w = p.stats.warmth;
      this.temp.replaceChildren(icon(w < 30 ? 'ui:temp_cold' : w > 72 ? 'ui:temp_hot' : 'ui:temp_ok', 1), h('span', null, `${Math.round(temp)}°C`));
    } else this.temp.replaceChildren();
    // status effects
    const fx = Object.keys(p.effects || {});
    const fxKey = fx.join(',');
    if (fxKey !== this._fxKey) { this._fxKey = fxKey; this.status.replaceChildren(...fx.map((k) => h('span', { class: 'dim', title: k }, k.replace(/_/g, ' ')))); }
    // clock
    const w = g.world, hr = w.hour, night = w.isNight;
    const ck = `Day ${w.day} · ${fmtTime(hr)}`;
    if (ck !== this._ck) { this._ck = ck; this.clockText.textContent = ck; }
    const ic = night ? 'ui:moon' : 'ui:sun';
    if (ic !== this._cic) { this._cic = ic; this.clockIcon.replaceChildren(icon(ic, 1)); }
    const wic = wInfo && wInfo.icon ? wInfo.icon : '';
    if (wic !== this._wic) { this._wic = wic; this.weatherIcon.replaceChildren(wic ? icon(wic, 1) : ''); this.weatherIcon.title = wInfo ? wInfo.name : ''; }
    const muted = g.audio && g.audio.isMuted ? g.audio.isMuted() : true;
    if (muted !== this._muted) { this._muted = muted; this.muteBtn.replaceChildren(icon(muted ? 'ui:sound_off' : 'ui:sound_on', 2)); }
    // hotbar
    if (p.inv.rev !== this._hotRev || p.hot !== this._hotSel || force) {
      this._hotRev = p.inv.rev;
      if (p.hot !== this._hotSel) { this._nameT = 2.5; }
      this._hotSel = p.hot;
      for (let i = 0; i < this.hotSlots.length; i++) { this.ui.renderSlot(this.hotSlots[i]); this.hotSlots[i].classList.toggle('sel', i === p.hot); }
      const held = p.held;
      this.heldName.textContent = held ? itemName(held.id) + (held.n > 1 ? ` ×${held.n}` : '') : '';
    }
    this._nameT -= 0.1;
    this.heldName.style.opacity = this._nameT > 0 ? 1 : 0;
    // build banner
    const b = g.build && g.build.bannerInfo ? g.build.bannerInfo() : null;
    const bk = b ? b.key : '';
    if (bk !== this._bk) {
      this._bk = bk;
      // (replaceChildren writes a null part as the text "null": drop them)
      if (b) { this.banner.replaceChildren(...b.parts.filter(Boolean)); this.banner.classList.remove('hidden'); } else this.banner.classList.add('hidden');
    }
    // crafting queue
    const q = g.crafting ? g.crafting.queue : [];
    const qk = q.map((j) => j.r.id + ':' + j.count).join(',');
    if (qk !== this._qk) {
      this._qk = qk;
      this.queue.replaceChildren(...q.slice(0, 6).map((j, i) => {
        const el = h('div', { class: 'slot', title: `Crafting ${itemName(j.r.out)} (click to cancel)`, onclick: (e) => { e.stopPropagation(); g.crafting.cancel(i); } }, icon(itemIconKey(j.r.out), 2), j.count > 1 ? h('span', { class: 'count' }, j.count) : null);
        if (i === 0) { this._qprog = h('div', { class: 'prog' }); el.append(this._qprog); }
        return el;
      }));
    }
    if (q.length && this._qprog) this._qprog.style.width = Math.round(Math.min(1, q[0].t / q[0].time) * 100) + '%';
    // minimap
    this._miniT -= 0.1;
    if (this._miniT <= 0) { this._miniT = 0.5; this.drawMinimap(); }
  }

  drawMinimap(canvas = this.mini, R = 66, scale = 1) {
    const g = this.game, w = g.world, p = g.player;
    const ctx = canvas.getContext('2d');
    const size = R * 2;
    if (!this._img || this._img.width !== size) this._img = ctx.createImageData(size, size);
    const img = this._img, d = img.data;
    const px0 = Math.floor(p.x) - R, py0 = Math.floor(p.y) - R;
    for (let j = 0; j < size; j++) {
      const y = py0 + j;
      for (let i = 0; i < size; i++) {
        const x = px0 + i, o = (j * size + i) * 4;
        const c = w.peekChunk(x >> CHUNK_SHIFT, y >> CHUNK_SHIFT);
        if (!c) { d[o] = 18; d[o + 1] = 13; d[o + 2] = 20; d[o + 3] = 255; continue; }
        const k = ((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK);
        let rgb = BLOCK_RGB[c.block[k]] || FLOOR_RGB[c.floor[k]] || OBJ_RGB[c.obj[k]] || null;
        let r, gg, b;
        if (rgb) { [r, gg, b] = rgb; if (c.block[k]) { r *= 0.85; gg *= 0.85; b *= 0.85; } }
        else { const gr = GROUND_RGB[c.ground[k]]; const t = LIFE_TINT[c.life[k]] || LIFE_TINT[2]; r = gr[0] + t[0]; gg = gr[1] + t[1]; b = gr[2] + t[2]; }
        if (c.sid[k]) { r = 236; gg = 178; b = 92; }
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // entities
    for (const e of w.entities) {
      if (e.removed || e === p || e.kind === 'drop') continue;
      const ex = Math.floor(e.x) - px0, ey = Math.floor(e.y) - py0;
      if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue;
      ctx.fillStyle = e.team === 'hostile' || e.team === 'raider' ? '#ff4a3a' : e.team === 'ally' || e.team === 'player' ? '#7fe0ff' : '#e8d8a0';
      ctx.fillRect(ex, ey, 2, 2);
    }
    for (const poi of w.pois.values()) {
      if (!poi.found) continue;
      let ex = poi.x - px0, ey = poi.y - py0;
      if (poi.kind === 'town') {
        // towns: a bigger amber mark (hollow if you have only heard of it); off the map, at the edge toward it
        const out = ex < 3 || ey < 3 || ex >= size - 3 || ey >= size - 3;
        if (out) { const dx = ex - R, dy = ey - R, m = (R - 4) / Math.max(Math.abs(dx), Math.abs(dy)); ex = Math.round(R + dx * m); ey = Math.round(R + dy * m); }
        ctx.fillStyle = '#241a22'; ctx.fillRect(ex - 3, ey - 3, 7, 7);
        ctx.fillStyle = '#f0b45a'; ctx.fillRect(ex - 2, ey - 2, 5, 5);
        if (poi.rumour || out) { ctx.fillStyle = out ? '#8a5a24' : '#241a22'; ctx.fillRect(ex - 1, ey - 1, 3, 3); }
        continue;
      }
      if (ex < 1 || ey < 1 || ex >= size - 2 || ey >= size - 2) continue;
      ctx.fillStyle = poi.kind === 'raider' ? '#ff6a5a' : '#48d8c8'; ctx.fillRect(ex - 1, ey - 1, 3, 3);
    }
    ctx.fillStyle = '#241a22'; ctx.fillRect(R - 2, R - 2, 5, 5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(R - 1, R - 1, 3, 3);
  }
}
