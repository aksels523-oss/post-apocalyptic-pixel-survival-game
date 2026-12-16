// Solid blocks (block layer, Uint8). NEVER renumber ids.
// hp: damage to break. tool: which tool is effective ('pick','axe','hammer'); others do 25%.
// group: autotile connect group (blocks connect to same group). built: player-placed (has an item).
// drops: [{item, n:[min,max], p:chance}]. paint: wall uses PAINT mask colours.
export const BLOCKS = [
  // ---- natural ----
  { id: 1, key: 'rock', name: 'Rock', hp: 90, tool: 'pick', group: 'rock', drops: [{ item: 'stone', n: [2, 3] }, { item: 'coal', n: [1, 1], p: 0.08 }, { item: 'iron_ore', n: [1, 1], p: 0.06 }], color: '#6d7787' },
  { id: 2, key: 'rock_iron', name: 'Iron vein', hp: 110, tool: 'pick', group: 'rock', drops: [{ item: 'iron_ore', n: [2, 4] }, { item: 'stone', n: [1, 1] }], color: '#a0603a' },
  { id: 3, key: 'rock_copper', name: 'Copper vein', hp: 110, tool: 'pick', group: 'rock', drops: [{ item: 'copper_ore', n: [2, 4] }, { item: 'stone', n: [1, 1] }], color: '#3fa08a' },
  { id: 4, key: 'rock_coal', name: 'Coal seam', hp: 100, tool: 'pick', group: 'rock', drops: [{ item: 'coal', n: [2, 4] }, { item: 'stone', n: [1, 1] }], color: '#2f3440' },
  { id: 5, key: 'rock_relic', name: 'Relic seam', hp: 160, tool: 'pick', group: 'rock', drops: [{ item: 'relic_scrap', n: [1, 3] }, { item: 'stone', n: [1, 2] }, { item: 'power_cell', n: [1, 1], p: 0.1 }], color: '#48d8c8' },
  { id: 6, key: 'ruin_concrete', name: 'Ruined wall', hp: 120, tool: 'pick', group: 'ruin', drops: [{ item: 'stone', n: [1, 2] }, { item: 'scrap', n: [1, 2] }, { item: 'wire', n: [1, 2], p: 0.15 }], color: '#8e8282' },
  { id: 7, key: 'ruin_brick', name: 'Ruined brickwork', hp: 100, tool: 'pick', group: 'ruin', drops: [{ item: 'brick', n: [1, 2] }, { item: 'stone', n: [0, 1] }], color: '#a8472a' },
  { id: 8, key: 'ice_block', name: 'Ice', hp: 60, tool: 'pick', group: 'ice', drops: [{ item: 'ice', n: [2, 3] }], color: '#c9d6e6' },
  { id: 9, key: 'sandstone', name: 'Sandstone', hp: 80, tool: 'pick', group: 'rock', drops: [{ item: 'stone', n: [1, 2] }, { item: 'sand', n: [1, 2] }], color: '#cf9a57' },

  // ---- built (each has a same-named item) ----
  { id: 20, key: 'wall_wood', name: 'Wooden wall', hp: 140, tool: 'hammer', group: 'wall', built: true, paint: true, drops: [{ item: 'wall_wood', n: [1, 1] }], color: '#8a5630' },
  { id: 21, key: 'wall_brick', name: 'Brick wall', hp: 320, tool: 'hammer', group: 'wall', built: true, paint: true, drops: [{ item: 'wall_brick', n: [1, 1] }], color: '#a8472a' },
  { id: 22, key: 'wall_metal', name: 'Metal wall', hp: 520, tool: 'hammer', group: 'wall', built: true, paint: true, drops: [{ item: 'wall_metal', n: [1, 1] }], color: '#6d7787' },
  { id: 23, key: 'wall_concrete', name: 'Concrete wall', hp: 800, tool: 'hammer', group: 'wall', built: true, paint: true, drops: [{ item: 'wall_concrete', n: [1, 1] }], color: '#b3a8a2' },
  { id: 24, key: 'window', name: 'Window', hp: 120, tool: 'hammer', group: 'wall', built: true, paint: true, window: true, drops: [{ item: 'window', n: [1, 1] }], color: '#67aec2' },
  { id: 25, key: 'fence_wood', name: 'Wooden fence', hp: 90, tool: 'hammer', group: 'fence', built: true, fence: true, paint: true, drops: [{ item: 'fence_wood', n: [1, 1] }], color: '#b57a45' },
  { id: 26, key: 'fence_metal', name: 'Chain fence', hp: 260, tool: 'hammer', group: 'fence', built: true, fence: true, drops: [{ item: 'fence_metal', n: [1, 1] }], color: '#96a0ae' },
  { id: 27, key: 'door_wood', name: 'Wooden door', hp: 160, tool: 'hammer', group: 'wall', built: true, door: true, paint: true, drops: [{ item: 'door_wood', n: [1, 1] }], color: '#b57a45' },
  { id: 28, key: 'door_metal', name: 'Metal door', hp: 500, tool: 'hammer', group: 'wall', built: true, door: true, paint: true, drops: [{ item: 'door_metal', n: [1, 1] }], color: '#96a0ae' },
  { id: 29, key: 'gate_wood', name: 'Fence gate', hp: 90, tool: 'hammer', group: 'fence', built: true, fence: true, door: true, paint: true, drops: [{ item: 'gate_wood', n: [1, 1] }], color: '#b57a45' },
  { id: 30, key: 'sandbags', name: 'Sandbags', hp: 300, tool: 'hammer', group: 'sandbags', built: true, low: true, drops: [{ item: 'sandbags', n: [1, 1] }], color: '#a89a5c' },
  { id: 31, key: 'hedge', name: 'Hedge', hp: 80, tool: 'axe', group: 'hedge', built: true, drops: [{ item: 'hedge', n: [1, 1] }], color: '#2f6b3a' },
];
export const B = {};
export const BLOCK_BY_ID = [];
for (const b of BLOCKS) { B[b.key] = b.id; BLOCK_BY_ID[b.id] = b; }
// Blocks that make a room "enclosed" for shelter detection.
export const isEnclosing = (id) => { const b = BLOCK_BY_ID[id]; return !!b && !b.fence && !b.low; };
// Blocks projectiles can fly over.
export const isLow = (id) => { const b = BLOCK_BY_ID[id]; return !!b && (b.fence || b.low); };
