// Towns: the four factions that rebuild the world, their people's jobs, and the numbers the town
// simulation runs on. Plain data. Text: printable ASCII plus the em dash (see lore.js).
//
// A faction's look: clothes colours are PAINTS indexes (src/art/palette.js), hats/tops are
// character styles (src/art/characters.js).

export const FACTIONS = {
  green: {
    key: 'green', name: 'Green-tenders', one: 'Green-tender', color: '#7fb04a', paint: 4,
    desc: 'Farmers who keep the promise on the mossy stone: tend the land sweet and slow. They share seeds with anyone and trust the soil more than machines.',
    motto: 'Sweet and slow.',
    look: { tops: ['tunic', 'vest', 'sweater', 'tee'], hats: ['straw', 'straw', 'wide', 'flower', 'none'], colors: [4, 5, 12, 11, 3] },
    sells: { seed: 3, food: 3, sapling: 1, honey: 1, extra: ['fertilizer', 'flower_seeds', 'herbal_tea'] },
    wants: ['hoe', 'watering_can', 'cloth', 'bandage', 'iron_plate', 'glass'],
    weights: { food: 1.35, wood: 1.0, stone: 0.8, metal: 0.5 },
    festival: 'supper',
  },
  rootline: {
    key: 'rootline', name: 'Rootline Mechanics', one: 'Rootline mechanic', color: '#48c8b0', paint: 6,
    desc: 'Tinkerers who dig up the glowing rootline and keep old machines running. They build quiet engines, because the ghouls still follow noise.',
    motto: 'Fix it, then make it quiet.',
    look: { tops: ['jumpsuit', 'vest', 'jacket', 'scrap'], hats: ['goggles', 'goggles', 'cap', 'bandana', 'none'], colors: [6, 14, 8, 15, 7] },
    sells: { inter: 4, tool: 2, data: 1, ammo: 1, extra: ['circuit', 'gear', 'wire', 'battery'] },
    wants: ['relic_scrap', 'copper_ore', 'iron_ore', 'coal', 'bread', 'veggie_stew'],
    weights: { food: 0.85, wood: 0.8, stone: 1.0, metal: 2.2 },
    festival: 'sparks',
  },
  lamp: {
    key: 'lamp', name: 'Lamp-keepers', one: 'Lamp-keeper', color: '#f7c94a', paint: 3,
    desc: 'An old order of healers who keep the night lamps lit along the roads. Many of them walked out of the Lull Halls, and none of them can stand a hum.',
    motto: 'Keep a light for whoever is still out there.',
    look: { tops: ['coat', 'poncho', 'sweater', 'tunic'], hats: ['hood', 'hood', 'wide', 'none'], colors: [3, 2, 13, 12, 1] },
    sells: { med: 3, food: 2, light: 2, extra: ['herbal_tea', 'bandage', 'lantern', 'honey'] },
    wants: ['glowcap', 'mushroom', 'cloth', 'glass', 'wood', 'clean_water'],
    weights: { food: 1.0, wood: 1.15, stone: 0.9, metal: 0.6 },
    festival: 'lanterns',
  },
  caravan: {
    key: 'caravan', name: 'Caravan Clans', one: 'Caravan clan', color: '#d66a9a', paint: 9,
    desc: 'Travelling families who settled where the old roads cross. They run the caravans between towns, and Kettlewick is one of theirs.',
    motto: 'Every road is somebody\'s way home.',
    look: { tops: ['coat', 'poncho', 'vest', 'jacket'], hats: ['wide', 'bandana', 'headband', 'cap'], colors: [9, 1, 2, 11, 10] },
    sells: { any: 6, extra: ['rope', 'cloth', 'canned_food', 'jerky', 'bullet', 'blueprint'] },
    wants: ['leather', 'honey', 'relic_scrap', 'steel_plate', 'medkit', 'glass'],
    weights: { food: 1.0, wood: 1.0, stone: 1.0, metal: 1.0 },
    festival: 'market',
  },
};
export const FACTION_KEYS = Object.keys(FACTIONS);

// faction odds by biome key (the guaranteed first town is always a Caravan market town)
export const FACTION_BY_BIOME = {
  meadow: { green: 0.45, caravan: 0.25, lamp: 0.15, rootline: 0.15 },
  pines: { green: 0.3, lamp: 0.3, caravan: 0.2, rootline: 0.2 },
  forest_dead: { lamp: 0.45, caravan: 0.2, rootline: 0.2, green: 0.15 },
  tundra: { rootline: 0.4, lamp: 0.3, caravan: 0.2, green: 0.1 },
  wasteland: { caravan: 0.4, rootline: 0.35, lamp: 0.15, green: 0.1 },
  canyons: { rootline: 0.45, caravan: 0.35, lamp: 0.2 },
  suburbs: { rootline: 0.3, caravan: 0.3, lamp: 0.2, green: 0.2 },
};

// What townsfolk do. place: where they work by day (see towns.js _workSpot).
export const ROLES = {
  elder: { name: 'Elder', place: 'plaza', desc: 'Keeps the peace and the request board.' },
  farmer: { name: 'Farmer', place: 'field', desc: 'Sows, waters and harvests the fields.' },
  builder: { name: 'Builder', place: 'build', desc: 'Raises the town, one wall at a time.' },
  guard: { name: 'Guard', place: 'gate', desc: 'Watches the gates and fights off raiders.' },
  trader: { name: 'Stallkeeper', place: 'stall', desc: 'Runs a market stall.' },
  crafter: { name: 'Crafter', place: 'workshop', desc: 'Makes tools and goods in the workshop.' },
  cook: { name: 'Innkeeper', place: 'inn', desc: 'Cooks for the town and keeps the guest beds.' },
  healer: { name: 'Healer', place: 'special', desc: 'Tends the sick and the tired.' },
  mechanic: { name: 'Mechanic', place: 'special', desc: 'Keeps the old machines quiet and working.' },
  lamplighter: { name: 'Lamplighter', place: 'lamps', desc: 'Lights the lamps at dusk.' },
  scout: { name: 'Scout', place: 'gate', desc: 'Walks the roads and brings back news.' },
  gatherer: { name: 'Gatherer', place: 'store', desc: 'Brings in wood, stone and scrap.' },
};
// The order new people take jobs in (after the first, the elder), per faction.
export const ROLE_ORDER = {
  green: ['farmer', 'builder', 'guard', 'farmer', 'trader', 'gatherer', 'farmer', 'crafter', 'cook', 'builder', 'farmer', 'guard', 'scout', 'farmer', 'gatherer', 'trader'],
  rootline: ['mechanic', 'builder', 'guard', 'farmer', 'crafter', 'gatherer', 'trader', 'farmer', 'builder', 'cook', 'guard', 'crafter', 'scout', 'farmer', 'gatherer', 'mechanic'],
  lamp: ['healer', 'farmer', 'guard', 'builder', 'lamplighter', 'farmer', 'trader', 'gatherer', 'cook', 'guard', 'builder', 'farmer', 'scout', 'crafter', 'healer', 'gatherer'],
  caravan: ['trader', 'builder', 'guard', 'farmer', 'trader', 'gatherer', 'cook', 'farmer', 'scout', 'builder', 'trader', 'guard', 'crafter', 'farmer', 'gatherer', 'trader'],
};

// Trust with a faction: -100..100. Levels from the bottom.
export const TRUST_LEVELS = [
  { min: -100, key: 'hostile', name: 'Hostile', price: 0, desc: 'Guards will turn you away. Pay a fine at the request board to make amends.' },
  { min: -30, key: 'wary', name: 'Wary', price: 1.25, desc: 'They watch you closely and charge more.' },
  { min: 0, key: 'neutral', name: 'Neutral', price: 1, desc: 'A stranger, but a welcome one.' },
  { min: 20, key: 'friendly', name: 'Friendly', price: 0.92, desc: 'Better prices, and their caravans will carry you.' },
  { min: 50, key: 'trusted', name: 'Trusted', price: 0.85, desc: 'People will consider moving to your outpost.' },
  { min: 80, key: 'kin', name: 'Kin', price: 0.75, desc: 'One of their own. The inn bed is yours for free.' },
];
export function trustLevel(v) { let l = TRUST_LEVELS[0]; for (const t of TRUST_LEVELS) if (v >= t.min) l = t; return l; }

// The town simulation (per game day).
export const SIM = {
  popMin: 3, popMax: 34,
  // daily production per person (and a base), before faction weights
  wood: [3, 1.2], stone: [2, 0.8], metal: [0.2, 0.25],
  workBase: 6, workPer: 2.6,           // build points a day
  eat: 1,                              // food per person a day
  stockCap: { food: 160, wood: 260, stone: 260, metal: 90 },
  raidRange: 320,                      // raider camps this close threaten a town
};

// Festivals (one per faction; a town holds its own every `every` days from its own offset).
export const FESTIVALS = {
  supper: { key: 'supper', name: 'Harvest Supper', every: 7, from: 16, to: 23, desc: 'A long table on the square, everyone brings a dish, and the best crop of the week wins a ribbon.' },
  sparks: { key: 'sparks', name: 'Spark Fair', every: 7, from: 17, to: 24, desc: 'Sparklers, music boxes and a fix-it contest. Bring something clever.' },
  lanterns: { key: 'lanterns', name: 'Lantern Night', every: 8, from: 19, to: 24, desc: 'Every window gets a lamp, and a lantern is lit for each person still out on the roads.' },
  market: { key: 'market', name: 'Market Day', every: 6, from: 8, to: 20, desc: 'Extra stalls, music and bargains all day long.' },
};
