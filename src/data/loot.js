// Loot tables. rolls: [min,max] picks; entries weighted by w; n: [min,max] count.
export const LOOT = {
  crate: { rolls: [2, 4], entries: [
    { item: 'scrap', n: [2, 5], w: 10 }, { item: 'wood', n: [2, 6], w: 6 }, { item: 'rope', n: [1, 3], w: 5 },
    { item: 'cloth', n: [1, 3], w: 5 }, { item: 'canned_food', n: [1, 2], w: 5 }, { item: 'bandage', n: [1, 2], w: 4 },
    { item: 'seed_potato', n: [2, 4], w: 3 }, { item: 'seed_carrot', n: [2, 4], w: 3 }, { item: 'seed_tomato', n: [1, 3], w: 2 },
    { item: 'seed_corn', n: [1, 3], w: 2 }, { item: 'seed_cotton', n: [1, 3], w: 2 }, { item: 'bolt', n: [3, 8], w: 2 },
    { item: 'iron_plate', n: [1, 4], w: 3 }, { item: 'gear', n: [1, 2], w: 2 }, { item: 'wire', n: [2, 5], w: 3 },
    { item: 'coal', n: [2, 5], w: 3 }, { item: 'scrip', n: [4, 12], w: 4 }, { item: 'clean_water', n: [1, 2], w: 4 },
    { item: 'relic_scrap', n: [1, 2], w: 1 }, { item: 'blueprint', n: [1, 1], w: 0.4 },
  ] },
  cabinet: { rolls: [1, 3], entries: [
    { item: 'wire', n: [2, 6], w: 6 }, { item: 'circuit', n: [1, 2], w: 4 }, { item: 'scrap', n: [2, 4], w: 6 },
    { item: 'bandage', n: [1, 3], w: 4 }, { item: 'medkit', n: [1, 1], w: 1 }, { item: 'glass', n: [1, 3], w: 3 },
    { item: 'battery', n: [1, 1], w: 1 }, { item: 'scrip', n: [5, 15], w: 4 }, { item: 'goggles', n: [1, 1], w: 0.6 },
    { item: 'leather_jacket', n: [1, 1], w: 0.5 }, { item: 'mod_sharp', n: [1, 1], w: 0.6 }, { item: 'mod_balance', n: [1, 1], w: 0.6 },
    { item: 'blueprint', n: [1, 1], w: 0.6 }, { item: 'power_cell', n: [1, 1], w: 0.4 },
  ] },
  fridge: { rolls: [1, 3], entries: [
    { item: 'canned_food', n: [1, 3], w: 8 }, { item: 'clean_water', n: [1, 3], w: 6 }, { item: 'jerky', n: [1, 2], w: 3 },
    { item: 'seed_tomato', n: [1, 2], w: 2 }, { item: 'honey', n: [1, 1], w: 1 }, { item: 'scrap', n: [1, 2], w: 2 },
  ] },
  vending: { rolls: [2, 3], entries: [
    { item: 'canned_food', n: [1, 2], w: 6 }, { item: 'clean_water', n: [2, 4], w: 8 }, { item: 'scrip', n: [8, 20], w: 6 },
    { item: 'plastic', n: [1, 3], w: 3 }, { item: 'glass', n: [1, 2], w: 2 },
  ] },
  terminal: { rolls: [1, 2], entries: [
    { item: 'relic_scrap', n: [1, 3], w: 8 }, { item: 'circuit', n: [1, 3], w: 6 }, { item: 'adv_circuit', n: [1, 1], w: 1 },
    { item: 'blueprint', n: [1, 1], w: 2 }, { item: 'power_cell', n: [1, 1], w: 1.5 }, { item: 'data_red', n: [2, 5], w: 3 },
    { item: 'data_green', n: [1, 3], w: 1.2 },
  ] },
  cache: { rolls: [3, 5], entries: [
    { item: 'canned_food', n: [2, 4], w: 6 }, { item: 'clean_water', n: [2, 4], w: 6 }, { item: 'scrip', n: [15, 40], w: 6 },
    { item: 'bullet', n: [6, 14], w: 3 }, { item: 'medkit', n: [1, 2], w: 3 }, { item: 'steel_plate', n: [2, 5], w: 3 },
    { item: 'power_cell', n: [1, 2], w: 2 }, { item: 'relic_scrap', n: [2, 5], w: 4 }, { item: 'blueprint', n: [1, 1], w: 2 },
    { item: 'backpack', n: [1, 1], w: 0.8 }, { item: 'mod_lucky', n: [1, 1], w: 0.8 }, { item: 'sapling_fruit', n: [1, 2], w: 2 },
  ] },
  raider_camp: { rolls: [4, 6], entries: [
    { item: 'scrip', n: [20, 50], w: 6 }, { item: 'bullet', n: [6, 18], w: 4 }, { item: 'bolt', n: [6, 18], w: 4 },
    { item: 'steel_plate', n: [2, 6], w: 3 }, { item: 'canned_food', n: [2, 5], w: 4 }, { item: 'medkit', n: [1, 2], w: 3 },
    { item: 'blueprint', n: [1, 1], w: 2 }, { item: 'pipe_rifle', n: [1, 1], w: 0.6 }, { item: 'scrap_armor', n: [1, 1], w: 1 },
    { item: 'power_cell', n: [1, 1], w: 1 },
  ] },
  survivor_camp: { rolls: [2, 3], entries: [
    { item: 'seed_wheat', n: [2, 5], w: 4 }, { item: 'seed_corn', n: [2, 4], w: 4 }, { item: 'rope', n: [2, 4], w: 3 },
    { item: 'bread', n: [1, 3], w: 3 }, { item: 'cloth', n: [2, 4], w: 3 }, { item: 'sapling_fruit', n: [1, 1], w: 1 },
  ] },
};

// Trader stock pool: price is derived from item value × markup. weight = how often offered.
export const TRADER_STOCK = [
  { item: 'seed_potato', n: [4, 8], w: 4 }, { item: 'seed_carrot', n: [4, 8], w: 4 }, { item: 'seed_tomato', n: [3, 6], w: 3 },
  { item: 'seed_corn', n: [3, 6], w: 3 }, { item: 'seed_wheat', n: [4, 8], w: 3 }, { item: 'seed_cotton', n: [3, 6], w: 3 },
  { item: 'sapling_fruit', n: [1, 3], w: 2 }, { item: 'sapling_birch', n: [1, 3], w: 2 }, { item: 'flower_seeds', n: [4, 10], w: 2 },
  { item: 'canned_food', n: [2, 5], w: 3 }, { item: 'bread', n: [2, 5], w: 2 }, { item: 'clean_water', n: [3, 6], w: 3 },
  { item: 'medkit', n: [1, 3], w: 2 }, { item: 'bullet', n: [10, 30], w: 2 }, { item: 'bolt', n: [10, 30], w: 2 },
  { item: 'relic_scrap', n: [2, 6], w: 3 }, { item: 'power_cell', n: [1, 2], w: 2 }, { item: 'blueprint', n: [1, 1], w: 1.5 },
  { item: 'steel_plate', n: [4, 10], w: 2 }, { item: 'plastic', n: [4, 10], w: 2 }, { item: 'circuit', n: [4, 10], w: 2 },
  { item: 'leather', n: [4, 10], w: 2 }, { item: 'mod_sharp', n: [1, 1], w: 1 }, { item: 'mod_balance', n: [1, 1], w: 1 },
  { item: 'mod_reach', n: [1, 1], w: 1 }, { item: 'mod_lucky', n: [1, 1], w: 0.6 }, { item: 'backpack', n: [1, 1], w: 0.6 },
  { item: 'fur_coat', n: [1, 1], w: 0.6 }, { item: 'lantern', n: [1, 1], w: 1 }, { item: 'fuel_cell', n: [2, 5], w: 1 },
];
