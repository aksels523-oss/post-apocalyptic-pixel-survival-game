// Creatures & NPCs. speed in tiles/s, range in tiles, cd seconds, size = collision radius (tiles).
// team: hostile (ghouls), raider, wild, ally. temper (wild): skittish | defensive | hostile | neutral.
export const MOBS = {
  ghoul: {
    name: 'Ghoul', team: 'hostile', hp: 34, speed: 2.1, dmg: 8, range: 0.85, cd: 1.1, aggro: 10, size: 0.3,
    nocturnal: true, burnsInDay: true, breaksWalls: true, wallDmg: 12, fearLight: true, noiseDrawn: true,
    drops: [{ item: 'bone', n: [0, 2] }, { item: 'scrap', n: [1, 1], p: 0.3 }, { item: 'relic_scrap', n: [1, 1], p: 0.04 }],
  },
  ghoul_brute: {
    name: 'Brute ghoul', team: 'hostile', hp: 140, speed: 1.6, dmg: 22, range: 1.1, cd: 1.7, aggro: 10, size: 0.45,
    nocturnal: true, burnsInDay: true, breaksWalls: true, wallDmg: 45, fearLight: false, noiseDrawn: true,
    drops: [{ item: 'bone', n: [2, 4] }, { item: 'relic_scrap', n: [1, 2], p: 0.35 }, { item: 'power_cell', n: [1, 1], p: 0.05 }],
  },
  raider: {
    name: 'Raider', team: 'raider', hp: 52, speed: 3.1, dmg: 10, range: 1.1, cd: 0.9, aggro: 11, size: 0.3, human: true,
    breaksWalls: true, wallDmg: 15,
    drops: [{ item: 'scrip', n: [3, 9] }, { item: 'cloth', n: [0, 2] }, { item: 'canned_food', n: [1, 1], p: 0.3 }, { item: 'bandage', n: [1, 1], p: 0.3 }],
  },
  raider_archer: {
    name: 'Raider archer', team: 'raider', hp: 40, speed: 3.0, dmg: 9, range: 7, cd: 1.6, aggro: 12, size: 0.3, human: true,
    ranged: 'bolt', keepAway: 4.5,
    drops: [{ item: 'scrip', n: [3, 9] }, { item: 'bolt', n: [2, 6] }, { item: 'feather', n: [1, 3] }],
  },
  raider_gunner: {
    name: 'Raider gunner', team: 'raider', hp: 64, speed: 2.8, dmg: 15, range: 9, cd: 1.3, aggro: 13, size: 0.3, human: true,
    ranged: 'bullet', keepAway: 5,
    drops: [{ item: 'scrip', n: [6, 14] }, { item: 'bullet', n: [3, 8] }, { item: 'steel_plate', n: [1, 1], p: 0.25 }, { item: 'blueprint', n: [1, 1], p: 0.05 }],
  },
  boar: {
    name: 'Boar', team: 'wild', temper: 'defensive', hp: 42, speed: 3.6, dmg: 9, range: 0.9, cd: 1.2, aggro: 6, size: 0.36,
    drops: [{ item: 'raw_meat', n: [2, 3] }, { item: 'leather', n: [1, 2] }, { item: 'bone', n: [0, 1] }],
  },
  buck: {
    name: 'Antlered buck', team: 'wild', temper: 'skittish', hp: 30, speed: 4.6, size: 0.36,
    drops: [{ item: 'raw_meat', n: [2, 3] }, { item: 'leather', n: [2, 2] }, { item: 'bone', n: [1, 1] }],
  },
  hare: {
    name: 'Hare', team: 'wild', temper: 'skittish', hp: 8, speed: 5.2, size: 0.22,
    drops: [{ item: 'raw_meat', n: [1, 1] }, { item: 'leather', n: [0, 1] }],
  },
  crow: {
    name: 'Crow', team: 'wild', temper: 'skittish', hp: 6, speed: 4.2, size: 0.2, flying: true, eatsCrops: true,
    drops: [{ item: 'feather', n: [1, 2] }],
  },
  wolf: {
    name: 'Snow wolf', team: 'wild', temper: 'hostile', hp: 46, speed: 4.4, dmg: 11, range: 0.9, cd: 1.0, aggro: 9, size: 0.34, pack: true,
    drops: [{ item: 'raw_meat', n: [2, 2] }, { item: 'leather', n: [2, 3] }, { item: 'bone', n: [1, 1] }],
  },
  stray_dog: {
    name: 'Stray dog', team: 'wild', temper: 'neutral', hp: 40, speed: 4.3, dmg: 8, range: 0.9, cd: 1.0, size: 0.3,
    tame: { items: ['raw_meat', 'cooked_meat', 'jerky'], count: 3 }, drops: [],
  },
  // ---- allies / NPCs ----
  pet_dog: { name: 'Dog', team: 'ally', hp: 80, speed: 4.6, dmg: 10, range: 1, cd: 0.9, aggro: 7, size: 0.3 },
  settler: { name: 'Settler', team: 'ally', hp: 80, speed: 3.6, dmg: 9, range: 1.2, cd: 0.8, aggro: 7, size: 0.3, human: true },
  trader: { name: 'Trader', team: 'ally', hp: 200, speed: 2.4, size: 0.3, human: true, invulnerable: true },
};
