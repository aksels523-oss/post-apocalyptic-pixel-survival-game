// Title screen: continue, world list (play / export / rename / delete), import, and the new world
// setup (name, seed, difficulty, character).
import { h, icon, button } from './ui.js';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '../data/difficulty.js';
import { PLACE_WORDS } from '../data/lore.js';
import { DEFAULT_SPEC } from '../art/characters.js';
import { characterCreator, settingsPanel, helpPanel, aboutPanel } from './menus.js';

const ago = (t) => { if (!t) return ''; const s = (Date.now() - t) / 1000; if (s < 90) return 'just now'; if (s < 5400) return Math.round(s / 60) + ' min ago'; if (s < 129600) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' days ago'; };
const fmtPlayed = (s) => { s = s || 0; const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60); return hh ? `${hh}h ${mm}m` : `${mm}m`; };
export function randomWorldName(rng = Math.random) {
  if (rng() < 0.3) return PLACE_WORDS.standalone[Math.floor(rng() * PLACE_WORDS.standalone.length)];
  return PLACE_WORDS.prefix[Math.floor(rng() * PLACE_WORDS.prefix.length)] + PLACE_WORDS.suffix[Math.floor(rng() * PLACE_WORDS.suffix.length)];
}
export function seedFrom(text) {
  if (!text) return (Math.random() * 2 ** 31) >>> 0;
  if (/^\d+$/.test(text)) return Number(text) >>> 0;
  let x = 2166136261;
  for (let i = 0; i < text.length; i++) { x ^= text.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

export class TitleScreen {
  constructor(app) {
    this.app = app;
    this.el = h('div', { class: 'screen hidden' });
    app.root.append(this.el);
    this.worlds = [];
  }
  async show() {
    this.el.classList.remove('hidden');
    this.renderLoading();
    try { this.worlds = await this.app.saves.listWorlds(); } catch (e) { console.error(e); this.worlds = []; }
    this.render();
  }
  hide() { this.el.classList.add('hidden'); }
  renderLoading() { this.el.replaceChildren(this.logo(), h('p', { class: 'dim' }, 'Loading worlds…')); }
  logo() { return h('h1', { class: 'logo' }, 'MELIMOS', h('small', null, 'a cozy survival in the overgrown ruins')); }
  render() {
    const app = this.app, ws = this.worlds;
    const box = h('div', { class: 'menu-box col' });
    if (ws.length) box.append(button(`Continue: ${ws[0].name}`, () => app.play(ws[0].id), { cls: 'primary', icon: 'ui:play' }));
    box.append(button('New world', () => this.renderNew(), { icon: 'ui:plus', cls: ws.length ? '' : 'primary' }));
    if (ws.length) {
      box.append(h('h3', null, 'Your worlds'));
      const list = h('div', { class: 'scroll', style: { maxHeight: '34vh' } });
      for (const w of ws) {
        list.append(h('div', { class: 'world-card' },
          h('div', { class: 'col', style: { gap: '2px', flex: 1 } }, h('span', { class: 'name' }, w.name),
            h('span', { class: 'dim', style: { fontSize: '13px' } }, `${(DIFFICULTIES[w.difficulty] || DIFFICULTIES.balanced).name} · day ${w.day || 1} · played ${fmtPlayed(w.played)} · ${ago(w.savedAt)}`)),
          button('', () => app.play(w.id), { icon: 'ui:play', cls: 'small icon-btn', title: 'Play' }),
          button('', async () => { const n = await app.ui.prompt('Rename world', 'Name', w.name, 40); if (n) { await app.saves.renameWorld(w.id, n); this.show(); } }, { icon: 'ui:notes', cls: 'small icon-btn', title: 'Rename' }),
          button('', () => app.exportWorld(w.id), { icon: 'ui:arrow_down', cls: 'small icon-btn', title: 'Export to a file' }),
          button('', async () => { if (await app.ui.confirm('Delete world?', `“${w.name}” will be gone for good. Export it first if you might want it back.`, 'Delete', 'Keep it')) { await app.saves.deleteWorld(w.id); this.show(); } }, { icon: 'ui:trash', cls: 'small icon-btn danger', title: 'Delete' })));
      }
      box.append(list);
    }
    const file = h('input', { type: 'file', accept: '.json,.melimos,application/json', class: 'hidden' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try { const id = await app.saves.importWorld(await f.text()); app.ui.toast('World imported', { kind: 'good' }); await this.show(); if (id) app.play(id); }
      catch (e) { app.ui.toast('Could not import: ' + e.message, { kind: 'bad' }); }
      file.value = '';
    });
    box.append(h('div', { class: 'sep' }), h('div', { class: 'row' },
      button('Import', () => file.click(), { icon: 'ui:arrow_up', cls: 'small' }), file,
      button('Settings', () => app.ui.open(settingsPanel(app)), { icon: 'ui:settings', cls: 'small' }),
      button('Controls', () => app.ui.open(helpPanel(app)), { icon: 'ui:info', cls: 'small' }),
      button('About', () => app.ui.open(aboutPanel()), { icon: 'ui:star', cls: 'small' })),
    h('p', { class: 'dim', style: { fontSize: '12px', margin: '6px 0 0' } }, `Saving to: ${app.storageLabel()}. Muted by default (N). Press \` to hide the game behind a notes page.`));
    this.el.replaceChildren(this.logo(), box);
  }
  renderNew() {
    const app = this.app;
    const look = { ...(app.lastLook || DEFAULT_SPEC) };
    let diff = 'balanced';
    const name = h('input', { class: 'text', value: randomWorldName(), maxlength: 40 });
    const pname = h('input', { class: 'text', value: app.lastPlayerName || 'Wanderer', maxlength: 24 });
    const seed = h('input', { class: 'text', placeholder: 'random', maxlength: 24 });
    for (const i of [name, pname, seed]) i.addEventListener('keydown', (e) => e.stopPropagation());
    const diffBox = h('div', { class: 'col', style: { gap: '4px' } });
    const renderDiff = () => diffBox.replaceChildren(...DIFFICULTY_ORDER.map((k) => {
      const d = DIFFICULTIES[k];
      const c = h('div', { class: 'card' + (k === diff ? ' sel' : '') }, h('div', { class: 'col', style: { gap: '1px' } }, h('span', null, d.name), h('span', { class: 'dim', style: { fontSize: '13px' } }, d.desc)));
      c.addEventListener('click', () => { diff = k; renderDiff(); });
      return c;
    }));
    renderDiff();
    const box = h('div', { class: 'menu-box col', style: { maxWidth: '900px' } },
      h('h3', null, 'New world'),
      h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '20px' } },
        h('div', { class: 'col', style: { flex: 1, minWidth: '260px' } },
          h('label', null, 'World name'), h('div', { class: 'row' }, name, button('', () => { name.value = randomWorldName(); }, { icon: 'ui:star', cls: 'small icon-btn', title: 'Another name' })),
          h('label', null, 'Seed (optional)'), seed,
          h('label', null, 'Difficulty (you can change it later)'), diffBox),
        h('div', { class: 'col', style: { flex: 1.3, minWidth: '300px' } }, h('label', null, 'Your name'), pname, h('label', null, 'Your look'), characterCreator(look, () => {}))),
      h('div', { class: 'row end' }, button('Back', () => this.render()), button('Start', () => {
        app.lastLook = { ...look }; app.lastPlayerName = pname.value.trim() || 'Wanderer';
        app.newWorld({ name: name.value.trim() || randomWorldName(), seed: seedFrom(seed.value.trim()), difficulty: diff, look: { ...look }, playerName: app.lastPlayerName });
      }, { cls: 'primary', icon: 'ui:play' })));
    this.el.replaceChildren(this.logo(), box);
  }
}
export { icon };
