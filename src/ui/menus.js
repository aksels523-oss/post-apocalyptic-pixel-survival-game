// Menus: pause, settings, controls/help, about, character creator, and the plain notes page shown
// by the panic key.
import { h, icon, button } from './ui.js';
import { CHAR_STYLES, randomSpec } from '../art/characters.js';
import { SKINS, HAIR_COLORS, EYE_COLORS, PAINTS } from '../art/palette.js';
import { S } from '../art/core.js';
import { humanKey } from '../entities/player.js';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '../data/difficulty.js';
import { TIPS } from '../data/lore.js';

export const DEFAULT_SETTINGS = {
  master: 0.8, music: 0.55, sfx: 1, ambience: 0.8, muted: true, dim: false, dimLevel: 0.55,
  reduceMotion: false, autoPause: true, showFps: false, zoom: 0, hints: true,
};

// ------------------------------------------------------------------ pause
export function pausePanel(app) {
  const g = app.game;
  return {
    id: 'pause', title: 'Paused', icon: 'ui:pause', cls: 'small',
    build: () => h('div', { class: 'col' },
      h('p', { class: 'dim' }, `${g.meta.name} · ${g.difficulty.name} · day ${g.world.day}`),
      button('Resume', () => app.ui.close('pause'), { cls: 'primary', icon: 'ui:play', key: 'Esc' }),
      button('Settings', () => app.ui.open(settingsPanel(app)), { icon: 'ui:settings' }),
      button('Controls & tips', () => app.ui.open(helpPanel(app)), { icon: 'ui:info', key: 'H' }),
      button('Save now', async () => { await g.saveNow('manual'); g.toast('Saved', { kind: 'good' }); }, { icon: 'ui:save' }),
      button('Export world to a file', () => app.exportWorld(g.worldId), { icon: 'ui:arrow_down' }),
      button('Notes page', () => { app.ui.close('pause'); app.panic(); }, { icon: 'ui:notes', key: '`' }),
      h('div', { class: 'sep' }),
      button('Save & quit to title', () => app.quitToTitle(), { icon: 'ui:home' }),
      h('p', { class: 'dim', style: { fontSize: '12px' } }, `Saving to: ${app.storageLabel()}`)),
  };
}

// ------------------------------------------------------------------ settings
export function settingsPanel(app) {
  const st = app.settings, g = app.game;
  const slider = (key, label) => {
    const inp = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: st[key], style: { width: '160px' } });
    inp.addEventListener('input', () => { st[key] = +inp.value; app.applySettings(); });
    inp.addEventListener('change', () => app.saveSettings());
    return h('div', { class: 'row between' }, h('span', null, label), inp);
  };
  const toggle = (key, label, note = '') => {
    const b = h('input', { type: 'checkbox' }); b.checked = !!st[key];
    b.addEventListener('change', () => { st[key] = b.checked; app.applySettings(); app.saveSettings(); });
    return h('label', { class: 'row', style: { color: 'var(--text)', fontSize: '15px', cursor: 'pointer' } }, b, label, note ? h('span', { class: 'dim', style: { fontSize: '12px' } }, note) : null);
  };
  return {
    id: 'settings', title: 'Settings', icon: 'ui:settings',
    build: () => {
      const parts = [
        h('h3', null, 'Sound'),
        toggle('muted', 'Mute everything', '(N)'),
        slider('master', 'Master'), slider('music', 'Music'), slider('sfx', 'Effects'), slider('ambience', 'Ambience'),
        h('h3', null, 'Discreet play'),
        toggle('autoPause', 'Pause when the tab loses focus'),
        toggle('dim', 'Low brightness', '(L)'),
        slider('dimLevel', 'Brightness when low'),
        h('p', { class: 'dim', style: { fontSize: '13px' } }, 'The ` key (below Esc) instantly shows a plain notes page. Press it again to come back.'),
        h('h3', null, 'Display'),
        toggle('reduceMotion', 'Reduce motion (no screen shake)'),
        toggle('hints', 'Show hints near the pointer'),
        toggle('showFps', 'Show FPS'),
      ];
      if (g && g.world) {
        const sel = h('select', { class: 'text' }, ...DIFFICULTY_ORDER.map((k) => { const o = h('option', { value: k }, DIFFICULTIES[k].name); if (g.difficulty.key === k) o.selected = true; return o; }));
        sel.addEventListener('change', () => { g.setDifficulty(sel.value); app.ui.toast(`Difficulty: ${DIFFICULTIES[sel.value].name}`); });
        parts.push(h('h3', null, 'This world'), h('div', { class: 'row between' }, h('span', null, 'Difficulty'), sel), h('p', { class: 'dim', style: { fontSize: '13px' } }, DIFFICULTIES[g.difficulty.key].desc));
      }
      return h('div', { class: 'col', style: { minWidth: '360px' } }, ...parts);
    },
  };
}

// ------------------------------------------------------------------ help
const CONTROLS = [
  ['WASD / arrows', 'Move (Shift: sprint)'], ['Click', 'Do the obvious thing: chop, mine, open, pick, attack, build. Far away? You walk there.'],
  ['Space', 'Attack the nearest enemy (no aiming)'], ['E', 'Use the nearest thing'], ['F', 'Eat or drink the best food'],
  ['1–0, Q, scroll', 'Choose hotbar slot'], ['Tab / I', 'Inventory'], ['B', 'Build menu'], ['C', 'Crafting'], ['R', 'Rotate building'],
  ['X', 'Pick-up mode (take back what you built)'], ['Z', 'Copy the building under the pointer'], ['G', 'Drop one (Shift+G: stack)'],
  ['T', 'Research'], ['J', 'Journal'], ['K', 'Colony'], ['M', 'Map'], ['Pinch / + −', 'Zoom'],
  ['N', 'Mute / unmute'], ['L', 'Low brightness'], ['`', 'Notes page (instant hide)'], ['Esc', 'Close / menu'],
];
export function helpPanel(app) {
  return {
    id: 'help', title: 'Controls & tips', icon: 'ui:info', wide: true,
    build: () => h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '20px' } },
      h('div', { class: 'kv', style: { flex: 1, minWidth: '300px' } }, ...CONTROLS.flatMap(([k, v]) => [h('kbd', { style: { marginLeft: 0 } }, k), h('span', null, v)])),
      h('div', { class: 'col', style: { flex: 1, minWidth: '260px' } }, h('h3', null, 'Tips'), h('div', { class: 'list scroll', style: { maxHeight: '55vh' } }, ...TIPS.slice(0, 24).map((t) => h('p', { style: { margin: '2px 0', fontSize: '14px' } }, '· ' + t))))),
  };
}

// ------------------------------------------------------------------ about
export function aboutPanel() {
  const links = [
    ['Red Blob Games: tile autotiling', 'https://www.redblobgames.com/articles/autotile/'],
    ['Boris the Brave: quarter-tile autotiling', 'https://www.boristhebrave.com/2023/05/31/quarter-tile-autotiling/'],
    ['TileMapDual (dual-grid tilemaps)', 'https://github.com/pablogila/TileMapDual'],
    ['web.dev: Compression Streams API', 'https://developer.chrome.com/blog/compression-streams-api'],
  ];
  return {
    id: 'about', title: 'About Melimos', icon: 'ui:info',
    build: () => h('div', { class: 'col', style: { maxWidth: '520px' } },
      h('p', null, 'Melimos is a cozy top-down survival and building game set centuries after the old world fell asleep. Everything you see and hear is generated in code: no image or sound files.'),
      h('p', { class: 'dim' }, 'Made with plain JavaScript and the Canvas 2D API. Ground tiles use a dual-grid autotiler; belts and machines run on a fixed 20 Hz tick; worlds save in compressed chunks.'),
      h('h3', null, 'Techniques that helped'),
      ...links.map(([t, u]) => h('div', { class: 'dim', style: { fontSize: '13px' } }, t + ': ', h('span', { style: { userSelect: 'text' } }, u)))),
  };
}

// ------------------------------------------------------------------ character creator
const PARTS = [['hair', 'Hair'], ['top', 'Top'], ['bottom', 'Bottom'], ['feet', 'Shoes'], ['hat', 'Hat'], ['face', 'Face'], ['back', 'Back'], ['beard', 'Beard']];
const COLORS = { hair: 'hairColor', top: 'topColor', bottom: 'bottomColor', hat: 'hatColor', face: 'faceColor', back: 'backColor' };
export function characterCreator(look, onChange) {
  const dirs = ['down', 'right', 'up', 'left'];
  let di = 0;
  const cv = h('canvas', { class: 'char-preview', width: 32, height: 48 });
  cv.style.width = '128px'; cv.style.height = '192px';
  const draw = () => { const g = cv.getContext('2d'); g.clearRect(0, 0, 32, 48); g.imageSmoothingEnabled = false; g.fillStyle = 'rgba(20,12,24,0.35)'; g.beginPath(); g.ellipse(16, 39, 6, 2, 0, 0, Math.PI * 2); g.fill(); const k = humanKey(look, dirs[di], 'idle', 0); if (k) S.draw(g, k, 16, 39); };
  const turn = button('', () => { di = (di + 1) & 3; draw(); }, { icon: 'ui:rotate', cls: 'small icon-btn', title: 'Turn around' });
  const rows = h('div', { class: 'col', style: { gap: '4px' } });
  const changed = () => { draw(); if (onChange) onChange(look); render(); };
  const swatches = (key, list, colorOf) => h('div', { class: 'swatches' }, ...list.map((c, i) => {
    const b = h('button', { class: 'swatch' + ((look[key] | 0) === i ? ' sel' : ''), style: { background: colorOf(c) }, title: String(i) });
    b.addEventListener('click', () => { look[key] = i; changed(); });
    return b;
  }));
  const render = () => {
    rows.replaceChildren(
      h('div', { class: 'row between' }, h('span', { class: 'dim' }, 'Skin'), swatches('skin', SKINS, (c) => c[1])),
      h('div', { class: 'row between' }, h('span', { class: 'dim' }, 'Eyes'), swatches('eyes', EYE_COLORS, (c) => c)),
      ...PARTS.map(([part, label]) => {
        const opts = CHAR_STYLES[part] || [];
        const cur = Math.max(0, opts.findIndex((o) => o.key === look[part]));
        const step = (d) => { look[part] = opts[(cur + d + opts.length) % opts.length].key; changed(); };
        const ck = COLORS[part];
        return h('div', { class: 'col', style: { gap: '2px' } },
          h('div', { class: 'row between' }, h('span', { class: 'dim', style: { width: '56px' } }, label),
            h('div', { class: 'row', style: { gap: '2px' } }, button('', () => step(-1), { icon: 'ui:arrow_left', cls: 'small icon-btn' }), h('span', { style: { minWidth: '110px', textAlign: 'center' } }, opts[cur] ? opts[cur].name : '-'), button('', () => step(1), { icon: 'ui:arrow_right', cls: 'small icon-btn' }))),
          ck && look[part] !== 'none' && look[part] !== 'bald' ? h('div', { class: 'row end' }, part === 'hair' ? swatches(ck, HAIR_COLORS, (c) => c[1]) : swatches(ck, PAINTS, (c) => (c.ramp ? c.ramp[1] : '#8a6a4a'))) : null);
      }),
      h('div', { class: 'row end' }, button('Random', () => { Object.assign(look, randomSpec(Math.random)); changed(); }, { icon: 'ui:star', cls: 'small' })));
  };
  render(); draw();
  return h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '14px' } }, h('div', { class: 'col', style: { alignItems: 'center' } }, cv, turn), rows);
}
export function wardrobePanel(app) {
  const g = app.game, look = { ...g.player.look };
  return {
    id: 'wardrobe', title: 'Wardrobe', icon: 'ui:person', wide: true,
    build: () => h('div', { class: 'col' }, characterCreator(look, () => {}), h('div', { class: 'row end' }, button('Keep this look', () => { g.player.look = { ...look }; g.events.emit('lookChanged'); app.ui.close('wardrobe'); g.saveSoon(1); }, { cls: 'primary' }))),
  };
}

// ------------------------------------------------------------------ notes page (panic key)
export function buildNotesPage(app) {
  // Three real pages (saved with the game's settings), so it works as an actual notebook.
  const PAGES = [['mine', 'My notes'], ['lecture', 'Lecture'], ['todo', 'To do']];
  const pages = { mine: '', lecture: '', todo: '' };
  for (const [k] of PAGES) if (app.notesPages && typeof app.notesPages[k] === 'string') pages[k] = app.notesPages[k];
  if (!pages.mine && app.notesText) pages.mine = app.notesText;
  let cur = 'mine', t = null;
  const ta = h('textarea', { placeholder: 'Notes you can type in', spellcheck: 'true' });
  ta.value = pages[cur];
  ta.addEventListener('input', () => {
    pages[cur] = ta.value; app.notesText = pages.mine; app.notesPages = { ...pages };
    clearTimeout(t); t = setTimeout(() => app.saveNotes(), 600);
  });
  ta.addEventListener('keydown', (e) => { if (e.code === 'Backquote' && !e.shiftKey) return; e.stopPropagation(); });
  const items = PAGES.map(([k, name]) => h('div', { class: k === cur ? 'sel' : '', onclick: () => {
    cur = k; ta.value = pages[k];
    items.forEach((el, i) => el.classList.toggle('sel', PAGES[i][0] === k));
    ta.focus();
  } }, name));
  const today = new Date();
  const el = h('div', { id: 'notes-page', class: 'hidden' },
    h('header', null, h('b', null, 'Notes'), h('span', null, today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))),
    h('div', { class: 'notes-main' }, h('aside', null, ...items), ta));
  el.textarea = ta;
  return el;
}
export { icon };
