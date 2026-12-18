// Built structures (live in world.structures). Each is placed from an item with the same key.
// w,h: footprint (swapped for odd rotations when rotates && w!==h). art.top: px of sprite above the
// footprint. art.frames: animation frames when working. kind: behaviour. solid: blocks movement.
// station: crafting station id for hand-crafting nearby. power: kW drawn while working
// (negative = produced). noise: noise while working (attracts ghouls). light:{r,color,power?}.
// heat: temperature bonus (°C) within heatR tiles. paint: has PAINT mask colours.
// slots: {in,out,fuel,store}. group: recipe group for machines. onOre: needs ore under it.
export const STRUCTURE_CATS = [
  { key: 'basics', name: 'Basics' },
  { key: 'walls', name: 'Walls & doors' },
  { key: 'floors', name: 'Floors & paths' },
  { key: 'furniture', name: 'Furniture' },
  { key: 'decor', name: 'Decor' },
  { key: 'farming', name: 'Farming' },
  { key: 'logistics', name: 'Logistics' },
  { key: 'production', name: 'Production' },
  { key: 'power', name: 'Power' },
  { key: 'defense', name: 'Defense' },
  { key: 'special', name: 'Special' },
];

const S = (key, name, cat, o) => ({ key, name, cat, w: 1, h: 1, rotates: false, solid: true, hp: 100, art: { top: 8, frames: 1 }, ...o });

export const STRUCTURES = [
  // ---------------- basics ----------------
  S('campfire', 'Campfire', 'basics', { kind: 'campfire', station: 'fire', hp: 60, art: { top: 6, frames: 4 }, slots: { fuel: 1 }, light: { r: 6.5, color: '#ffb35c' }, heat: 14, heatR: 4, desc: 'Cook food, boil water, keep warm. Burns wood or coal.' }),
  S('workbench', 'Workbench', 'basics', { kind: 'station', station: 'workbench', w: 2, h: 1, hp: 150, art: { top: 10 }, desc: 'Craft tools, furniture and machines.' }),
  S('anvil', 'Anvil', 'basics', { kind: 'station', station: 'anvil', hp: 300, art: { top: 6 }, desc: 'Forge metal tools, weapons and armour.' }),
  S('loom', 'Loom', 'basics', { kind: 'station', station: 'loom', w: 2, h: 1, hp: 120, art: { top: 14 }, desc: 'Weave cloth, sew clothing and bags.' }),
  S('tinker_bench', 'Tinker bench', 'basics', { kind: 'station', station: 'tinker', w: 2, h: 1, hp: 160, art: { top: 12 }, desc: 'Build ammo, gadgets and gear mods. Apply mods to tools and weapons here.' }),
  S('kitchen', 'Kitchen stove', 'basics', { kind: 'station', station: 'kitchen', w: 2, h: 1, hp: 180, art: { top: 12, frames: 2 }, light: { r: 2.5, color: '#ff9a4a' }, heat: 6, heatR: 3, desc: 'Cook proper meals: bread, stew, pies.' }),
  S('crate_small', 'Crate', 'basics', { kind: 'storage', hp: 120, art: { top: 6 }, slots: { store: 16 }, paint: true, named: true, desc: '16 storage slots. Name and paint it.' }),
  S('crate_large', 'Big crate', 'basics', { kind: 'storage', w: 2, h: 1, hp: 200, art: { top: 8 }, slots: { store: 36 }, paint: true, named: true, desc: '36 storage slots.' }),
  S('bed_straw', 'Straw bed', 'basics', { kind: 'bed', w: 1, h: 2, solid: false, hp: 60, art: { top: 2 }, sleepers: 1, desc: 'Sleep to skip the night. Sets your respawn point.' }),
  S('bed', 'Bed', 'basics', { kind: 'bed', w: 1, h: 2, solid: false, hp: 120, art: { top: 8 }, paint: true, sleepers: 1, comfort: 2, desc: 'Comfy bed: better rest. Paint the blanket.' }),
  S('bunk_bed', 'Bunk bed', 'basics', { kind: 'bed', w: 1, h: 2, solid: false, hp: 160, art: { top: 18 }, paint: true, sleepers: 2, desc: 'Sleeps two settlers.' }),
  S('tent', 'Tent', 'basics', { kind: 'bed', w: 2, h: 2, hp: 100, art: { top: 10 }, paint: true, sleepers: 1, desc: 'A quick shelter to sleep in. Counts as indoors.' }),
  S('outpost_flag', 'Outpost flag', 'basics', { kind: 'flag', hp: 200, art: { top: 24, frames: 4 }, paint: true, baseR: 24, desc: 'Claims a base area (radius 24). Settlers work here, traders visit, raids target it.' }),
  S('research_terminal', 'Research terminal', 'production', { kind: 'lab', w: 2, h: 2, hp: 220, art: { top: 16, frames: 4 }, power: 60, noise: 1, slots: { in: 4 }, light: { r: 2.5, color: '#48d8c8', power: true }, desc: 'Feeds data disks into research. Needs power.' }),

  // ---------------- furniture ----------------
  S('table', 'Table', 'furniture', { kind: 'decor', w: 2, h: 1, hp: 80, art: { top: 6 }, paint: true }),
  S('chair', 'Chair', 'furniture', { kind: 'decor', rotates: true, solid: false, hp: 50, art: { top: 10 }, paint: true, seat: true }),
  S('stool', 'Stool', 'furniture', { kind: 'decor', solid: false, hp: 40, art: { top: 4 }, seat: true }),
  S('couch', 'Couch', 'furniture', { kind: 'decor', w: 2, h: 1, rotates: true, hp: 90, art: { top: 10 }, paint: true, seat: true }),
  S('bench', 'Bench', 'furniture', { kind: 'decor', w: 2, h: 1, rotates: true, hp: 80, art: { top: 8 }, paint: true, seat: true }),
  S('bookshelf', 'Bookshelf', 'furniture', { kind: 'decor', hp: 80, art: { top: 18 }, paint: true }),
  S('shelf', 'Shelf', 'furniture', { kind: 'storage', hp: 80, art: { top: 16 }, slots: { store: 8 }, paint: true, named: true }),
  S('wardrobe', 'Wardrobe', 'furniture', { kind: 'wardrobe', hp: 100, art: { top: 18 }, paint: true, desc: 'Change your look any time.' }),
  S('clock', 'Grandfather clock', 'furniture', { kind: 'decor', hp: 60, art: { top: 20, frames: 2 }, paint: true }),

  // ---------------- decor ----------------
  S('rug', 'Rug', 'decor', { kind: 'decor', w: 2, h: 2, solid: false, hp: 30, art: { top: 0 }, paint: true, flat: true }),
  S('potted_plant', 'Potted plant', 'decor', { kind: 'decor', hp: 30, art: { top: 12 } }),
  S('flower_pot', 'Flower pot', 'decor', { kind: 'decor', hp: 20, art: { top: 6 }, paint: true }),
  S('planter_big', 'Indoor tree', 'decor', { kind: 'decor', hp: 40, art: { top: 24 } }),
  S('banner', 'Banner', 'decor', { kind: 'decor', hp: 40, art: { top: 22, frames: 4 }, paint: true }),
  S('sign', 'Sign', 'decor', { kind: 'sign', solid: false, hp: 40, art: { top: 10 }, named: true, paint: true, desc: 'Write a short label on it.' }),
  S('statue', 'Statue', 'decor', { kind: 'decor', hp: 200, art: { top: 22 } }),
  S('fountain', 'Fountain', 'decor', { kind: 'decor', w: 2, h: 2, hp: 200, art: { top: 12, frames: 4 } }),
  S('well', 'Well', 'decor', { kind: 'well', w: 2, h: 2, hp: 300, art: { top: 16 }, desc: 'Clean water from deep down. Click it to drink, or to fill a watering can.' }),
  S('notice_board', 'Notice board', 'decor', { kind: 'board', w: 2, h: 1, hp: 80, art: { top: 20 }, desc: 'Pinned notes. Click it to read your journal.' }),
  S('market_stall', 'Market stall', 'decor', { kind: 'stall', w: 2, h: 1, hp: 120, art: { top: 22 }, paint: true, desc: 'A counter under a striped awning.' }),
  S('wind_chime', 'Wind chime', 'decor', { kind: 'decor', solid: false, hp: 20, art: { top: 16, frames: 4 } }),
  S('oil_lamp', 'Oil lamp', 'decor', { kind: 'light', solid: false, hp: 30, art: { top: 10, frames: 2 }, alwaysAnim: true, light: { r: 5, color: '#ffc46b', flicker: true } }),
  S('garden_lantern', 'Garden lantern', 'decor', { kind: 'light', hp: 40, art: { top: 10, frames: 2 }, alwaysAnim: true, light: { r: 4.5, color: '#ffb35c', flicker: true } }),
  // placed from a torch (item: the item that places it and that picking it up gives back)
  S('torch_stand', 'Torch', 'decor', { kind: 'light', item: 'torch', solid: false, hp: 10, art: { top: 10, frames: 4 }, alwaysAnim: true, light: { r: 5.5, color: '#ffb35c', flicker: true }, desc: 'A torch stuck in the ground. Burns all night.' }),
  S('electric_lamp', 'Electric lamp', 'decor', { kind: 'light', hp: 50, art: { top: 16 }, power: 5, light: { r: 8, color: '#fff0c2', power: true }, paint: true }),
  S('lamp_post', 'Lamp post', 'decor', { kind: 'light', hp: 120, art: { top: 30 }, power: 6, light: { r: 9.5, color: '#ffe7a8', power: true }, paint: true }),
  S('string_lights', 'String lights', 'decor', { kind: 'light', solid: false, hp: 20, art: { top: 18, frames: 2 }, power: 1, light: { r: 3.5, color: '#ffd28a', power: true } }),

  // ---------------- farming ----------------
  S('planter_box', 'Planter box', 'farming', { kind: 'planter', hp: 60, art: { top: 4 }, paint: true, desc: 'Raised bed: plant seeds even on floors. Needs watering.' }),
  S('sprinkler', 'Sprinkler', 'farming', { kind: 'sprinkler', solid: false, hp: 60, art: { top: 6, frames: 4 }, power: 4, range: 2, desc: 'Waters soil within 2 tiles every morning. Needs power.' }),
  S('scarecrow', 'Scarecrow', 'farming', { kind: 'scarecrow', hp: 60, art: { top: 20 }, paint: true, range: 7, desc: 'Keeps crows off crops within 7 tiles, and marks a field: farmers till and sow the 7x7 around it.' }),
  S('compost_bin', 'Compost bin', 'farming', { kind: 'machine', group: 'compost', hp: 80, art: { top: 8, frames: 2 }, slots: { in: 2, out: 1 }, speed: 1, desc: 'Turns plant scraps into fertilizer.' }),
  S('rain_collector', 'Rain collector', 'farming', { kind: 'collector', hp: 60, art: { top: 12, frames: 2 }, slots: { out: 1 }, rate: 1 / 60, desc: 'Collects clean water, faster in rain.' }),
  S('water_pump', 'Water pump', 'farming', { kind: 'pump', rotates: true, hp: 120, art: { top: 12, frames: 4 }, power: 15, noise: 2, slots: { out: 1 }, rate: 1, needsWater: true, desc: 'Place next to water. Pumps dirty water. Needs power.' }),
  S('purifier', 'Water purifier', 'farming', { kind: 'machine', group: 'purify', hp: 120, art: { top: 14, frames: 4 }, power: 20, noise: 1, slots: { in: 1, out: 1 }, speed: 1, desc: 'Cleans dirty water. Needs power.' }),
  S('beehive', 'Beehive', 'farming', { kind: 'collector', hp: 60, art: { top: 12, frames: 2 }, slots: { out: 1 }, rate: 1 / 240, product: 'honey', desc: 'Bees make honey, faster near flowers.' }),

  // ---------------- logistics ----------------
  S('conveyor', 'Conveyor', 'logistics', { kind: 'belt', rotates: true, solid: false, hp: 60, art: { top: 0, frames: 8 }, speed: 1.875, walkable: true, desc: 'Moves items. Drag to place a line. R rotates.' }),
  S('conveyor_fast', 'Fast conveyor', 'logistics', { kind: 'belt', rotates: true, solid: false, hp: 80, art: { top: 0, frames: 8 }, speed: 3.75, walkable: true }),
  S('splitter', 'Splitter', 'logistics', { kind: 'splitter', rotates: true, solid: false, hp: 80, art: { top: 4, frames: 4 }, speed: 3.75, desc: 'Takes items from behind and shares them between front, left and right.' }),
  S('filter_splitter', 'Sorter', 'logistics', { kind: 'splitter', rotates: true, solid: false, hp: 80, art: { top: 4, frames: 4 }, speed: 3.75, filter: true, desc: 'Filtered item goes straight on; everything else goes to the sides.' }),
  S('junction', 'Junction', 'logistics', { kind: 'junction', solid: false, hp: 80, art: { top: 3 }, speed: 3.75, desc: 'Lets two belt lines cross.' }),
  S('belt_tunnel', 'Belt tunnel', 'logistics', { kind: 'tunnel', rotates: true, hp: 120, art: { top: 6 }, range: 5, desc: 'Place an entrance, then an exit up to 5 tiles ahead. Items travel underground.' }),
  S('arm', 'Grabber arm', 'logistics', { kind: 'arm', rotates: true, hp: 60, art: { top: 10, frames: 4 }, period: 1.2, desc: 'Takes items from behind and puts them in front. Spring-wound: no power needed.' }),
  S('arm_fast', 'Fast arm', 'logistics', { kind: 'arm', rotates: true, hp: 80, art: { top: 10, frames: 4 }, period: 0.55, power: 8, desc: 'Faster arm. Needs power.' }),
  S('filter_arm', 'Filter arm', 'logistics', { kind: 'arm', rotates: true, hp: 80, art: { top: 10, frames: 4 }, period: 0.7, power: 6, filter: true, desc: 'Only moves the item you choose. Needs power.' }),

  // ---------------- production ----------------
  S('smelter', 'Stone smelter', 'production', { kind: 'machine', group: 'smelt', w: 2, h: 2, hp: 220, art: { top: 12, frames: 4 }, slots: { in: 1, out: 1, fuel: 1 }, speed: 1, noise: 1, light: { r: 3.5, color: '#ff8a3a', working: true }, heat: 8, heatR: 3, desc: 'Smelts ore, sand and stone. Burns fuel. Belts and arms can feed it.' }),
  S('electric_smelter', 'Arc smelter', 'production', { kind: 'machine', group: 'smelt', w: 2, h: 2, hp: 300, art: { top: 14, frames: 4 }, slots: { in: 1, out: 1 }, speed: 2, power: 120, noise: 2, light: { r: 3, color: '#7fd8ff', working: true } }),
  S('burner_drill', 'Burner drill', 'production', { kind: 'drill', rotates: true, w: 2, h: 2, hp: 220, art: { top: 12, frames: 4 }, slots: { fuel: 1, out: 1 }, rate: 0.25, noise: 3, onOre: true, desc: 'Mines the deposit under it and drops ore in front. Burns fuel.' }),
  S('electric_drill', 'Electric drill', 'production', { kind: 'drill', rotates: true, w: 2, h: 2, hp: 300, art: { top: 14, frames: 4 }, slots: { out: 1 }, rate: 0.6, power: 90, noise: 4, onOre: true }),
  S('pumpjack', 'Pumpjack', 'production', { kind: 'drill', rotates: true, w: 2, h: 2, hp: 300, art: { top: 22, frames: 6 }, slots: { out: 1 }, rate: 0.5, power: 90, noise: 4, onOre: 'oil', desc: 'Pumps crude oil from an oil seep.' }),
  S('fabricator', 'Fabricator', 'production', { kind: 'machine', group: 'fab', w: 2, h: 2, hp: 260, art: { top: 14, frames: 4 }, slots: { in: 6, out: 1 }, speed: 1, power: 75, noise: 2, recipeSelect: true, desc: 'Pick a recipe; it crafts automatically from what you feed it.' }),
  S('fabricator_mk2', 'Fabricator Mk II', 'production', { kind: 'machine', group: 'fab', w: 2, h: 2, hp: 320, art: { top: 16, frames: 4 }, slots: { in: 6, out: 1 }, speed: 2.2, power: 150, noise: 3, recipeSelect: true }),
  S('refinery', 'Refinery', 'production', { kind: 'machine', group: 'refine', w: 3, h: 3, hp: 400, art: { top: 26, frames: 4 }, slots: { in: 2, out: 2 }, speed: 1, power: 200, noise: 5, recipeSelect: true, light: { r: 3, color: '#ffb35c', working: true } }),
  S('mixer', 'Concrete mixer', 'production', { kind: 'machine', group: 'mix', w: 2, h: 2, hp: 260, art: { top: 14, frames: 4 }, slots: { in: 3, out: 1 }, speed: 1, power: 60, noise: 3, recipeSelect: true }),
  S('auto_kitchen', 'Auto-kitchen', 'production', { kind: 'machine', group: 'cook', w: 2, h: 2, hp: 220, art: { top: 12, frames: 4 }, slots: { in: 4, out: 1 }, speed: 1, power: 50, noise: 1, recipeSelect: true, light: { r: 2.5, color: '#ff9a4a', working: true } }),
  S('bio_reactor', 'Bio-reactor', 'production', { kind: 'machine', group: 'bio', w: 2, h: 2, hp: 260, art: { top: 18, frames: 4 }, slots: { in: 3, out: 1 }, speed: 1, power: 100, noise: 2, recipeSelect: true, light: { r: 3, color: '#7fe07a', working: true } }),

  // ---------------- power ----------------
  S('burner_generator', 'Burner generator', 'power', { kind: 'generator', w: 2, h: 2, hp: 260, art: { top: 14, frames: 4 }, slots: { fuel: 2 }, power: -150, noise: 5, desc: 'Burns fuel for 150 kW.' }),
  S('solar_panel', 'Solar panel', 'power', { kind: 'solar', w: 2, h: 2, hp: 160, art: { top: 6 }, power: -45, desc: 'Up to 45 kW in sunlight. Nothing at night.' }),
  S('wind_turbine', 'Wind turbine', 'power', { kind: 'wind', hp: 160, art: { top: 40, frames: 4 }, power: -35, noise: 1, desc: 'Up to 35 kW, more in the windy north and in storms.' }),
  S('battery_bank', 'Battery bank', 'power', { kind: 'battery', w: 2, h: 1, hp: 200, art: { top: 12 }, capacity: 10000, rate: 300, desc: 'Stores 10 MJ to keep lights on at night.' }),
  S('power_pole', 'Power pole', 'power', { kind: 'pole', solid: true, hp: 80, art: { top: 28 }, reach: 7.5, supply: 4, desc: 'Wires to poles and generators within 7 tiles, and powers machines within 4 tiles.' }),
  S('power_tower', 'Power tower', 'power', { kind: 'pole', hp: 200, art: { top: 44 }, reach: 18, supply: 2, desc: 'Long-distance power link (18 tiles); powers machines within 2 tiles.' }),

  // ---------------- defense ----------------
  S('spike_trap', 'Spike trap', 'defense', { kind: 'trap', solid: false, hp: 200, art: { top: 0, frames: 2 }, damage: 14, cooldown: 0.8, desc: 'Hurts enemies that step on it.' }),
  S('barbed_wire', 'Barbed wire', 'defense', { kind: 'trap', solid: false, hp: 160, art: { top: 4 }, damage: 3, cooldown: 1, slow: 0.4, desc: 'Slows and scratches enemies.' }),
  S('turret_gun', 'Gun turret', 'defense', { kind: 'turret', rotatesFree: true, hp: 300, art: { top: 12, frames: 8 }, slots: { in: 1 }, ammo: 'bullet', range: 8.5, damage: 14, rate: 3, noise: 6, desc: 'Shoots enemies. Feed it bullets (arms/belts can).' }),
  S('turret_arc', 'Arc turret', 'defense', { kind: 'turret', w: 2, h: 2, rotatesFree: true, hp: 450, art: { top: 24, frames: 4 }, power: 150, range: 6.5, damage: 32, rate: 1, chain: 3, noise: 4, desc: 'Zaps up to 3 enemies with arcs. Needs a lot of power.' }),
  S('floodlight', 'Floodlight', 'defense', { kind: 'light', hp: 160, art: { top: 24 }, power: 30, light: { r: 14, color: '#e9f6ff', power: true }, repel: true, desc: 'Huge light. Ghouls avoid bright light.' }),

  // ---------------- special ----------------
  S('trade_post', 'Trade post', 'special', { kind: 'trade', w: 2, h: 2, hp: 260, art: { top: 18 }, paint: true, desc: 'Trader caravans visit every few days.' }),
  S('radio_station', 'Radio station', 'special', { kind: 'radio', w: 2, h: 1, hp: 200, art: { top: 26, frames: 4 }, power: 20, light: { r: 1.5, color: '#ff5c5c', power: true }, desc: 'Hear broadcasts: lore, distress calls, weather and raid warnings.' }),
  S('dog_house', 'Dog house', 'special', { kind: 'pethome', hp: 120, art: { top: 12 }, paint: true, desc: 'Home for your pet.' }),
  S('bloom_emitter', 'Bloom emitter', 'special', { kind: 'bloomer', hp: 200, art: { top: 16, frames: 4 }, power: 40, slots: { in: 1 }, range: 6, light: { r: 2.5, color: '#7fe07a', power: true }, desc: 'Uses fertilizer to slowly bring the land back to life nearby.' }),
  S('terraformer', 'Melimos Terraformer', 'special', { kind: 'terraformer', w: 5, h: 5, hp: 2000, art: { top: 48, frames: 8 }, power: 500, slots: { in: 2 }, noise: 3, light: { r: 9, color: '#7fe0b0', power: true }, desc: 'The old world\'s garden engine, rebuilt. Feeds on bio-gel and power to turn the land green.' }),
];

export const STRUCT = {};
for (const s of STRUCTURES) STRUCT[s.key] = s;

// Footprint size for a rotation.
export function footprint(def, rot) {
  if (def.rotates && (rot & 1) && def.w !== def.h) return [def.h, def.w];
  return [def.w, def.h];
}
