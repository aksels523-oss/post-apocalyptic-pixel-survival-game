// Research: terminals turn data disks into research units (in parallel); finished research unlocks
// recipes (game.unlocks) and global effects. Also the research screen (T) and old blueprints.
import { registerSystem } from '../game/game.js';
import { RESEARCH, RESEARCH_BY } from '../data/research.js';
import { RECIPES, RECIPE } from '../data/recipes.js';
import { STRUCTURES } from '../data/structures.js';
import { ITEM } from '../data/items.js';
import { S } from '../art/core.js';
import { h, icon, button, itemName } from '../ui/ui.js';
import { watch, quickMoveFactory } from '../ui/panels.js';

const BACKUP = 0.3;          // unpowered terminals run on a salvaged backup cell

// "Make Circuit data at a workbench or fabricator: 1 Circuit + 1 Grabber arm"
const placeName = (a) => { const d = STRUCTURES.find((x) => x.station === a || (x.kind === 'machine' && x.group === a)); return d ? d.name.toLowerCase() : a; };
export function howToMake(id) {
  const r = RECIPE[id]; if (!r) return '';
  return `Make ${itemName(id)} at a ${r.at.filter((a) => a !== 'hand').map(placeName).join(' or ')}: ${Object.entries(r.inputs).map(([i, n]) => `${n} ${itemName(i)}`).join(' + ')}`;
}
const TIER_NAMES = ['', 'Tier 1 · Salvage', 'Tier 2 · Circuits', 'Tier 3 · Core tech', 'Tier 4 · Bloom'];

// what each research unlocks (item names), and an icon for it
const UNLOCKS = {}, ICON = {};
for (const r of RECIPES) if (r.unlock) {
  (UNLOCKS[r.unlock] = UNLOCKS[r.unlock] || []);
  if (!UNLOCKS[r.unlock].includes(r.out)) UNLOCKS[r.unlock].push(r.out);
  if (!ICON[r.unlock]) ICON[r.unlock] = r.out;
}

class Research {
  constructor() { this.name = 'research'; this.labs = new Set(); this.cur = null; this.done = {}; }
  start(game, data) {
    this.g = game; this.labs.clear();
    this.cur = (data && data.cur) || null; this.studied = (data && data.studied) || 0;
    this.done = (data && data.done) || {};
    for (const s of game.world.structs.values()) if (s.def.kind === 'lab' && !s.st.town) this.labs.add(s);
    this.register(game);   // replaces handlers by id
    const add = (s) => { if (s.def.kind === 'lab' && !s.st.town) this.labs.add(s); };
    this._un = [
      game.events.on('structAdded', add), game.events.on('structLoaded', add),
      game.events.on('structRemoved', (s) => this.labs.delete(s)),
      game.events.on('chunkUnloaded', () => { for (const s of this.labs) if (!game.world.structs.has(s.id)) this.labs.delete(s); }),
    ];
  }
  stop() { for (const u of this._un || []) u(); this._un = null; }
  save() { return { cur: this.cur, done: this.done, studied: this.studied || 0 }; }
  // A settler's study session at a terminal: a third of a unit of the current research, no disks needed.
  study(part = 1 / 3) {
    const n = this.cur ? RESEARCH_BY[this.cur] : null;
    if (!n || this.isDone(n.key)) return false;
    this.studied = (this.studied || 0) + part;
    while (this.studied >= 0.999 && this.cur && !this.isDone(this.cur)) { this.studied -= 1; this._unitDone(RESEARCH_BY[this.cur]); }
    return true;
  }

  isDone(key) { return this.g.unlocks.has(key); }
  available(n) { return !this.isDone(n.key) && n.req.every((k) => this.isDone(k)); }
  units(key) { return Math.min(RESEARCH_BY[key] ? RESEARCH_BY[key].units : 0, this.done[key] || 0); }
  inFlight(key) { let n = 0; for (const s of this.labs) if (s.st.unit === key) n++; return n; }
  choose(key) {
    const n = RESEARCH_BY[key];
    if (!n || !this.available(n)) return false;
    this.cur = key;
    this.g.events.emit('researchChosen', n);
    return true;
  }

  tick20(game, dt) {
    let n = this.cur ? RESEARCH_BY[this.cur] : null;
    if (n && this.isDone(n.key)) { this.cur = null; n = null; }
    for (const s of this.labs) {
      const st = s.st;
      if (!st.unit) {
        if (!n) { s.working = false; s.wantsPower = false; s._why = 'Choose what to research (T)'; continue; }
        if (this.units(n.key) + this.inFlight(n.key) >= n.units) { s.working = false; s.wantsPower = false; s._why = 'Finishing up at another terminal'; continue; }
        const missing = n.disks.filter((d) => s.ins.count(d) < 1);
        if (missing.length) { s.working = false; s.wantsPower = false; s._why = 'Needs ' + missing.map(itemName).join(', '); continue; }
        for (const d of n.disks) s.ins.remove(d, 1);
        st.unit = n.key; st.t = 0;
        game.world.touchStruct(s);
      }
      const un = RESEARCH_BY[st.unit];
      if (!un || this.isDone(un.key)) { st.unit = null; st.t = 0; continue; }
      s.wantsPower = true;
      const k = s.powered ? Math.max(BACKUP, s.power) : BACKUP;
      st.t = (st.t || 0) + dt * k;
      s.working = true;
      s._why = s.powered ? '' : 'No power: running on its backup cell (30% speed)';
      if (st.t >= un.time) { st.unit = null; st.t = 0; game.world.touchStruct(s); this._unitDone(un); }
    }
  }
  _unitDone(n) {
    this.done[n.key] = (this.done[n.key] || 0) + 1;
    if (this.done[n.key] >= n.units) this.complete(n);
  }
  complete(n) {
    const g = this.g;
    if (g.unlocks.has(n.key)) return;
    g.unlocks.add(n.key);
    this.done[n.key] = n.units;
    if (this.cur === n.key) this.cur = null;
    g.events.emit('researchDone', n);
    g.sfx('research_done');
    const what = (UNLOCKS[n.key] || []).slice(0, 4).map(itemName).join(', ');
    g.ui.toast(`<b>Research complete:</b> ${n.name}${what ? ' · ' + what : ''}`, { icon: ICON[n.key] && S.has('i:' + ICON[n.key]) ? 'i:' + ICON[n.key] : 'ui:research', kind: 'good' });
    // keep going on the next sensible thing when only one choice is obvious
    const next = RESEARCH.filter((x) => this.available(x));
    if (!this.cur && next.length && this.labs.size) g.ui.toast('Choose the next research with <kbd>T</kbd>', { icon: 'ui:research' });
  }

  // ---------------------------------------------------------------- old blueprints
  useBlueprint() {
    const g = this.g, p = g.player;
    const pool = RESEARCH.filter((x) => this.available(x));
    if (!pool.length) { g.ui.toast('You already know everything this blueprint could teach.'); return false; }
    if (!p.inv.take('blueprint')) return false;
    // prefer what you are researching now, else something from the lowest open tier
    const cur = this.cur && pool.find((x) => x.key === this.cur);
    const low = Math.min(...pool.map((x) => x.tier));
    const pick = cur || pool.filter((x) => x.tier === low)[Math.floor(Math.random() * pool.filter((x) => x.tier === low).length)];
    this.complete(pick);
    return true;
  }
  register(game) {
    const self = this;
    game.actions.register({
      id: 'blueprint', prio: 2,
      test(g, t) { const s = t.slot; if (!s || s.id !== 'blueprint' || t.dist > 1.3) return null; return { label: 'Study the old blueprint', icon: 'i:blueprint', reach: 99, kind: 'self' }; },
      run() { self.useBlueprint(); return false; },
    });
  }

  // ---------------------------------------------------------------- UI
  menuPanel(name) { if (name === 'research') return this.panel(); return undefined; }
  structAction(s) {
    if (s.def.kind !== 'lab') return undefined;
    const st = !s.working && s._why ? s._why.charAt(0).toLowerCase() + s._why.slice(1) : s.working ? (s.powered ? 'researching' : 'no power, 30% speed') : '';
    return { label: 'Open ' + s.def.name + (st ? ' · ' + st : ''), icon: 'ui:research', reach: 3 };
  }
  openStruct(s) { if (s.def.kind === 'lab') return this.labPanel(s); return undefined; }

  progressOf(key) {
    const n = RESEARCH_BY[key]; if (!n) return 0;
    let part = 0; for (const s of this.labs) if (s.st.unit === key) part += Math.min(1, (s.st.t || 0) / n.time);
    return Math.min(1, (this.units(key) + part) / n.units);
  }
  _cur() {
    const n = this.cur ? RESEARCH_BY[this.cur] : null;
    const box = h('div', { class: 'col', style: { gap: '4px' } });
    const fill = h('div', { style: { width: '0%' } });
    const line = h('div', { class: 'dim' });
    const upd = () => {
      const m = this.cur ? RESEARCH_BY[this.cur] : null;
      fill.style.width = (m ? Math.round(this.progressOf(m.key) * 100) : 0) + '%';
      const working = [...this.labs].filter((s) => s.working).length;
      line.textContent = !this.labs.size ? 'Build a research terminal at a workbench, then feed it data disks.'
        : m ? `${this.units(m.key)} / ${m.units} units · ${working} of ${this.labs.size} terminal${this.labs.size > 1 ? 's' : ''} working` : 'Pick something to research below.';
    };
    box.append(h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, icon(n && ICON[n.key] && S.has('i:' + ICON[n.key]) ? 'i:' + ICON[n.key] : 'ui:research', 2),
      h('b', null, n ? n.name : 'Nothing selected')), h('div', { class: 'bigbar' }, fill), line);
    upd();
    box.upd = upd;
    return box;
  }
  card(n, panel) {
    const done = this.isDone(n.key), avail = this.available(n), sel = this.cur === n.key;
    const ic = ICON[n.key] && S.has('i:' + ICON[n.key]) ? 'i:' + ICON[n.key] : 'ui:research';
    const disks = h('span', null, ...n.disks.map((d) => h('span', { class: 'cost', title: itemName(d) }, icon('i:' + d, 1))), h('span', { class: 'dim' }, `× ${n.units} · ${n.time}s each`));
    const what = (UNLOCKS[n.key] || []).slice(0, 6).map(itemName).join(', ');
    const status = done ? h('span', { class: 'good' }, 'Done') : avail ? h('span', null, this.units(n.key) ? `${this.units(n.key)}/${n.units}` : '') :
      h('span', { class: 'dim' }, 'Needs ' + n.req.filter((k) => !this.isDone(k)).map((k) => RESEARCH_BY[k].name).join(', '));
    const c = h('div', { class: 'card' + (sel ? ' sel' : '') + (!avail && !done ? ' off' : ''), title: n.desc },
      icon(ic, 2),
      h('div', { class: 'col grow', style: { gap: '1px' } },
        h('div', { class: 'row', style: { gap: '6px', alignItems: 'center' } }, h('b', null, n.name), h('span', { class: 'grow' }), status),
        h('div', { class: 'desc' }, n.desc),
        what ? h('div', { class: 'dim' }, 'Unlocks: ' + what) : null,
        done ? null : disks));
    if (avail) c.addEventListener('click', () => { if (this.choose(n.key)) { this.g.sfx('ui_click'); panel.refresh(); } });
    return c;
  }
  panel() {
    const g = this.g, self = this;
    let tier = Math.max(1, Math.min(4, ...RESEARCH.filter((x) => this.available(x)).map((x) => x.tier), 4));
    if (this.cur) tier = RESEARCH_BY[this.cur].tier;
    let cur = null;
    const panel = {
      id: 'research', title: 'Research', icon: 'ui:research', wide: true, cls: 'fit',
      build() {
        cur = self._cur();
        const tabs = h('div', { class: 'tabs' });
        for (let t = 1; t <= 4; t++) {
          const all = RESEARCH.filter((x) => x.tier === t), n = all.filter((x) => self.isDone(x.key)).length;
          const b = h('button', { class: 'tab' + (t === tier ? ' sel' : '') }, `${TIER_NAMES[t]} (${n}/${all.length})`);
          b.addEventListener('click', () => { tier = t; panel.refresh(); });
          tabs.append(b);
        }
        const list = h('div', { class: 'list' });
        const nodes = RESEARCH.filter((x) => x.tier === tier).sort((a, b) => self.isDone(a.key) - self.isDone(b.key) || self.available(b) - self.available(a));
        for (const n of nodes) list.append(self.card(n, panel));
        const bp = g.player.inv.count('blueprint');
        return h('div', { class: 'col' },
          cur,
          bp ? h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, icon('i:blueprint', 2), h('span', null, `Old blueprints: ${bp}`),
            button('Study one', () => { if (self.useBlueprint()) panel.refresh(); }, { cls: 'small' })) : null,
          h('div', { class: 'sep' }), tabs,
          h('div', { class: 'scroll', style: { maxHeight: '52vh' } }, list),
          h('p', { class: 'dim', style: { margin: '6px 0 0' } }, 'Craft Salvage data at a workbench (copper plate + gear) and put it in a research terminal. Several terminals work together. Belts and arms can feed them.'));
      },
      update() { if (cur && cur.upd) cur.upd(); },
    };
    return panel;
  }
  labPanel(s) {
    const g = this.g, ui = g.ui, p = g.player, self = this;
    const status = h('div', { class: 'dim' });
    const fill = h('div', { style: { width: '0%' } });
    const upd = () => {
      const st = s.st, un = st.unit ? RESEARCH_BY[st.unit] : null, n = self.cur ? RESEARCH_BY[self.cur] : null;
      const lines = [];
      lines.push(n ? `Researching ${n.name}: ${self.units(n.key)} / ${n.units} units` : 'Nothing chosen. Press T or the button below.');
      if (un) lines.push(`This terminal: unit ${Math.round(Math.min(1, (st.t || 0) / un.time) * 100)}%`);
      if (s._why) lines.push(s._why);
      if (n) lines.push('Each unit uses: ' + n.disks.map(itemName).join(' + '));
      if (n && !un) for (const d of n.disks) if (s.ins.count(d) < 1 && RECIPE[d]) lines.push(howToMake(d));
      const F = g.sys.factory, pl = F ? F.powerLine(s) : '';
      status.replaceChildren(...lines.map((l) => h('div', null, l)),
        pl ? h('div', { style: { color: F.noPower(s) ? '#ffcf5c' : '#a99c8f' } }, pl + (F.noPower(s) ? ' Until then it runs on its backup cell at 30% speed.' : '')) : '');
      fill.style.width = (un ? Math.round(Math.min(1, (st.t || 0) / un.time) * 100) : 0) + '%';
    };
    const panel = {
      id: 'machine', title: s.name || s.def.name, icon: 'ui:research', wide: true,
      build() {
        upd();
        return h('div', { class: 'col' },
          h('p', { class: 'dim', style: { margin: '0 0 4px' } }, s.def.desc || ''), status, h('div', { class: 'bigbar' }, fill),
          h('div', { class: 'row' }, button('Choose research', () => { g.openMenu('research'); }, { cls: 'small', key: 'T' })),
          h('h3', null, 'Data disks'), ui.grid(s.ins, 0, s.ins.size, { quickMove: quickMoveFactory(g) }, 6),
          h('div', { class: 'sep' }), h('h3', null, 'Your bag'), ui.grid(p.inv, 0, p.inv.size, { quickMove: quickMoveFactory(g, (id) => (ITEM[id] && ITEM[id].research ? s.ins : null)) }, 10));
      },
      update: () => upd(),
    };
    watch(ui, panel, [s.ins, p.inv]);
    return panel;
  }
}

registerSystem(() => new Research(), 36);
