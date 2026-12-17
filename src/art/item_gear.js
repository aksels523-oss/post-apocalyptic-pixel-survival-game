// Item icons: tools (items art agent). Silhouettes use material letters (auto-shaded, lit from the
// top-left) + explicit accent letters. Tier language: 1 = stone head + rope lashing, 2 = iron head +
// leather grip, 3 = steel head + dark handle + cyan accents.
import { L, M, RP } from './item_lib.js';

export const ed = (rows, edits) => {
  const r = rows.map((s) => s.split(''));
  for (const [x, y, c] of edits) if (r[y] && x < r[y].length) r[y][x] = c;
  return r.map((a) => a.join(''));
};
export const DARK = ['ink2', 'stn0', 'stn1', 'stn2', 'stn3'];
export const ROPE = ['dry1', 'dry2', 'dry3', 'dry4', 'sand4'];
const HEAD = { 1: RP.stone, 2: RP.iron, 3: RP.steel };

const PICK = [
  '.HH..........',
  '.HHHH........',
  '...HHHH......',
  '.....HHHH....',
  '.......HHH...',
  '.......WHH...',
  '......WW.HH..',
  '.....WW..HH..',
  '....WW....HH.',
  '...WW.....HH.',
  '..WW.......HH',
  '.WW........HH',
  'WW...........',
];
const AXE = [
  '..HHH........',
  '.HHHHH.......',
  '.HHHHHH...WW.',
  '.HHHHHHHHWW..',
  '.HHHHHHHWW...',
  '.HHHHH.WW....',
  '..HHH.WW.....',
  '.....WW......',
  '....WW.......',
  '...WW........',
  '..WW.........',
  '.WW..........',
  'WW...........',
];
const SHOVEL = [
  '..........HH.',
  '........HHHnH',
  '.......HHHnHH',
  '.......HHnHH.',
  '.......HnHH..',
  '.......WHH...',
  '......WW.....',
  '.....WW......',
  '....WW.......',
  '...WW........',
  '..WW.........',
  '.WW..........',
  'WW...........',
];

// 6x6 minis (outlined to 8x8); handles stay wood for readability, tiers differ by head + edge accent.
const MINI = {
  AXE: ['.HH...', 'HHH..W', 'HHHHW.', 'HHHW..', '.HW...', '.W....'],
  PICK: ['HH....', '.HHH..', '..WHH.', '.W..H.', 'W...HH', '.....H'],
  SHOVEL: ['....HH', '...HHH', '..HHH.', '..W...', '.W....', 'W.....'],
};
const MEDGE = { AXE: [[0, 1], [0, 2], [0, 3]], PICK: [[0, 0], [5, 5]], SHOVEL: [[4, 0], [5, 0]] };

function tool(rows, tier, lash, edge, mini, mEdge) {
  let r = rows;
  if (tier === 1 && lash) r = ed(r, lash);
  if (tier === 2) r = ed(r, [[0, 12, 'G'], [1, 12, 'G'], [1, 11, 'G'], [2, 11, 'G']]);
  if (tier === 3) r = ed(r.map((s) => s.replace(/W/g, 'D')), [[3, 9, 'c'], [4, 9, 'c']]);
  if (edge) r = ed(r, edge.map(([x, y]) => [x, y, tier === 3 ? 'c' : tier === 2 ? 'e' : 'x']));
  return {
    leg: L({ c: 'tech3', e: 'snow3', x: 'stn1', n: tier === 3 ? 'snow0' : 'stn1' }),
    mat: M({ H: HEAD[tier], W: RP.wood, D: DARK, R: ROPE, G: RP.leather }),
    rows: r,
    mini: mini && mEdge && tier > 1 ? ed(mini, mEdge.map(([x, y]) => [x, y, tier === 3 ? 'c' : 'e'])) : mini,
  };
}
const AXE_EDGE = [[1, 1], [1, 2], [1, 3], [1, 4], [1, 5]];

export const GEAR = {
  axe_stone: tool(AXE, 1, [[8, 3, 'R'], [7, 4, 'R'], [8, 4, 'R']], [[1, 2], [1, 4]], MINI.AXE),
  axe_iron: tool(AXE, 2, null, AXE_EDGE, MINI.AXE, MEDGE.AXE),
  axe_steel: tool(AXE, 3, null, AXE_EDGE, MINI.AXE, MEDGE.AXE),
  pick_stone: tool(PICK, 1, [[7, 4, 'R'], [7, 5, 'R'], [8, 5, 'R']], null, MINI.PICK),
  pick_iron: tool(PICK, 2, null, [[1, 0], [12, 11]], MINI.PICK, MEDGE.PICK),
  pick_steel: tool(PICK, 3, null, [[1, 0], [2, 0], [12, 10], [12, 11]], MINI.PICK, MEDGE.PICK),
  shovel_stone: tool(SHOVEL, 1, [[8, 5, 'R'], [9, 5, 'R']], null, MINI.SHOVEL),
  shovel_iron: tool(SHOVEL, 2, null, [[10, 0], [11, 0]], MINI.SHOVEL, MEDGE.SHOVEL),
  shovel_steel: tool(SHOVEL, 3, null, [[10, 0], [11, 0], [12, 1]], MINI.SHOVEL, MEDGE.SHOVEL),
  hoe: tool([
    '....HHHHHHHWW',
    '...HHHHHH.WW.',
    '...HH....WW..',
    '........WW...',
    '.......WW....',
    '......WW.....',
    '.....WW......',
    '....WW.......',
    '...WW........',
    '..WW.........',
    '.WW..........',
    'WW...........',
  ], 1, [[10, 0, 'R'], [10, 1, 'R']], null, ['.HHHHW', '.HH.W.', '.H.W..', '..W...', '.W....', 'W.....']),
  hammer: tool([
    '....HH.......',
    '....HHH......',
    '.....HHH.....',
    '......HHH....',
    '.......HHH...',
    '.......RHHH..',
    '......WR.HHH.',
    '.....WW...HH.',
    '....WW.......',
    '...WW........',
    '..WW.........',
    '.WW..........',
    'WW...........',
  ], 1, null, null, ['..HH..', '.HHHH.', '..HHHH', '..WHH.', '.W....', 'W.....']),
  watering_can: {
    leg: L({ r: 'rust2', s: 'stn3' }),
    mat: M({ G: RP.grn, I: RP.iron }),
    rows: [
      '..IIII.......',
      '.I....I......',
      'IIIIIIII.....',
      'GGGGGGGG...ss',
      'GGGrGGGG..sss',
      'GGrrGGGG.IIs.',
      'GGGGGGGGII...',
      'GGGGGGGG.....',
      'GGGGGGGG.....',
      'GGGGGGGG.....',
      '.GGGGGG......',
    ],
  },
  paint_brush: {
    leg: L({ p: 'red3', q: 'red4' }),
    mat: M({ W: RP.wood, F: RP.iron, B: RP.sand }),
    rows: [
      '..........qp.',
      '.........Bpqp',
      '........BBBp.',
      '.......BBBB..',
      '......FFFB...',
      '......FFF....',
      '......WW.....',
      '.....WW......',
      '....WW.......',
      '...WW........',
      '..WW.........',
      '.WW..........',
      'WW...........',
    ],
    mini: ['.....p', '....Bp', '...BB.', '..FB..', '.WF...', 'W.....'],
  },
  fishing_rod: {
    leg: L({ r: 'wood3', K: 'sand2', b: 'red3', v: 'red4', w: 'snow4', l: 'con3' }),
    mat: M({ I: RP.iron }),
    rows: [
      '..........r..',
      '.........r...',
      '........r....',
      '.......r.....',
      '......r......',
      '.....r.......',
      '....r......b.',
      '...r......bvb',
      '..KII......w.',
      '.KKII........',
      'KK...........',
    ],
    fx: ['', '...........l.', '...........l.', '...........l.', '...........l.', '...........l.'],
  },
  multitool: {
    leg: L({ c: 'tech3', C: 'tech4', O: 'snow4' }),
    mat: M({ X: RP.pur, D: DARK }),
    rows: [
      '.ccX.........',
      'cXXXXX.......',
      '.cXXXXXX.....',
      '....XXXXX....',
      '.......cOc...',
      '.......DXX...',
      '......DD.XX..',
      '.....DD...X..',
      '....DD....XX.',
      '...cc......X.',
      '..DD.......XC',
      '.DD..........',
      'DD...........',
    ],
    mini: ['cXX...', '.XXX..', '...OX.', '..D..X', '.D...X', 'D.....'],
  },
};
