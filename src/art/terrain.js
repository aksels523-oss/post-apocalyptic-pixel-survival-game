// Terrain art (owner: terrain agent). Ground dual-grid tiles, water/shore animation, ore overlays,
// floors + floor icons, natural blocks and damage cracks. See DESIGN.md 4.1/4.2 and section 8.
import { registerGround } from './terrain_ground.js';
import { registerWater } from './terrain_water.js';
import { registerOres } from './terrain_ores.js';
import { registerFloors } from './terrain_floors.js';
import { registerBlocks } from './terrain_blocks.js';

export function register(S) {
  registerGround(S);
  registerWater(S);
  registerOres(S);
  registerFloors(S);
  registerBlocks(S);
}
