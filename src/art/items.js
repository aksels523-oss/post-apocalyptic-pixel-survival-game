// Item icons: `i:<id>` 16x16 and `im:<id>` 8x8 minis (anchor 0,0) for every non-placeable item
// (except the rover, drawn by the characters module). Icons are hand-authored pixel rows in the
// item_*.js helper modules; item_lib.js adds the ink outline, centres them and builds the minis.
// Placeables get an `im:` mini reduced from their `i:` icon (registered earlier by other modules).
//
// TODO (items agent):
//   [x] res (item_res.js)   [x] inter (item_inter.js)   [x] food + seeds (item_food.js)
//   [x] tools (item_gear.js)   [x] weapons + ammo (item_weap.js)
//   [x] wear: hats, helmets, goggles, visor, body, boots, packs, lights (item_wear.js)
//   [x] rest: mods, data disks, bandage, medkit, scrip, blueprint (item_misc.js)
//   [x] preview sheet: out/items-gear-review.png (all 132 items have i: + im:)
//   [ ] optional polish: hand-tuned minis for auto-reduced inter/food + watering_can, fishing_rod
import { ITEMS } from '../data/items.js';
import { makeItem, miniFromEntry } from './item_lib.js';
import { RES } from './item_res.js';
import { INTER } from './item_inter.js';
import { FOOD } from './item_food.js';
import { GEAR } from './item_gear.js';
import { WEAP } from './item_weap.js';
import { WEAR } from './item_wear.js';
import { MISC } from './item_misc.js';

export const ITEM_DEFS = Object.assign({}, RES, INTER, FOOD, GEAR, WEAP, WEAR, MISC);

export function register(S) {
  for (const id of Object.keys(ITEM_DEFS)) {
    let def = ITEM_DEFS[id];
    if (typeof def === 'function') def = def();
    try {
      const { icon, mini } = makeItem(id, def);
      S.add('i:' + id, icon, 0, 0);
      S.add('im:' + id, mini, 0, 0);
    } catch (e) { console.error('[items] failed ' + id, e && e.stack || e); }
  }
  const missing = [];
  for (const it of ITEMS) {
    if (it.cat === 'place') {
      if (!S.has('im:' + it.id) && S.has('i:' + it.id)) {
        try { S.add('im:' + it.id, miniFromEntry(S.get('i:' + it.id), it.id), 0, 0); } catch (e) { console.error('[items] mini failed ' + it.id, e && e.stack || e); }
      }
    } else if (it.id !== 'rover' && !ITEM_DEFS[it.id]) missing.push(it.id);
  }
  if (missing.length) console.warn('[items] no icon yet for ' + missing.length + ' items: ' + missing.join(' '));
}
