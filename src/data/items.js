// Items. Keyed by string id. Placeables are generated from structures/blocks/floors at the bottom.
// cat: res | inter | food | seed | tool | weapon | wear | ammo | med | mod | data | misc | place
// value: trade value in scrip. fuel: burn seconds. food:{hunger,thirst,stamina,health,energy,warm}.
// tool:{type,tier,power} type ∈ axe pick shovel hoe hammer can brush rod multi.
// weapon:{dmg,range,cd,ammo?,ranged?}. wear:{slot,armor,warmth,cool,slots,light,speed}.
import { STRUCTURES } from './structures.js';
import { BLOCKS } from './blocks.js';
import { FLOORS } from './floors.js';

const items = [];
const I = (id, name, cat, o = {}) => { items.push({ id, name, cat, stack: 99, value: 1, ...o }); };

// ---------------- raw resources ----------------
I('wood', 'Wood', 'res', { fuel: 10, value: 1, desc: 'Logs from trees. Burns.' });
I('fiber', 'Plant fiber', 'res', { fuel: 2, value: 1, desc: 'From grass, bushes and reeds.' });
I('stone', 'Stone', 'res', { value: 1, desc: 'From rocks and rubble. Slingshot ammo.' });
I('scrap', 'Scrap metal', 'res', { value: 2, desc: 'Rusty salvage. Smelts into iron plates.' });
I('iron_ore', 'Iron ore', 'res', { value: 2 });
I('copper_ore', 'Copper ore', 'res', { value: 2 });
I('coal', 'Coal', 'res', { fuel: 40, value: 3, desc: 'Burns long and hot.' });
I('sand', 'Sand', 'res', { value: 1, desc: 'Smelts into glass. Fills pits.' });
I('dirt', 'Dirt', 'res', { value: 0, desc: 'Click a pit or water with dirt to fill it.' });
I('ice', 'Ice', 'res', { value: 1, desc: 'Melts into clean water at a campfire.' });
I('crude_oil', 'Crude oil', 'res', { fuel: 25, value: 4 });
I('relic_scrap', 'Relic scrap', 'res', { value: 12, desc: 'Fragments of glowing old-world tech.' });
I('power_cell', 'Power cell', 'res', { value: 40, stack: 20, desc: 'A still-humming old-world battery. Ammo for the arc lance.' });
I('bone', 'Bone', 'res', { value: 1 });
I('leather', 'Leather', 'res', { value: 4 });
I('feather', 'Feather', 'res', { value: 1 });
I('cotton', 'Cotton', 'res', { value: 2 });
I('glowcap', 'Glowcap', 'res', { value: 4, plant: 'glowcap', desc: 'A softly glowing mushroom. Hold it and click the ground to plant it: it glows all night.' });
I('honey', 'Honey', 'food', { food: { hunger: 10, stamina: 30, health: 3 }, value: 6 });

// ---------------- food & drink ----------------
I('berries', 'Berries', 'food', { food: { hunger: 6, thirst: 3 }, value: 1, compost: true });
I('apple', 'Apple', 'food', { food: { hunger: 9, thirst: 4 }, value: 2, compost: true });
I('mushroom', 'Mushroom', 'food', { food: { hunger: 5 }, value: 1, compost: true });
I('raw_meat', 'Raw meat', 'food', { food: { hunger: 7, health: -4 }, value: 3, compost: true, desc: 'Cook it first!' });
I('fish', 'Raw fish', 'food', { food: { hunger: 6, health: -3 }, value: 3, compost: true });
I('potato', 'Potato', 'food', { food: { hunger: 6 }, value: 2, compost: true });
I('carrot', 'Carrot', 'food', { food: { hunger: 8, thirst: 3 }, value: 2, compost: true });
I('corn', 'Corn', 'food', { food: { hunger: 10, thirst: 2 }, value: 3, compost: true });
I('wheat', 'Wheat', 'res', { value: 2, compost: true });
I('tomato', 'Tomato', 'food', { food: { hunger: 6, thirst: 7 }, value: 2, compost: true });
I('dirty_water', 'Dirty water', 'food', { food: { thirst: 18, health: -3 }, value: 0, desc: 'Boil or purify it first.' });
I('clean_water', 'Clean water', 'food', { food: { thirst: 32 }, value: 2 });
I('cooked_meat', 'Grilled meat', 'food', { food: { hunger: 30, health: 4 }, value: 6 });
I('cooked_fish', 'Grilled fish', 'food', { food: { hunger: 26, health: 4, thirst: 2 }, value: 6 });
I('baked_potato', 'Baked potato', 'food', { food: { hunger: 22, warm: 4 }, value: 5 });
I('roast_corn', 'Roast corn', 'food', { food: { hunger: 24 }, value: 5 });
I('herbal_tea', 'Herbal tea', 'food', { food: { thirst: 28, stamina: 40, warm: 8 }, value: 5 });
I('flour', 'Flour', 'inter', { value: 4 });
I('bread', 'Bread', 'food', { food: { hunger: 34, energy: 4 }, value: 9 });
I('veggie_stew', 'Veggie stew', 'food', { food: { hunger: 52, thirst: 18, health: 10, warm: 10 }, value: 16 });
I('berry_pie', 'Berry pie', 'food', { food: { hunger: 46, stamina: 30, energy: 8 }, value: 15 });
I('jerky', 'Jerky', 'food', { food: { hunger: 22 }, value: 7 });
I('canned_food', 'Canned food', 'food', { food: { hunger: 34, thirst: 4 }, value: 10, desc: 'Pre-Collapse. Still fine. Probably.' });
I('fish_soup', 'Fish soup', 'food', { food: { hunger: 40, thirst: 20, health: 8, warm: 8 }, value: 13 });

// ---------------- seeds ----------------
I('seed_potato', 'Potato seeds', 'seed', { seed: 'crop_potato', value: 2 });
I('seed_carrot', 'Carrot seeds', 'seed', { seed: 'crop_carrot', value: 2 });
I('seed_corn', 'Corn seeds', 'seed', { seed: 'crop_corn', value: 3 });
I('seed_wheat', 'Wheat seeds', 'seed', { seed: 'crop_wheat', value: 2 });
I('seed_tomato', 'Tomato seeds', 'seed', { seed: 'crop_tomato', value: 3 });
I('seed_cotton', 'Cotton seeds', 'seed', { seed: 'crop_cotton', value: 3 });
I('flower_seeds', 'Flower seeds', 'seed', { seed: 'crop_flowers', value: 1 });
I('sapling_oak', 'Broadleaf sapling', 'seed', { sapling: 0, value: 2, desc: 'Plant on healthy soil. Grows into a tree.' });
I('sapling_pine', 'Pine sapling', 'seed', { sapling: 1, value: 2 });
I('sapling_fruit', 'Apple sapling', 'seed', { sapling: 2, value: 6 });
I('sapling_birch', 'Birch sapling', 'seed', { sapling: 3, value: 3 });

// ---------------- intermediates ----------------
I('plank', 'Planks', 'inter', { fuel: 5, value: 1 });
I('rope', 'Rope', 'inter', { value: 3 });
I('cloth', 'Cloth', 'inter', { value: 4 });
I('iron_plate', 'Iron plate', 'inter', { value: 3 });
I('copper_plate', 'Copper plate', 'inter', { value: 3 });
I('steel_plate', 'Steel plate', 'inter', { value: 14 });
I('brick', 'Brick', 'inter', { value: 2 });
I('glass', 'Glass', 'inter', { value: 3 });
I('concrete_mix', 'Concrete mix', 'inter', { value: 3 });
I('gear', 'Gear', 'inter', { value: 6 });
I('wire', 'Copper wire', 'inter', { value: 2 });
I('circuit', 'Circuit', 'inter', { value: 10 });
I('adv_circuit', 'Advanced circuit', 'inter', { value: 32 });
I('plastic', 'Plastic', 'inter', { value: 5 });
I('motor', 'Motor', 'inter', { value: 40 });
I('battery', 'Battery', 'inter', { value: 26 });
I('fuel_cell', 'Fuel cell', 'inter', { fuel: 200, value: 18, desc: 'Refined fuel. Burns for ages. Powers the rover.' });
I('fertilizer', 'Fertilizer', 'inter', { value: 4, use: 'fertilize', desc: 'Click soil to bring it back to life (3×3).' });
I('bio_gel', 'Bio-gel', 'inter', { value: 30, desc: 'Living goo the Terraformer feeds on.' });
I('relic_core', 'Relic core', 'inter', { value: 120, stack: 20, desc: 'A rebuilt old-world processing core.' });

// ---------------- research data ----------------
I('data_red', 'Salvage data', 'data', { value: 12, research: 1 });
I('data_green', 'Circuit data', 'data', { value: 30, research: 2 });
I('data_blue', 'Core data', 'data', { value: 90, research: 3 });
I('data_bloom', 'Bloom data', 'data', { value: 150, research: 4 });

// ---------------- ammo & medical ----------------
I('bolt', 'Crossbow bolt', 'ammo', { value: 1 });
I('bullet', 'Bullet', 'ammo', { value: 2 });
I('bandage', 'Bandage', 'med', { stack: 20, food: { health: 22 }, value: 4 });
I('medkit', 'Medkit', 'med', { stack: 10, food: { health: 60 }, value: 20 });

// ---------------- tools ----------------
const T = (id, name, type, tier, o = {}) => I(id, name, 'tool', { stack: 1, tool: { type, tier, power: [0, 10, 18, 28, 40][tier] }, value: [0, 4, 15, 45, 140][tier], ...o });
T('axe_stone', 'Stone axe', 'axe', 1);
T('axe_iron', 'Iron axe', 'axe', 2);
T('axe_steel', 'Steel axe', 'axe', 3);
T('pick_stone', 'Stone pickaxe', 'pick', 1);
T('pick_iron', 'Iron pickaxe', 'pick', 2);
T('pick_steel', 'Steel pickaxe', 'pick', 3);
T('shovel_stone', 'Stone shovel', 'shovel', 1, { desc: 'Dig pits, fill them with dirt, collect sand.' });
T('shovel_iron', 'Iron shovel', 'shovel', 2);
T('shovel_steel', 'Steel shovel', 'shovel', 3);
T('hoe', 'Hoe', 'hoe', 1, { desc: 'Till soil for planting.' });
T('watering_can', 'Watering can', 'can', 1, { desc: 'Refill at water. Waters tilled soil.' });
T('hammer', 'Builder\'s hammer', 'hammer', 1, { desc: 'Pick up anything you built (full refund) and repair damage.' });
T('paint_brush', 'Paint brush', 'brush', 1, { desc: 'Paint walls, floors, machines and more.' });
T('fishing_rod', 'Fishing rod', 'rod', 1, { desc: 'Click water to cast. Wait for the bite.' });
T('multitool', 'Relic multitool', 'multi', 4, { desc: 'Axe, pickaxe, shovel and hoe in one glowing tool.' });

// ---------------- weapons (no aiming: auto-targets nearest enemy) ----------------
const W = (id, name, o) => I(id, name, 'weapon', { stack: 1, ...o });
W('spear', 'Stone spear', { weapon: { dmg: 9, range: 1.7, cd: 0.55 }, value: 4 });
W('club', 'Spiked club', { weapon: { dmg: 12, range: 1.3, cd: 0.65, knock: 1.2 }, value: 5 });
W('machete', 'Machete', { weapon: { dmg: 17, range: 1.4, cd: 0.45 }, value: 18 });
W('cleaver', 'Steel cleaver', { weapon: { dmg: 27, range: 1.5, cd: 0.45 }, value: 50 });
W('slingshot', 'Slingshot', { weapon: { dmg: 7, range: 6, cd: 0.75, ranged: true, ammo: 'stone' }, value: 5 });
W('crossbow', 'Crossbow', { weapon: { dmg: 19, range: 8, cd: 1.0, ranged: true, ammo: 'bolt' }, value: 22 });
W('pipe_rifle', 'Pipe rifle', { weapon: { dmg: 25, range: 10, cd: 0.6, ranged: true, ammo: 'bullet' }, value: 60 });
W('arc_lance', 'Arc lance', { weapon: { dmg: 36, range: 9, cd: 0.55, ranged: true, ammo: 'power_cell', shotsPerAmmo: 25, chain: 2 }, value: 180 });

// ---------------- apparel ----------------
const A = (id, name, slot, o) => I(id, name, 'wear', { stack: 1, wear: { slot, ...o }, value: o.value || 8 });
A('straw_hat', 'Straw hat', 'head', { cool: 6, value: 3 });
A('fur_hat', 'Fur hat', 'head', { warmth: 6, value: 8 });
A('scrap_helmet', 'Scrap helmet', 'head', { armor: 4, value: 10 });
A('steel_helmet', 'Steel helmet', 'head', { armor: 8, value: 30 });
A('goggles', 'Dust goggles', 'head', { armor: 1, dust: true, value: 12 });
A('relic_visor', 'Relic visor', 'head', { armor: 8, warmth: 4, cool: 4, light: 4, dust: true, value: 120 });
A('fiber_tunic', 'Fiber tunic', 'body', { armor: 1, warmth: 2, value: 3 });
A('leather_jacket', 'Leather jacket', 'body', { armor: 4, warmth: 8, value: 14 });
A('fur_coat', 'Fur coat', 'body', { armor: 3, warmth: 18, value: 26 });
A('scrap_armor', 'Scrap armour', 'body', { armor: 9, warmth: 2, speed: -0.05, value: 22 });
A('steel_armor', 'Steel armour', 'body', { armor: 16, warmth: 2, speed: -0.05, value: 70 });
A('relic_suit', 'Relic suit', 'body', { armor: 18, warmth: 14, cool: 10, value: 220 });
A('leather_boots', 'Leather boots', 'feet', { armor: 1, warmth: 2, speed: 0.06, value: 8 });
A('snow_boots', 'Snow boots', 'feet', { armor: 1, warmth: 6, snow: true, value: 14 });
A('satchel', 'Satchel', 'back', { slots: 6, value: 8 });
A('backpack', 'Backpack', 'back', { slots: 12, value: 24 });
A('big_pack', 'Expedition pack', 'back', { slots: 20, value: 70 });
A('torch', 'Torch', 'light', { light: 5.5, flicker: true, value: 1 });
items[items.length - 1].stack = 20;   // torches stack: wear one, stick the rest in the ground
items[items.length - 1].desc = 'Wear one in your light slot, or hold it and click the ground to stick it there.';
A('lantern', 'Lantern', 'light', { light: 7, value: 14 });
A('headlamp', 'Headlamp', 'light', { light: 9.5, value: 45 });

// ---------------- mods (apply at a tinker bench, 2 per tool/weapon) ----------------
const M = (id, name, o) => I(id, name, 'mod', { stack: 10, mod: o, value: 25 });
M('mod_sharp', 'Whetstone edge', { dmg: 0.25, desc: '+25% damage' });
M('mod_balance', 'Balanced grip', { speed: 0.2, desc: '+20% swing speed' });
M('mod_reach', 'Long haft', { range: 0.35, desc: '+35% reach / range' });
M('mod_swift', 'Tempered head', { power: 0.35, desc: '+35% gathering power' });
M('mod_lucky', 'Lucky charm', { luck: 0.25, desc: '25% chance of bonus drops' });

// ---------------- misc ----------------
I('scrip', 'Scrip', 'misc', { stack: 999, value: 1, desc: 'Trader currency.' });
I('blueprint', 'Old blueprint', 'misc', { stack: 10, value: 60, desc: 'Use it to instantly unlock a random available research.' });
I('rover', 'Rover', 'misc', { stack: 1, value: 300, place: { kind: 'vehicle', key: 'rover' }, desc: 'Place it, press E to drive. Runs on coal or fuel cells.' });

// ---------------- placeables (generated) ----------------
for (const s of STRUCTURES) if (!s.item) I(s.key, s.name, 'place', { stack: s.w * s.h > 2 ? 10 : 50, place: { kind: 'structure', key: s.key }, value: 5, desc: s.desc });
// structures placed from an item that also does something else (a torch is worn for light, or stuck in the ground)
for (const s of STRUCTURES) if (s.item) { const it = items.find((i) => i.id === s.item); if (it) it.place = { kind: 'structure', key: s.key }; }
for (const b of BLOCKS) if (b.built) I(b.key, b.name, 'place', { stack: 99, place: { kind: 'block', key: b.key }, value: 2 });
for (const f of FLOORS) I(f.key, f.name, 'place', { stack: 99, place: { kind: 'floor', key: f.key }, value: 1 });

export const ITEMS = items;
export const ITEM = {};
for (const it of items) ITEM[it.id] = it;

export const EQUIP_SLOTS = ['head', 'body', 'feet', 'back', 'light'];
export const isFuel = (id) => !!(ITEM[id] && ITEM[id].fuel);
export const toolOf = (id) => (ITEM[id] && ITEM[id].tool) || null;
