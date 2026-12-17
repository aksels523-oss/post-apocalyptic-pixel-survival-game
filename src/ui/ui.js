// DOM UI framework: element builder, pixel icons, panels (modal windows), inventory slot widgets
// with a held "hand" stack, tooltips, toasts and the hover hint. Trackpad-first: every action is a
// plain click; Shift+click quick-moves, Alt+click splits; keys for everything common.
import { S } from '../art/core.js';
import { ITEM } from '../data/items.js';
import { stackOf } from '../game/inventory.js';

// ------------------------------------------------------------------ helpers
export function h(tag, attrs = null, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
export function icon(key, scale = 2, cls = 'icon', paint = 0) {
  const img = h('img', { class: cls, alt: '', draggable: 'false' });
  if (key && S.has(key)) {
    const e = S.get(key);
    img.src = S.icon(key, paint, 1);
    img.width = e.w * scale; img.height = e.h * scale;
  } else { img.width = 16 * scale; img.height = 16 * scale; img.style.visibility = 'hidden'; }
  return img;
}
export const itemName = (id) => (ITEM[id] ? ITEM[id].name : id);
// Escape text for the few places that build HTML strings (toasts): names typed by players or read from save files.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function itemIconKey(id) {
  if (S.has('i:' + id)) return 'i:' + id;
  return null;
}
export const fmtTime = (hour) => { const h = Math.floor(hour), m = Math.floor((hour - h) * 60 / 10) * 10; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
export function button(label, onClick, opts = {}) {
  return h('button', { class: 'btn' + (opts.cls ? ' ' + opts.cls : ''), title: opts.title, disabled: opts.disabled, onclick: (e) => { e.stopPropagation(); onClick(e); } },
    opts.icon ? icon(opts.icon, 2) : null, label ? h('span', null, label) : null, opts.key ? h('kbd', null, opts.key) : null);
}

// Item description lines for tooltips.
export function itemTooltip(slot, extra = '') {
  const d = ITEM[slot.id]; if (!d) return slot.id;
  const lines = [`<b>${d.name}</b>`];
  if (d.tool) lines.push(`<span class="dim">${d.tool.type === 'multi' ? 'Multi-tool' : 'Tool'} · tier ${d.tool.tier} · power ${d.tool.power}</span>`);
  if (d.weapon) lines.push(`<span class="dim">Damage ${d.weapon.dmg} · range ${d.weapon.range}${d.weapon.ammo ? ' · ammo: ' + itemName(d.weapon.ammo) : ''}</span>`);
  if (d.wear) { const w = d.wear, p = []; if (w.armor) p.push(`armour ${w.armor}`); if (w.warmth) p.push(`warmth +${w.warmth}`); if (w.cool) p.push(`cooling +${w.cool}`); if (w.slots) p.push(`+${w.slots} bag slots`); if (w.light) p.push(`light ${w.light}`); if (w.speed) p.push(`speed ${w.speed > 0 ? '+' : ''}${Math.round(w.speed * 100)}%`); lines.push(`<span class="dim">Wear (${w.slot}) · ${p.join(' · ')}</span>`); }
  if (d.food) { const f = d.food, p = []; for (const k of ['hunger', 'thirst', 'energy', 'stamina', 'health']) if (f[k]) p.push(`${k} ${f[k] > 0 ? '+' : ''}${f[k]}`); if (p.length) lines.push(`<span class="good">${p.join(' · ')}</span>`); }
  if (d.fuel) lines.push(`<span class="dim">Fuel: burns ${d.fuel}s</span>`);
  if (d.desc) lines.push(`<span class="desc">${d.desc}</span>`);
  if (extra) lines.push(extra);
  return lines.join('<br>');
}

// ------------------------------------------------------------------ UI manager
export class UI {
  constructor(root, game) {
    this.root = root; this.game = game;
    this.layer = h('div', { class: 'ui-layer' });
    this.panelLayer = h('div', { class: 'panel-layer' });
    this.toastBox = h('div', { class: 'toasts' });
    this.tip = h('div', { class: 'tooltip hidden' });
    this.hint = h('div', { class: 'hint hidden' });
    this.handEl = h('div', { class: 'hand hidden' });
    root.append(this.layer, this.panelLayer, this.toastBox, this.hint, this.handEl, this.tip);
    this.panels = [];            // open panels (top = last)
    this.hand = null;            // held stack {id,n,d}
    this.mouse = [0, 0];
    this.hud = null;
    this._tipFor = null;
    window.addEventListener('pointermove', (e) => { this.mouse = [e.clientX, e.clientY]; this._placeFloaters(); }, { passive: true });
    // clicking the dimmed backdrop closes the top panel
    this.panelLayer.addEventListener('pointerdown', (e) => { if (e.target === this.panelLayer) this.closeTop(); });
  }
  get modal() { return this.panels.length > 0; }
  top() { return this.panels[this.panels.length - 1] || null; }
  isOpen(id) { return this.panels.some((p) => p.id === id); }

  // panel: { id, title, icon?, build(panel) -> Element, update?(panel), onClose?(), wide?, pauses? (default true), cls? }
  open(panel) {
    if (this.isOpen(panel.id)) { this.close(panel.id); }
    panel.el = h('div', { class: 'panel' + (panel.wide ? ' wide' : '') + (panel.cls ? ' ' + panel.cls : '') });
    const head = h('div', { class: 'panel-head' },
      panel.icon ? icon(panel.icon, 2) : null, h('span', { class: 'panel-title' }, panel.title || ''),
      h('span', { class: 'grow' }), panel.headExtra || null,
      h('button', { class: 'btn icon-btn', title: 'Close (Esc)', onclick: () => this.close(panel.id) }, icon('ui:close', 2)));
    panel.body = h('div', { class: 'panel-body' });
    panel.el.append(head, panel.body);
    panel.refresh = () => { panel.body.replaceChildren(panel.build(panel)); };
    panel.refresh();
    this.panels.push(panel);
    this.panelLayer.append(panel.el);
    this.panelLayer.classList.add('active');
    if (panel.pauses !== false) this.game.setPaused('panel:' + panel.id, true);
    this.hideTip(); this.setHint(null);
    if (this.game.sfx) this.game.sfx('ui_open');
    return panel;
  }
  close(id) {
    const i = this.panels.findIndex((p) => p.id === id);
    if (i < 0) return;
    const [p] = this.panels.splice(i, 1);
    p.el.remove();
    if (p.onClose) { try { p.onClose(); } catch (e) { console.error(e); } }
    this.game.setPaused('panel:' + p.id, false);
    if (!this.panels.length) { this.panelLayer.classList.remove('active'); this.returnHand(); }
    this.hideTip();
    if (this.game.sfx) this.game.sfx('ui_close');
  }
  closeTop() { const t = this.top(); if (t) { this.close(t.id); return true; } return false; }
  closeAll() { while (this.panels.length) this.closeTop(); }
  toggle(id, factory) { if (this.isOpen(id)) { this.close(id); return null; } return this.open(factory()); }

  // called ~10x/second by main
  update() {
    for (const p of this.panels) if (p.update) { try { p.update(p); } catch (e) { console.error('[ui] panel update', p.id, e); } }
    if (this.hud) this.hud.update();
  }

  // ---------------------------------------------------------------- hand (held stack)
  setHand(s) {
    this.hand = s && s.n > 0 ? s : null;
    this.handEl.replaceChildren();
    if (this.hand) {
      this.handEl.append(icon(itemIconKey(this.hand.id), 2), this.hand.n > 1 ? h('span', { class: 'count' }, this.hand.n) : null);
      this.handEl.classList.remove('hidden');
    } else this.handEl.classList.add('hidden');
    this._placeFloaters();
  }
  returnHand() {
    if (!this.hand || !this.game.player) { this.setHand(null); return; }
    const left = this.game.player.inv.add(this.hand.id, this.hand.n, this.hand.d);
    if (left > 0) this.game.spawnDrop(this.game.player.x, this.game.player.y, this.hand.id, left, this.hand.d);
    this.setHand(null);
  }
  // Shared click behaviour for an inventory slot. ctx.quickMove(inv, i) handles shift-click.
  clickSlot(inv, i, e, ctx = {}) {
    const s = inv.slots[i];
    const hand = this.hand;
    const accept = ctx.accept || ((id) => inv.accepts(id));
    if (!hand) {
      if (!s) return;
      if (e.shiftKey && ctx.quickMove) { ctx.quickMove(inv, i); this.game.sfx('ui_click'); return; }
      if (e.altKey && s.n > 1) { const take = Math.ceil(s.n / 2); this.setHand({ ...s, n: take }); s.n -= take; inv.changed(); return; }
      this.setHand({ ...s }); inv.set(i, null); this.game.sfx('ui_click');
      return;
    }
    if (!accept(hand.id)) { this.game.sfx('ui_deny'); return; }
    if (!s) {
      const cap = inv.maxIn ? inv.maxIn(hand.id) : hand.n;   // a gear slot takes one torch, not the stack
      if ((e.altKey || hand.n > cap) && hand.n > 1) { const k = e.altKey ? 1 : cap; inv.set(i, { ...hand, n: k }); this.setHand({ ...hand, n: hand.n - k }); }
      else { inv.set(i, { ...hand }); this.setHand(null); }
      this.game.sfx('ui_click');
      return;
    }
    if (s.id === hand.id && !s.d && !hand.d) {
      const max = inv.maxIn ? inv.maxIn(s.id) : stackOf(s.id), room = max - s.n;
      if (room <= 0) { inv.set(i, { ...hand }); this.setHand({ ...s }); return; }
      const mv = e.altKey ? 1 : Math.min(room, hand.n);
      s.n += mv; inv.changed();
      this.setHand(hand.n - mv > 0 ? { ...hand, n: hand.n - mv } : null);
      this.game.sfx('ui_click');
      return;
    }
    inv.set(i, { ...hand }); this.setHand({ ...s }); this.game.sfx('ui_click');
  }
  // A slot element bound to inv[i]. Re-render with refreshSlot(el) when inv.rev changes.
  slot(inv, i, ctx = {}) {
    const el = h('div', { class: 'slot' + (ctx.cls ? ' ' + ctx.cls : '') });
    el._inv = inv; el._i = i; el._ctx = ctx;
    el.addEventListener('click', (e) => { e.stopPropagation(); if (ctx.onClick) ctx.onClick(inv, i, e); else this.clickSlot(inv, i, e, ctx); this.refreshSlots(); });
    el.addEventListener('pointerenter', () => { const s = inv.slots[i]; if (s) this.showTip(el, itemTooltip(s, ctx.tipExtra ? ctx.tipExtra(s) : '')); else if (ctx.emptyTip) this.showTip(el, ctx.emptyTip); });
    el.addEventListener('pointerleave', () => this.hideTip(el));
    this.renderSlot(el);
    return el;
  }
  renderSlot(el) {
    const s = el._inv.slots[el._i];
    const key = s ? s.id + ':' + s.n : '';
    if (el._key === key && el.childNodes.length) return;
    el._key = key;
    el.replaceChildren();
    if (s) {
      el.append(icon(itemIconKey(s.id), 2));
      if (s.n > 1) el.append(h('span', { class: 'count' }, s.n));
      el.classList.add('full');
    } else {
      el.classList.remove('full');
      if (el._ctx.placeholder) el.append(icon(el._ctx.placeholder, 2, 'icon ghosted'));
    }
    if (el._ctx.label) el.append(h('span', { class: 'slot-label' }, el._ctx.label));
  }
  refreshSlots(scope = document) { for (const el of scope.querySelectorAll('.slot')) if (el._inv) this.renderSlot(el); }
  // grid of slots for inv[from..to)
  grid(inv, from = 0, to = inv.size, ctx = {}, cols = 10) {
    const g = h('div', { class: 'grid', style: { gridTemplateColumns: `repeat(${cols}, var(--slot))` } });
    for (let i = from; i < to; i++) g.append(this.slot(inv, i, ctx));
    return g;
  }

  // ---------------------------------------------------------------- tooltip / hint / toasts
  showTip(anchor, html) { this._tipFor = anchor; this.tip.innerHTML = html; this.tip.classList.remove('hidden'); this._placeFloaters(); }
  hideTip(anchor = null) { if (anchor && this._tipFor !== anchor) return; this._tipFor = null; this.tip.classList.add('hidden'); }
  setHint(html) {
    if (this.modal) html = null;   // the world hint never shows over a window (one can open mid-frame, after the hover was read)
    if (html === this._hintHtml) return;
    this._hintHtml = html;
    if (!html) { this.hint.classList.add('hidden'); return; }
    this.hint.innerHTML = html; this.hint.classList.remove('hidden'); this._placeFloaters();
  }
  _placeFloaters() {
    const [x, y] = this.mouse;
    const W = window.innerWidth, H = window.innerHeight;
    if (this.hand) { this.handEl.style.transform = `translate(${x - 16}px, ${y - 16}px)`; }
    if (!this.tip.classList.contains('hidden')) {
      const r = this.tip.getBoundingClientRect();
      let tx = x + 16, ty = y + 14;
      if (tx + r.width > W - 4) tx = x - r.width - 12;
      if (ty + r.height > H - 4) ty = H - r.height - 4;
      this.tip.style.transform = `translate(${Math.max(4, tx)}px, ${Math.max(4, ty)}px)`;
    }
    if (!this.hint.classList.contains('hidden')) {
      const r = this.hint.getBoundingClientRect();
      let tx = x + 18, ty = y + 18;
      if (tx + r.width > W - 4) tx = x - r.width - 10;
      if (ty + r.height > H - 70) ty = y - r.height - 12;
      this.hint.style.transform = `translate(${tx}px, ${ty}px)`;
    }
  }
  toast(text, opts = {}) {
    const el = h('div', { class: 'toast ' + (opts.kind || '') }, opts.icon ? icon(opts.icon, 2) : null, h('span', { html: text }));
    this.toastBox.append(el);
    while (this.toastBox.children.length > 5) this.toastBox.firstChild.remove();
    setTimeout(() => el.classList.add('out'), (opts.time || 3.2) * 1000);
    setTimeout(() => el.remove(), (opts.time || 3.2) * 1000 + 400);
  }
  // Simple confirm dialog -> Promise<bool>
  confirm(title, text, yes = 'Yes', no = 'Cancel') {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; this.close('confirm'); resolve(v); };
      this.open({ id: 'confirm', title, cls: 'small', build: () => h('div', { class: 'col' }, h('p', null, text), h('div', { class: 'row end' }, button(no, () => finish(false)), button(yes, () => finish(true), { cls: 'primary' }))), onClose: () => { if (!done) { done = true; resolve(false); } } });
    });
  }
  prompt(title, label, value = '', maxLen = 40) {
    return new Promise((resolve) => {
      let done = false;
      const inp = h('input', { type: 'text', value, maxlength: maxLen, class: 'text' });
      const finish = (v) => { if (done) return; done = true; this.close('prompt'); resolve(v); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(inp.value.trim()); e.stopPropagation(); });
      this.open({ id: 'prompt', title, cls: 'small', build: () => h('div', { class: 'col' }, h('label', null, label), inp, h('div', { class: 'row end' }, button('Cancel', () => finish(null)), button('OK', () => finish(inp.value.trim()), { cls: 'primary' }))), onClose: () => { if (!done) { done = true; resolve(null); } } });
      setTimeout(() => inp.focus(), 30);
    });
  }
}
