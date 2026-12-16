// Terrain art (owner: terrain agent). Ground dual-grid tiles, water/shore animation, ore overlays,
// floors + floor icons, natural blocks and damage cracks. See DESIGN.md 4.1/4.2 and section 8.
import { registerGround } from './terrain_ground.js';

export function register(S) {
  registerGround(S);
}
