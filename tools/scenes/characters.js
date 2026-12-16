// Extra preview scenes owned by the characters art agent. Run: node tools/sheet.mjs --scene <name> --only characters
// Scenes: charbig, beasts, npcs, dogs, rover, fx, gear, styles
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import * as C from '../../src/art/characters.js';

const DIRS = ['down', 'up', 'left', 'right'];
const ANIMS = [['idle', 2], ['walk', 4], ['use', 3], ['hurt', 1], ['sit', 1]];
function bg(g, c = '#5c7a4a') { g.fillStyle = c; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
function tiny(g, t, x, y) { g.font = '6px monospace'; g.textBaseline = 'top'; g.fillStyle = '#fff'; g.fillText(t, x, y); }

export default {
  // One spec, every dir/anim/frame.
  charbig() {
    const sp = O.prefix === 'trader' ? C.TRADER_SPEC : C.DEFAULT_SPEC;
    const cw = 20, rh = 30;
    const g = canvas(cw * 12 + 8, rh * 4 + 8);
    bg(g);
    DIRS.forEach((d, di) => {
      let fx = 0;
      for (const [a, n] of ANIMS) for (let f = 0; f < n; f++) { S.draw(g, C.characterSprite(sp, d, a, f), 4 + fx * cw + 8, 4 + di * rh + 24); fx++; }
    });
  },
  // Wildlife + brute: one row per direction, all frames.
  beasts() {
    const mobs = ['boar', 'buck', 'hare', 'crow', 'wolf', 'ghoul_brute'];
    let H = 0; for (const m of mobs) H += 4 * (C.MOB_ART[m].h + 3) + 8;
    const g = canvas(360, H);
    bg(g);
    let y = 0;
    for (const m of mobs) {
      const a = C.MOB_ART[m];
      tiny(g, m, 2, y); y += 7;
      for (const d of DIRS) {
        let x = 2;
        for (const [an, n] of Object.entries(a.anims)) for (let f = 0; f < n; f++) { S.draw(g, C.mobSprite(m, d, an, f, 0), x + a.ax, y + a.ay); x += a.w + 2; }
        y += a.h + 3;
      }
      y += 1;
    }
  },
  // Humanoid mobs: each variant, rows down/right (or all dirs with --frame 1).
  npcs() {
    const list = [];
    for (const m of ['ghoul', 'raider', 'raider_archer', 'raider_gunner']) for (let v = 0; v < C.MOB_ART[m].variants; v++) list.push([m, v]);
    const dirs = O.frame ? DIRS : ['down', 'right'];
    const g = canvas(2 * (11 * 18 + 6), Math.ceil(list.length / 2) * (dirs.length * 26 + 8));
    bg(g);
    list.forEach(([m, v], i) => {
      const bx = (i % 2) * (11 * 18 + 6), by = Math.floor(i / 2) * (dirs.length * 26 + 8);
      tiny(g, m + ':' + v, bx + 2, by);
      dirs.forEach((d, di) => {
        let x = bx + 2;
        for (const [an, n] of Object.entries(C.MOB_ART[m].anims)) for (let f = 0; f < n; f++) { S.draw(g, C.mobSprite(m, d, an, f, v), x + 8, by + 7 + di * 26 + 23); x += 18; }
      });
    });
  },
  // All furs x collars (0 = stray), every anim.
  dogs() {
    const anims = Object.entries(C.DOG_ANIMS || { idle: 2, walk: 4, sit: 1, attack: 3, sleep: 1 });
    const g = canvas(4 * 11 * 20 + 8, 5 * 2 * 18 + 8);
    bg(g);
    for (let fur = 0; fur < 5; fur++) for (let row = 0; row < 2; row++) {
      const collar = row === 0 ? (fur === 0 ? 0 : fur * 2 + 1) : (fur * 3) % 16;
      DIRS.forEach((d, di) => {
        let x = 4 + di * 11 * 20;
        for (const [an, n] of anims) for (let f = 0; f < n; f++) { S.draw(g, C.dogSprite(fur, collar, d, an, f), x + 9, 4 + (fur * 2 + row) * 18 + 15); x += 20; }
      });
    }
  },
  rover() {
    const g = canvas(4 * 2 * 36 + 8, 5 * 28 + 30);
    bg(g, '#8a7a5a');
    [0, 1, 6, 8, 14].forEach((paint, r) => DIRS.forEach((d, di) => { for (let f = 0; f < 2; f++) S.draw(g, `v:rover:${d}:${f}`, 4 + (di * 2 + f) * 36 + 16, 4 + r * 28 + 20, false, paint); }));
    S.draw(g, 'i:rover', 8, 5 * 28 + 8); S.draw(g, 'i:rover', 30, 5 * 28 + 8, false, 7);
  },
  fx() {
    const names = ['hit', 'slash', 'dust', 'splash', 'smoke', 'spark', 'muzzle', 'zap', 'death', 'build', 'heart', 'alert', 'question', 'zzz', 'sparkle', 'leaf', 'ember', 'bolt', 'bullet', 'stone', 'arrow'];
    const g = canvas(5 * 22 + 60, names.length * 22 + 4);
    bg(g, '#3a4a36');
    names.forEach((n, i) => {
      tiny(g, n, 2, i * 22 + 8);
      const cnt = Math.max(1, S.count(`fx:${n}:`));
      for (let f = 0; f < cnt; f++) S.draw(g, `fx:${n}:${f}`, 60 + f * 22 + 10, i * 22 + 12);
    });
  },
  // Each GEAR_LOOK item on the default character (down + right, idle).
  gear() {
    const ids = Object.keys(C.GEAR_LOOK);
    const g = canvas(ids.length * 20 + 8, 2 * 28 + 18);
    bg(g);
    ids.forEach((id, i) => {
      const sp = C.applyGear(C.DEFAULT_SPEC, [id]);
      S.draw(g, C.characterSprite(sp, 'down', 'idle', 0), 4 + i * 20 + 8, 28);
      S.draw(g, C.characterSprite(sp, 'right', 'walk', 0), 4 + i * 20 + 8, 56);
      g.save(); g.translate(4 + i * 20 + 2, 60); g.rotate(Math.PI / 2.6); tiny(g, id.slice(0, 9), 0, 0); g.restore();
    });
  },
  // Every option of each style category on a plain base (down, up, right).
  styles() {
    const base = { ...C.DEFAULT_SPEC, hat: 'none', face: 'none', back: 'none' };
    const cats = Object.keys(C.CHAR_STYLES);
    const maxN = Math.max(...cats.map((c) => C.CHAR_STYLES[c].length));
    const g = canvas(maxN * 3 * 17 + 50, cats.length * 28 + 4);
    bg(g);
    cats.forEach((cat, ci) => {
      tiny(g, cat, 2, ci * 28 + 10);
      C.CHAR_STYLES[cat].forEach((st, si) => {
        const sp = { ...base, [cat]: st.key };
        ['down', 'up', 'right'].forEach((d, di) => S.draw(g, C.characterSprite(sp, d, 'idle', 0), 40 + (si * 3 + di) * 17 + 8, ci * 28 + 26));
      });
    });
  },
};
