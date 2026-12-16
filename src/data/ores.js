// Ore deposits on the ground (ore layer, Uint8) mined by drills or by hand with a pickaxe.
// NEVER renumber ids. amount: [min,max] per tile at patch edge/centre.
export const ORES = [
  { id: 1, key: 'iron', name: 'Iron deposit', item: 'iron_ore', amount: [250, 1400], color: '#b0653a' },
  { id: 2, key: 'copper', name: 'Copper deposit', item: 'copper_ore', amount: [250, 1300], color: '#3fae94' },
  { id: 3, key: 'coal', name: 'Coal deposit', item: 'coal', amount: [250, 1200], color: '#262a33' },
  { id: 4, key: 'stone', name: 'Stone quarry', item: 'stone', amount: [300, 1500], color: '#a9a39c' },
  { id: 5, key: 'oil', name: 'Oil seep', item: 'crude_oil', amount: [600, 2500], drill: 'pumpjack', color: '#120d12' },
  { id: 6, key: 'relic', name: 'Relic seam', item: 'relic_scrap', amount: [80, 300], slow: 3, color: '#48d8c8' },
  { id: 7, key: 'sand', name: 'Sand dune', item: 'sand', amount: [400, 1800], color: '#f4dfaa' },
];
export const ORE = {};
export const ORE_BY_ID = [];
for (const o of ORES) { ORE[o.key] = o.id; ORE_BY_ID[o.id] = o; }
