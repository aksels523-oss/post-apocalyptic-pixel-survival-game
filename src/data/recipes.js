// Recipes. at: where it can be made.
//   'hand' anywhere · 'workbench' 'anvil' 'loom' 'tinker' 'kitchen' 'fire' (campfire) — hand-crafted
//   near that station · machine groups: 'smelt' 'fab' 'refine' 'mix' 'cook' 'bio' 'compost' 'purify'.
//   'cook' (auto-kitchen) automatically accepts every 'kitchen' and 'fire' recipe.
// time: seconds at speed 1. unlock: research key that unlocks it (absent = known from start).
// Recipe id = output item id, or `${out}~${n}` for alternatives.
const list = [];
const R = (out, n, inputs, at, time = 1, unlock, extra) => {
  const id = list.some((r) => r.out === out) ? `${out}~${list.filter((r) => r.out === out).length + 1}` : out;
  list.push({ id, out, n, inputs, at, time, unlock, ...(extra || {}) });
};
const H = ['hand'], WB = ['workbench'], AN = ['anvil'], LO = ['loom'], TI = ['tinker'], KI = ['kitchen'], FI = ['fire'];

// ---------- basics by hand ----------
R('plank', 2, { wood: 1 }, ['hand', 'workbench', 'fab'], 0.5);
R('rope', 1, { fiber: 3 }, ['hand', 'fab'], 1);
R('torch', 2, { wood: 1, fiber: 2 }, H, 0.5);
R('campfire', 1, { stone: 5, wood: 4 }, H, 1);
R('workbench', 1, { wood: 8, stone: 4 }, H, 2);
R('crate_small', 1, { wood: 10 }, ['hand', 'workbench'], 1.5);
R('axe_stone', 1, { wood: 3, stone: 3, fiber: 3 }, H, 1);
R('pick_stone', 1, { wood: 3, stone: 4, fiber: 3 }, H, 1);
R('shovel_stone', 1, { wood: 3, stone: 2, fiber: 2 }, H, 1);
R('hoe', 1, { wood: 3, stone: 2, fiber: 2 }, H, 1);
R('spear', 1, { wood: 3, stone: 2, fiber: 2 }, H, 1);
R('club', 1, { wood: 6, stone: 2 }, H, 1);
R('slingshot', 1, { wood: 2, leather: 1, fiber: 4 }, H, 1);
R('hammer', 1, { wood: 3, stone: 3 }, H, 1);
R('paint_brush', 1, { wood: 1, fiber: 3 }, H, 0.5);
R('fishing_rod', 1, { wood: 3, fiber: 6 }, H, 1);
R('fiber_tunic', 1, { fiber: 12 }, H, 2);
R('straw_hat', 1, { fiber: 8 }, H, 1.5);
R('bandage', 1, { fiber: 5 }, H, 1);
R('bed_straw', 1, { fiber: 20, wood: 4 }, H, 2);
R('outpost_flag', 1, { wood: 6, fiber: 6 }, H, 1.5);
R('wall_wood', 1, { wood: 2 }, ['hand', 'workbench'], 0.4);
R('floor_wood', 1, { wood: 1 }, ['hand', 'workbench'], 0.3);
R('door_wood', 1, { wood: 5 }, ['hand', 'workbench'], 0.8);
R('fence_wood', 1, { wood: 2 }, ['hand', 'workbench'], 0.4);
R('gate_wood', 1, { wood: 4 }, ['hand', 'workbench'], 0.6);
R('path_dirt', 1, { dirt: 1 }, H, 0.2);
R('path_gravel', 1, { stone: 2 }, H, 0.3);
R('hedge', 1, { fiber: 6, dirt: 2 }, H, 0.5);

// ---------- workbench ----------
R('smelter', 1, { stone: 25 }, WB, 3);
R('anvil', 1, { iron_plate: 10, stone: 6 }, WB, 3);
R('loom', 1, { plank: 12, rope: 4 }, WB, 3);
R('kitchen', 1, { brick: 12, iron_plate: 6 }, WB, 3);
R('tinker_bench', 1, { plank: 10, iron_plate: 8, gear: 4 }, WB, 3);
R('crate_large', 1, { plank: 14, iron_plate: 2 }, WB, 2);
R('research_terminal', 1, { iron_plate: 12, circuit: 6, glass: 6, copper_plate: 6 }, WB, 4);
R('watering_can', 1, { scrap: 5 }, WB, 1);
R('table', 1, { plank: 6 }, WB, 1);
R('chair', 1, { plank: 4 }, WB, 1);
R('stool', 1, { plank: 2, wood: 1 }, WB, 1);
R('couch', 1, { plank: 6, cloth: 4 }, WB, 1.5);
R('bench', 1, { plank: 6 }, WB, 1);
R('bookshelf', 1, { plank: 10 }, WB, 1.5);
R('shelf', 1, { plank: 6 }, WB, 1);
R('wardrobe', 1, { plank: 12, cloth: 2 }, WB, 2);
R('clock', 1, { plank: 8, gear: 4, glass: 1 }, WB, 2);
R('potted_plant', 1, { brick: 2, dirt: 2, fiber: 4 }, WB, 1);
R('flower_pot', 1, { brick: 2, flower_seeds: 1 }, WB, 1);
R('planter_big', 1, { brick: 4, dirt: 4, sapling_oak: 1 }, WB, 1.5);
R('sign', 1, { plank: 3 }, WB, 0.5);
R('statue', 1, { stone: 30 }, WB, 4);
R('fountain', 1, { stone: 20, brick: 10, iron_plate: 4 }, WB, 4);
R('well', 1, { stone: 30, brick: 10, rope: 3, plank: 6 }, WB, 4);
R('notice_board', 1, { plank: 8 }, WB, 1.5);
R('market_stall', 1, { plank: 10, cloth: 4 }, WB, 2);
R('wind_chime', 1, { scrap: 4, rope: 1 }, WB, 1);
R('oil_lamp', 1, { glass: 2, scrap: 2, coal: 1 }, WB, 1);
R('garden_lantern', 1, { stone: 6, glass: 1, coal: 1 }, WB, 1);
R('electric_lamp', 1, { iron_plate: 2, glass: 2, wire: 4 }, WB, 1, 'electricity');
R('lamp_post', 1, { iron_plate: 6, glass: 2, wire: 6 }, WB, 1.5, 'electricity');
R('string_lights', 2, { wire: 6, glass: 2 }, WB, 1, 'electricity');
R('bed', 1, { plank: 10, cloth: 6 }, WB, 2);
R('tent', 1, { cloth: 6, rope: 4, wood: 4 }, WB, 2);
R('bunk_bed', 1, { plank: 16, cloth: 10, iron_plate: 2 }, WB, 2.5);
R('dog_house', 1, { plank: 14 }, WB, 2);
R('planter_box', 1, { plank: 6, dirt: 4 }, WB, 1);
R('scarecrow', 1, { wood: 4, fiber: 10 }, WB, 1);
R('compost_bin', 1, { plank: 10 }, WB, 1.5);
R('rain_collector', 1, { plank: 6, cloth: 2, iron_plate: 2 }, WB, 1.5);
R('beehive', 1, { plank: 8, flower_seeds: 3 }, WB, 1.5, 'agronomy');
R('wall_brick', 1, { brick: 2 }, ['workbench', 'fab'], 0.5);
R('floor_brick', 1, { brick: 1 }, ['workbench', 'fab'], 0.3);
R('road_brick', 1, { brick: 1 }, WB, 0.3);
R('window', 1, { plank: 1, glass: 2 }, WB, 0.6);
R('floor_parquet', 1, { plank: 2 }, WB, 0.3);
R('floor_tile', 1, { brick: 1, glass: 1 }, WB, 0.4);
R('trade_post', 1, { plank: 20, cloth: 6, iron_plate: 6 }, WB, 3);
R('radio_station', 1, { iron_plate: 10, circuit: 6, wire: 12, glass: 2 }, ['workbench', 'fab'], 3, 'radio');
R('sandbags', 2, { sand: 4, fiber: 2 }, ['hand', 'workbench'], 0.6, 'fortification');
R('crossbow', 1, { plank: 6, rope: 3, iron_plate: 2 }, WB, 2, 'fortification');
R('bolt', 4, { wood: 1, feather: 1, iron_plate: 1 }, ['workbench', 'tinker', 'fab'], 1, 'fortification');
R('gear', 1, { iron_plate: 2 }, ['workbench', 'anvil', 'fab'], 0.8);
R('wire', 2, { copper_plate: 1 }, ['hand', 'workbench', 'fab'], 0.5);
R('circuit', 1, { iron_plate: 1, wire: 3 }, ['workbench', 'fab'], 1.5);
R('data_red', 1, { copper_plate: 1, gear: 1 }, ['workbench', 'fab'], 5);

// ---------- smelting ----------
R('iron_plate', 1, { iron_ore: 1 }, ['smelt'], 3.2);
R('copper_plate', 1, { copper_ore: 1 }, ['smelt'], 3.2);
R('iron_plate', 1, { scrap: 2 }, ['smelt'], 3.2);
R('brick', 1, { stone: 2 }, ['smelt'], 3.2);
R('glass', 1, { sand: 2 }, ['smelt'], 3.2);
R('steel_plate', 1, { iron_plate: 5 }, ['smelt'], 16, 'metallurgy');

// ---------- campfire ----------
R('cooked_meat', 1, { raw_meat: 1 }, FI, 3);
R('cooked_fish', 1, { fish: 1 }, FI, 3);
R('baked_potato', 1, { potato: 1 }, FI, 3);
R('roast_corn', 1, { corn: 1 }, FI, 3);
R('clean_water', 1, { dirty_water: 1 }, FI, 2);
R('clean_water', 2, { ice: 1 }, FI, 2);
R('herbal_tea', 1, { clean_water: 1, fiber: 2 }, FI, 2);
R('jerky', 2, { raw_meat: 2 }, FI, 6);

// ---------- kitchen ----------
R('flour', 1, { wheat: 2 }, KI, 2);
R('bread', 2, { flour: 2, clean_water: 1 }, KI, 5);
R('veggie_stew', 2, { potato: 1, carrot: 1, tomato: 1, clean_water: 1 }, KI, 6);
R('berry_pie', 1, { berries: 5, flour: 1 }, KI, 5);
R('fish_soup', 2, { fish: 1, potato: 1, clean_water: 1 }, KI, 5);

// ---------- anvil ----------
R('axe_iron', 1, { iron_plate: 6, plank: 2 }, AN, 2);
R('pick_iron', 1, { iron_plate: 7, plank: 2 }, AN, 2);
R('shovel_iron', 1, { iron_plate: 5, plank: 2 }, AN, 2);
R('axe_steel', 1, { steel_plate: 5, plank: 2 }, AN, 3, 'metallurgy');
R('pick_steel', 1, { steel_plate: 6, plank: 2 }, AN, 3, 'metallurgy');
R('shovel_steel', 1, { steel_plate: 4, plank: 2 }, AN, 3, 'metallurgy');
R('machete', 1, { iron_plate: 8, leather: 1 }, AN, 2);
R('cleaver', 1, { steel_plate: 8, leather: 2 }, AN, 3, 'metallurgy');
R('scrap_helmet', 1, { scrap: 10, leather: 2 }, AN, 2);
R('scrap_armor', 1, { scrap: 20, leather: 4 }, AN, 3);
R('steel_helmet', 1, { steel_plate: 6, leather: 2 }, AN, 3, 'metallurgy');
R('steel_armor', 1, { steel_plate: 14, leather: 4 }, AN, 4, 'metallurgy');
R('wall_metal', 1, { iron_plate: 3 }, ['anvil', 'fab'], 0.6);
R('door_metal', 1, { iron_plate: 6 }, ['anvil', 'fab'], 1);
R('fence_metal', 1, { iron_plate: 2, wire: 1 }, ['anvil', 'fab'], 0.5);
R('floor_metal', 1, { iron_plate: 2 }, ['anvil', 'fab'], 0.4);
R('lantern', 1, { iron_plate: 3, glass: 2, coal: 2 }, AN, 1.5);
R('spike_trap', 1, { iron_plate: 4, wood: 2 }, ['anvil', 'fab'], 1, 'fortification');
R('barbed_wire', 2, { iron_plate: 2, wire: 2 }, ['anvil', 'fab'], 1, 'fortification');

// ---------- loom ----------
R('cloth', 1, { fiber: 5 }, ['loom', 'fab'], 2);
R('cloth', 1, { cotton: 2 }, ['loom', 'fab'], 1.5);
R('leather_jacket', 1, { leather: 6, cloth: 2 }, LO, 3);
R('fur_coat', 1, { leather: 10, cloth: 4, rope: 2 }, LO, 4);
R('fur_hat', 1, { leather: 4, cloth: 1 }, LO, 2);
R('leather_boots', 1, { leather: 4, rope: 1 }, LO, 2);
R('snow_boots', 1, { leather: 6, cloth: 2, rope: 1 }, LO, 2);
R('satchel', 1, { leather: 4, rope: 2 }, LO, 2);
R('backpack', 1, { leather: 10, cloth: 4, iron_plate: 2 }, LO, 3);
R('big_pack', 1, { leather: 16, cloth: 8, steel_plate: 2, plastic: 2 }, LO, 4, 'oil_processing');
R('rug', 1, { cloth: 6 }, LO, 1.5);
R('banner', 1, { cloth: 4, wood: 2 }, LO, 1.5);
R('floor_carpet', 2, { cloth: 2 }, LO, 0.5);

// ---------- tinker ----------
R('goggles', 1, { glass: 2, leather: 2 }, TI, 2);
R('medkit', 1, { bandage: 3, cloth: 2, mushroom: 2 }, TI, 2);
R('bullet', 6, { copper_plate: 1, iron_plate: 1, coal: 1 }, ['tinker', 'fab'], 2, 'firearms');
R('pipe_rifle', 1, { steel_plate: 6, iron_plate: 4, plank: 2 }, TI, 4, 'firearms');
R('mod_sharp', 1, { iron_plate: 4, stone: 6 }, TI, 2);
R('mod_balance', 1, { leather: 3, iron_plate: 3 }, TI, 2);
R('mod_reach', 1, { plank: 4, iron_plate: 4 }, TI, 2);
R('mod_swift', 1, { steel_plate: 3, coal: 4 }, TI, 3, 'metallurgy');
R('mod_lucky', 1, { relic_scrap: 3, feather: 3, bone: 2 }, TI, 3);
R('headlamp', 1, { battery: 1, wire: 4, glass: 2, plastic: 2 }, TI, 3, 'energy_storage');
R('relic_visor', 1, { relic_core: 1, glass: 4, steel_plate: 4 }, TI, 6, 'relic_engineering');
R('relic_suit', 1, { relic_core: 2, steel_plate: 10, cloth: 8, battery: 2 }, TI, 8, 'relic_engineering');
R('multitool', 1, { relic_core: 1, steel_plate: 6, motor: 1 }, TI, 8, 'relic_engineering');
R('arc_lance', 1, { relic_core: 1, adv_circuit: 4, steel_plate: 6, power_cell: 1 }, TI, 8, 'arc_tech');

// ---------- fabricator (automation) ----------
R('conveyor', 2, { iron_plate: 1, gear: 1 }, ['workbench', 'fab'], 0.5, 'mechanization');
R('arm', 1, { iron_plate: 2, gear: 2, circuit: 1 }, ['workbench', 'fab'], 1, 'mechanization');
R('burner_drill', 1, { stone: 10, iron_plate: 6, gear: 4 }, ['workbench', 'fab'], 2, 'mechanization');
R('splitter', 1, { circuit: 4, iron_plate: 4, conveyor: 2 }, ['workbench', 'fab'], 1.5, 'logistics');
R('junction', 1, { iron_plate: 4, conveyor: 2 }, ['workbench', 'fab'], 1, 'logistics');
R('burner_generator', 1, { iron_plate: 10, gear: 6, brick: 6 }, ['workbench', 'fab'], 3, 'electricity');
R('power_pole', 2, { wood: 2, wire: 2 }, ['workbench', 'fab'], 0.5, 'electricity');
R('fabricator', 1, { iron_plate: 10, gear: 6, circuit: 4 }, ['workbench', 'fab'], 3, 'fabrication');
R('data_green', 1, { circuit: 1, arm: 1 }, ['workbench', 'fab'], 6, 'fabrication');
R('sprinkler', 1, { iron_plate: 3, gear: 1, wire: 2 }, ['workbench', 'fab'], 1, 'agronomy');
R('conveyor_fast', 1, { conveyor: 1, gear: 4 }, ['workbench', 'fab'], 1, 'logistics2');
R('filter_splitter', 1, { splitter: 1, circuit: 4 }, ['workbench', 'fab'], 1.5, 'logistics2');
R('belt_tunnel', 2, { iron_plate: 8, conveyor: 4 }, ['workbench', 'fab'], 1.5, 'logistics2');
R('arm_fast', 1, { arm: 1, circuit: 2, gear: 2 }, ['workbench', 'fab'], 1, 'logistics2');
R('filter_arm', 1, { arm_fast: 1, circuit: 4 }, ['workbench', 'fab'], 1, 'logistics2');
R('electric_drill', 1, { iron_plate: 10, gear: 6, circuit: 4 }, ['workbench', 'fab'], 3, 'electric_industry');
R('electric_smelter', 1, { steel_plate: 6, brick: 10, circuit: 6 }, ['workbench', 'fab'], 3, 'electric_industry');
R('power_tower', 1, { steel_plate: 4, wire: 8, iron_plate: 4 }, ['workbench', 'fab'], 2, 'power_grid');
R('solar_panel', 1, { glass: 6, copper_plate: 6, circuit: 4, steel_plate: 2 }, ['workbench', 'fab'], 3, 'solar');
R('wind_turbine', 1, { iron_plate: 10, gear: 6, circuit: 2, plank: 6 }, ['workbench', 'fab'], 3, 'wind');
R('battery', 1, { copper_plate: 2, iron_plate: 1, plastic: 1 }, ['tinker', 'fab'], 4, 'energy_storage');
R('battery_bank', 1, { battery: 6, iron_plate: 6, circuit: 2 }, ['workbench', 'fab'], 3, 'energy_storage');
R('turret_gun', 1, { steel_plate: 6, gear: 6, circuit: 4 }, ['workbench', 'fab'], 3, 'firearms');
R('mixer', 1, { iron_plate: 10, gear: 8, circuit: 2 }, ['workbench', 'fab'], 3, 'concrete');
R('concrete_mix', 4, { stone: 2, sand: 2, clean_water: 1 }, ['mix'], 4, 'concrete');
R('wall_concrete', 1, { concrete_mix: 3 }, ['workbench', 'fab'], 0.6, 'concrete');
R('floor_concrete', 1, { concrete_mix: 1 }, ['workbench', 'fab'], 0.3, 'concrete');
R('water_pump', 1, { iron_plate: 6, gear: 4, circuit: 2 }, ['workbench', 'fab'], 2, 'water_works');
R('purifier', 1, { iron_plate: 6, glass: 4, circuit: 2, sand: 6 }, ['workbench', 'fab'], 2, 'water_works');
R('clean_water', 1, { dirty_water: 1 }, ['purify'], 1.5);
R('floodlight', 1, { iron_plate: 6, glass: 4, circuit: 2, wire: 6 }, ['workbench', 'fab'], 2, 'floodlights');
R('pumpjack', 1, { steel_plate: 8, gear: 10, circuit: 6 }, ['workbench', 'fab'], 4, 'oil_processing');
R('refinery', 1, { steel_plate: 12, brick: 12, gear: 8, circuit: 8 }, ['workbench', 'fab'], 5, 'oil_processing');
R('plastic', 2, { crude_oil: 4 }, ['refine'], 6, 'oil_processing', { byproduct: { fuel_cell: 1 } });
R('fuel_cell', 2, { coal: 3, crude_oil: 1 }, ['refine'], 6, 'oil_processing');
R('road_asphalt', 2, { crude_oil: 1, stone: 2 }, ['workbench', 'fab'], 0.5, 'oil_processing');
R('motor', 1, { steel_plate: 1, gear: 2, wire: 4 }, ['tinker', 'fab'], 5, 'motors');
R('adv_circuit', 1, { circuit: 2, plastic: 2, wire: 4 }, ['tinker', 'fab'], 6, 'adv_electronics');
R('fabricator_mk2', 1, { fabricator: 1, adv_circuit: 4, motor: 2, steel_plate: 6 }, ['workbench', 'fab'], 5, 'adv_fabrication');
R('auto_kitchen', 1, { iron_plate: 8, circuit: 4, brick: 6, glass: 2 }, ['workbench', 'fab'], 3, 'adv_fabrication');
R('rover', 1, { motor: 4, steel_plate: 12, plastic: 6, battery: 2, circuit: 6 }, ['tinker', 'fab'], 10, 'rover');
R('data_blue', 1, { adv_circuit: 1, motor: 1, steel_plate: 1 }, ['tinker', 'fab'], 12, 'core_data');
R('relic_core', 1, { relic_scrap: 10, adv_circuit: 2, power_cell: 1 }, ['tinker', 'fab'], 20, 'relic_engineering');
R('turret_arc', 1, { relic_core: 1, adv_circuit: 6, steel_plate: 10, battery: 2 }, ['workbench', 'fab'], 6, 'arc_tech');
R('bio_reactor', 1, { steel_plate: 10, glass: 8, adv_circuit: 4, relic_scrap: 4 }, ['workbench', 'fab'], 5, 'bio_engineering');
R('bio_gel', 1, { fertilizer: 2, clean_water: 2, relic_scrap: 1 }, ['bio'], 10, 'bio_engineering');
R('data_bloom', 1, { bio_gel: 1, glass: 2, flower_seeds: 2 }, ['tinker', 'fab'], 15, 'bio_engineering');
R('bloom_emitter', 1, { relic_core: 1, glass: 6, adv_circuit: 2, bio_gel: 4 }, ['workbench', 'fab'], 6, 'soil_revival');
R('terraformer', 1, { relic_core: 8, adv_circuit: 40, motor: 12, steel_plate: 60, glass: 40, bio_gel: 20, concrete_mix: 40 }, ['workbench', 'fab'], 60, 'terraformer');

// ---------- compost bin ----------
for (const [it, n] of [['fiber', 6], ['bone', 3], ['berries', 4], ['apple', 3], ['potato', 3], ['wheat', 4], ['mushroom', 3], ['raw_meat', 2], ['fish', 2], ['carrot', 3], ['tomato', 3], ['corn', 3]]) {
  R('fertilizer', 1, { [it]: n }, ['compost'], 20);
}

export const RECIPES = list;
export const RECIPE = {};
for (const r of list) RECIPE[r.id] = r;

// Does a crafting place accept this recipe? place = station/group id.
export function recipeAt(r, place) {
  if (place === 'cook') return r.at.includes('kitchen') || r.at.includes('fire');
  return r.at.includes(place);
}
export const recipesFor = (place) => list.filter((r) => recipeAt(r, place));
export const HAND_STATIONS = ['hand', 'workbench', 'anvil', 'loom', 'tinker', 'kitchen', 'fire'];
