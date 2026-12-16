// Natural / world objects (obj layer, Uint8), 1x1 footprint. NEVER renumber ids.
// solid: blocks movement. hp: hits to clear (with right tool). tool: 'axe'|'pick'|'shovel'|'hand'.
// drops: on destroy. harvest: interact to collect without destroying (regrows).
// variants: art variants by biome suffix. light: emits light at night.
// crop: farm crop (odata low 3 bits = stage 0..4, bit 3 = watered today).
export const OBJECTS = [
  { id: 1, key: 'tree_oak', name: 'Broadleaf tree', solid: true, tall: true, hp: 60, tool: 'axe', drops: [{ item: 'wood', n: [4, 6] }, { item: 'sapling_oak', n: [1, 1], p: 0.45 }, { item: 'fiber', n: [1, 2], p: 0.5 }], variants: ['autumn'], color: '#2f6b3a' },
  { id: 2, key: 'tree_pine', name: 'Pine', solid: true, tall: true, hp: 55, tool: 'axe', drops: [{ item: 'wood', n: [4, 5] }, { item: 'sapling_pine', n: [1, 1], p: 0.45 }], variants: ['snow'], color: '#1f4a35' },
  { id: 3, key: 'tree_dead', name: 'Dead tree', solid: true, tall: true, hp: 40, tool: 'axe', drops: [{ item: 'wood', n: [3, 4] }], variants: ['snow'], color: '#64554e' },
  { id: 4, key: 'tree_birch', name: 'Pale birch', solid: true, tall: true, hp: 50, tool: 'axe', drops: [{ item: 'wood', n: [3, 5] }, { item: 'sapling_oak', n: [1, 1], p: 0.3 }], color: '#c3cad3' },
  { id: 5, key: 'tree_fruit', name: 'Apple tree', solid: true, tall: true, hp: 50, tool: 'axe', harvest: { item: 'apple', n: [2, 4], regrowHours: 48 }, drops: [{ item: 'wood', n: [3, 4] }, { item: 'sapling_fruit', n: [1, 1], p: 0.6 }], color: '#4f8f3f' },
  { id: 6, key: 'sapling', name: 'Sapling', solid: false, hp: 5, tool: 'hand', grow: { hours: 72 }, drops: [{ item: 'sapling_oak', n: [1, 1] }], color: '#7fb04a' }, // odata: 0 oak 1 pine 2 fruit 3 birch
  { id: 7, key: 'bush', name: 'Shrub', solid: true, hp: 10, tool: 'axe', drops: [{ item: 'fiber', n: [2, 3] }, { item: 'wood', n: [0, 1] }], variants: ['snow', 'dry'], color: '#2f6b3a' },
  { id: 8, key: 'berry_bush', name: 'Berry bush', solid: true, hp: 10, tool: 'axe', harvest: { item: 'berries', n: [2, 4], regrowHours: 30 }, drops: [{ item: 'fiber', n: [2, 3] }, { item: 'berries', n: [0, 2] }], color: '#a82b32' },
  { id: 9, key: 'dead_bush', name: 'Dry scrub', solid: false, hp: 4, tool: 'hand', drops: [{ item: 'fiber', n: [1, 2] }, { item: 'wood', n: [0, 1], p: 0.4 }], color: '#857467' },
  { id: 10, key: 'tall_grass', name: 'Tall grass', solid: false, hp: 2, tool: 'hand', drops: [{ item: 'fiber', n: [1, 2] }, { item: 'seed_wheat', n: [1, 1], p: 0.04 }, { item: 'seed_potato', n: [1, 1], p: 0.03 }, { item: 'seed_carrot', n: [1, 1], p: 0.03 }, { item: 'flower_seeds', n: [1, 1], p: 0.03 }], variants: ['dry', 'snow'], color: '#4f8f3f' },
  { id: 11, key: 'flowers', name: 'Wildflowers', solid: false, hp: 1, tool: 'hand', drops: [{ item: 'flower_seeds', n: [1, 1], p: 0.5 }], color: '#d66a9a' }, // odata = colour variant 0..3
  { id: 12, key: 'rock_small', name: 'Boulder', solid: true, hp: 30, tool: 'pick', drops: [{ item: 'stone', n: [2, 4] }, { item: 'coal', n: [1, 1], p: 0.05 }], variants: ['snow', 'red'], color: '#96a0ae' },
  { id: 13, key: 'rubble', name: 'Rubble', solid: true, hp: 26, tool: 'pick', drops: [{ item: 'stone', n: [1, 3] }, { item: 'scrap', n: [1, 2] }, { item: 'wire', n: [1, 1], p: 0.12 }], color: '#b3a8a2' },
  { id: 14, key: 'scrap_heap', name: 'Scrap heap', solid: true, hp: 30, tool: 'pick', drops: [{ item: 'scrap', n: [3, 5] }, { item: 'wire', n: [1, 2], p: 0.3 }, { item: 'gear', n: [1, 1], p: 0.15 }], color: '#a8472a' },
  { id: 15, key: 'wreck_car_l', name: 'Car wreck', solid: true, hp: 70, tool: 'pick', pair: 1, drops: [{ item: 'scrap', n: [4, 7] }, { item: 'wire', n: [1, 3] }, { item: 'plastic', n: [0, 1], p: 0.3 }, { item: 'battery', n: [1, 1], p: 0.05 }], color: '#7a2f1d' },
  { id: 16, key: 'wreck_car_r', name: 'Car wreck', solid: true, hp: 70, tool: 'pick', pair: -1, drops: [], color: '#7a2f1d' },
  { id: 17, key: 'crate_loot', name: 'Old crate', solid: true, hp: 8, tool: 'any', interact: 'loot', loot: 'crate', color: '#8a5630' },
  { id: 18, key: 'cabinet_loot', name: 'Rusty cabinet', solid: true, hp: 12, tool: 'any', interact: 'loot', loot: 'cabinet', color: '#6d7787' },
  { id: 19, key: 'terminal_old', name: 'Old-world terminal', solid: true, hp: 40, tool: 'pick', interact: 'terminal', loot: 'terminal', light: { r: 2.5, color: '#48d8c8' }, drops: [{ item: 'relic_scrap', n: [1, 2] }, { item: 'circuit', n: [1, 2] }], color: '#1fa4a3' },
  { id: 20, key: 'mushroom', name: 'Mushrooms', solid: false, hp: 1, tool: 'hand', drops: [{ item: 'mushroom', n: [1, 2] }], color: '#c49bd6' },
  { id: 21, key: 'spineweed', name: 'Spineweed', solid: true, hp: 8, tool: 'axe', drops: [{ item: 'fiber', n: [2, 3] }, { item: 'dirty_water', n: [0, 1], p: 0.5 }], color: '#807444' },
  { id: 22, key: 'reeds', name: 'Reeds', solid: false, hp: 2, tool: 'hand', drops: [{ item: 'fiber', n: [2, 3] }, { item: 'seed_cotton', n: [1, 1], p: 0.06 }], color: '#a89a5c' },
  { id: 23, key: 'glowcap', name: 'Glowcap', solid: false, hp: 1, tool: 'hand', light: { r: 2, color: '#7fe0ff' }, drops: [{ item: 'glowcap', n: [1, 1] }], color: '#48d8c8' },
  { id: 24, key: 'lore_cache', name: 'Datapad', solid: false, hp: 1, tool: 'any', interact: 'lore', light: { r: 1.2, color: '#48d8c8' }, color: '#48d8c8' },
  { id: 25, key: 'streetlight', name: 'Broken streetlight', solid: true, tall: true, hp: 30, tool: 'pick', drops: [{ item: 'scrap', n: [2, 3] }, { item: 'wire', n: [1, 2] }, { item: 'glass', n: [0, 1] }], color: '#4b5361' },
  { id: 26, key: 'sign_old', name: 'Faded sign', solid: true, hp: 10, tool: 'pick', drops: [{ item: 'scrap', n: [1, 2] }], color: '#d06a3a' }, // odata = text variant
  { id: 27, key: 'barrel', name: 'Rusty barrel', solid: true, hp: 14, tool: 'pick', drops: [{ item: 'scrap', n: [1, 2] }, { item: 'crude_oil', n: [1, 2], p: 0.25 }], color: '#7a2f1d' },
  { id: 28, key: 'tires', name: 'Tire pile', solid: true, hp: 12, tool: 'pick', drops: [{ item: 'plastic', n: [0, 1], p: 0.4 }, { item: 'scrap', n: [0, 1] }], color: '#2f3440' },
  { id: 29, key: 'bones', name: 'Old bones', solid: false, hp: 1, tool: 'hand', drops: [{ item: 'bone', n: [1, 3] }], color: '#d6cdc4' },
  { id: 30, key: 'robot_wreck', name: 'Old machine husk', solid: true, tall: true, hp: 90, tool: 'pick', drops: [{ item: 'scrap', n: [4, 6] }, { item: 'relic_scrap', n: [1, 2] }, { item: 'gear', n: [1, 3] }, { item: 'circuit', n: [0, 2] }, { item: 'power_cell', n: [1, 1], p: 0.12 }], color: '#136a74' },
  { id: 31, key: 'cactus', name: 'Barrel cactus', solid: true, hp: 10, tool: 'axe', drops: [{ item: 'fiber', n: [1, 2] }, { item: 'clean_water', n: [0, 1], p: 0.35 }], color: '#4f8f3f' },
  { id: 32, key: 'pillar', name: 'Broken pillar', solid: true, tall: true, hp: 60, tool: 'pick', drops: [{ item: 'stone', n: [3, 5] }], color: '#b3a8a2' },
  { id: 33, key: 'vending', name: 'Dead vending machine', solid: true, tall: true, hp: 30, tool: 'pick', interact: 'loot', loot: 'vending', drops: [{ item: 'scrap', n: [2, 4] }, { item: 'glass', n: [0, 2] }], color: '#a82b32' },
  { id: 34, key: 'fridge_loot', name: 'Old fridge', solid: true, tall: true, hp: 20, tool: 'pick', interact: 'loot', loot: 'fridge', drops: [{ item: 'scrap', n: [2, 3] }], color: '#c3cad3' },
  { id: 35, key: 'cache_buried', name: 'Buried cache', solid: false, hp: 3, tool: 'shovel', interact: 'loot', loot: 'cache', color: '#d9a56a' },

  // ---- crops (odata: bits 0..2 stage 0..4 ; bit 3 watered today ; bit 4 fertilized) ----
  { id: 40, key: 'crop_potato', name: 'Potato', crop: { seed: 'seed_potato', item: 'potato', n: [2, 4], hours: 60, stages: 5, seedBack: [1, 2] }, hp: 1, tool: 'hand', color: '#7fb04a' },
  { id: 41, key: 'crop_carrot', name: 'Carrot', crop: { seed: 'seed_carrot', item: 'carrot', n: [2, 3], hours: 48, stages: 5, seedBack: [1, 2] }, hp: 1, tool: 'hand', color: '#ee9a5a' },
  { id: 42, key: 'crop_corn', name: 'Corn', crop: { seed: 'seed_corn', item: 'corn', n: [2, 3], hours: 84, stages: 5, seedBack: [1, 2] }, hp: 1, tool: 'hand', tall: true, color: '#e8c43c' },
  { id: 43, key: 'crop_wheat', name: 'Wheat', crop: { seed: 'seed_wheat', item: 'wheat', n: [2, 4], hours: 54, stages: 5, seedBack: [1, 2] }, hp: 1, tool: 'hand', color: '#cfc184' },
  { id: 44, key: 'crop_tomato', name: 'Tomato', crop: { seed: 'seed_tomato', item: 'tomato', n: [2, 4], hours: 66, stages: 5, seedBack: [1, 2] }, hp: 1, tool: 'hand', color: '#dd4b45' },
  { id: 45, key: 'crop_cotton', name: 'Cotton', crop: { seed: 'seed_cotton', item: 'cotton', n: [2, 3], hours: 72, stages: 5, seedBack: [1, 2] }, hp: 1, tool: 'hand', color: '#e9f0f7' },
  { id: 46, key: 'crop_flowers', name: 'Flower bed', crop: { seed: 'flower_seeds', item: 'flower_seeds', n: [1, 2], hours: 36, stages: 5, seedBack: [0, 0], decor: true }, hp: 1, tool: 'hand', color: '#f29bc0' },
];
export const O = {};
export const OBJ_BY_ID = [];
for (const o of OBJECTS) { O[o.key] = o.id; OBJ_BY_ID[o.id] = o; }
export const SEED_TO_CROP = {};
for (const o of OBJECTS) if (o.crop) SEED_TO_CROP[o.crop.seed] = o.key;
export const SAPLING_TYPES = { sapling_oak: 0, sapling_pine: 1, sapling_fruit: 2, sapling_birch: 3 };
export const SAPLING_GROWS_INTO = ['tree_oak', 'tree_pine', 'tree_fruit', 'tree_birch'];
