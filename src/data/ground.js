// Ground types (ground layer, Uint8). NEVER renumber ids — saves depend on them.
// speed: movement multiplier. dig: what a shovel turns it into (+ item). till: hoe-able.
// color: minimap colour. hard: needs a pickaxe to break up (pavement/asphalt/ice).
export const GROUND = [
  { id: 1, key: 'grass', name: 'Grass', speed: 1, dig: { to: 'pit', item: 'dirt' }, till: true, fertile: true, color: '#4f8f3f' },
  { id: 2, key: 'dirt', name: 'Dirt', speed: 1, dig: { to: 'pit', item: 'dirt' }, till: true, fertile: true, color: '#7c5436' },
  { id: 3, key: 'sand', name: 'Sand', speed: 0.92, dig: { to: 'pit', item: 'sand' }, till: false, color: '#e6bf7d' },
  { id: 4, key: 'cracked_earth', name: 'Cracked earth', speed: 1, dig: { to: 'pit', item: 'dirt' }, till: true, fertile: true, color: '#b88a58' },
  { id: 5, key: 'gravel', name: 'Gravel', speed: 1, dig: { to: 'pit', item: 'stone' }, till: false, color: '#8e8282' },
  { id: 6, key: 'snow', name: 'Snow', speed: 0.85, dig: { to: 'dirt', item: null }, till: false, cold: true, color: '#e9f0f7' },
  { id: 7, key: 'ice', name: 'Ice', speed: 1.1, hard: { to: 'water_shallow', item: 'ice' }, till: false, cold: true, color: '#a8dde0' },
  { id: 8, key: 'water_shallow', name: 'Shallow water', speed: 0.55, water: true, fill: { to: 'dirt', n: 2 }, color: '#3a7ea0' },
  { id: 9, key: 'water_deep', name: 'Deep water', speed: 0, water: true, deep: true, fill: { to: 'water_shallow', n: 3 }, color: '#22577f' },
  { id: 10, key: 'mud', name: 'Mud', speed: 0.7, dig: { to: 'pit', item: 'dirt' }, till: true, fertile: true, color: '#5a3a2a' },
  { id: 11, key: 'tilled', name: 'Tilled soil', speed: 0.95, dig: { to: 'pit', item: 'dirt' }, farm: true, fertile: true, color: '#613a22' },
  { id: 12, key: 'tilled_wet', name: 'Watered soil', speed: 0.95, dig: { to: 'pit', item: 'dirt' }, farm: true, wet: true, fertile: true, color: '#3d2418' },
  { id: 13, key: 'pit', name: 'Dug pit', speed: 0.6, pit: true, fill: { to: 'dirt', n: 1 }, color: '#3b2620' },
  { id: 14, key: 'asphalt', name: 'Old asphalt', speed: 1.2, hard: { to: 'gravel', item: 'stone' }, color: '#4b5361' },
  { id: 15, key: 'pavement', name: 'Old pavement', speed: 1.15, hard: { to: 'gravel', item: 'stone' }, color: '#8e8a86' },
  { id: 16, key: 'dead_soil', name: 'Dead soil', speed: 1, dig: { to: 'pit', item: 'dirt' }, till: true, fertile: true, color: '#64554e' },
  { id: 17, key: 'moss', name: 'Moss', speed: 1, dig: { to: 'pit', item: 'dirt' }, till: true, fertile: true, color: '#2f6b3a' },
  { id: 18, key: 'rock_floor', name: 'Bedrock', speed: 1, color: '#6d7787' },
  { id: 19, key: 'tar', name: 'Tar seep', speed: 0.6, color: '#241a22' },
];

// Render types used by the dual-grid ground renderer, in precedence order (low → high).
// Higher types are drawn over lower ones at the edges.
export const GROUND_RENDER = [
  'water_deep', 'water_shallow', 'ice', 'pit', 'tar', 'mud', 'rock_floor', 'gravel', 'asphalt', 'pavement',
  'cracked_earth', 'sand', 'dirt', 'dead_soil', 'tilled', 'tilled_wet', 'moss', 'grass_dry', 'grass', 'grass_lush', 'snow',
];
export const WATER_RENDER = new Set(['water_deep', 'water_shallow']);

export const G = {}; // key -> id
export const GROUND_BY_ID = [];
for (const g of GROUND) { G[g.key] = g.id; GROUND_BY_ID[g.id] = g; }

const RENDER_INDEX = {};
GROUND_RENDER.forEach((k, i) => { RENDER_INDEX[k] = i; });
export { RENDER_INDEX };

// Which render type a tile shows, given its ground id and life (0..3).
export function groundRenderType(gid, life) {
  const g = GROUND_BY_ID[gid];
  if (!g) return 'dirt';
  if (g.key === 'grass') return life >= 3 ? 'grass_lush' : life >= 2 ? 'grass' : 'grass_dry';
  return g.key;
}
