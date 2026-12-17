// Extra preview scenes owned by the items art agent. Run: node tools/sheet.mjs --scene <name>
//   inventory  icons (x2) in slots on the dark UI panel, grouped by category, with names
//   belt       8x8 minis riding conveyor-coloured strips (+ a grass strip), with ids
//   igrid      compact 1x icon grid for zoomed critique   (--prefix cat:tool,weapon | id prefixes)
//   mgrid      compact 1x mini grid
//   compare    side-by-side families (ores, tiers, raw/cooked, disks...) at x2 with labels
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import { ITEMS } from '../../src/data/items.js';

const CATS = [['res', 'Resources'], ['inter', 'Intermediates'], ['food', 'Food & drink'], ['seed', 'Seeds & saplings'], ['tool', 'Tools'], ['weapon', 'Weapons'], ['ammo', 'Ammo'], ['med', 'Medical'], ['wear', 'Apparel'], ['mod', 'Mods'], ['data', 'Research data'], ['misc', 'Misc']];

function itemList() {
  let its = ITEMS.filter((i) => i.cat !== 'place' && i.id !== 'rover');
  const pf = O.prefix || '';
  if (pf.startsWith('cat:')) { const cs = pf.slice(4).split(','); its = its.filter((i) => cs.includes(i.cat)); }
  else if (pf) { const ps = pf.split(','); its = its.filter((i) => ps.some((p) => i.id.startsWith(p))); }
  return its;
}
function blitScaled(g, key, x, y, s) {
  const e = S.get(key);
  g.drawImage(e.img, e.sx, e.sy, e.w, e.h, x, y, e.w * s, e.h * s);
}
function slot(g, x, y, w, h) {
  g.fillStyle = '#120d12'; g.fillRect(x, y, w, h);
  g.fillStyle = '#2b2230'; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = '#342a3a'; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2);
}
function tiny(g, text, x, y, color = '#d8ccd8', px = 6) {
  g.font = px + 'px monospace'; g.textBaseline = 'top'; g.fillStyle = color; g.fillText(text, x, y);
}
function belt(g, x, y, w) {
  g.fillStyle = '#24222a'; g.fillRect(x, y, w, 16);
  g.fillStyle = '#4b5361'; g.fillRect(x, y + 2, w, 12);
  g.fillStyle = '#3a3e48'; for (let i = x; i < x + w; i += 4) g.fillRect(i, y + 2, 1, 12);
  g.fillStyle = '#6d7787'; g.fillRect(x, y + 2, w, 1);
  g.fillStyle = '#8a909c'; g.fillRect(x, y + 1, w, 1); g.fillRect(x, y + 14, w, 1);
}

export default {
  inventory() {
    const its = itemList();
    const cols = 10, sw = 36, sh = 36, gap = 2, lab = 9;
    const groups = CATS.map(([c, n]) => [n, its.filter((i) => i.cat === c)]).filter((gr) => gr[1].length);
    let h = 6;
    for (const [, l] of groups) h += 12 + Math.ceil(l.length / cols) * (sh + lab + gap) + 4;
    const W = 8 + cols * (sw + gap);
    const g = canvas(W, h);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, W, h);
    let y = 6;
    for (const [name, l] of groups) {
      tiny(g, name.toUpperCase(), 6, y, '#f0c860', 7); y += 12;
      l.forEach((it, i) => {
        const x = 4 + (i % cols) * (sw + gap), yy = y + Math.floor(i / cols) * (sh + lab + gap);
        slot(g, x, yy, sw, sh);
        blitScaled(g, 'i:' + it.id, x + 2, yy + 2, 2);
        tiny(g, it.name.length > 9 ? it.name.slice(0, 9) : it.name, x, yy + sh + 1, '#bfb2c0', 6);
      });
      y += Math.ceil(l.length / cols) * (sh + lab + gap) + 4;
    }
  },
  belt() {
    const its = itemList();
    const per = 22, step = 14, rowH = 38;
    const rows = Math.ceil(its.length / per);
    const W = per * step + 16, H = rows * rowH + 40;
    const g = canvas(W, H);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, W, H);
    for (let r = 0; r < rows; r++) {
      const y = 4 + r * rowH;
      belt(g, 0, y, W);
      its.slice(r * per, r * per + per).forEach((it, i) => {
        const x = 8 + i * step;
        S.draw(g, 'im:' + it.id, x, y + 4);
        g.save(); g.translate(x + 3, y + 18); g.rotate(Math.PI / 2.6);
        tiny(g, it.id.slice(0, 9), 0, 0, '#c8bcc8', 5); g.restore();
      });
    }
    // grass strip (dropped / ground readability)
    const y = rows * rowH + 8;
    g.fillStyle = '#4f8f3f'; g.fillRect(0, y, W, 28);
    g.fillStyle = '#7c5436'; g.fillRect(0, y + 14, W, 14);
    its.slice(0, 44).forEach((it, i) => S.draw(g, 'im:' + it.id, 4 + (i % 22) * step, y + 3 + Math.floor(i / 22) * 14));
  },
  igrid() {
    const its = itemList();
    const cols = O.cols || 12, c = 18;
    const H = Math.ceil(its.length / cols) * c * 2 + 4, W = cols * c + 4;
    const g = canvas(W, H);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, W, H);
    its.forEach((it, i) => {
      const x = 2 + (i % cols) * c, y = 2 + Math.floor(i / cols) * c * 2;
      g.fillStyle = '#2b2230'; g.fillRect(x, y, 16, 16);
      S.draw(g, 'i:' + it.id, x, y);
      g.fillStyle = '#6a8a5a'; g.fillRect(x, y + c - 1, 16, 16);
      S.draw(g, 'i:' + it.id, x, y + c - 1);
    });
  },
  // review: icon on dark + mini on grey, side by side (one compact sheet for critique)
  review() {
    const its = itemList();
    const cols = O.cols || 10, cw = 28, ch = 18;
    const W = cols * cw + 2, H = Math.ceil(its.length / cols) * ch + 2;
    const g = canvas(W, H);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, W, H);
    its.forEach((it, i) => {
      const x = 2 + (i % cols) * cw, y = 2 + Math.floor(i / cols) * ch;
      g.fillStyle = '#2b2230'; g.fillRect(x, y, 16, 16);
      S.draw(g, 'i:' + it.id, x, y);
      g.fillStyle = '#6d7787'; g.fillRect(x + 17, y + 4, 8, 8);
      S.draw(g, 'im:' + it.id, x + 17, y + 4);
    });
  },
  mgrid() {
    const its = itemList();
    const cols = O.cols || 16, c = 10;
    const H = Math.ceil(its.length / cols) * c * 2 + 4, W = cols * c + 4;
    const g = canvas(W, H);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, W, H);
    its.forEach((it, i) => {
      const x = 2 + (i % cols) * c, y = 2 + Math.floor(i / cols) * c * 2;
      g.fillStyle = '#4b5361'; g.fillRect(x, y, 8, 8);
      S.draw(g, 'im:' + it.id, x, y);
      g.fillStyle = '#2b2230'; g.fillRect(x, y + c - 1, 8, 8);
      S.draw(g, 'im:' + it.id, x, y + c - 1);
    });
  },
  compare() {
    const groups = [
      ['ground', ['stone', 'iron_ore', 'copper_ore', 'coal', 'relic_scrap', 'scrap', 'sand', 'dirt', 'ice']],
      ['wood', ['wood', 'plank', 'fiber', 'rope', 'cloth', 'leather', 'cotton', 'wheat', 'flour']],
      ['metal', ['iron_plate', 'copper_plate', 'steel_plate', 'gear', 'wire', 'brick', 'glass', 'concrete_mix', 'plastic']],
      ['tech', ['circuit', 'adv_circuit', 'motor', 'battery', 'power_cell', 'fuel_cell', 'relic_core', 'bio_gel', 'fertilizer']],
      ['axes', ['axe_stone', 'axe_iron', 'axe_steel', 'pick_stone', 'pick_iron', 'pick_steel', 'shovel_stone', 'shovel_iron', 'shovel_steel']],
      ['raw/cooked', ['raw_meat', 'cooked_meat', 'fish', 'cooked_fish', 'potato', 'baked_potato', 'corn', 'roast_corn', 'jerky']],
      ['water', ['dirty_water', 'clean_water', 'herbal_tea', 'veggie_stew', 'fish_soup', 'honey', 'canned_food', 'bread', 'berry_pie']],
      ['seeds', ['seed_potato', 'seed_carrot', 'seed_corn', 'seed_wheat', 'seed_tomato', 'seed_cotton', 'flower_seeds', 'sapling_oak', 'sapling_pine']],
      ['disks', ['data_red', 'data_green', 'data_blue', 'data_bloom', 'scrip', 'blueprint', 'mod_sharp', 'mod_balance', 'mod_reach']],
    ];
    const cw = 40, ch = 46, W = 9 * cw + 60, H = groups.length * ch + 6;
    const g = canvas(W, H);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, W, H);
    groups.forEach(([name, ids], r) => {
      tiny(g, name, 2, r * ch + 16, '#f0c860', 6);
      ids.forEach((id, i) => {
        const x = 56 + i * cw, y = 4 + r * ch;
        slot(g, x, y, 36, 36);
        blitScaled(g, 'i:' + id, x + 2, y + 2, 2);
        tiny(g, id.slice(0, 9), x, y + 37, '#bfb2c0', 5);
      });
    });
  },
};
