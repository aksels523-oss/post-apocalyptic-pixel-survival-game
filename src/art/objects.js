// World objects `o:<key>:<v>` + UI icons `ui:<name>` (objects art agent).
// See DESIGN.md 4.3 / 8. Helpers live in object_lib.js; content in object_*.js and ui_icons.js.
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
