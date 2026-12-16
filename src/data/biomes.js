// Biomes. temp = base °C at noon in clear weather. Worldgen decides where they are:
// temperate middle band (meadow start, city, suburbs, dead forest), hot south (wasteland, canyons),
// cold north (snowy pines, frozen north). North = negative y.
// wild: daytime wildlife spawns. night: night spawns (on top of global ghoul spawns).
export const BIOMES = [
  {
    key: 'meadow', name: 'Wild meadows', temp: 18, color: '#5c9a45',
    desc: 'Rolling grassland that swallowed the old farms. Gentle and green.',
    wild: [{ mob: 'boar', w: 3, group: [1, 2] }, { mob: 'buck', w: 3, group: [1, 3] }, { mob: 'hare', w: 4, group: [1, 2] }, { mob: 'crow', w: 2, group: [2, 4] }, { mob: 'stray_dog', w: 0.6, group: [1, 1] }],
    night: [{ mob: 'ghoul', w: 1, group: [1, 2] }],
  },
  {
    key: 'city', name: 'Overgrown city', temp: 19, color: '#7f8a7a',
    desc: 'Skyscraper stumps wrapped in vines. Streets of cracked asphalt and rusted cars. Rich salvage, many ghouls.',
    wild: [{ mob: 'crow', w: 3, group: [2, 5] }, { mob: 'stray_dog', w: 1, group: [1, 2] }, { mob: 'hare', w: 1, group: [1, 1] }],
    night: [{ mob: 'ghoul', w: 3, group: [2, 4] }, { mob: 'ghoul_brute', w: 0.4, group: [1, 1] }],
  },
  {
    key: 'suburbs', name: 'Old suburbs', temp: 18, color: '#8a9a5c',
    desc: 'Rows of collapsed houses, wild gardens, picket fences. Kitchens still hold canned food.',
    wild: [{ mob: 'hare', w: 3, group: [1, 2] }, { mob: 'crow', w: 2, group: [2, 4] }, { mob: 'stray_dog', w: 1, group: [1, 1] }, { mob: 'boar', w: 1, group: [1, 2] }],
    night: [{ mob: 'ghoul', w: 2, group: [1, 3] }],
  },
  {
    key: 'forest_dead', name: 'Dead forest', temp: 12, color: '#64554e',
    desc: 'Grey trunks and ash-pale soil. Glowcaps light the gloom. Good timber.',
    wild: [{ mob: 'crow', w: 3, group: [2, 4] }, { mob: 'boar', w: 1, group: [1, 3] }],
    night: [{ mob: 'ghoul', w: 3, group: [2, 3] }, { mob: 'ghoul_brute', w: 0.3, group: [1, 1] }],
  },
  {
    key: 'wasteland', name: 'Dusty wasteland', temp: 31, color: '#cf9a57',
    desc: 'Cracked earth and drifting sand under a hard sun. Scrap heaps, tar seeps and buried caches.',
    wild: [{ mob: 'hare', w: 2, group: [1, 1] }, { mob: 'crow', w: 1, group: [1, 3] }, { mob: 'boar', w: 1, group: [1, 2] }],
    night: [{ mob: 'ghoul', w: 1.5, group: [1, 3] }],
  },
  {
    key: 'canyons', name: 'Red canyons', temp: 28, color: '#a8472a',
    desc: 'Mesas and gorges full of ore veins. Raiders like the high ground.',
    wild: [{ mob: 'buck', w: 1, group: [1, 2] }, { mob: 'crow', w: 1, group: [1, 2] }],
    night: [{ mob: 'ghoul', w: 1, group: [1, 2] }],
  },
  {
    key: 'pines', name: 'Snowy pines', temp: -2, color: '#2f5a4a',
    desc: 'Dark pine woods under fresh snow. Cold nights; wolves howl.',
    wild: [{ mob: 'buck', w: 3, group: [1, 3] }, { mob: 'hare', w: 3, group: [1, 2] }, { mob: 'wolf', w: 1, group: [2, 3] }],
    night: [{ mob: 'ghoul', w: 1, group: [1, 2] }, { mob: 'wolf', w: 1, group: [2, 3] }],
  },
  {
    key: 'tundra', name: 'Frozen north', temp: -14, color: '#c9d6e6',
    desc: 'Ice fields and frozen lakes. Brutally cold, but relic seams glitter in the ice.',
    wild: [{ mob: 'wolf', w: 2, group: [2, 4] }, { mob: 'hare', w: 1, group: [1, 1] }],
    night: [{ mob: 'wolf', w: 2, group: [2, 4] }, { mob: 'ghoul', w: 0.5, group: [1, 2] }],
  },
];
export const BIOME = {};
export const BIOME_IDS = {};
BIOMES.forEach((b, i) => { BIOME[b.key] = b; BIOME_IDS[b.key] = i; });
