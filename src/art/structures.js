// Structures art: built blocks (walls, window, fences, doors, sandbags, hedge), structures of the
// basics / furniture / decor / farming / defense / special categories (+ research_terminal), and icons.
// TODO (structures agent):
//   [x] built blocks b:* (walls x4, window, fences x2, sandbags, hedge, doors, gate)
//   [x] basics + furniture, decor + farming, defense + special (except terraformer)
//   [x] terraformer s:terraformer:0:0..7 (+ :off)
//   [x] icons i:<key> for all my structures and built blocks
//   [ ] preview scenes in tools/scenes/structures.js (house, defense, icons)
import { registerBlocks, registerBlockIcons, BLOCK_PAINTS } from './struct_blocks.js';
import { registerIcons, iconOf } from './struct_icons.js';
import { STRUCTURES } from '../data/structures.js';
import { registerFurniture, FURN_PAINT } from './struct_furn.js';
import { registerDecor, DECOR_PAINT } from './struct_decor.js';
import { registerDefense, DEF_PAINT, TURRET_TIPS, RADIO_BEACON } from './struct_def.js';
import { registerTerraformer } from './struct_terra.js';

export const STRUCT_PAINT = { ...FURN_PAINT, ...DECOR_PAINT, ...DEF_PAINT };
export { BLOCK_PAINTS };

// Engine info. Light emitter positions are pixel offsets from the sprite anchor (footprint top-left).
// anim: idle = frame shown when inactive, loop = frames cycled while active, off = optional unlit key suffix.
export const STRUCT_ART_INFO = {
  campfire: { light: [8, 7], loop: [0, 1, 2, 3], off: 's:campfire:0:off' },
  kitchen: { light: [8, 7], loop: [0, 1] },
  research_terminal: { light: [16, -5], loop: [0, 1, 2, 3], off: 's:research_terminal:0:off' },
  outpost_flag: { loop: [0, 1, 2, 3] },
  clock: { loop: [0, 1] },
  banner: { loop: [0, 1, 2, 3] },
  fountain: { loop: [0, 1, 2, 3] },
  wind_chime: { loop: [0, 1, 2, 3] },
  oil_lamp: { light: [8, 6], loop: [0, 1] },
  garden_lantern: { light: [8, 0], loop: [0, 1] },
  torch_stand: { light: [8, -4], loop: [0, 1, 2, 3] },
  electric_lamp: { light: [8, -7], off: 's:electric_lamp:0:off' },
  lamp_post: { light: [8, -24], off: 's:lamp_post:0:off' },
  string_lights: { light: [8, -9], loop: [0, 1], off: 's:string_lights:0:off' },
  sprinkler: { idle: 0, loop: [1, 2, 3] },
  compost_bin: { loop: [0, 1] },
  rain_collector: { loop: [0, 1] },
  water_pump: { loop: [0, 1, 2, 3], note: 'rot = side of the intake pipe (toward the water)' },
  purifier: { loop: [0, 1, 2, 3] },
  beehive: { loop: [0, 1] },
  spike_trap: { note: 'frame 0 = retracted, 1 = extended' },
  turret_gun: { idle: 0, loop: [0, 1, 2, 3], fire: [4, 5, 6, 7], tips: TURRET_TIPS, note: 'rot 0..3 = aim E,S,W,N; tips = barrel tip offset per rot' },
  turret_arc: { light: [16, -14], loop: [0, 1, 2, 3], off: 's:turret_arc:<rot>:off' },
  floodlight: { light: [8, -17], off: 's:floodlight:0:off' },
  radio_station: { light: RADIO_BEACON, loop: [0, 1, 2, 3], off: 's:radio_station:0:off' },
  bloom_emitter: { light: [8, -2], loop: [0, 1, 2, 3], off: 's:bloom_emitter:0:off' },
  terraformer: { light: [40, -35], loop: [0, 1, 2, 3, 4, 5, 6, 7], off: 's:terraformer:0:off' },
  couch: { note: 'couch/bench face (rot+1)&3: rot0 faces S (2x1), rot1 W, rot2 N, rot3 E' },
  bench: { note: 'see couch' },
};

export function register(S) {
  const src = new Map();   // key:rot:frame -> Px (kept for icon generation)
  const add = (key, rot, frame, px, top) => { src.set(`${key}:${rot}:${frame}`, px); S.add(`s:${key}:${rot}:${frame}`, px, 0, top, STRUCT_PAINT[key] ? { paint: STRUCT_PAINT[key] } : {}); };
  const MINE = new Set(['basics', 'furniture', 'decor', 'farming', 'defense', 'special']);
  const keys = STRUCTURES.filter((s) => MINE.has(s.cat) || s.key === 'research_terminal').map((s) => s.key);
  const parts = [
    () => registerBlocks(S),
    () => registerFurniture(S, add),
    () => registerDecor(S, add),
    () => registerDefense(S, add),
    () => registerTerraformer(S, add),
    () => registerIcons(S, src, keys),
    () => registerBlockIcons(S, iconOf),
  ];
  for (const f of parts) { try { f(); } catch (e) { console.error('[structures] part failed', e && e.stack || e); } }
}
