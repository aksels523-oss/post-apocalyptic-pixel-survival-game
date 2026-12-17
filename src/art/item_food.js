// Item icons: food, drink, seeds and saplings (items art agent). Rows are interiors; ink outline
// added by item_lib. Raw/cooked pairs share a silhouette; cooked = browned, glazed, grill marks.
import { L, RP } from './item_lib.js';

const STEAM = 'rgba(233,240,247,0.55)';
const MEAT = [
  '......3333..',
  '....334w4333',
  '...34w44f332',
  '...3444ff332',
  '...34f443322',
  '...3344f3221',
  '...d3333221.',
  '..dc322211..',
  'dcc.1111....',
  'cdc.........',
  '.c..........',
];
const BOTTLE = [
  '..cdd..',
  '..qwq..',
  '..qwq..',
  '.qqwqq.',
  'qwqqqqq',
  'qw5554q',
  'qw4444q',
  'qw4443q',
  'qw3333q',
  'q33332q',
  '.q222q.',
];
const CORN = [
  '.........45.',
  '........4545',
  '.......45454',
  '......454543',
  '.....4545432',
  '....g454543.',
  '...gh54543..',
  '..ghg4343...',
  '.ghhgg32....',
  'ghg.gh......',
  'g...g.......',
];

// Seed packet: crimped paper packet, crop-coloured band, 6x6 crop picture.
const PACKET = [
  '5.5.5.5.5.',
  '4444444443',
  'pppppppppq',
  '4555555553',
  '45......53',
  '45......53',
  '45......53',
  '45......53',
  '45......53',
  '45......53',
  '4555555553',
  '3333333332',
];
function packet(pic, leg, band) {
  const rows = PACKET.map((r, y) => {
    if (y < 4 || y > 9) return r;
    const p = pic[y - 4];
    let s = r.slice(0, 2);
    for (let i = 0; i < 6; i++) s += p[i] === '.' ? '5' : p[i];
    return s + r.slice(8);
  });
  return { leg: L({ '2': 'sand1', '3': 'sand2', '4': 'sand3', '5': 'sand4', p: band[0], q: band[1] }, leg), rows };
}
// Sapling: foliage on a short stem in a burlap root ball.
const BALL = ['..bccccb...', '.bcddddcb..', '.bttttttb..', '.bcccccbb..', '..bbbbb....'];
const BALL_LEG = { b: 'dirt2', c: 'dirt3', d: 'dirt4', t: 'dry3', w: 'wood3', v: 'wood1' };
const sapling = (top, leg) => ({ leg: L(BALL_LEG, leg), rows: top.concat(BALL) });

export const FOOD = {
  honey: {
    leg: L({ '12345': RP.amb, r: 'red2', s: 'red4', t: 'dry3', q: 'wat5', w: 'snow4' }),
    rows: [
      '...rrrr...',
      '..rsrrsr..',
      '.rrrrrrrr.',
      '..tttttt..',
      '..qwqqqq..',
      '.q544443q.',
      'qw4444432q',
      'q54444332q',
      'q44443322q',
      'q34433221q',
      '.q333221q.',
      '..qqqqqq..',
    ],
  },
  berries: {
    leg: L({ '1': 'red0', '2': 'red1', '3': 'red2', '4': 'red3', w: 'red4', f: 'grn2', g: 'grn3', h: 'grn4' }),
    rows: [
      '........hh.',
      '.......ghg.',
      '......43f..',
      '..43.4w32..',
      '.4w323321..',
      '.3321.2143.',
      '..2143.4w32',
      '...4w323321',
      '...3321.21.',
      '....21.....',
    ],
  },
  apple: {
    leg: L({ '1': 'red0', '2': 'red1', '3': 'red2', '4': 'red3', w: 'red4', s: 'wood1', g: 'grn3', h: 'grn4' }),
    rows: [
      '.....s.gh.',
      '.....sghh.',
      '..443s343.',
      '.4w4433332',
      '4w44333332',
      '4443333322',
      '4433333221',
      '3433332221',
      '.33322221.',
      '..222111..',
    ],
  },
  mushroom: {
    leg: L({ '1': 'dirt0', '2': 'dirt1', '3': 'dirt2', '4': 'dirt3', '5': 'dirt4', b: 'con3', c: 'con4', d: 'snow3' }),
    rows: [
      '...4444...',
      '.44555443.',
      '4455544332',
      '4444433322',
      '.22222221.',
      '...dcb....',
      '...dcb....',
      '..ddccb...',
      '..cccbb...',
    ],
  },
  raw_meat: { leg: L({ '1': 'red1', '2': 'red2', '3': 'red3', '4': 'red4', w: 'pnk3', f: '#ffd6e0', c: 'con4', d: 'snow3' }), rows: MEAT },
  cooked_meat: { leg: L({ '1': 'wood0', '2': 'rust1', '3': 'rust2', '4': 'amb1', w: 'amb3', f: 'wood0', c: 'con3', d: 'con4' }), rows: MEAT },
  fish: {
    leg: L({ '1': 'stn0', '2': 'stn1', '3': 'blu2', '4': 'stn3', '5': 'snow2' }),
    rows: [
      '......22...2',
      '..33322222.2',
      '.3k444443.22',
      '34555554322.',
      '24444443322.',
      '.2444443.22.',
      '..22222...21',
    ],
  },
  cooked_fish: {
    leg: L({ '1': 'wood0', '2': 'wood1', '3': 'rust1', '4': 'amb1', '5': 'amb2', g: 'wood0' }),
    rows: [
      '......22...2',
      '..33322222.2',
      '.3k444443.22',
      '3455g55g322.',
      '244g44g3322.',
      '.2444443.22.',
      '..22222...21',
    ],
  },
  potato: {
    leg: L({ '12345': RP.dirt, e: 'dirt1' }),
    rows: [
      '...4444...',
      '.44545443.',
      '4454444433',
      '44e4443e32',
      '4444443332',
      '.33e333221',
      '..322221..',
    ],
  },
  baked_potato: {
    leg: L({ '1': 'wood0', '2': 'wood1', '3': 'dirt2', '4': 'dirt3', a: 'sand3', b: 'sand4', y: 'amb3' }),
    rows: [
      '....bb....',
      '..aabyba..',
      '.4abyyba4.',
      '44aabbaa43',
      '4334aa4332',
      '3333333322',
      '.333333221',
      '..222211..',
    ],
  },
  carrot: {
    leg: L({ '2': 'rust2', '3': 'rust3', '4': 'rust4', '5': 'amb3', r: 'rust2', g: 'grn3', h: 'grn4' }),
    rows: [
      '.........h.g',
      '.......g.hg.',
      '........ghg.',
      '......5544..',
      '.....45443..',
      '....454r32..',
      '...45432....',
      '..4r432.....',
      '..4332......',
      '.432........',
      '.32.........',
      '2...........',
    ],
  },
  corn: { leg: L({ '2': 'amb1', '3': 'amb2', '4': 'yel2', '5': 'yel3', g: 'grn3', h: 'grn4' }), rows: CORN },
  roast_corn: {
    leg: L({ '2': 'amb0', '3': 'amb1', '4': 'amb2', '5': 'amb3', c: 'wood0', g: 'dry3', h: 'dry4' }),
    rows: CORN.map((r, y) => ({ 1: '........4c45', 3: '......4c4543', 4: '.....4545c32', 5: '....g4c4543.', 7: '..ghg4c43...' })[y] || r),
  },
  tomato: {
    leg: L({ '1': 'red1', '2': 'rust2', '3': 'red3', '4': 'rust4', w: 'snow3', g: 'grn3', h: 'grn4' }),
    rows: [
      '....gh....',
      '..ggghgg..',
      '.4g4ggg43.',
      '4w44444332',
      '4444443332',
      '3444333321',
      '3333333221',
      '.33322221.',
      '..222111..',
    ],
  },
  dirty_water: {
    leg: L({ '2': 'dirt1', '3': 'dry1', '4': 'dry2', '5': 'dry3', p: 'dirt1', q: 'snow1', w: 'snow3', c: 'wood3', d: 'wood2' }),
    rows: BOTTLE.map((r, y) => ({ 7: 'qw4p43q', 8: 'qw33p3q' })[y] || r),
  },
  clean_water: { leg: L({ '2': 'wat2', '3': 'wat3', '4': 'wat4', '5': 'wat5', q: 'snow2', w: 'snow4', c: 'wood3', d: 'wood2' }), rows: BOTTLE },
  herbal_tea: {
    leg: L({ '1': 'snow0', '2': 'snow1', '3': 'snow2', '4': 'snow3', '5': 'snow4', a: 'amb1', b: 'amb2', u: 'blu3', s: STEAM }),
    rows: [
      '..........',
      '..........',
      '..........',
      '.4555554..',
      '5abbbaaa5.',
      '4555555433',
      '3uuuuuuu.3',
      '34444443.3',
      '3444444333',
      '33333332..',
      '.222222...',
    ],
    fx: ['..s...s...', '...s...s..', '..s...s...'],
  },
  bread: {
    leg: L({ '1': 'wood0', '2': 'wood1', '3': 'wood2', '4': 'wood3', '5': 'wood4', c: 'sand3' }),
    rows: [
      '...455554...',
      '.4555c55c43.',
      '45c55c55c433',
      '4c55c55c4332',
      '444444443322',
      '344444333221',
      '.3333332221.',
      '..22222222..',
    ],
  },
  veggie_stew: {
    leg: L({ '2': 'wood1', '3': 'wood2', '4': 'wood3', r: 'rust2', o: 'rust4', p: 'sand3', c: 'grn3', s: STEAM }),
    rows: [
      '............',
      '............',
      '...rrocrr...',
      '.rropcrorrr.',
      '4rrrrrrrrrr4',
      '433333333332',
      '.3333333332.',
      '..33333322..',
      '...222222...',
    ],
    fx: ['..s....s....', '...s....s...'],
  },
  berry_pie: {
    leg: L({ a: 'wood4', b: 'sand3', f: 'red1', c: 'wood2', d: 'wood3' }),
    rows: [
      '...aaaaaa...',
      '.aafbffbfaa.',
      'aaffbffbffaa',
      'abbbbbbbbbba',
      'aaffbffbffaa',
      '.aaaaaaaaaa.',
      'cddddddddddc',
      '.cccccccccc.',
    ],
  },
  jerky: {
    leg: L({ '2': 'rust0', '3': 'rust1', '4': 'rust2' }),
    rows: [
      '.......432..',
      '......432...',
      '.....432.432',
      '....432.432.',
      '...432.432..',
      '..432.432...',
      '.432.432....',
      '432.432.....',
      '...432......',
      '..432.......',
    ],
  },
  canned_food: {
    leg: L({ '12345': RP.iron, r: 'red2', s: 'red3', w: 'sand4', b: 'blu2', t: 'stn1' }),
    rows: [
      '..344443..',
      '.45555t54.',
      '3444444443',
      '3sssrrrrr1',
      '3swwwwwwr1',
      '3swbbwwwr1',
      '3swwwwwwr1',
      '3sssrrrrr1',
      '2333333221',
      '.2222221..',
    ],
  },
  fish_soup: {
    leg: L({ '2': 'blu1', '3': 'blu2', '4': 'blu3', c: 'sand4', d: 'sand3', e: 'grn3', t: 'stn3', s: STEAM }),
    rows: [
      '............',
      '.........tt.',
      '...cdcc.t...',
      '.ccdecccccc.',
      '4cccccccccc4',
      '433333333332',
      '.3333333332.',
      '..33333322..',
      '...222222...',
    ],
    fx: ['..s...s.....', '...s...s....'],
  },

  // ---- seeds (packets) ----
  seed_potato: packet(['......', '.DDCC.', 'DCCCBB', 'CBCCBA', '.BBBA.', '......'], { A: 'dirt1', B: 'dirt2', C: 'dirt3', D: 'dirt4' }, ['dirt2', 'dirt1']),
  seed_carrot: packet(['....GH', '...CGG', '..DCB.', '.DCB..', '.CB...', 'B.....'], { B: 'rust2', C: 'rust3', D: 'rust4', G: 'grn3', H: 'grn4' }, ['rust3', 'rust2']),
  seed_corn: packet(['..DD..', '.DCDC.', '.CDCD.', 'GDCDCG', 'GGCDGG', '.GGGG.'], { C: 'yel2', D: 'yel3', G: 'grn3' }, ['yel2', 'amb2']),
  seed_wheat: packet(['.D..D.', 'DCDDCD', 'CDCCDC', 'DCDDCD', '.S..S.', '.S..S.'], { C: 'amb2', D: 'yel3', S: 'dry3' }, ['amb2', 'amb1']),
  seed_tomato: packet(['..GG..', '.CGGB.', 'CDCCCB', 'CCCCBB', '.BBBB.', '......'], { B: 'red2', C: 'red3', D: 'red4', G: 'grn3' }, ['red3', 'red2']),
  seed_cotton: packet(['.WW.W.', 'WWWWWW', 'DWWWWD', '.DWWD.', '.BDDB.', '..B...'], { W: 'snow4', D: 'con3', B: 'wood1' }, ['con3', 'con2']),
  flower_seeds: packet(['.P....', 'PYP.P.', '.P.PYP', '.G..P.', '.G..G.', 'GGGGGG'], { P: 'pnk2', Y: 'yel3', G: 'grn3' }, ['pnk2', '#a8406a']),

  // ---- saplings ----
  sapling_oak: sapling([
    '...4554....',
    '..445543...',
    '.44554433..',
    '.43443332..',
    '..3332221..',
    '....wv.....',
  ], { '1': 'grn0', '2': 'grn1', '3': 'grn2', '4': 'grn3', '5': 'grn4' }),
  sapling_pine: sapling([
    '....4......',
    '...443.....',
    '..44332....',
    '...433.....',
    '..443322...',
    '.44333221..',
    '....wv.....',
  ], { '1': 'grn0', '2': 'grn0', '3': 'grn1', '4': 'grn2' }),
  sapling_fruit: sapling([
    '...4554....',
    '..45r543...',
    '.44554r33..',
    '.4r443332..',
    '..3332221..',
    '....wv.....',
  ], { '1': 'grn1', '2': 'grn2', '3': 'grn3', '4': 'grn4', '5': 'grn5', r: 'red3' }),
  sapling_birch: sapling([
    '....55.....',
    '..545545...',
    '.45445443..',
    '..434433...',
    '....wm.....',
    '....mw.....',
  ], { '3': 'grn3', '4': 'grn4', '5': 'grn5', m: 'ink2', w: 'snow3' }),
};
