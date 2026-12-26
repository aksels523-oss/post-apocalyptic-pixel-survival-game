// Gameplay panels: inventory + equipment, crafting, build menu, storage, generic machine, map,
// sign text and the fainted screen. All open through game.openMenu(name) or game.openStruct(s).
import { h, icon, button, itemIconKey, itemName } from './ui.js';
import { ITEM, EQUIP_SLOTS } from '../data/items.js';
import { STRUCTURES, STRUCTURE_CATS, STRUCT } from '../data/structures.js';
import { BLOCKS } from '../data/blocks.js';
import { FLOORS } from '../data/floors.js';
import { RECIPES } from '../data/recipes.js';
import { PAINTS } from '../art/palette.js';
import { S } from '../art/core.js';
import { HOTBAR } from '../entities/player.js';
import { humanKey } from '../entities/player.js';
import { handRecipesFor, HAND_RECIPES } from '../game/crafting.js';
import { placeInfo } from '../game/build.js';
import { fuelToAdd, addFuel, hasFuel } from '../game/fuel.js';

const STATION_NAMES = { hand: 'by hand', workbench: 'Workbench', anvil: 'Anvil', loom: 'Loom', tinker: 'Tinker bench', kitchen: 'Kitchen stove', fire: 'Campfire' };
const GEAR_ICONS = { head: 'ui:armor', body: 'ui:armor', feet: 'ui:armor', back: 'ui:bag', light: 'ui:fire' };

// Live-updating helper: re-render slots when any watched inventory changes.
export function watch(ui, panel, invs) {
  const revs = () => invs.map((v) => (v ? v.rev + ':' + v.size : '')).join('|');
  let last = revs();
  const prev = panel.update;
  panel.update = (p) => {
    if (prev) prev(p);
    const r = revs();
    if (r !== last) { last = r; if (invs.some((v, i) => v && p._sizes && p._sizes[i] !== v.size)) p.refresh(); else ui.refreshSlots(p.el); p._sizes = invs.map((v) => v && v.size); }
  };
  panel._sizes = invs.map((v) => v && v.size);
}
function charPreview(look, dir = 'down', scale = 4) {
  const c = h('canvas', { class: 'char-preview', width: 32, height: 48 });
  c.style.width = 32 * scale + 'px'; c.style.height = 48 * scale + 'px';
  const draw = () => {
    const g = c.getContext('2d'); g.clearRect(0, 0, 32, 48); g.imageSmoothingEnabled = false;
    const key = humanKey(look, dir, 'idle', 0);
    g.fillStyle = 'rgba(20,12,24,0.35)'; g.beginPath(); g.ellipse(16, 39, 6, 2, 0, 0, Math.PI * 2); g.fill();
    if (key) S.draw(g, key, 16, 39);
  };
  draw(); c.redraw = draw;
  return c;
}

// Move a slot to the best place (shift-click): gear <-> bag, bag <-> hotbar, or into `other`.
// other: an inventory, or a function (item id) -> the inventory that item goes to, or null when
// it goes nowhere there (coal goes to a smelter's fuel, ore to its input, stone to neither).
export function quickMoveFactory(game, other = null) {
  return (inv, i) => {
    const p = game.player, s = inv.slots[i];
    if (!s) return;
    const d = ITEM[s.id];
    if (inv === p.inv) {
      if (other) {
        const to = typeof other === 'function' ? other(s.id) : other;
        if (!to || !to.accepts(s.id)) { game.toast(`${itemName(s.id)} doesn't go in there.`, { kind: 'bad', time: 2 }); return; }
        const left = to.add(s.id, s.n, s.d); inv.set(i, left > 0 ? { ...s, n: left } : null); return;
      }
      if (d && d.wear) {
        const gi = EQUIP_SLOTS.indexOf(d.wear.slot), cur = p.gear.slots[gi];
        p.gear.set(gi, { ...s, n: 1 });
        if (s.n > 1) { inv.set(i, { ...s, n: s.n - 1 }); if (cur) game.giveItem(cur.id, cur.n, cur.d || null); }   // what was worn goes back in the bag
        else inv.set(i, cur || null);
        return;
      }
      // hotbar <-> bag
      const [from, to] = i < HOTBAR ? [HOTBAR, inv.size] : [0, HOTBAR];
      let left = s.n;
      for (let k = from; k < to && left > 0; k++) { const t = inv.slots[k]; if (t && t.id === s.id && !t.d && !s.d) { const room = (ITEM[s.id].stack || 99) - t.n; const mv = Math.min(room, left); if (mv > 0) { t.n += mv; left -= mv; } } }
      for (let k = from; k < to && left > 0; k++) if (!inv.slots[k]) { inv.slots[k] = { ...s, n: left }; left = 0; }
      inv.set(i, left > 0 ? { ...s, n: left } : null);
      return;
    }
    // from gear or a container -> player bag
    const left = p.inv.add(s.id, s.n, s.d);
    inv.set(i, left > 0 ? { ...s, n: left } : null);
  };
}

// Fuel slots with an "Add 5 wood" button; clicking an empty fuel slot adds fuel too. Returns
// { el, refresh }: call refresh() from the panel's update so the button follows the bag.
// opts.after(moved): runs after fuel goes in (a campfire lights at once). opts.extra: more row items.
export function fuelRow(game, fuel, opts = {}) {
  const ui = game.ui, bag = () => game.player.inv, most = opts.most || 5;
  const btn = h('button', { class: 'btn small primary' });
  // why nothing can go in: no fuel at all, more of what fills the slots is needed, or they are full
  const why = () => {
    if (!hasFuel(bag(), fuel)) return 'No fuel in your bag';
    const cur = fuel.slots.find((sl) => sl && bag().count(sl.id) === 0);
    return fuel.freeSlots() === 0 && cur && !fuel.slots.some((sl) => sl && bag().count(sl.id) > 0) ? `No more ${itemName(cur.id).toLowerCase()} in your bag` : 'Fuel slot full';
  };
  const refresh = () => {
    const f = fuelToAdd(bag(), fuel, most);
    const key = f ? f.id + ':' + f.n : why();
    if (btn._key === key) return;
    btn._key = key; btn.disabled = !f;
    btn.replaceChildren(...(f ? [icon(itemIconKey(f.id), 1), h('span', null, `Add ${f.n} ${itemName(f.id).toLowerCase()}`)] : [h('span', null, key)]));
    btn.title = f ? 'Moves fuel from your bag. Wood first, then coal, planks and plant fibre.' : 'Wood, coal, planks and plant fibre burn. A slot holds one kind.';
  };
  const add = () => {
    const moved = addFuel(bag(), fuel, most);
    if (!moved) { const w = why(); game.toast(w === 'No fuel in your bag' ? 'You have no fuel. Wood, coal, planks and plant fibre burn.' : w + '.', { kind: 'bad', time: 2.5 }); game.sfx('ui_deny'); return; }
    game.sfx('ui_click');
    if (opts.after) opts.after(moved);
    ui.refreshSlots(); refresh();
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); add(); });
  const ctx = {
    quickMove: quickMoveFactory(game), placeholder: itemIconKey('wood'), emptyTip: 'Fuel goes here. Click to add some from your bag.',
    onClick: (inv, i, e) => { if (!ui.hand && !inv.slots[i]) add(); else ui.clickSlot(inv, i, e, ctx); },
  };
  refresh();
  const el = h('div', { class: 'row', style: { alignItems: 'center', gap: '10px' } }, ui.grid(fuel, 0, fuel.size, ctx, fuel.size), btn, ...(opts.extra || []));
  return { el, refresh };
}

// ------------------------------------------------------------------ inventory
export function inventoryPanel(game) {
  const ui = game.ui, p = game.player;
  const panel = {
    id: 'inventory', title: 'Inventory', icon: 'ui:bag', wide: true,
    build: () => {
      const qm = quickMoveFactory(game);
      const look = game.lookWithGear ? game.lookWithGear() : p.look;
      const prev = charPreview(look);
      const gear = h('div', { class: 'col' }, ...EQUIP_SLOTS.map((slot, i) => h('div', { class: 'row' },
        ui.slot(p.gear, i, { accept: (id) => ITEM[id] && ITEM[id].wear && ITEM[id].wear.slot === slot, quickMove: qm, placeholder: GEAR_ICONS[slot], emptyTip: `${slot[0].toUpperCase() + slot.slice(1)} slot` }),
        h('span', { class: 'dim' }, slot))));
      const stats = h('div', { class: 'kv' }, ...['Armour', String(p.armor), 'Warmth', '+' + p.warmthGear, 'Cooling', '+' + p.coolGear, 'Bag slots', String(p.inv.size - HOTBAR)].map((t) => h('span', null, t)));
      const left = h('div', { class: 'col', style: { alignItems: 'center', minWidth: '170px' } }, prev, h('div', { class: 'row', style: { alignItems: 'flex-start' } }, gear), stats);
      const trash = h('div', { class: 'slot', title: 'Trash: drop an item here to destroy it', onclick: (e) => { e.stopPropagation(); if (ui.hand) { game.toast(`Destroyed ${ui.hand.n} ${itemName(ui.hand.id)}`); ui.setHand(null); game.sfx('deconstruct'); } } }, icon('ui:trash', 2));
      const right = h('div', { class: 'col', style: { minWidth: 0 } },
        h('h3', null, 'Hotbar'), ui.grid(p.inv, 0, HOTBAR, { quickMove: qm }, 10),
        h('h3', null, 'Bag'), ui.grid(p.inv, HOTBAR, p.inv.size, { quickMove: qm }, 10),
        h('div', { class: 'row between' }, h('span', { class: 'dim' }, 'Click to pick up / place · Shift+click quick-move · Alt+click split'),
          h('div', { class: 'row' }, button('Sort', () => { sortBag(p.inv); ui.refreshSlots(panel.el); }, { icon: 'ui:sort' }), trash)));
      // side by side even in a small window: the bag is what you came for, so it must not wrap below the paper doll
      return h('div', { class: 'row inv-layout', style: { alignItems: 'flex-start', gap: '18px', flexWrap: 'nowrap' } }, left, right);
    },
    onClose: () => { if (game.lookWithGear) game.events.emit('lookChanged'); },
  };
  watch(ui, panel, [p.inv, p.gear]);
  const prevUpd = panel.update;
  let gearRev = p.gear.rev;
  panel.update = (pp) => { prevUpd(pp); if (p.gear.rev !== gearRev) { gearRev = p.gear.rev; pp.refresh(); } };
  return panel;
}
const CAT_ORDER = { tool: 0, weapon: 1, wear: 2, ammo: 3, med: 4, food: 5, place: 6, inter: 7, res: 8, mod: 9, seed: 10, data: 11, misc: 12 };
function sortBag(inv) {
  const items = inv.slots.slice(HOTBAR).filter(Boolean);
  const merged = [];
  for (const s of items) { const m = !s.d && merged.find((x) => x.id === s.id && !x.d && x.n < (ITEM[x.id].stack || 99)); if (m) { const room = (ITEM[s.id].stack || 99) - m.n, mv = Math.min(room, s.n); m.n += mv; if (s.n - mv > 0) merged.push({ ...s, n: s.n - mv }); } else merged.push({ ...s }); }
  merged.sort((a, b) => (CAT_ORDER[ITEM[a.id].cat] ?? 20) - (CAT_ORDER[ITEM[b.id].cat] ?? 20) || ITEM[a.id].name.localeCompare(ITEM[b.id].name));
  for (let i = HOTBAR; i < inv.size; i++) inv.slots[i] = merged[i - HOTBAR] || null;
  inv.changed();
}

// ------------------------------------------------------------------ crafting
const CRAFT_TABS = [
  ['all', 'All', 'ui:craft'], ['tool', 'Tools', 'ui:hand'], ['weapon', 'Combat', 'ui:target'], ['wear', 'Wear', 'ui:armor'],
  ['food', 'Food', 'ui:hunger'], ['inter', 'Materials', 'ui:cat_production'], ['place', 'Buildings', 'ui:build'],
];
const tabOf = (id) => { const c = ITEM[id] ? ITEM[id].cat : 'misc'; if (c === 'ammo' || c === 'mod') return 'weapon'; if (c === 'med') return 'food'; if (c === 'res' || c === 'misc' || c === 'data' || c === 'seed') return 'inter'; return c; };
// "2 containers nearby": crates and shelves near the player, whose contents crafting and building use.
function storageNote(cr) {
  const n = cr.nearStorage().length;
  return n ? `${n} ${n === 1 ? 'container' : 'containers'} nearby` : '';
}

export function craftPanel(game, opts = {}) {
  const ui = game.ui, cr = game.crafting;
  let tab = opts.tab || 'all', query = '';
  const panel = {
    id: 'craft', title: opts.station ? `Craft · ${STATION_NAMES[opts.station] || opts.station}` : 'Crafting', icon: 'ui:craft', wide: true,
    build: () => {
      const stations = cr.nearStations();
      const tabs = h('div', { class: 'tabs' }, ...CRAFT_TABS.map(([k, n, ic]) => h('button', { class: 'tab' + (k === tab ? ' sel' : ''), onclick: () => { tab = k; panel.refresh(); } }, icon(ic, 1), n)));
      const search = h('input', { class: 'text', placeholder: 'Search recipes…', value: query, style: { maxWidth: '220px' } });
      search.addEventListener('input', () => { query = search.value.toLowerCase(); renderList(); });
      search.addEventListener('keydown', (e) => e.stopPropagation());
      const list = h('div', { class: 'list scroll', style: { maxHeight: '58vh' } });
      const stored = storageNote(cr);
      const near = h('div', { class: 'dim' }, 'Nearby: ' + [...stations].map((s) => STATION_NAMES[s] || s).join(', ') + (stored ? ` · materials also come from ${stored}` : ''));
      const renderList = () => {
        list.replaceChildren();
        const stock = cr.haveMap();   // the bag plus nearby crates and shelves
        const seen = new Set();
        const recs = HAND_RECIPES.filter((r) => (tab === 'all' || tabOf(r.out) === tab) && (!query || itemName(r.out).toLowerCase().includes(query)) && (!opts.station || r.at.includes(opts.station)));
        const rows = [];
        for (const r of recs) {
          if (seen.has(r.id)) continue; seen.add(r.id);
          const unlocked = cr.unlocked(r), here = r.at.some((a) => stations.has(a));
          const max = unlocked && here ? cr.maxCraftable(r, stations, 50, stock) : 0;
          rows.push({ r, unlocked, here, max });
        }
        rows.sort((a, b) => (b.max > 0) - (a.max > 0) || (b.here && b.unlocked) - (a.here && a.unlocked) || itemName(a.r.out).localeCompare(itemName(b.r.out)));
        for (const { r, unlocked, here, max } of rows.slice(0, 160)) {
          const pl = unlocked && here ? cr.plan(r, 1, stations, stock) : null;
          const costs = Object.entries(r.inputs).map(([id, n]) => h('span', { class: 'cost' + ((stock.get(id) || 0) >= n ? '' : pl && pl.ok ? ' dim' : ' miss'), title: itemName(id) }, icon(itemIconKey(id), 1), `${n}`));
          const why = !unlocked ? h('span', { class: 'dim' }, icon('ui:lock', 1), ' research') : !here ? h('span', { class: 'dim' }, 'needs ' + r.at.filter((a) => STATION_NAMES[a]).map((a) => STATION_NAMES[a]).join(' or ')) : null;
          const card = h('div', { class: 'card' + (max > 0 ? '' : ' off'), title: ITEM[r.out] && ITEM[r.out].desc ? ITEM[r.out].desc : '' },
            icon(itemIconKey(r.out), 2),
            h('div', { class: 'col', style: { gap: '2px', flex: 1 } }, h('span', null, itemName(r.out), r.n > 1 ? h('span', { class: 'dim' }, ` ×${r.n}`) : null), h('div', { class: 'row', style: { gap: '2px' } }, ...costs, why)),
            max > 0 ? h('span', { class: 'dim' }, `${r.time}s`) : null,
            max > 0 ? button('1', () => { cr.enqueue(r, 1); renderList(); }, { cls: 'small' }) : null,
            max >= 5 ? button('5', () => { cr.enqueue(r, 5); renderList(); }, { cls: 'small' }) : null);
          card.addEventListener('click', (e) => { if (max > 0) { cr.enqueue(r, e.shiftKey ? Math.min(5, max) : 1); renderList(); } });
          list.append(card);
        }
        if (!rows.length) list.append(h('p', { class: 'dim' }, 'No recipes here.'));
      };
      renderList();
      panel.renderList = renderList;
      return h('div', { class: 'col' }, h('div', { class: 'row between' }, tabs, search), near, list);
    },
  };
  let rev = cr.sourcesRev();
  panel.update = () => { const now = cr.sourcesRev(); if (now !== rev) { rev = now; if (panel.renderList) panel.renderList(); } };
  return panel;
}

// ------------------------------------------------------------------ build menu
const BUILD_CATS = [...STRUCTURE_CATS];
function buildablesIn(cat) {
  if (cat === 'walls') return BLOCKS.filter((b) => b.built).map((b) => b.key);
  if (cat === 'floors') return FLOORS.map((f) => f.key);
  return STRUCTURES.filter((s) => s.cat === cat).map((s) => s.item || s.key);
}
export function buildPanel(game) {
  const ui = game.ui, b = game.build, cr = game.crafting;
  let cat = game._buildCat || 'basics';
  const panel = {
    id: 'build', title: 'Build', icon: 'ui:build', wide: true,
    build: () => {
      const stations = cr.knownStations();
      const tabs = h('div', { class: 'tabs' }, ...BUILD_CATS.map((c) => h('button', { class: 'tab' + (c.key === cat ? ' sel' : ''), onclick: () => { cat = c.key; game._buildCat = cat; panel.refresh(); } }, icon('ui:cat_' + c.key, 1), c.name)));
      const grid = h('div', { class: 'list scroll', style: { maxHeight: '52vh', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '6px' } });
      const stock = cr.haveMap();   // the bag plus nearby crates and shelves
      for (const id of buildablesIn(cat)) {
        const d = ITEM[id]; if (!d) continue;
        const have = stock.get(id) || 0;
        const r = handRecipesFor(id).find((x) => cr.unlocked(x)) || handRecipesFor(id)[0];
        const locked = r && !cr.unlocked(r);
        const stationOk = !r || r.at.some((a) => stations.has(a));
        const afford = b.canAfford(id);
        const costs = r ? Object.entries(r.inputs).map(([iid, n]) => h('span', { class: 'cost' + ((stock.get(iid) || 0) >= n ? '' : ' miss') }, icon(itemIconKey(iid), 1), String(n))) : [];
        const note = locked ? h('span', { class: 'dim' }, icon('ui:lock', 1), ' research') : !stationOk ? h('span', { class: 'dim' }, 'build a ' + r.at.filter((a) => STATION_NAMES[a]).map((a) => STATION_NAMES[a]).join('/') + ' first') : null;
        const info = placeInfo(id);
        const size = info && info.kind === 'structure' ? `${info.def.w}×${info.def.h}` : '';
        const card = h('div', { class: 'card' + (afford || have ? '' : ' off'), title: d.desc || '' },
          icon(itemIconKey(id), 2),
          h('div', { class: 'col', style: { gap: '2px', flex: 1 } },
            h('span', null, d.name, size ? h('span', { class: 'dim' }, ' ' + size) : null),
            h('div', { class: 'row', style: { gap: '2px' } }, have ? h('span', { class: 'good cost' }, `have ${have}`) : null, ...(have ? [] : costs), note)));
        card.addEventListener('click', () => {
          if (locked) { game.toast('Research this first (T)', { kind: 'bad' }); return; }
          b.select(id); ui.close('build');
          game.toast(`Placing ${d.name}: click to build` + (info && info.def && info.def.rotates ? ', R rotates' : ''), { time: 2.4 });
        });
        grid.append(card);
      }
      const paints = h('div', { class: 'swatches' }, ...PAINTS.map((pt, i) => {
        const sw = h('button', { class: 'swatch' + (b.paint === i ? ' sel' : ''), title: pt.name, style: { background: pt.ramp ? pt.ramp[1] : '#8a5630' } });
        sw.addEventListener('click', () => { b.paint = i; panel.refresh(); });
        return sw;
      }));
      const tools = h('div', { class: 'row between' },
        h('div', { class: 'row' }, button('Pick-up mode', () => { b.toggleRemove(); ui.close('build'); }, { icon: 'ui:deconstruct', key: 'X' }),
          button(b.planning ? 'Stop planning' : 'Plan for builders', () => { b.togglePlan(); panel.refresh(); }, { icon: 'ui:build', key: 'P', cls: b.planning ? 'primary' : '' }),
          h('span', { class: 'dim' }, 'Z copies what is under the pointer')),
        h('div', { class: 'row' }, h('span', { class: 'dim' }, 'Paint (brush):'), paints));
      const stored = storageNote(cr);
      return h('div', { class: 'col' }, tabs, stored ? h('div', { class: 'dim' }, `Materials come from your bag and ${stored}.`) : null, grid, h('div', { class: 'sep' }), tools);
    },
  };
  return panel;
}

// ------------------------------------------------------------------ storage
export function containerPanel(game, s) {
  const ui = game.ui, p = game.player;
  const panel = {
    id: 'container', title: s.name || s.def.name, icon: 'ui:bag', wide: true,
    build: () => {
      const toCont = quickMoveFactory(game, s.inv);
      const toBag = quickMoveFactory(game);
      const cols = Math.min(12, Math.max(8, Math.ceil(Math.sqrt(s.inv.size * 2))));
      const take = () => { for (let i = 0; i < s.inv.size; i++) { const sl = s.inv.slots[i]; if (!sl) continue; const left = p.inv.add(sl.id, sl.n, sl.d); s.inv.slots[i] = left > 0 ? { ...sl, n: left } : null; } s.inv.changed(); };
      const stash = () => { for (let i = HOTBAR; i < p.inv.size; i++) { const sl = p.inv.slots[i]; if (!sl || !s.inv.count(sl.id)) continue; const left = s.inv.add(sl.id, sl.n, sl.d); p.inv.slots[i] = left > 0 ? { ...sl, n: left } : null; } p.inv.changed(); };
      const head = h('div', { class: 'row between' }, h('h3', null, s.name || s.def.name),
        h('div', { class: 'row' }, button('Take all', take, { cls: 'small' }), button('Stash matching', stash, { cls: 'small', title: 'Put items this crate already holds into it' }),
          s.def.named ? button('Rename', async () => { const n = await ui.prompt('Name this', 'Label', s.name || '', 24); if (n !== null) { s.name = n; game.world.touchStruct(s); panel.title = n || s.def.name; } }, { cls: 'small' }) : null));
      return h('div', { class: 'col' }, head, ui.grid(s.inv, 0, s.inv.size, { quickMove: toBag }, cols),
        h('div', { class: 'sep' }), h('h3', null, 'Your bag'), ui.grid(p.inv, 0, p.inv.size, { quickMove: toCont }, 10),
        h('span', { class: 'dim' }, 'Shift+click moves items between the crate and your bag'));
    },
  };
  watch(ui, panel, [s.inv, p.inv]);
  return panel;
}

// ------------------------------------------------------------------ generic machine (fallback)
export function machinePanel(game, s) {
  const ui = game.ui, p = game.player;
  const panel = {
    id: 'machine', title: s.def.name, icon: 'ui:settings', wide: true,
    build: () => {
      const toBag = quickMoveFactory(game);
      const parts = [];
      fuel = s.fuel ? fuelRow(game, s.fuel) : null;
      if (s.def.desc) parts.push(h('p', { class: 'dim' }, s.def.desc));
      if (fuel) parts.push(h('h3', null, 'Fuel'), fuel.el);
      if (s.ins) parts.push(h('h3', null, 'Input'), ui.grid(s.ins, 0, s.ins.size, { quickMove: toBag }, 6));
      if (s.outs) parts.push(h('h3', null, 'Output'), ui.grid(s.outs, 0, s.outs.size, { quickMove: toBag }, 6));
      const route = (id) => (game.sys.factory ? game.sys.factory.slotFor(s, id) : s.ins || s.fuel);
      parts.push(h('div', { class: 'sep' }), h('h3', null, 'Your bag'), ui.grid(p.inv, 0, p.inv.size, { quickMove: s.ins || s.fuel ? quickMoveFactory(game, route) : null }, 10));
      return h('div', { class: 'col' }, ...parts);
    },
    update: () => { if (fuel) fuel.refresh(); },
  };
  let fuel = null;
  watch(ui, panel, [s.fuel, s.ins, s.outs, p.inv]);
  return panel;
}

// ------------------------------------------------------------------ map
export function mapPanel(game) {
  const panel = {
    id: 'map', title: 'Map', icon: 'ui:map', wide: true,
    build: () => {
      const R = 150;
      const c = h('canvas', { width: R * 2, height: R * 2, style: { width: Math.min(R * 4, window.innerHeight - 200) + 'px', imageRendering: 'pixelated', boxShadow: '0 0 0 2px #241a22' } });
      game.ui.hud.drawMinimap(c, R);
      const p = game.player, dist = (x) => Math.hypot(x.x - p.x, x.y - p.y);
      const COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
      const dir = (x) => COMPASS[((Math.round(Math.atan2(x.y - p.y, x.x - p.x) / (Math.PI / 4)) % 8) + 8) % 8];
      const MK = { camp: 'camp', cache: 'cache', trader: 'trader', terminal: 'terminal', town: 'town', raider: 'raider', lore: 'lore' };
      // towns first (they matter most when travelling), then everything else; nearest first
      const pois = [...game.world.pois.values()].filter((x) => x.found).sort((a, b) => ((b.kind === 'town') - (a.kind === 'town')) || dist(a) - dist(b));
      const list = h('div', { class: 'list scroll', style: { maxHeight: '50vh', minWidth: '220px' } }, ...pois.slice(0, 40).map((x) => {
        const d = Math.round(dist(x)), towns = game.sys.towns;
        const c = h('div', { class: 'card', title: x.kind === 'town' && x.rumour ? 'You have only heard of this town. Go and find it!' : '' }, icon('ui:mk_' + (MK[x.kind] || 'ruin'), 1),
          h('div', { class: 'col grow', style: { gap: '1px' } }, h('span', null, x.name || x.kind), x.kind === 'town' ? h('span', { class: 'dim' }, x.rumour ? 'heard of, not yet visited' : 'town') : null),
          h('span', { class: 'dim', style: { whiteSpace: 'nowrap' } }, d < 6 ? 'here' : `${d} m ${dir(x)}`));
        if (x.kind === 'town' && !x.rumour && towns && towns.openTown) c.addEventListener('click', () => towns.openTown(x.town));
        return c;
      }));
      return h('div', { class: 'row', style: { alignItems: 'flex-start' } }, c, h('div', { class: 'col', style: { flex: '1 1 240px', minWidth: '220px', maxWidth: '340px' } }, h('h3', null, 'Places found'), pois.length ? list : h('p', { class: 'dim' }, 'Explore to find towns, ruins, camps and caches.'), h('p', { class: 'dim' }, `You are at ${Math.floor(game.player.x)}, ${Math.floor(game.player.y)}. Amber squares are towns; one at the edge lies beyond the map, that way.`)));
    },
  };
  return panel;
}

// ------------------------------------------------------------------ fainted
export function deathPanel(game) {
  const d = game.difficulty;
  return {
    id: 'dead', title: 'You fainted', icon: 'ui:skull', cls: 'small',
    build: () => h('div', { class: 'col' },
      h('p', null, d.death === 'bag' ? 'You wake up somewhere safe. Your things are in a backpack where you fell: go and get it back.' : 'You wake up somewhere safe, with all your things.'),
      game.player.bed ? h('p', { class: 'dim' }, 'You will wake up at your bed.') : h('p', { class: 'dim' }, 'Tip: sleep in a bed to wake up there next time.'),
      h('div', { class: 'row end' }, button('Wake up', () => { game.ui.close('dead'); game.respawn(); }, { cls: 'primary' }))),
    onClose: () => { if (game.player && game.player.dead) game.respawn(); },
  };
}

export { STRUCT, RECIPES };
