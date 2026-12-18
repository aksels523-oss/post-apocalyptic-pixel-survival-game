// Evocative, original place names for POIs. nameFor(kind, h, biome) is a pure function of its inputs.
import { RNG } from '../util/rng.js';

const ROOTS = ['Harl', 'Ash', 'Wren', 'Mar', 'Cold', 'Bright', 'Thorn', 'Elm', 'Brook', 'Stone', 'Silver', 'Lark', 'Fern',
  'Gal', 'Oster', 'Pell', 'Quill', 'Rook', 'Kest', 'Lin', 'Morrow', 'Neth', 'Orr', 'Sal', 'Tarr', 'Umber', 'Vell', 'Bram',
  'Cress', 'Dun', 'Fallow', 'Glen', 'Hart', 'Ivy', 'Kerr', 'Lowe', 'Mire', 'Nettle', 'Oak', 'Pike', 'Rush', 'Sedge', 'Tam',
  'Vane', 'Willow', 'Alder', 'Briar', 'Cinder', 'Dusk', 'Ember', 'Gale', 'Heron', 'Kiln', 'Lumen', 'Marrow', 'Opal',
  'Raven', 'Tallow', 'Vesper', 'Holl', 'Wex', 'Carrow', 'Dray', 'Esk', 'Farr', 'Grey', 'Hask', 'Lis', 'Merr', 'Nor',
  'Pen', 'Ross', 'Sab', 'Tyne', 'Wark', 'Yarrow', 'Calder', 'Bell', 'Corr', 'Hale', 'Mead', 'Sorrel', 'Thistle', 'Wend'];
const SUF = ['ow', 'grove', 'ford', 'mere', 'ton', 'field', 'wick', 'dale', 'haven', 'bury', 'stead', 'port', 'gate',
  'crest', 'moor', 'hurst', 'ley', 'worth', 'holm', 'by', 'shaw', 'combe', 'well', 'brook', 'hollow', 'ridge', 'fall',
  'marsh', 'end', 'ham', 'wood', 'cross'];
const NUM = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Sixteen', 'Nineteen', 'Twenty', 'Forty'];
const GREEK = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Theta', 'Kappa', 'Lambda', 'Sigma', 'Tau', 'Omega'];
const FIRST = ['Ada', 'Bram', 'Cass', 'Dory', 'Elio', 'Fen', 'Greta', 'Hollis', 'Ines', 'Jory', 'Kit', 'Lio', 'Mara',
  'Nell', 'Oren', 'Pip', 'Quinn', 'Rosa', 'Sol', 'Tamsin', 'Ulla', 'Vik', 'Wynn', 'Yuki', 'Zeb', 'Moss', 'June', 'Abe'];
const SURN = ['Harrow', 'Pellam', 'Quist', 'Marlowe', 'Oakes', 'Brannock', 'Tiller', 'Fenwick', 'Asher', 'Coyle',
  'Dunmore', 'Everly', 'Gage', 'Holloway', 'Kettering', 'Lund', 'Mercer', 'Nash', 'Orrin', 'Pryce', 'Sutter', 'Voss'];
const CAMPW = ['Ember', 'Lantern', 'Kettle', 'Sparrow', 'Willow', 'Thistle', 'Juniper', 'Hope', 'Dawn', 'Driftwood',
  'Tinker', 'Hearth', 'Morning', 'Quiet', 'Mended', 'Last Light', 'Second Spring', 'Wayfarer', 'Bluebell', 'Cricket'];
const RA = ['Rust', 'Bone', 'Black', 'Red', 'Grim', 'Gutter', 'Ash', 'Iron', 'Scrap', 'Skull', 'Burnt', 'Rot', 'Viper',
  'Jackal', 'Crow', 'Razor', 'Knuckle', 'Cinder', 'Chain', 'Hollow'];
const RB = ['jaw', 'crown', 'flag', 'fang', 'maw', 'claw', 'tooth', 'spike', 'teeth', 'hand', 'eye', 'neck', 'heart'];
const RP = ['Den', 'Hold', 'Roost', 'Nest', 'Fort', 'Pit', 'Yard', 'Lair', 'Camp', 'Bastion', 'Stockade', 'Warren'];
const LORE = ['The Quiet Shrine', 'The Memory Tree', 'Last Broadcast', 'The Listening Stone', 'Echo Garden',
  "Pilgrim's Marker", 'The Sleeping Engine', 'The Wishing Husk', 'The Lantern Grave', 'Old Voices', 'The Kept Promise',
  'Children of the Static', 'The Long Goodbye', 'A Letter Never Sent', 'The Gardener’s Rest', 'Signal Fire Hill'];
const CACHE = ["Smuggler's Stash", 'Dead Drop', 'Prepper Hole', 'The Buried Locker', "Courier's Cache", "Rat's Hoard",
  'Bunker', 'Rainy Day Box', "Scavver's Pit", 'Lost Shipment'];
const LAKEA = ['Still', 'Glass', 'Reed', 'Silver', 'Mirror', 'Heron', 'Cold', 'Moon', 'Mist', 'Green', 'Willow', 'Black',
  'Swan', 'Lantern', 'Hollow', 'Ember'];
const LETTERS = 'ABCDEFGHKLMNPRSTVXZ';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function place(r) {
  const root = r.pick(ROOTS);
  let suf = r.pick(SUF);
  if (root[root.length - 1] === suf[0]) suf = suf.slice(1);
  return cap(root + suf);
}

export function nameFor(kind, h, biome) {
  const r = new RNG(h ^ 0x6e616d65);
  const P = () => place(r);
  const tpl = (list) => r.pick(list)();
  switch (kind) {
    case 'city': return tpl([P, P, () => 'Old ' + P(), () => 'New ' + P(), () => P() + ' City', () => 'Port ' + r.pick(ROOTS) + 'ell', () => P() + ' Heights', () => 'Greater ' + P()]);
    case 'town': return tpl([P, P, () => 'Old ' + P(), () => P() + ' Village', () => 'Little ' + P(), () => P() + ' Gardens', () => r.pick(['East ', 'West ', 'North ', 'South ']) + P(), () => r.pick(ROOTS) + 'wood Estates']);
    case 'farm': return tpl([() => r.pick(SURN) + ' Farm', () => P() + ' Farmstead', () => r.pick(ROOTS) + ' Orchard', () => 'Old ' + r.pick(SURN) + ' Place', () => r.pick(SURN) + ' Barn']);
    case 'outpost':
      if (biome === 'tundra') return tpl([() => 'Station ' + r.pick(NUM), () => 'Outpost ' + r.pick(GREEK), () => P() + ' Observatory', () => r.pick(ROOTS) + 'gate Depot', () => 'Relay ' + r.pick(GREEK)]);
      if (biome === 'pines') return tpl([() => P() + ' Lodge', () => r.pick(ROOTS) + ' Mill', () => 'Pine' + r.pick(SUF), () => P() + ' Sawmill', () => 'Camp ' + r.pick(ROOTS)]);
      if (biome === 'canyons') return tpl([() => r.pick(ROOTS) + ' Gulch', () => 'Red ' + r.pick(['Mesa', 'Hollow', 'Gate', 'Spur']), () => P() + ' Quarry', () => 'Copper' + r.pick(SUF), () => r.pick(ROOTS) + ' Mine', () => 'Deadrock ' + r.pick(['Pass', 'Camp', 'Works'])]);
      return tpl([() => r.pick(ROOTS) + ' Wells', () => 'Mile ' + r.int(12, 480), () => P() + ' Junction', () => 'Dust' + r.pick(SUF), () => P() + ' Truck Stop', () => 'Sundown ' + r.pick(['Motel', 'Depot', 'Crossing'])]);
    case 'camp': return tpl([() => r.pick(FIRST) + "'s Rest", () => 'Camp ' + r.pick(CAMPW), () => 'The ' + r.pick(CAMPW) + ' Hearth', () => r.pick(CAMPW) + ' Camp', () => "Wanderers' " + r.pick(['Fire', 'Rest', 'Hollow', 'Halt'])]);
    case 'wanderer': return tpl([() => r.pick(FIRST) + "'s Fire", () => r.pick(FIRST) + "'s Bedroll", () => "Wayfarer's " + r.pick(['Fire', 'Halt', 'Rest']), () => 'Lone ' + r.pick(['Fire', 'Camp', 'Tent'])]);
    case 'raider': return tpl([() => r.pick(RA) + r.pick(RB) + ' ' + r.pick(RP), () => 'The ' + r.pick(RA) + r.pick(RB) + 's’ ' + r.pick(RP), () => r.pick(RA) + ' ' + r.pick(RP)]);
    case 'terminal': return tpl([() => 'Station ' + r.pick(NUM), () => 'Relay ' + r.pick(LETTERS.split('')) + '-' + r.int(2, 99), () => 'Archive Node ' + r.int(3, 64), () => 'Signal House ' + r.pick(['II', 'IV', 'VII', 'IX', 'XII']), () => 'Datavault ' + r.pick(GREEK), () => 'Waypoint ' + r.pick(LETTERS.split('')) + r.int(1, 9)]);
    case 'lore': return r.pick(LORE);
    case 'cache': { const b = r.pick(CACHE); return b === 'Dead Drop' ? 'Dead Drop ' + r.int(3, 97) : b === 'Bunker' ? 'Bunker ' + r.pick(LETTERS.split('')) : b; }
    case 'living': {   // the factions' towns (biome = the faction key)
      const R = () => r.pick(ROOTS), sf = (w) => cap(w + r.pick(SUF));
      if (biome === 'green') return tpl([P, P, () => P() + ' Gardens', () => R() + ' Green', () => P() + ' Fields', () => 'Seed ' + r.pick(['Hollow', 'Hill', 'Rest', 'Bank'])]);
      if (biome === 'rootline') return tpl([P, P, () => P() + ' Works', () => R() + 'coil', () => P() + ' Junction', () => sf('spark')]);
      if (biome === 'lamp') return tpl([P, P, () => R() + ' Lantern', () => sf('lamp'), () => P() + ' Light', () => 'Candle ' + r.pick(['Hollow', 'Hill', 'Rest', 'End'])]);
      return tpl([P, P, () => P() + ' Crossing', () => P() + ' Market', () => P() + ' Wayhouse', () => sf('kettle')]);
    }
    case 'lake': return tpl([() => 'Lake ' + P(), () => r.pick(LAKEA) + 'mere', () => r.pick(LAKEA) + ' Water', () => r.pick(ROOTS) + ' Pool', () => r.pick(LAKEA) + 'water Lake']);
    default: return P();
  }
}
