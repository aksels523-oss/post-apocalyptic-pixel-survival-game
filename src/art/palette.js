// Master palette. Hue-shifted ramps: shadows lean purple/blue, highlights lean warm.
// Index 0 = darkest. Use these names in art code; avoid ad-hoc colours.
export const PAL = {
  ink0: '#120d12', ink1: '#241a22', ink2: '#3a2a33',
  // warm concrete / ruins
  con0: '#4a4146', con1: '#6b5f62', con2: '#8e8282', con3: '#b3a8a2', con4: '#d6cdc4',
  // cool stone / metal
  stn0: '#2f3440', stn1: '#4b5361', stn2: '#6d7787', stn3: '#96a0ae', stn4: '#c3cad3',
  // soil
  dirt0: '#3b2620', dirt1: '#5a3a2a', dirt2: '#7c5436', dirt3: '#a07246', dirt4: '#c49a62',
  // wood
  wood0: '#3d2418', wood1: '#613a22', wood2: '#8a5630', wood3: '#b57a45', wood4: '#d9a56a',
  // sand / wasteland
  sand0: '#7a4f2e', sand1: '#a8713e', sand2: '#cf9a57', sand3: '#e6bf7d', sand4: '#f4dfaa',
  // rust / terracotta
  rust0: '#4a1f17', rust1: '#7a2f1d', rust2: '#a8472a', rust3: '#d06a3a', rust4: '#ee9a5a',
  // greens (foliage / grass)
  grn0: '#16302b', grn1: '#1f4a35', grn2: '#2f6b3a', grn3: '#4f8f3f', grn4: '#7fb04a', grn5: '#b8d36a',
  // dry grass / olive
  dry0: '#3f3a22', dry1: '#5d5430', dry2: '#807444', dry3: '#a89a5c', dry4: '#cfc184',
  // dead / ash
  dead0: '#2b2424', dead1: '#463a37', dead2: '#64554e', dead3: '#857467', dead4: '#a99583',
  // water
  wat0: '#10233f', wat1: '#183a5e', wat2: '#22577f', wat3: '#3a7ea0', wat4: '#67aec2', wat5: '#a8dde0',
  // snow / ice
  snow0: '#6f7f9e', snow1: '#9fb0c8', snow2: '#c9d6e6', snow3: '#e9f0f7', snow4: '#ffffff',
  // old-tech glow (cyan)
  tech0: '#0e3a45', tech1: '#136a74', tech2: '#1fa4a3', tech3: '#48d8c8', tech4: '#b6fff0',
  // amber / firelight
  amb0: '#6b3410', amb1: '#b5611b', amb2: '#ec9a2c', amb3: '#ffcd5a', amb4: '#fff1a8',
  // reds
  red0: '#3d0f17', red1: '#6e1a25', red2: '#a82b32', red3: '#dd4b45', red4: '#ff8a77',
  // purples
  pur0: '#22152e', pur1: '#3d2550', pur2: '#5d3a76', pur3: '#8a5ca0', pur4: '#c49bd6',
  // blues (cloth / paint)
  blu0: '#1a2140', blu1: '#2a3a6e', blu2: '#3f5ea0', blu3: '#6a8fd0', blu4: '#a8c4f0',
  // flowers
  pnk2: '#d66a9a', pnk3: '#f29bc0', yel2: '#e8c43c', yel3: '#f7e27a',
  // ghoul flesh (pale grey-green)
  gho0: '#2c3330', gho1: '#4a5650', gho2: '#6f7f72', gho3: '#9cab92', gho4: '#c8d4b8',
  shadow: 'rgba(20,12,24,0.35)',
};

// Paint colours for walls, floors, machines, vehicles, cloth. idx 0 = 'natural' (sprite default).
export const PAINTS = [
  { key: 'natural', name: 'Natural', ramp: null },
  { key: 'red', name: 'Red', ramp: ['#6e1a25', '#a82b32', '#dd4b45'] },
  { key: 'orange', name: 'Orange', ramp: ['#8a3a14', '#d06a3a', '#ee9a5a'] },
  { key: 'yellow', name: 'Yellow', ramp: ['#9a6a10', '#e0b030', '#f7e27a'] },
  { key: 'lime', name: 'Lime', ramp: ['#4a6a1c', '#7fb04a', '#b8d36a'] },
  { key: 'green', name: 'Green', ramp: ['#1f4a35', '#2f6b3a', '#4f8f3f'] },
  { key: 'teal', name: 'Teal', ramp: ['#0e4a4a', '#1f8a80', '#48c8b0'] },
  { key: 'sky', name: 'Sky', ramp: ['#22577f', '#3a8ec0', '#7cc4e8'] },
  { key: 'blue', name: 'Blue', ramp: ['#1a2a5e', '#3f5ea0', '#6a8fd0'] },
  { key: 'purple', name: 'Purple', ramp: ['#3d2550', '#6a4290', '#9a74c0'] },
  { key: 'pink', name: 'Pink', ramp: ['#8a2a5a', '#d66a9a', '#f29bc0'] },
  { key: 'brown', name: 'Brown', ramp: ['#3d2418', '#613a22', '#8a5630'] },
  { key: 'tan', name: 'Tan', ramp: ['#8a6a46', '#c4a074', '#e6caa0'] },
  { key: 'white', name: 'White', ramp: ['#a8aab8', '#d6dae2', '#f4f6fa'] },
  { key: 'grey', name: 'Grey', ramp: ['#3a3e48', '#5e6470', '#8a909c'] },
  { key: 'black', name: 'Charcoal', ramp: ['#141218', '#24222a', '#3a3842'] },
];

// Character customization colours (each [dark, mid, light]).
export const SKINS = [
  ['#c98a6e', '#efc0a0', '#fbdcc4'],
  ['#b0744e', '#dba47c', '#f0c49e'],
  ['#8e5a38', '#b97c52', '#d9a070'],
  ['#6a3e26', '#91583a', '#b47650'],
  ['#4a2a1a', '#6a4028', '#8a5838'],
  ['#3a2014', '#53301e', '#704228'],
];
export const HAIR_COLORS = [
  ['#0f0b0e', '#241a22', '#3d2c36'],   // black
  ['#2a1810', '#4a2c1a', '#6e4428'],   // dark brown
  ['#4a2a14', '#7a4a24', '#a8703c'],   // brown
  ['#5a1e10', '#9a3a1c', '#d0602e'],   // auburn
  ['#8a6420', '#d0a040', '#f0d878'],   // blonde
  ['#6a6870', '#a8a6b0', '#e0e0e8'],   // silver
  ['#0e4a4a', '#1f8a80', '#48c8b0'],   // teal dye
  ['#8a2a5a', '#d66a9a', '#f29bc0'],   // pink dye
  ['#3d2550', '#6a4290', '#9a74c0'],   // violet dye
  ['#4a6a1c', '#7fb04a', '#b8d36a'],   // moss dye
];
export const EYE_COLORS = ['#241a22', '#2a4a8a', '#2f6b3a', '#6a3a1a', '#48d8c8'];

// Fur presets for dogs: [dark, mid, light]
export const FURS = [
  ['#4a2c1a', '#8a5630', '#c49a62'],   // tan
  ['#141218', '#2a2630', '#4a4650'],   // black
  ['#6a6870', '#b3a8a2', '#e9e4dc'],   // grey-white
  ['#5a1e10', '#a8472a', '#ee9a5a'],   // red
  ['#3a2a20', '#6b5f62', '#a99583'],   // brindle
];

// Mask colours replaced at runtime (see DESIGN.md 4.6).
export const MASKS = {
  paint: ['#ff00ff', '#ff55ff', '#ffaaff'],
  skin: ['#00ff00', '#55ff55', '#aaffaa'],
  hair: ['#00ffff', '#55ffff', '#aaffff'],
  cloth1: ['#0000ff', '#5555ff', '#aaaaff'],
  cloth2: ['#ffff00', '#ffff55', '#ffffaa'],
  acc: ['#ff0000', '#ff5555', '#ffaaaa'],
  fur: ['#ff8000', '#ffaa55', '#ffd5aa'],
  eyes: ['#008080'],
};
