// Item icons: `i:<id>` 16x16 and `im:<id>` 8x8 minis (anchor 0,0) for every non-placeable item
// (except the rover, drawn by the characters module). Icons are hand-authored pixel rows in the
// item_*.js helper modules; item_lib.js adds the ink outline, centres them and builds the minis.
import { ITEMS } from '../data/items.js';
import { makeItem } from './item_lib.js';
import { RES } from './item_res.js';
import { INTER } from './item_inter.js';
import { FOOD } from './item_food.js';
import { GEAR } from './item_gear.js';
import { WEAR } from './item_wear.js';

export const ITEM_DEFS = Object.assign({}, RES, INTER, FOOD, GEAR, WEAR);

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
  for (const it of ITEMS) if (it.cat !== 'place' && it.id !== 'rover' && !ITEM_DEFS[it.id]) console.warn('[items] no icon for ' + it.id);
}
