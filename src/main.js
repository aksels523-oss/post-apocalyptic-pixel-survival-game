// Boot: build the art, open storage, then wire input, audio, the game, the HUD and the menus and run
// the frame loop. Also owns the lecture-friendly features: muted by default, low-brightness mode,
// auto-pause when the tab loses focus, and the panic key (`) that swaps to a plain notes page.
import { buildArt } from './art/index.js';
import { S } from './art/core.js';
import { SaveManager, newWorldId } from './save/save.js';
import { Audio, audioDebug } from './engine/audio.js';
import { Input } from './engine/input.js';
import { Loop } from './engine/loop.js';
import { Game } from './game/game.js';
import { UI, h, esc, itemName } from './ui/ui.js';
import { bioOf } from './game/bonds.js';
import { Hud } from './ui/hud.js';
import { TitleScreen } from './ui/title.js';
import { DEFAULT_SETTINGS, pausePanel, settingsPanel, helpPanel, wardrobePanel, buildNotesPage } from './ui/menus.js';
import { inventoryPanel, craftPanel, buildPanel, containerPanel, machinePanel, mapPanel, deathPanel } from './ui/panels.js';
import { createWorldgen } from './world/worldgen.js';
import { applyGear } from './art/characters.js';
import { INTRO } from './data/lore.js';
import './systems/index.js';

const TITLE = 'Melimos';
const NOTES_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="2" y="1" width="12" height="14" rx="1" fill="#f4f4f4" stroke="#8a8f98"/><path d="M4.5 5h7M4.5 8h7M4.5 11h5" stroke="#8a8f98"/></svg>');
const GAME_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" fill="#2b2230"/><rect x="3" y="9" width="10" height="4" fill="#5a8a3a"/><rect x="6" y="3" width="4" height="6" fill="#f0b45a"/><rect x="7" y="4" width="2" height="2" fill="#48d8c8"/></svg>');
const isText = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
const MENU_KEYS = { inventory: 'inventory', build: 'build', craft: 'craft', research: 'research', journal: 'journal', map: 'map', colony: 'colony', help: 'help' };

function setFavicon(href) {
  let l = document.querySelector('link[rel="icon"]');
  if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.append(l); }
  l.href = href;
}
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
// The claude.ai page runtime (absent in the standalone file). Its capabilities resolve later, or to null.
const inClaude = typeof window !== 'undefined' && !!window.claude && typeof window.claude.use === 'function';
const downloadsP = inClaude ? Promise.resolve().then(() => window.claude.use('downloads')).catch(() => null) : Promise.resolve(null);
const withTimeoutOr = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]);

async function boot() {
  const bootEl = document.getElementById('boot');
  const bootMsg = (t) => { const m = bootEl && bootEl.querySelector('.msg'); if (m) m.textContent = t; };
  setFavicon(GAME_ICON);
  bootMsg('Painting the world…');
  await nextFrame();
  const art = buildArt();
  console.info('[boot] art', art);
  bootMsg('Opening your saves…');
  const saves = await SaveManager.open((t) => bootMsg(t));
  const settings = { ...DEFAULT_SETTINGS, ...((await saves.getDoc('settings')) || {}) };
  const notesDoc = (await saves.getDoc('notes')) || {};
  const profile = (await saves.getDoc('profile')) || {};

  // ---------------------------------------------------------------- DOM
  const appEl = document.getElementById('app');
  const canvas = h('canvas', { id: 'game', tabindex: '0' });
  const root = h('div', { class: 'ui-root' });
  appEl.append(canvas, root);
  const fpsEl = h('div', { class: 'fps hidden' });
  appEl.append(fpsEl);

  const input = new Input();
  input.attach(canvas);
  const game = new Game({ canvas, input, save: saves, audio: Audio, settings });
  const ui = new UI(root, game);
  game.ui = ui;
  const hud = new Hud(ui, game);
  ui.hud = hud;
  ui.layer.classList.add('hidden');

  const app = {
    root, game, ui, hud, saves, settings, input,
    notesText: notesDoc.text || '', notesPages: notesDoc.pages && typeof notesDoc.pages === 'object' ? notesDoc.pages : null,
    lastLook: profile.look || null, lastPlayerName: profile.name || null,
    storageLabel() {
      return { cloud: 'your Claude account (cloud save)', idb: 'this browser (IndexedDB)', local: 'this browser (local storage)', memory: 'nowhere: progress is lost when the page closes' }[saves.kind] || saves.kind;
    },
    applySettings() {
      Audio.setVolumes({ master: settings.master, sfx: settings.sfx, music: settings.music, ambience: settings.ambience });
      if (!settings.muted && !panicOn) { Audio.init(); Audio.setMuted(false); } else Audio.setMuted(true);
      document.body.classList.toggle('dim', !!settings.dim);
      document.documentElement.style.setProperty('--dimlevel', String(settings.dimLevel ?? 0.55));
      fpsEl.classList.toggle('hidden', !settings.showFps);
      app.saveSettings();
    },
    saveSettings() { clearTimeout(app._st); app._st = setTimeout(() => saves.setDoc('settings', settings), 500); },
    saveNotes() { saves.setDoc('notes', app.notesPages ? { text: app.notesText, pages: app.notesPages } : { text: app.notesText }); },
    async exportWorld(id) {
      try {
        if (game.running && id === game.worldId) await game.saveNow('export');
        const text = await saves.exportWorldById(id);
        const meta = JSON.parse(text).meta || {};
        const filename = `${(meta.name || 'world').replace(/[^\w\- ]+/g, '').trim() || 'world'}.melimos.json`;
        if (inClaude) {
          // Inside the claude.ai page, files leave through the platform's downloads capability,
          // which asks the player to confirm.
          const dl = await withTimeoutOr(downloadsP, 8000, null);
          if (!dl) { ui.toast('Export is not available in this view', { kind: 'bad' }); return; }
          try { await dl.save({ filename, data: text }); ui.toast('World exported', { kind: 'good' }); }
          catch (e) {
            const code = e && e.code;
            if (code === 'declined') ui.toast('Export cancelled');
            else if (code === 'rate_limited') ui.toast('A save prompt is already open');
            else ui.toast('Export failed: ' + esc(code || (e && e.message) || 'unknown'), { kind: 'bad' });
          }
          return;
        }
        const blob = new Blob([text], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: filename });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        ui.toast('World exported', { kind: 'good' });
      } catch (e) { console.error(e); ui.toast('Export failed: ' + esc(e && e.message), { kind: 'bad' }); }
    },
    panic: () => togglePanic(),
    async quitToTitle() {
      ui.closeAll();
      try { await game.saveNow('quit'); } catch (e) { console.error(e); }
      game.stop();
      ui.layer.classList.add('hidden');
      Audio.setMood('menu');
      title.show();
    },
    async play(id) {
      ui.closeAll();
      showLoading('Loading world…');
      try {
        await game.load(id, (seed) => createWorldgen(seed), (p) => showLoading(`Loading world… ${Math.round((p || 0) * 100)}%`));
        enterGame(false);
      } catch (e) {
        console.error(e); hideLoading();
        ui.toast('Could not load that world: ' + (e && e.message), { kind: 'bad', time: 6 });
        title.show();
      }
    },
    async newWorld(o) {
      ui.closeAll();
      showLoading('Shaping a new world…');
      saves.setDoc('profile', { look: o.look, name: o.playerName });
      await nextFrame();
      try {
        await game.startNew({ id: newWorldId(), ...o, worldgen: createWorldgen(o.seed) });
        enterGame(true);
      } catch (e) {
        console.error(e); hideLoading();
        ui.toast('Could not create the world: ' + (e && e.message), { kind: 'bad', time: 6 });
        title.show();
      }
    },
  };

  // ---------------------------------------------------------------- game hooks used by the UI
  game.lookWithGear = () => { const p = game.player; return p ? applyGear(p.look, p.gear.slots.map((s) => s && s.id)) : null; };
  const menuFactory = (name) => {
    switch (name) {
      case 'inventory': return () => inventoryPanel(game);
      case 'build': return () => buildPanel(game);
      case 'craft': return () => craftPanel(game);
      case 'map': return () => mapPanel(game);
      case 'pause': return () => pausePanel(app);
      case 'help': return () => helpPanel(app);
      case 'settings': return () => settingsPanel(app);
      default: {
        const p = game.ask('menuPanel', name, app);   // systems provide research, journal, colony...
        return p ? () => p : null;
      }
    }
  };
  game.openMenu = (name) => {
    if (!game.running) return;
    if (ui.isOpen(name)) { ui.close(name); return; }
    const f = menuFactory(name);
    if (!f) { ui.toast({ research: 'Build a research bench to study old tech', journal: 'Your journal is empty for now', colony: 'No settlers have joined you yet' }[name] || 'Not available yet'); return; }
    ui.closeAll();
    ui.open(f());
  };
  game.openStruct = (s) => {
    if (!s || s.removed) return;
    const custom = game.ask('openStruct', s, app);
    if (custom === true) return;
    ui.closeAll();
    if (custom && typeof custom === 'object') { ui.open(custom); return; }
    const k = s.def.kind;
    if (k === 'wardrobe') { ui.open(wardrobePanel(app)); return; }
    if (k === 'sign') {
      ui.prompt('Sign', 'What does it say?', s.name || '', 40).then((v) => { if (v !== null && v !== undefined) { s.name = String(v).slice(0, 40); game.world.touchStruct(s); game.saveSoon(2); } });
      return;
    }
    if (k === 'station') { ui.open(craftPanel(game, { station: s.def.station || s.def.key, struct: s })); return; }
    if (s.inv) { ui.open(containerPanel(game, s)); return; }
    if (s.ins || s.outs || s.fuel) { ui.open(machinePanel(game, s)); return; }
  };
  game.toggleMute = () => {
    settings.muted = !settings.muted;
    app.applySettings();
    ui.toast(settings.muted ? 'Sound off (N)' : 'Sound on (N)');
  };
  game.toggleDim = () => {
    settings.dim = !settings.dim;
    app.applySettings();
    ui.toast(settings.dim ? 'Low brightness on (L)' : 'Low brightness off (L)');
  };
  game.panic = () => togglePanic();
  game.events.on('playerDied', () => setTimeout(() => { if (game.running && game.player && game.player.dead) { ui.closeAll(); ui.open(deathPanel(game)); } }, 900));
  saves.onStatus = (state, info) => hud.savingState(state, info);

  // ---------------------------------------------------------------- screens
  const title = new TitleScreen(app);
  const loading = h('div', { class: 'boot hidden' }, h('div', { class: 'logo' }, 'MELIMOS'), h('div', { class: 'msg' }, ''));
  appEl.append(loading);
  function showLoading(t) { loading.classList.remove('hidden'); loading.querySelector('.msg').textContent = t; }
  function hideLoading() { loading.classList.add('hidden'); }
  function enterGame(fresh) {
    hideLoading();
    title.hide();
    ui.layer.classList.remove('hidden');
    hud.buildHotbar();
    hud.update(true);
    resize();
    canvas.focus({ preventScroll: true });
    game.setPaused('blur', false);
    if (fresh) ui.open(introPanel());
  }
  function introPanel() {
    return {
      id: 'intro', title: 'Melimos', icon: 'ui:star', cls: 'small',
      build: () => h('div', { class: 'col' },
        ...INTRO.map((l) => h('p', { style: { margin: '0 0 6px' } }, l)),
        h('div', { class: 'sep' }),
        h('p', { class: 'dim', style: { margin: 0 } }, 'Click anywhere to walk there. Click trees, rocks and things to gather them (it keeps going until done). WASD also walks. E uses the closest thing, Space attacks, F eats. B builds, C crafts, Tab opens your bag. Press ` to hide the game behind a notes page, N for sound, L for low brightness.'),
        h('div', { class: 'row end' }, h('button', { class: 'btn primary', onclick: () => ui.close('intro') }, 'Start'))),
    };
  }

  // ---------------------------------------------------------------- panic: plain notes page
  const notesEl = buildNotesPage(app);
  document.body.append(notesEl);
  let panicOn = false;
  function togglePanic() {
    panicOn = !panicOn;
    notesEl.classList.toggle('hidden', !panicOn);
    if (panicOn) {
      document.title = 'Notes';
      setFavicon(NOTES_ICON);
      Audio.setMuted(true);
      if (game.running) { game.setPaused('panic', true); game.saveNow('panic').catch(() => {}); }
      input.clearAll();
      notesEl.textarea.focus({ preventScroll: true });
    } else {
      document.title = TITLE;
      setFavicon(GAME_ICON);
      notesEl.textarea.blur();
      app.applySettings();
      if (game.running) { game.setPaused('panic', false); game.setPaused('blur', true); }
      canvas.focus({ preventScroll: true });
    }
  }

  // ---------------------------------------------------------------- keys that work everywhere
  input.onGlobal((code, e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (code === 'Backquote' && !e.shiftKey) { if (!e.repeat) togglePanic(); return true; }
    if (panicOn) return false;
    if (isText(e.target)) return false;
    if (e.repeat) return false;
    // any key resumes after an auto-pause
    if (game.running && game.pauseReasons.has('blur')) { game.setPaused('blur', false); if (code !== 'Escape') return false; return true; }
    const acts = input.codeToActions.get(code) || [];
    if (acts.includes('mute')) { game.toggleMute(); return true; }
    if (acts.includes('dim')) { game.toggleDim(); return true; }
    if (acts.includes('pause')) {
      if (ui.closeTop()) return true;
      if (game.running && game.build.active && game.build.active()) { game.build.cancel(); return true; }
      if (game.running && !game.player.dead) { ui.open(pausePanel(app)); return true; }
      return true;
    }
    if (!game.running) return false;
    for (const a of acts) {
      if (MENU_KEYS[a]) { if (game.player.dead) return true; game.openMenu(MENU_KEYS[a]); return true; }
    }
    // E or Tab-like keys close an open panel (container, station...)
    if (ui.modal && acts.includes('interact')) { ui.closeTop(); return true; }
    return false;
  });

  // ---------------------------------------------------------------- auto-pause & saving on leave
  const autoPause = () => {
    if (!game.running) return;
    if (settings.autoPause) game.setPaused('blur', true);
    game.saveNow('blur').catch(() => {});
  };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
  window.addEventListener('pagehide', () => { if (game.running) game.saveNow('leave').catch(() => {}); });
  canvas.addEventListener('pointerdown', () => { if (game.running && game.pauseReasons.has('blur')) game.setPaused('blur', false); if (!settings.muted) Audio.init(); });
  game.events.on('paused', (p) => { if (p) input.clearAll(); });

  // ---------------------------------------------------------------- sizing
  function resize() {
    game.camera.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- frame loop
  let uiAcc = 0, moodAcc = 0;
  const loop = new Loop((dt) => {
    if (game.running) game.update(dt); else input.endFrame();
    Audio.update(dt);
    uiAcc += dt;
    if (uiAcc >= 0.1) { uiAcc = 0; if (game.running) ui.update(); }
    moodAcc += dt;
    if (moodAcc >= 1 && game.running) {
      moodAcc = 0;
      const w = game.world;
      Audio.setTimeOfDay(w.hour);
      const mood = game.ask('musicMood') || (w.isNight ? 'night' : 'day');
      Audio.setMood(mood);
      const wi = game.weatherInfo ? game.weatherInfo() : null; // set by the weather system
      if (wi && wi.kind) Audio.setWeather(wi.kind, wi.intensity ?? 1); else Audio.setWeather('clear', 0);
    }
  }, (dt) => {
    if (game.running) game.render(dt);
    if (settings.showFps) fpsEl.textContent = `${loop.fps} fps · ${loop.updateMs.toFixed(1)} / ${loop.renderMs.toFixed(1)} ms`;
  });

  Audio.setVolumes({ master: settings.master, sfx: settings.sfx, music: settings.music, ambience: settings.ambience });
  Audio.setMuted(true);
  app.applySettings();
  Audio.setMood('menu');
  loop.start();
  if (bootEl) bootEl.remove();
  await title.show();
  // debugging handle for tests (no secrets here: the game object only)
  window.__melimos = { app, game, S, audioDebug, itemName, bonds: { bioOf } };
}

boot().catch((e) => {
  console.error('[boot] failed', e);
  const b = document.getElementById('boot');
  if (b) { const m = b.querySelector('.msg'); if (m) m.textContent = 'Something went wrong while starting: ' + (e && e.message || e) + '. Try reloading the page.'; }
});
