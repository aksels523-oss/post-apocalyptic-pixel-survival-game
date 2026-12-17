// Item icons: mods, data disks, meds, scrip, blueprint (items art agent).
// Mods are IC-style upgrade chips (pins on both sides) with a per-mod screen colour + emblem;
// data disks are shuttered cartridges whose label colour (and 1/2/3 marks, or a flower) tells them apart.
import { L, M, RP } from './item_lib.js';

const CHIP = [
  '..RRRRRRRR..',
  '.RqqqqqqqqR.',
  'nRqqqqqqqqRn',
  '.RqqqqqqqqR.',
  'nRqqqqqqqqRn',
  '.RqqqqqqqqR.',
  'nRqqqqqqqqRn',
  '.RqqqqqqqqR.',
  '.RqqqqqqqqR.',
  '..RRRRRRRR..',
];
const EMB = {
  sharp: { q: 'red1', e: 'snow3', leg: { c: 'tech4', s: 'snow3', h: 'amb2' },
    rows: ['.c...s', 'ccc.ss', '.c.ss.', '..ss..', 'hhs...', '.h....'] },
  balance: { q: 'pur1', e: 'amb3', leg: { g: 'amb3', G: 'amb4' },
    rows: ['GG..GG', 'gggggg', '..gg..', '.gggg.', 'gggggg'] },
  reach: { q: 'tech0', e: 'tech3', leg: { a: 'tech3' },
    rows: ['...aaa', '....aa', '...a.a', 'a.a...', 'aa....', 'aaa...'] },
  swift: { q: 'blu1', e: 'yel3', leg: { y: 'yel3' },
    rows: ['...yy.', '..yy..', '.yyyyy', '...yy.', '..yy..', '.y....'] },
  lucky: { q: 'grn0', e: 'grn4', leg: { l: 'grn4', s: 'grn3' },
    rows: ['ll.ll.', 'lllll.', '.lll..', 'lllll.', 'll.ll.', '....ss'] },
};
const stamp = (base, rows, ox, oy) => base.map((r, y) => {
  const er = rows[y - oy];
  if (!er) return r;
  const a = r.split('');
  for (let i = 0; i < er.length; i++) if (er[i] !== '.') a[ox + i] = er[i];
  return a.join('');
});
function chip(k) {
  const E = EMB[k];
  return {
    leg: L({ q: E.q, n: 'amb3', e: E.e }, E.leg),
    mat: M({ R: RP.iron }),
    rows: stamp(CHIP, E.rows, 3, 2),
    mini: ['RRRRRR', 'RqeeqR', 'ReeeeR', 'RqeeqR', 'RRRRRR'],
  };
}

const DISK = [
  'CCCCCCCCC..',
  'CCSSSSSCCC.',
  'CCSkkSSCCCC',
  'CCSkkSSCCCC',
  'CCSSSSSCCCC',
  'CCCCCCCCCCC',
  'CPPPPPPPPPC',
  'CPwwwwwwwPC',
  'CPPPPPPPPPC',
  'CPPPPPPPPPC',
  'CPPPPPPPPPC',
  'CCCCCCCCCCC',
];
function disk(label, marks) {
  return {
    leg: L({ w: 'snow4', y: 'yel3' }),
    mat: M({ C: [RP.iron, 1], S: RP.steel, P: label }),
    rows: stamp(DISK, marks, 0, 7),
    mini: ['CCCCC.', 'CSSCCC', 'CSkCCC', 'CCCCCC', 'CPPPPC', 'CPPPPC'],
  };
}
const CLOTH = ['con3', 'con4', 'snow3', 'snow4'];

export const MISC = {
  mod_sharp: chip('sharp'),
  mod_balance: chip('balance'),
  mod_reach: chip('reach'),
  mod_swift: chip('swift'),
  mod_lucky: chip('lucky'),
  data_red: disk([RP.red, 3], ['', '', '..w........']),
  data_green: disk([RP.grn, 3], ['', '', '..w.w......']),
  data_blue: disk([RP.blu, 3], ['', '', '..w.w.w....']),
  data_bloom: disk([['pur3', 'pnk2', 'pnk3', '#ffd0e4'], 1],
    ['...w..www..', '..wyw......', '...w..ww...']),
  bandage: {
    leg: L({ w: 'con3', r: 'red3' }),
    mat: M({ W: [CLOTH, 2], S: [CLOTH, 2] }),
    rows: [
      '..WWWW......',
      '.WWWWWW.....',
      'WWWwwWWW....',
      'WWwkkwWW....',
      'WWwkkwWW....',
      'WWWwwWWWSSSS',
      '.WWWWWWSSrSS',
      '..WWWWSSrrrS',
      '.......SSrSS',
    ],
    mini: ['.WWW..', 'WWWWW.', 'WWkWW.', 'WWWWSS', '.WWSrS', '...SSS'],
  },
  medkit: {
    leg: L({ h: 'stn1', x: 'snow4' }),
    mat: M({ B: [RP.red, 3] }),
    rows: [
      '....hhhh....',
      '...h....h...',
      '.BBBBBBBBBB.',
      'BBBBBxxBBBBB',
      'BBBBBxxBBBBB',
      'BBBxxxxxxBBB',
      'BBBxxxxxxBBB',
      'BBBBBxxBBBBB',
      'BBBBBxxBBBBB',
      '.BBBBBBBBBB.',
    ],
    mini: ['.hhhh.', 'BBBBBB', 'BBxxBB', 'BxxxxB', 'BBxxBB', 'BBBBBB'],
  },
  scrip: {
    leg: L({ g: 'amb1', C: 'rust3', c: 'rust1', S: 'stn3', s: 'stn1', H: 'amb2', h: 'amb0' }),
    mat: M({ G: [RP.brass, 3] }),
    rows: [
      '....GGGGG...',
      '..GGGGGGGGG.',
      '..GGGkkGGGG.',
      '..GGGGGGGGG.',
      '..ggggggggg.',
      '.CCCCCCCCC..',
      '.ccccccccc..',
      '..SSSSSSSSS.',
      '..sssssssss.',
      '.HHHHHHHHH..',
      '.hhhhhhhhh..',
    ],
    mini: ['.GGGG.', 'GGkkGG', 'gggggg', 'CCCCC.', '.SSSSS', 'HHHHH.'],
  },
  blueprint: {
    leg: L({ e: 'blu1', w: 'blu4', x: 'blu4' }),
    mat: M({ R: [RP.blu, 3], P: [RP.blu, 2] }),
    rows: [
      '.RRRRRRRRRR.',
      'eRRRRRRRRRRe',
      '.RRRRRRRRRR.',
      '.PPPPPPPPPP.',
      '.PwwwwwPPPP.',
      '.PwPPPwPwPP.',
      '.PwPPPwPwPP.',
      '.PwwwwwPwPP.',
      '.PPPPPPPwPP.',
      '.PwwwwwwwPP.',
      '.PPPPPPPPPx.',
      '.PPPPPPPPx..',
    ],
    mini: ['.RRRR.', 'eRRRRe', '.PPPP.', '.PwwP.', '.PwPP.', '.PPPP.'],
  },
};
