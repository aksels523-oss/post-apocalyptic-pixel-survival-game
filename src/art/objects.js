// World objects `o:<key>:<v>` + UI icons `ui:<name>` (objects art agent).
// See DESIGN.md 4.3 / 8. Helpers live in object_lib.js; content in object_*.js and ui_icons.js.
// TODO (objects agent):
//  [x] trees, bushes, saplings, plants, crops, ruins/props, ui icons (all keys registered)
//  [x] coverage verified: node tools/sheet.mjs --scene coverage --only objects  (135/135 o:, 92 ui:)
//  [x] crops reviewed (corn leaves arch, wheat upright); [x] scenes: gallery, crops, biomes, ui, coverage
//  [x] polish: dead_bush (airy twigs), cactus (longitude ribs)
//  [x] berry_bush variants share one shape so :picked matches (tree_fruit already did)
//  [ ] optional polish: wheat heads vary in height; scrap_heap reads a bit blobby
import { registerTrees } from './object_flora.js';
import { registerPlants } from './object_plants.js';
import { registerRuins } from './object_ruins.js';
import { registerUiIcons } from './ui_icons.js';

export function register(S) {
  registerTrees(S);
  registerPlants(S);
  registerRuins(S);
  registerUiIcons(S);
}
