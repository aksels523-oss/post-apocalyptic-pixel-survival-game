// Research tree. Each unit consumes one of each disk in `disks` and takes `time` seconds at one
// terminal (terminals work in parallel). Unlocking marks recipes with matching `unlock` as known.
// effect: special global effects applied by systems.
const T1 = ['data_red'];
const T2 = ['data_red', 'data_green'];
const T3 = ['data_red', 'data_green', 'data_blue'];
const T4 = ['data_red', 'data_green', 'data_blue', 'data_bloom'];
const N = (key, name, tier, units, req, desc, o = {}) => ({ key, name, tier, units, req, desc, disks: [null, T1, T2, T3, T4][tier], time: [0, 5, 8, 12, 16][tier], ...o });

export const RESEARCH = [
  N('mechanization', 'Mechanization', 1, 10, [], 'Conveyors, grabber arms and burner drills. The first step to automation.'),
  N('electricity', 'Electricity', 1, 15, [], 'Burner generators, power poles and electric lights.'),
  N('fortification', 'Fortification', 1, 15, [], 'Spike traps, barbed wire, sandbags and the crossbow.'),
  N('agronomy', 'Agronomy', 1, 15, [], 'Sprinklers and beehives.'),
  N('metallurgy', 'Metallurgy', 1, 25, [], 'Steel plates, steel tools, weapons and armour.'),
  N('logistics', 'Logistics', 1, 20, ['mechanization'], 'Splitters and junctions.'),
  N('fabrication', 'Fabrication', 1, 20, ['electricity'], 'Fabricators that craft on their own, and Circuit data.'),

  N('logistics2', 'Logistics II', 2, 30, ['logistics', 'fabrication'], 'Fast conveyors, sorters, belt tunnels, fast and filter arms.'),
  N('electric_industry', 'Electric industry', 2, 40, ['fabrication'], 'Electric drills and arc smelters.'),
  N('power_grid', 'Power grid', 2, 25, ['fabrication'], 'Long-range power towers.'),
  N('solar', 'Solar power', 2, 30, ['fabrication'], 'Solar panels.'),
  N('wind', 'Wind power', 2, 25, ['fabrication'], 'Wind turbines.'),
  N('energy_storage', 'Energy storage', 2, 35, ['solar'], 'Batteries, battery banks and the headlamp.'),
  N('firearms', 'Firearms', 2, 30, ['fortification', 'metallurgy', 'fabrication'], 'Pipe rifle, bullets and gun turrets.'),
  N('concrete', 'Concrete', 2, 25, ['fabrication'], 'Concrete mixer, concrete walls and floors.'),
  N('water_works', 'Water works', 2, 20, ['agronomy', 'fabrication'], 'Water pumps and purifiers.'),
  N('floodlights', 'Floodlights', 2, 20, ['fabrication'], 'Floodlights that keep ghouls away.'),
  N('radio', 'Radio', 2, 20, ['fabrication'], 'A radio station: broadcasts, distress calls and warnings.'),
  N('motors', 'Motors', 2, 35, ['metallurgy', 'fabrication'], 'Electric motors.'),
  N('oil_processing', 'Oil processing', 2, 40, ['electric_industry'], 'Pumpjacks, refineries, plastic, fuel cells and asphalt.'),
  N('adv_electronics', 'Advanced electronics', 2, 50, ['oil_processing'], 'Advanced circuits.'),
  N('adv_fabrication', 'Advanced fabrication', 2, 50, ['adv_electronics', 'motors'], 'Fabricator Mk II and the auto-kitchen.'),
  N('rover', 'Rover', 2, 40, ['motors', 'oil_processing'], 'A drivable rover with a trunk.'),
  N('core_data', 'Core data', 2, 40, ['adv_electronics', 'motors'], 'Core data disks for tier 3 research.'),

  N('arc_tech', 'Arc technology', 3, 60, ['core_data'], 'Arc turrets and the arc lance.'),
  N('noise_dampening', 'Noise dampening', 3, 40, ['core_data'], 'All machines make 50% less noise.', { effect: { noise: 0.5 } }),
  N('relic_engineering', 'Relic engineering', 3, 60, ['core_data'], 'Relic cores, the multitool, relic visor and suit.'),
  N('bio_engineering', 'Bio-engineering', 3, 60, ['core_data'], 'Bio-reactors, bio-gel and Bloom data.'),

  N('soil_revival', 'Soil revival', 4, 60, ['bio_engineering'], 'Bloom emitters. Fertilizer covers 5×5.', { effect: { fertR: 2 } }),
  N('terraformer', 'The Melimos Terraformer', 4, 120, ['soil_revival', 'relic_engineering'], 'Rebuild the old world\'s garden engine.'),
  N('terraformer_range', 'Terraformer range', 4, 150, ['terraformer'], 'Terraformer reaches 24 tiles further.', { effect: { terraR: 24 } }),
];
export const RESEARCH_BY = {};
for (const r of RESEARCH) RESEARCH_BY[r.key] = r;
